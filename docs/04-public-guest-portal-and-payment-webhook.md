# Bài toán 04: Cổng Đặt phòng Công khai & Webhook Thanh toán Bất đồng bộ

## 1. Bối cảnh thực tế: Vì sao không thể để trình duyệt tự báo "Tôi đã trả tiền rồi"?

Khi chuyển từ ứng dụng quản trị nội bộ sang **Cổng đặt phòng cho khách bên ngoài (`/stay`)**, ta đối mặt với bài toán cốt lõi của thương mại điện tử:

1. **Client không bao giờ đáng tin trong thanh toán:**
   - Nếu sau khi quét mã QR, trình duyệt của khách gửi lên `POST /api/bookings { isPaid: true }`, bất kỳ ai cũng có thể giả mạo request đó để nhận phòng miễn phí mà không hề chuyển tiền.
2. **Mất đồng bộ giữa Thời gian giữ phòng & Thanh toán (Async Payment Race):**
   - Khách bấm đặt giữ chỗ lúc 10:00 (chỉ giữ phòng 15 phút). Nếu khách tắt trình duyệt ngay sau khi quét QR ngân hàng, hệ thống vẫn phải biết giao dịch đã thành công thông qua **Server-to-Server Webhook** từ cổng thanh toán.
   - Ngược lại, nếu khách chuyển tiền **muộn ở phút thứ 16** (lúc Worker đã huỷ đơn để nhả phòng cho người khác), hệ thống phải chặn không cho xác nhận đè lên đơn đã huỷ để tránh **Overbooking trễ**.
3. **Webhook giả mạo & Webhook gửi lặp (Spoofed & Duplicate Webhooks):**
   - Vì đường dẫn `/api/payments/webhook` bắt buộc phải mở công khai để cổng thanh toán (Stripe/PayOS/VietQR) gọi vào, kẻ gian có thể tự gửi HTTP POST giả vờ là cổng thanh toán.
   - Đồng thời, các cổng thanh toán thường gửi lại cùng một webhook 2–5 lần nếu mạng chập chờn — nếu không xử lý đúng, đơn hàng sẽ bị cộng tiền nhiều lần hoặc ghi log trùng lặp.

---

## 2. Tên Các Kiến trúc & Mô hình Thiết kế Áp dụng

1. **Two-Sided Product Architecture (Kiến trúc sản phẩm 2 mặt dùng chung Core Service):** Tách rạch ròi ranh giới **Public Guest Portal** (không cần đăng nhập, dữ liệu tối giản, có Token/Code tra cứu riêng) và **Admin PMS**, nhưng cả hai dùng chung một lõi Transaction/Locking/Queue.
2. **Soft-Hold Reservation + Payment Intent Pattern (Giữ chỗ tạm thời kèm Ý định thanh toán):** Tách `Booking` (giữ lịch phòng) và `PaymentTransaction` (lịch sử từng lần thanh toán cọc/toàn phần) thành 2 thực thể riêng biệt.
3. **HMAC-SHA256 Raw-Body Signature Verification (Xác thực chữ ký mật mã trên byte thô):** Dùng khoá bí mật chia sẻ giữa Cổng thanh toán và Backend để chứng minh webhook là thật và nội dung không bị sửa đổi dù chỉ 1 dấu phẩy.
4. **Idempotent Webhook Consumer + Pessimistic Row Lock:** Kết hợp `IdempotencyRecord` (theo `eventId`) + khoá dòng `FOR UPDATE` để đảm bảo webhook đến 10 lần hay 1 lần cũng cho đúng 1 kết quả nguyên tử.

---

## 3. Cơ chế Kiến trúc Giải quyết Từng Vấn đề như thế nào?

```mermaid
sequenceDiagram
    autonumber
    participant Guest as Khách (Guest Portal /stay)
    participant API as Express Public & Webhook API
    participant MySQL as MySQL (Booking + PaymentTx + Audit)
    participant Queue as BullMQ (Đồng hồ 15 phút)
    participant Admin as Màn hình Lễ tân (Socket.IO)

    Guest->>API: 1. Yêu cầu báo giá (Phòng, ngày, ăn sáng)
    API-->>Guest: Trả giá minh bạch (Tiền phòng + Ăn sáng + VAT 8% + Cọc 30%)

    Guest->>API: 2. Đặt giữ chỗ (kèm Idempotency-Key)
    API->>MySQL: Khoá dòng Cabin (FOR UPDATE) -> Tạo Booking (unconfirmed) + PaymentTx (PENDING) + Băm Lookup Token
    API->>Queue: Đặt lịch tự huỷ sau 15 phút (holdExpiresAt)
    API->>Admin: Bắn sự kiện booking:created
    API-->>Guest: Trả Mã đơn (TWO-...), QR VietQR, QR Pass & Lookup Token

    Note over Guest,API: Khách thanh toán QR (hoặc bấm Sandbox Simulator giả lập Cổng thanh toán ký Webhook)
    API->>API: 3. Kiểm tra chữ ký HMAC-SHA256 trên RAW BODY (timingSafeEqual)
    API->>MySQL: 4. Kiểm tra Idempotency + Khoá dòng Booking (FOR UPDATE)
    MySQL-->>API: Nếu đã huỷ -> Từ chối 409 | Nếu hợp lệ -> Đánh dấu PAID + Ghi Audit Log
    API->>Queue: 5. GỠ BỎ ngay đồng hồ tự huỷ 15 phút!
    API->>Admin: 6. Bắn booking:updated -> Màn hình Admin nhảy trạng thái Đã thanh toán
```

