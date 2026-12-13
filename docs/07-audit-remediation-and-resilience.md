# Bài toán 07: Kiểm toán Toàn Hệ thống (Full-System Audit), Khắc phục Lỗ hổng & Tối ưu Vận hành

## 1. Bối cảnh thực tế: Tại sao đã Pass Unit/Integration Test mà vẫn còn lỗi?

Sau khi xây dựng xong 6 bài toán cốt lõi, một bước cực kỳ quan trọng trong quy trình kỹ thuật thực tế là **System-Wide Audit & End-to-End Verification** (kiểm toán toàn bộ hệ thống từ góc nhìn người dùng thật, hacker thật và đội vận hành thật).

Khi chạy trình duyệt Chromium thật (Playwright E2E), kiểm tra bundle build, và rà soát bảo mật từng endpoint, ta phát hiện ra một nhóm lỗi điển hình của các dự án phức tạp — những lỗi chỉ xuất hiện **tại giao điểm giữa các module**:
- Lỗi logic nghiệp vụ giao thoa giữa **Guest Portal (cọc 30%)** và **Admin Check-in (thu phần còn lại)**.
- Lỗi **Stored XSS** tiềm ẩn ở chức năng upload ảnh khi chưa lọc file `.svg`/`.html`.
- Lỗi **CSS layout & xung đột vị trí** trên màn hình thật mà test API không bao giờ nhìn thấy.
- Lỗi **lệch múi giờ (Timezone Off-by-One)** trên lịch đặt phòng khi chạy ở các vùng địa lý khác nhau.
- Lỗi phình to dữ liệu bảo mật theo thời gian và gói JS quá nặng lúc tải trang đầu tiên.

---

## 2. Tên Các Kiến trúc & Nguyên tắc Kỹ thuật Áp dụng

1. **Defense-in-Depth Input Sanitization (Làm sạch dữ liệu tải lên ở tầng biên):** Kiểm soát chặt cả MIME Type lẫn phần mở rộng file để ngăn chặn Stored XSS qua Static File Serving.
2. **Payment Reconciliation State Integrity (Toàn vẹn đối soát thanh toán nhiều chặng):** Bảo đảm trạng thái `isPaid` (đã thanh toán một phần/đủ) không làm mất dấu số tiền thực thu (`paidAmount`) khi chuyển chặng sang check-in.
3. **Observability & Deep Healthcheck Pattern:** Gắn mã định danh truy vết xuyên suốt (`X-Request-Id` Correlation ID) và kiểm tra kết nối sống thực sự tới các hệ thống phụ thuộc (`MySQL` + `Redis`) thay vì trả trạng thái tĩnh.
4. **Automated Database Hygiene (Tự động dọn dẹp dữ liệu hết hạn):** Ngăn bảng bảo mật (`idempotency_records`, `refresh_tokens`) phình to vô hạn làm chậm index DB.
5. **Route-Based Code Splitting (Tách gói tải lười theo đường dẫn):** Tối ưu hiệu năng tải trang bằng cách chỉ tải mã JavaScript của đúng màn hình người dùng đang mở.

---

## 3. Phân tích Chi tiết 9 Vấn đề Phát hiện & Cơ chế Giải quyết

### 3.1. Chặn lỗ hổng Stored XSS qua Upload File
- **Vấn đề:** Trước đây, middleware upload ảnh cho phép lưu mọi loại file miễn dưới 10MB. Vì server phục vụ tĩnh thư mục `/uploads`, nếu một tài khoản bị chiếm quyền tải lên file `.svg` hoặc `.html` chứa mã JavaScript độc hại rồi gửi link cho người khác mở, trình duyệt sẽ thực thi script đó ngay trên tên miền của hệ thống (**Stored XSS**).
- **Cách giải quyết:** Áp dụng bộ lọc kép (kiểm tra đồng thời `Content-Type` MIME và đuôi file thực tế) chỉ cho phép các định dạng ảnh an toàn (JPEG, PNG, WEBP, GIF), đồng thời bắt riêng lỗi quá dung lượng / sai định dạng để trả HTTP `400` chuẩn xác thay vì văng lỗi `500`.

