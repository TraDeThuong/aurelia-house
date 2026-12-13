# Bài toán 01: Toàn vẹn Dữ liệu Đặt phòng, Xử lý Đồng thời & Máy Trạng thái

## 1. Bối cảnh thực tế: Nếu chỉ viết CRUD bình thường thì hệ thống gãy ở đâu?

Hãy tưởng tượng lúc 20:00 tối thứ Sáu, còn đúng **1 căn Cabin 004** trống cho cuối tuần:

1. **Thảm hoạ Đặt trùng phòng (Race Condition / Double-Booking):**
   - Khách A và Khách B cùng bấm "Đặt phòng" tại **cùng một mili-giây**.
   - Nếu viết theo kiểu ngây thơ (*"kiểm tra xem có đơn nào trùng không → nếu không thì tạo đơn mới"*), cả hai request đều đọc database **trước khi người kia kịp ghi**. Cả hai đều nhận câu trả lời "Phòng còn trống!" và cùng ghi xuống 2 đơn hợp lệ → **1 phòng bán cho 2 người**.
2. **Gian lận giá từ phía trình duyệt (Price Tampering):**
   - Nếu server tin tưởng `totalPrice` hay `numNights` do trình duyệt gửi lên, bất kỳ ai biết mở DevTools (hoặc Postman) đều có thể sửa giá phòng 5.000.000₫ thành 1₫.
3. **Nhân bản đơn khi mạng chập chờn (Duplicate Retry Problem):**
   - Khách bấm "Đặt phòng", server đã tạo đơn xong nhưng mạng Wi-Fi bị rớt đúng lúc server đang trả kết quả về. Ứng dụng/người dùng tưởng chưa gửi được nên bấm lại lần 2 → tạo ra **2 đơn giống hệt nhau** và trừ tiền 2 lần.
4. **Chuyển trạng thái lộn xộn (Invalid State Transitions):**
   - Không có quy tắc chuyển trạng thái khiến nhân viên có thể cho khách check-in dù chưa thanh toán, hoặc nhảy ngược đơn đã `checked-out` quay lại `unconfirmed`.
5. **Mất dấu vết lịch sử (No Audit Trail):**
   - Khi có tranh chấp ("Ai đã huỷ đơn này?", "Tại sao tiền phòng tăng lên?"), hệ thống không có bằng chứng đối chiếu.

---

## 2. Tên Các Kiến trúc & Mô hình Thiết kế Áp dụng

Bài toán 01 kết hợp **5 kiến trúc / mẫu thiết kế (Design Patterns)** chuẩn công nghiệp:

1. **Layered Architecture (Kiến trúc phân tầng):** Tách rạch ròi tầng tiếp nhận HTTP (`Routes`), tầng kiểm định biên (`Validators`), tầng nghiệp vụ (`Services`), và tầng lưu trữ (`Database/Prisma`).
2. **Pessimistic Concurrency Control (Kiểm soát đồng thời bi quan bằng Row-Level Locking):** Khoá cứng bản ghi phòng đang được tranh chấp trong phạm vi một giao dịch ACID để tuần tự hoá các request đụng nhau.
3. **Half-open Interval Overlap Detection (`[start, end)`):** Mô hình hoá khoảng thời gian lưu trú theo toán học nửa mở để cho phép check-in và check-out nối tiếp trong cùng ngày.
4. **Idempotency Key Pattern (Tính luỹ đẳng theo khoá giao dịch):** Đảm bảo gửi cùng 1 yêu cầu nhiều lần chỉ cho ra đúng 1 tác động và 1 kết quả giống hệt nhau.
5. **Finite State Machine (Máy trạng thái hữu hạn) + Transactional Audit Log:** Khoá chặt đồ thị chuyển trạng thái hợp lệ và ghi nhật ký kiểm toán đồng bộ trong cùng transaction.

---

## 3. Cơ chế Kiến trúc Giải quyết Từng Vấn đề như thế nào?

### 3.1. Kiến trúc Layered Architecture (Tách tầng trách nhiệm)
```text
[Trình duyệt / Client]
        │
        ▼
[1. Route Layer]      ── Chỉ nhận HTTP request, lấy header, trả HTTP status
        │
        ▼
[2. Validator Layer]  ── Kiểm tra kiểu dữ liệu & ranh giới ngay tại cửa vào (Schema Validation)
        │
        ▼
[3. Service Layer]    ── Điều phối toàn bộ quy tắc nghiệp vụ, khoá dữ liệu, tính giá, ghi log
        │
        ▼
[4. Database Layer]   ── Thực thi ACID Transaction trên MySQL InnoDB
```
**Lý do phải tách tầng:** Nếu viết logic trực tiếp trong Route, bạn không thể tái sử dụng logic đặt phòng cho các kênh khác (ví dụ: sau này thêm Guest Portal công khai ở Bài toán 04 hoặc BullMQ Worker ở Bài toán 02).