### 3.1. Soft-Hold + Tách bảng `PaymentTransaction` giải quyết điều gì?
- **Tại sao tách `PaymentTransaction` khỏi `Booking`?**
  - Một đơn đặt phòng có thể trả làm nhiều lần (trả trước **30% tiền cọc** qua VietQR để giữ phòng, sau đó trả nốt **70% + tiền ăn sáng phát sinh** lúc check-in tại quầy), hoặc lần thanh toán đầu bị lỗi và khách bấm tạo mã QR mới.
  - Bảng `payment_transactions` lưu vết từng đơn thanh toán (`orderCode`), loại thanh toán (`DEPOSIT` hay `FULL`), số tiền kỳ vọng, và mã sự kiện duy nhất của cổng thanh toán (`eventId`).
- **Tính giá minh bạch theo quy tắc Resort (`Setting`):**
  - Luồng Public Portal tự đọc `taxRate` (VAT 8%) và `depositRate` (cọc 30%) từ cấu hình hiện tại của resort để tính ra `taxAmount`, `totalPrice`, và `depositAmount` trên server — đảm bảo báo giá xem trước và số tiền nhúng vào mã QR khớp nhau tuyệt đối.

### 3.2. Xác thực chữ ký HMAC-SHA256 trên Raw Body hoạt động ra sao?
- **Bản chất của HMAC (Hash-based Message Authentication Code):**
  - Cổng thanh toán và Server của bạn cùng giữ một chuỗi bí mật (`PAYMENT_WEBHOOK_SECRET`) không bao giờ lộ ra ngoài Internet.
  - Khi gửi webhook, Cổng thanh toán lấy **nguyên văn chuỗi byte JSON thô** (`rawBody`) trộn với Secret bằng thuật toán `HMAC-SHA256` để tạo ra một chữ ký duy nhất gắn vào header `X-Webhook-Signature`.
  - **Tại sao phải verify trên `rawBody` mà không dùng `JSON.stringify(req.body)`?** Vì chỉ cần trình phân tích JSON đổi thứ tự key hoặc thêm 1 khoảng trắng, chuỗi JSON mới sẽ tạo ra mã băm SHA-256 hoàn toàn khác → verify thất bại. Do đó server phải giữ lại buffer byte gốc ngay khi nhận HTTP request.
  - **Chống Timing Attack (`timingSafeEqual`):** Khi so sánh chữ ký nhận được với chữ ký tự tính, server dùng hàm so sánh thời gian hằng số (`timingSafeEqual`) để kẻ tấn công không thể đo thời gian phản hồi từng mili-giây nhằm đoán dần từng ký tự của chữ ký.

### 3.3. Chống Webhook trùng lặp & Webhook đến trễ
1. **Chống trùng lặp 2 lớp (Defense-in-Depth Idempotency):**
   - Lớp 1: Kiểm tra `Idempotency-Key` / `eventId` trong bảng `idempotency_records`. Nếu trùng, trả ngay `200 OK (idempotentReplay: true)`.
   - Lớp 2: Bên trong transaction đã khoá dòng `Booking` (`FOR UPDATE`), kiểm tra thêm xem `PaymentTransaction.status` đã là `PAID` chưa. Nhờ vậy tuyệt đối không bao giờ cộng tiền hai lần (`paidAmount`) vào một đơn.
2. **Chống thanh toán sau khi hết hạn giữ chỗ:**
   - Nếu Worker BullMQ đã chạy sau 15 phút và chuyển đơn sang `cancelled`, webhook đến trễ sau đó khi khoá dòng `Booking` sẽ thấy `status === "cancelled"` và từ chối ngay (`409 BOOKING_ALREADY_CANCELLED`) để quy trình hoàn tiền/đối soát xử lý, không bao giờ làm hỏng lịch phòng đã nhả cho khách mới.