### 3.2. Sửa lỗi Nghiệp vụ Giao thoa: Cọc 30% trên Portal → Quyết toán 100% lúc Check-in
- **Vấn đề:** Khách đặt phòng qua Guest Portal (Bài toán 04) chọn trả trước **30% tiền cọc**. Lúc này đơn có `isPaid = true` nhưng `paidAmount` mới bằng 30% `totalPrice`. Khi khách tới quầy làm thủ tục Check-in (Bài toán 01), màn hình cũ chỉ kiểm tra biến boolean `isPaid === true`, tưởng khách đã trả hết 100% nên khoá ô xác nhận thu tiền và không cập nhật `paidAmount` lên đủ 100% (cũng như tiền ăn sáng thêm lúc check-in).
- **Cách giải quyết:**
  - Trên **UI Check-in**, chuyển từ kiểm tra boolean sang tính toán số học: `Số tiền còn phải thu = Tổng tiền mới (gồm ăn sáng nếu thêm) − Số tiền đã thanh toán trước`. Nếu còn nợ 70%, lễ tân vẫn tích xác nhận thu nốt số dư tại quầy.
  - Trên **Backend Service**, khi đơn chuyển sang `checked-in` kèm `isPaid = true`, hệ thống tự động đối soát và cập nhật `paidAmount` lên bằng `totalPrice` mới nhất để số liệu tài chính khớp 100%.

### 3.3. Hoàn thiện Vòng đời Quản trị trên Giao diện (Cancel Booking & Audit Trail UI)
- **Vấn đề:** Ở Bài toán 01, backend đã có State Machine cho phép huỷ đơn (`unconfirmed → cancelled`) và bảng `booking_audit_logs`, nhưng giao diện Admin chỉ có nút **Delete** (xoá vĩnh viễn mất luôn dấu vết) mà thiếu nút **Cancel Booking**, thiếu bộ lọc **Cancelled**, và chưa hiển thị dòng thời gian **Audit Trail** cho nhân viên kiểm tra.
- **Cách giải quyết:** Bổ sung nút **Cancel Booking** (giữ lại hồ sơ và nhả lịch phòng), bộ lọc trạng thái `Cancelled`, và khối **Audit Trail Timeline** ngay trong trang chi tiết đơn hàng để nhân viên nhìn thấy rõ ai đã tạo đơn, thanh toán qua webhook lúc nào, hay hệ thống tự huỷ quá hạn lúc nào.

### 3.4. Sửa lỗi Lệch Múi giờ & Quy tắc Chọn ngày trên Lịch Đặt phòng
- **Vấn đề 1 (Timezone Off-by-One):** Database lưu ngày check-in dạng chuẩn quốc tế UTC (`00:00:00.000Z`). Khi chuyển trực tiếp sang đối tượng ngày cục bộ của trình duyệt ở các múi giờ âm (như Mỹ `UTC-5`), `00:00 UTC` bị lùi thành `19:00 ngày hôm trước` → khoá nhầm ngày trên lịch!
- **Vấn đề 2 (DayPicker `min` prop):** Trong thư viện `react-day-picker` v10, thuộc tính `min` tính theo số đêm chênh lệch. Việc truyền `minBookingLength + 1` khiến khách không thể chọn gói ở 1 đêm dù resort cho phép `minBookingLength = 1`.
- **Cách giải quyết:** Tách lấy thành phần `UTC Year / Month / Date` trước khi đưa vào lịch để mọi múi giờ trên thế giới đều hiển thị khớp cùng một ngày lịch, và truyền đúng `minBookingLength`.

### 3.5. Xử lý Lỗi Giao diện Phát hiện khi Chạy Trình duyệt Thật (Playwright Visual Audit)
Khi chạy test E2E bằng Chromium ở kích thước 1280×720, ảnh chụp màn hình tự động phát hiện 3 lỗi mà mọi công cụ build/lint đều bỏ qua:
1. Nút **TanStack Query Devtools** mặc định nằm góc dưới-phải, che đè trực tiếp lên nút **Concierge Chat** của khách hàng → Chuyển Devtools sang góc dưới-trái (`bottom-left`).
2. Quy tắc CSS toàn cục đặt `line-height: 0` cho mọi nút có icon SVG, làm chữ bị dập đè lên nhau khi nút dài bị xuống dòng → Chuyển sang `display: inline-flex` căn giữa chuẩn xác.
3. Ô nhập liệu trong khung **Staff Inbox 3 cột** không có `min-width: 0`, khiến nút **Send** bị đẩy tràn sang phải và nằm khuất bên dưới panel thông tin khách → Cân lại tỷ lệ lưới 3 cột và giới hạn tràn bằng `min-width: 0` + `overflow: hidden`.