### 3.2. Pessimistic Row-Level Locking chống Double-Booking như thế nào?

Thay vì để hai người cùng đọc thoải mái rồi mới ghi, cơ chế **Khoá bi quan ở cấp dòng (Pessimistic Row-Level Lock)** biến hành động tranh chấp cùng 1 cabin thành **hàng đợi tuần tự** ngay trong nhân cơ sở dữ liệu MySQL InnoDB:

```mermaid
sequenceDiagram
    autonumber
    participant A as Khách A (Muốn đặt Cabin #3)
    participant B as Khách B (Muốn đặt Cabin #3)
    participant DB as MySQL InnoDB (Row Lock trên Cabin #3)

    par Hai request đến cùng 1 mili-giây
        A->>DB: Mở Transaction + Yêu cầu KHOÁ dòng Cabin #3
        B->>DB: Mở Transaction + Yêu cầu KHOÁ dòng Cabin #3
    end

    Note over A,DB: Khách A lấy được chìa khoá Cabin #3 trước
    Note over B,DB: Khách B buộc phải ĐỨNG CHỜ tại cổng Cabin #3

    A->>DB: Kiểm tra lịch -> Còn trống
    A->>DB: Tạo Booking + Ghi Audit Log
    A->>DB: COMMIT (Lưu vĩnh viễn & trả chìa khoá)
    A-->>A: Thành công (201 Created)

    Note over B,DB: Lúc này B mới nhận được chìa khoá và nhìn thấy dữ liệu MỚI NHẤT của A
    B->>DB: Kiểm tra lịch -> Phát hiện đụng lịch của A!
    B->>DB: ROLLBACK (Huỷ giao dịch, trả chìa khoá)
    B-->>B: Từ chối an toàn (409 Conflict)
```

- **Điểm tinh tế về hiệu năng (Lock Granularity):** Ta chỉ khoá **1 dòng Cabin cụ thể**, không khoá cả bảng `bookings`. Nhờ vậy, Khách C đặt Cabin #5 vẫn chạy song song bình thường với Khách A đặt Cabin #3 mà không bị nghẽn.
- **Toán học Half-open Interval `[startDate, endDate)`:**
  - Một lượt ở từ ngày 10 đến ngày 13 chiếm các đêm 10, 11, 12 (không chiếm đêm 13).
  - Vì vậy điều kiện giao nhau là: *"Ngày nhận phòng cũ < Ngày trả phòng mới VÀ Ngày trả phòng cũ > Ngày nhận phòng mới"*. Nhờ dùng dấu nhỏ hơn/lớn hơn chặt (không có dấu `=`), khách sau có thể check-in ngày 13 ngay khi khách trước check-out ngày 13.

### 3.3. Server-Side Authoritative Pricing (Server là nguồn chân lý duy nhất)
- Client **chỉ gửi lựa chọn** (chọn cabin nào, ngày nào, mấy khách, có ăn sáng hay không).
- Bên trong transaction đã khoá dữ liệu, server tự tra giá gốc của cabin, chiết khấu, giá ăn sáng hiện hành trong bảng cấu hình, tự tính số đêm và tổng tiền. Mọi con số giá tiền do client tự tính và gửi kèm đều bị phớt lờ hoàn toàn.

### 3.4. Idempotency Pattern chống Tạo trùng khi Retry
- Trước khi gọi API tạo đơn, client sinh một mã ngẫu nhiên duy nhất cho thao tác đó (gọi là `Idempotency-Key`) gắn vào HTTP Header.
- Server tính **mã băm mật mã (SHA-256)** của toàn bộ nội dung request, rồi lưu kết quả phản hồi vào bảng `idempotency_records` trong **cùng transaction** tạo booking:
  - **Nếu mạng rớt và client gửi lại đúng key + đúng nội dung:** Server thấy key đã tồn tại và khớp mã băm → trả thẳng kết quả đã lưu từ lần đầu mà không đụng vào tạo đơn mới.
  - **Nếu client cố tình tái sử dụng key cũ cho một nội dung khác:** Mã băm SHA-256 không khớp → chặn ngay bằng lỗi `409 Conflict` để tránh nhầm lẫn dữ liệu.
  - **Nếu 2 request retry giống hệt nhau ập tới cùng mili-giây:** Ràng buộc duy nhất (`UNIQUE KEY`) trên DB chặn request thứ 2, bắt lỗi trùng khoá và trả lại kết quả của request thứ nhất.