3. **Huỷ hẹn giờ BullMQ tức thì:** Ngay khi transaction webhook commit thành công, `cancelBookingExpiry` gỡ bỏ job đếm ngược 15 phút trên Redis, và Socket.IO báo cho màn hình lễ tân nhảy trạng thái `Paid` ngay lập tức.

### 3.4. Bảo mật Tra cứu Đơn Công khai (Zero-Account Lookup)
- Khách không cần tạo tài khoản mật khẩu vẫn tra cứu được đơn qua `/stay/lookup`:
  - Hoặc nhập cặp **Mã đơn (`TWO-...`) + Email đặt phòng**.
  - Hoặc quét/mở link chứa **Lookup Token** (server chỉ lưu bản băm **SHA-256** của token trong DB, giống hệt cơ chế bảo vệ Refresh Token).
  - Nếu sai một trong hai, hệ thống đều trả chung một thông báo *"Không tìm thấy"* để kẻ xấu không thể dò xem mã đơn này có tồn tại hay không (anti-enumeration).

---

## 4. So sánh Lựa chọn Kiến trúc & Đánh đổi (Trade-offs)

| Khía cạnh | Kiến trúc đã chọn | Phương án thay thế | Đánh đổi (Trade-off) |
| :--- | :--- | :--- | :--- |
| **Xác nhận thanh toán** | **Async Signed Webhook + Idempotency** | **Client Polling hỏi cổng thanh toán hoặc tin callback URL trên trình duyệt** | Callback URL dễ bị người dùng đóng tab giữa chừng hoặc giả mạo tham số URL; Webhook Server-to-Server đảm bảo tin cậy 100%, đổi lại phải cài đặt xác thực HMAC trên `rawBody` và xử lý idempotent. |
| **Cơ chế giả lập Sandbox** | **Sandbox Endpoint tự ký HMAC-SHA256 đi qua pipeline Webhook thật** | **Làm một API bypass gán thẳng `isPaid = true`** | Nhiều dự án portfolio viết nút "Thanh toán giả" gán thẳng `isPaid = true`, bỏ qua toàn bộ logic webhook. Việc bắt Sandbox phải **tự ký HMAC-SHA256 và gọi xuyên qua bộ xác thực webhook thật** chứng minh toàn bộ đường ống bảo mật hoạt động thực sự. |

---

## 5. Câu hỏi Phỏng vấn Cốt lõi & Hướng Trả lời

1. **Hỏi:** *"Tại sao Webhook phải xác thực chữ ký HMAC trên Raw Body Buffer thay vì trên `req.body` đã parse?"*
   - **Đáp:** Vì chữ ký HMAC phụ thuộc chính xác từng byte của payload gốc. Middleware `express.json()` khi parse thành object JS rồi serialize lại có thể thay đổi khoảng trắng, escape ký tự Unicode, hoặc thứ tự key — làm sai lệch chữ ký hợp lệ.
2. **Hỏi:** *"Nếu cổng thanh toán gửi webhook đúng lúc trình duyệt của khách vừa bấm 'Thanh toán' hoặc gửi đúp 3 lần liên tiếp thì hệ thống xử lý thế nào?"*
   - **Đáp:** Mọi webhook đều được tuần tự hoá qua `FOR UPDATE` trên dòng `Booking` kết hợp khoá duy nhất `eventId` / `Idempotency-Key`. Lần thứ 1 cập nhật `PAID`, ghi `AuditLog`, huỷ job BullMQ; lần thứ 2, 3 thấy trạng thái đã `PAID` sẽ trả `200 OK` (idempotent replay) mà không cộng trùng `paidAmount` hay ghi trùng log.

---

## 6. Bản đồ Áp dụng trong Dự án
- Public Booking, Quote & Lookup Service: [`server/src/services/publicBookingService.js`](../server/src/services/publicBookingService.js)
- HMAC Webhook Verification & VietQR Generator: [`server/src/services/paymentService.js`](../server/src/services/paymentService.js)
- Routes công khai & Webhook: [`server/src/routes/public.js`](../server/src/routes/public.js), [`server/src/routes/payments.js`](../server/src/routes/payments.js)
- Giao diện Guest Portal: [`src/pages/GuestPortal.jsx`](../src/pages/GuestPortal.jsx), [`src/pages/GuestBookCabin.jsx`](../src/pages/GuestBookCabin.jsx), [`src/pages/GuestBookingLookup.jsx`](../src/pages/GuestBookingLookup.jsx)
- Kiểm thử HMAC, Replay, Auto-Expire & Socket.IO: [`server/tests/guestPortalAndWebhook.test.js`](../server/tests/guestPortalAndWebhook.test.js)