### 3.6. Observability (`X-Request-Id` & Deep Healthcheck) + Vệ sinh Database
- **Deep Healthcheck (`/api/health`):** Thay vì trả cứng `"mysql"` mà không kiểm tra, endpoint nay thực sự chạy truy vấn nhẹ (`SELECT 1`) xuống MySQL và `PING` Redis; nếu MySQL ngắt kết nối sẽ trả `503 Service Unavailable` để Docker/Load Balancer kịp thời phát hiện container bệnh.
- **Request Correlation ID (`X-Request-Id`):** Mọi HTTP request đi qua hệ thống đều được gắn một mã UUID duy nhất trong header và log lỗi, giúp lần vết lỗi nhanh chóng giữa trình duyệt và server log.
- **Database Hygiene (`cleanupService`):** Worker định kỳ dọn các bản ghi `idempotency_records` và `refresh_tokens` đã hết hạn hoặc bị thu hồi lâu ngày để giữ cho database luôn gọn nhẹ.

### 3.7. Tối ưu Hiệu năng Frontend bằng Route-Based Code Splitting & Dọn Dead Code
- **Vấn đề:** Gói JS production ban đầu nặng tới **1,056 kB** vì khi khách chỉ mở trang `/stay`, trình duyệt bị ép tải luôn cả thư viện biểu đồ Recharts của Admin Dashboard và các file code cũ từ thời Supabase không còn dùng.
- **Cách giải quyết:** Xoá bỏ 7 file legacy dư thừa và các `console.log` debug, đồng thời áp dụng **`React.lazy` + `Suspense`** cho toàn bộ các trang. Kết quả kích thước gói khởi động ban đầu giảm từ **1,056 kB xuống còn ~272 kB** (giảm ~74%), loại bỏ hoàn toàn cảnh báo bundle size của Vite.

---

## 4. Câu hỏi Phỏng vấn Cốt lõi & Hướng Trả lời

1. **Hỏi:** *"Tại sao dự án có `vitest` pass 100% mà vẫn cần chạy `Playwright E2E` trên trình duyệt thật?"*
   - **Đáp:** Integration test API chỉ kiểm tra hợp đồng JSON giữa backend và test runner, không thể phát hiện lỗi CSS che khuất nút bấm (`z-index`/overflow), lỗi xung đột thuộc tính thư viện UI (`react-day-picker` v10), hay lỗi lệch múi giờ hiển thị trên trình duyệt. Playwright E2E bắt đúng các lỗi giao thoa giữa Frontend thật và Backend thật.
2. **Hỏi:** *"Làm thế nào để giữ cho bảng `idempotency_records` và `refresh_tokens` không làm chậm hệ thống sau vài tháng chạy production?"*
   - **Đáp:** Thiết lập cột `expires_at` có đánh index và chạy tác vụ `cleanupService` định kỳ trong background worker để xoá theo lô các bản ghi đã quá hạn hoặc đã bị thu hồi qua ngưỡng lưu vết.

---

## 5. Bản đồ Áp dụng trong Dự án
- Lọc upload ảnh an toàn: [`server/src/middleware/upload.js`](../server/src/middleware/upload.js)
- Request ID, Deep Healthcheck & bắt lỗi Multer: [`server/src/app.js`](../server/src/app.js)
- Đối soát số dư khi check-in: [`server/src/services/bookingService.js`](../server/src/services/bookingService.js), [`src/features/check-in-out/CheckinBooking.jsx`](../src/features/check-in-out/CheckinBooking.jsx)
- Huỷ đơn & Audit Trail UI: [`src/features/bookings/useCancelBooking.js`](../src/features/bookings/useCancelBooking.js), [`src/features/bookings/BookingAuditTrail.jsx`](../src/features/bookings/BookingAuditTrail.jsx)
- Vệ sinh DB định kỳ: [`server/src/services/cleanupService.js`](../server/src/services/cleanupService.js), [`server/src/worker.js`](../server/src/worker.js)
- Code splitting & sửa lỗi UI/Timezone: [`src/App.jsx`](../src/App.jsx), [`src/styles/GlobalStyle.js`](../src/styles/GlobalStyle.js), [`src/pages/Inbox.jsx`](../src/pages/Inbox.jsx), [`src/pages/GuestBookCabin.jsx`](../src/pages/GuestBookCabin.jsx)
- Kiểm thử kiểm toán & E2E: [`server/tests/auditRemediation.test.js`](../server/tests/auditRemediation.test.js), [`e2e/guest-to-admin.spec.js`](../e2e/guest-to-admin.spec.js)