### 3.5. Finite State Machine (FSM) & Transactional Audit Log
```mermaid
stateDiagram-v2
    [*] --> unconfirmed: Tạo đơn mới
    unconfirmed --> checked_in: Check-in (Điều kiện bắt buộc: Đã thanh toán)
    unconfirmed --> cancelled: Huỷ đơn (Giải phóng lịch cabin)
    checked_in --> checked_out: Check-out (Hoàn tất lưu trú)
    checked_out --> [*]
    cancelled --> [*]
```
- **State Machine** định nghĩa chính xác một bảng đồ thị chuyển đổi hợp lệ. Mọi yêu cầu chuyển trạng thái nằm ngoài đồ thị (như quay ngược từ `checked-out` về `unconfirmed`, hoặc `checked-in` khi chưa trả tiền) bị từ chối ở tầng nghiệp vụ.
- **Transactional Audit Log:** Lịch sử thay đổi (*ai làm, từ trạng thái nào sang trạng thái nào, giá cũ/mới*) được ghi **cùng một transaction** với thao tác thay đổi booking. Hoặc cả 2 cùng thành công, hoặc cả 2 cùng rollback — không bao giờ xảy ra chuyện sửa được đơn nhưng mất dấu vết log.

---

## 4. So sánh Lựa chọn Kiến trúc & Đánh đổi (Trade-offs)

| Khía cạnh | Kiến trúc đã chọn | Phương án thay thế | Đánh đổi (Trade-off) |
| :--- | :--- | :--- | :--- |
| **Kiểm soát đồng thời** | **Pessimistic Lock (`FOR UPDATE`)** | **Optimistic Lock (Version column)** hoặc **PostgreSQL Exclusion Constraint** | Optimistic Lock không khoá hàng nhưng khi 50 người tranh 1 phòng, 49 người sẽ lỗi retry liên tục; Pessimistic Lock đảm bảo tuần tự hoá sạch sẽ ở mức DB. Đổi lại, phải giữ transaction thật ngắn để không gây nghẽn hàng đợi lock. |
| **Lưu Idempotency** | **Bảng MySQL trong cùng Transaction** | **Lưu trên Redis (`SET NX EX`)** | Redis nhanh hơn nhưng nằm ngoài ACID transaction của MySQL (nếu DB commit xong mà Redis sập thì mất idempotency). Lưu trong MySQL cùng transaction bảo đảm tính nguyên tử 100%, đổi lại cần job dọn record hết hạn (đã bổ sung ở Bài toán 07). |
| **State Machine** | **Explicit Transition Table tự cài đặt** | **Thư viện XState** | Với 4 trạng thái tuyến tính, bảng chuyển đổi tường minh dễ đọc, không thêm bundle hay độ phức tạp thư viện ngoài; nếu sau này có vòng đời hoàn tiền/nâng hạng phức tạp nhiều nhánh song song thì chuyển sang XState. |

---

## 5. Câu hỏi Phỏng vấn Cốt lõi & Hướng Trả lời

1. **Hỏi:** *"Tại sao `SELECT ... FOR UPDATE` trên bảng `cabins` lại chặn được race condition khi hai người đặt cùng lúc vào bảng `bookings`?"*
   - **Đáp:** Vì khi 2 người đặt cùng 1 cabin, dữ liệu `bookings` mới chưa tồn tại để khoá. Việc khoá một thực thể cha tồn tại sẵn là dòng `cabin` tương ứng buộc các giao dịch nhắm vào cùng cabin phải xếp hàng tuần tự: giao dịch sau chỉ đọc `bookings` sau khi giao dịch trước đã `COMMIT`, nên chắc chắn nhìn thấy đơn vừa được tạo và phát hiện trùng lịch.
2. **Hỏi:** *"Tại sao không khoá trực tiếp các dòng trong bảng `bookings`?"*
   - **Đáp:** Nếu cabin đó đang chưa có booking nào trong tháng tới, truy vấn khoá trên `bookings` sẽ trả về rỗng (không có dòng nào để khoá), dẫn đến hiện tượng **Phantom Read** và hai request vẫn chen qua nhau tạo trùng phòng.
3. **Hỏi:** *"Nếu khách bấm Retry khi mạng lag, chuyện gì xảy ra nếu chỉ dùng Lock mà không dùng Idempotency-Key?"*
   - **Đáp:** Lock chỉ chặn 2 request trùng ngày, nhưng nếu là API tạo khách mới hoặc cộng dồn dữ liệu, hoặc khi request đầu đã trả lỗi/timeout giả, không có `Idempotency-Key` hệ thống không phân biệt được đây là *thử lại của request cũ* hay *một giao dịch mới hoàn toàn*.

---

## 6. Bản đồ Áp dụng trong Dự án
- Điều phối nghiệp vụ, lock & tính giá: [`server/src/services/bookingService.js`](../server/src/services/bookingService.js)
- Đồ thị chuyển trạng thái (State Machine): [`server/src/services/bookingStateMachine.js`](../server/src/services/bookingStateMachine.js)
- Cơ chế Idempotency-Key & SHA-256: [`server/src/services/idempotencyService.js`](../server/src/services/idempotencyService.js)
- Kiểm thử 10 request đồng thời trên MySQL thật: [`server/tests/bookingIntegrity.test.js`](../server/tests/bookingIntegrity.test.js)
