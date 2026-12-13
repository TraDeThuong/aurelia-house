# Bài toán 02: Bộ nhớ đệm Redis, Hàng đợi Trì hoãn & Đồng bộ Real-time

## 1. Bối cảnh thực tế: Những điểm nghẽn sau khi hệ thống chạy đúng

Khi dữ liệu đặt phòng đã an toàn ở Bài toán 01, hệ thống vận hành thực tế gặp **3 vấn đề về hiệu năng và vòng đời thời gian**:

1. **Phòng bị "giam chết" (Zombie Holds):**
   - Khách giữ chỗ (`unconfirmed`, chưa thanh toán) rồi bỏ đi không thanh toán. Phòng đó bị khoá lịch vĩnh viễn không ai khác đặt được nếu không có người đi huỷ tay.
2. **Màn hình các nhân viên bị "lệch pha" (Stale UI across Sessions):**
   - Lễ tân A vừa check-in xong Cabin 003, nhưng màn hình Dashboard của Lễ tân B ngồi máy bên cạnh vẫn hiện Cabin 003 đang trống trong suốt 1 phút chờ cache hết hạn hoặc phải tự bấm F5.
3. **Quá tải truy vấn tổng hợp (Heavy Read Amplification):**
   - Mỗi lần nhân viên mở Dashboard hay chuyển tab, server phải chạy hàng loạt câu lệnh gom nhóm/tính tổng (`COUNT`, `SUM`, `GROUP BY`) quét qua toàn bộ bảng `bookings` và `cabins` trong MySQL dù dữ liệu giữa các giây gần như không đổi.

---

## 2. Tên Các Kiến trúc & Mô hình Thiết kế Áp dụng

1. **Cache-Aside Pattern + Event-Driven Cache Invalidation:** Đọc từ RAM (Redis) trước, chỉ xuống đĩa (MySQL) khi miss, và chủ động xoá cache ngay thời điểm có thao tác ghi thay đổi dữ liệu.
2. **Producer–Consumer Delayed Job Queue (Hàng đợi công việc có độ trễ):** Tách tác vụ hẹn giờ huỷ đơn ra khỏi bộ nhớ tiến trình Node.js sang hàng đợi bền vững trên Redis (BullMQ).
3. **Publish / Subscribe (Pub/Sub) Event Bus + WebSocket Push:** Tách nơi phát sự kiện (API hoặc Worker chạy ở máy/container khác) khỏi nơi đẩy thông báo xuống trình duyệt (Socket.IO Server).

---

## 3. Cơ chế Kiến trúc Giải quyết Từng Vấn đề như thế nào?

```mermaid
flowchart LR
    UI["Màn hình React của nhiều Lễ tân"]
    API["Express API + Socket.IO"]
    Cache[("Redis Cache (RAM)")]
    Queue["Redis Delayed Queue (BullMQ)"]
    Worker["Background Worker"]
    PubSub["Redis Pub/Sub Channel"]
    DB[("MySQL (Đĩa cứng)")]

    UI -- "1. Đọc Dashboard / Cabins" --> API
    API -- "2. Tìm trong RAM trước" --> Cache
    Cache -- "Nếu MISS -> Query & nạp vào RAM" --> DB

    UI -- "3. Đặt giữ chỗ (chưa trả tiền)" --> API
    API -- "4. Ghi Booking" --> DB
    API -- "5. Xoá Cache cũ" --> Cache
    API -- "6. Đặt hẹn giờ 15 phút" --> Queue
    API -- "7. Phát sự kiện booking:created" --> PubSub

    Queue -- "8. Đủ 15 phút -> Đánh thức" --> Worker
    Worker -- "9. Khoá & kiểm tra lại: vẫn chưa trả tiền -> Huỷ" --> DB
    Worker -- "10. Xoá Cache & Phát booking:expired" --> PubSub
    PubSub -- "11. Đẩy realtime tới mọi màn hình" --> API
    API -- "12. Tự làm mới dữ liệu" --> UI
```

### 3.1. Cache-Aside + Event Invalidation giải quyết tải đọc & tính tươi mới ra sao?

- **Cache-Aside (Đọc lười):** Khi có yêu cầu lấy số liệu Dashboard hay danh sách cabin, server kiểm tra khoá tương ứng trong Redis trước:
  - **Cache HIT:** Trả dữ liệu ngay từ RAM trong vài mili-giây, không chạm vào MySQL.
  - **Cache MISS:** Truy vấn MySQL, tính toán kết quả, ghi vào Redis kèm thời gian sống ngắn (**TTL 60 giây**), rồi trả cho client.
- **Event-Driven Invalidation (Xoá cache theo sự kiện):** Nhược điểm kinh điển của cache là *dữ liệu bị cũ* (stale data). Để khắc phục, mọi con đường ghi dữ liệu (tạo/sửa/xoá booking, sửa cabin, worker tự huỷ đơn, seed lại dữ liệu) đều **lập tức xoá các key cache liên quan**. Nhờ vậy dữ liệu luôn mới ngay sau khi ghi, còn 60s TTL chỉ đóng vai trò lưới an toàn dự phòng.
- **Graceful Degradation (Chịu lỗi êm ái):** Nếu Redis tạm thời ngắt kết nối, tầng cache tự động chuyển sang trạng thái `BYPASS` và đọc thẳng từ MySQL — ứng dụng chỉ chậm hơn một chút chứ **không bị sập toàn hệ thống**.

### 3.2. Delayed Job Queue (BullMQ) giải quyết "Zombie Holds" như thế nào?

- **Tại sao KHÔNG dùng `setTimeout` trong Node.js?** `setTimeout` nằm trên RAM của tiến trình Node.js. Nếu server restart, deploy code mới hoặc crash sau 5 phút, toàn bộ đồng hồ đếm ngược 15 phút bị mất sạch → phòng bị giam vĩnh viễn.
- **Tại sao KHÔNG dùng Cron Job quét DB mỗi phút?** Quét bảng lớn liên tục mỗi phút gây tốn CPU/I/O không cần thiết và thời điểm huỷ bị trễ theo chu kỳ quét.
- **Cách BullMQ giải quyết:**
  - Khi một booking `unconfirmed` & chưa thanh toán được tạo, **Producer** đẩy một job định danh duy nhất `expire-booking-<id>` kèm độ trễ `15 phút` xuống Redis. Dù API server có restart, lịch hẹn vẫn nằm bền vững trên Redis.
  - **Smart Cancellation:** Nếu khách thanh toán hoặc check-in trước phút thứ 15, hệ thống dùng đúng `jobId` để gỡ bỏ lịch hẹn khỏi Redis ngay lập tức.
  - **Idempotent Execution (Worker thực thi an toàn):** Khi đến phút thứ 15, **Worker** thức dậy, mở transaction và **khoá dòng cabin (`FOR UPDATE`)** (như Bài toán 01) để kiểm tra lại sự thật trong MySQL: nếu đúng là vẫn `unconfirmed && !isPaid` thì mới chuyển sang `cancelled` và ghi Audit Log (`BOOKING_AUTO_EXPIRED`). Nhờ bước kiểm tra kép dưới khoá DB, không bao giờ xảy ra cảnh worker huỷ nhầm một đơn vừa kịp thanh toán ở giây cuối cùng.

### 3.3. Redis Pub/Sub + Socket.IO giải quyết đồng bộ xuyên tiến trình như thế nào?

- **Vấn đề đa tiến trình (Multi-Process Isolation):** Trong môi trường thực tế (Bài toán 06), BullMQ Worker chạy ở một container riêng (`worker`), tách biệt với container chạy API + Socket.IO (`api`). Nếu Worker chỉ dùng `EventEmitter` trong RAM của nó, `api` sẽ không bao giờ biết Worker vừa huỷ một booking.
- **Kiến trúc Pub/Sub Bus:**
  - Worker (hoặc API) chỉ việc **Publish** thông điệp (*"booking #42 vừa hết hạn"*) lên một kênh chung trên Redis (`Redis Pub/Sub`).
  - Mọi instance API đang giữ kết nối WebSocket với trình duyệt đều **Subscribe** kênh đó, nhận thông điệp và **push qua Socket.IO** vào room nội bộ (`staff:ops`).
  - Trình duyệt React nhận tín hiệu từ WebSocket và ra lệnh cho React Query làm mới (invalidate) các bảng dữ liệu đang mở — màn hình mọi nhân viên đồng bộ tức thì mà không cần F5.

---

## 4. So sánh Lựa chọn Kiến trúc & Đánh đổi (Trade-offs)

| Thành phần | Kiến trúc đã chọn | Phương án thay thế | Đánh đổi (Trade-off) |
| :--- | :--- | :--- | :--- |
| **Giao thức Real-time** | **Socket.IO (WebSocket 2 chiều)** | **SSE (Server-Sent Events)** hoặc **HTTP Polling** | SSE nhẹ hơn cho thông báo 1 chiều, nhưng WebSocket 2 chiều cho phép dùng chung một hạ tầng cho cả đồng bộ Dashboard lẫn **Chat Box 2 chiều** ở Bài toán 05; có cơ chế tự fallback sang polling khi gặp proxy chặn WebSocket. |
| **Event Bus liên tiến trình** | **Redis Pub/Sub** | **Kafka / RabbitMQ** | Redis Pub/Sub cực nhẹ và có độ trễ thấp cho thông báo trạng thái UI. Đánh đổi là tính chất *fire-and-forget* (không lưu lịch sử tin nhắn rớt mạng) — phù hợp với UI sync vì client tự fetch lại API khi kết nối lại; với dữ liệu cần bền vững như Chat thì luôn lưu MySQL trước (Bài toán 05). |
| **Background Job** | **BullMQ trên Redis** | **`node-cron`** hoặc **`setTimeout`** | Đòi hỏi vận hành thêm Redis, nhưng đổi lại có persistence, retry tự động, concurrency control, và khả năng tách process `worker` độc lập để scale. |

---

## 5. Câu hỏi Phỏng vấn Cốt lõi & Hướng Trả lời

1. **Hỏi:** *"Làm thế nào để tránh Race Condition giữa Worker tự huỷ phòng hết hạn và khách hàng bấm thanh toán ở giây 14:59.9?"*
   - **Đáp:** Worker không bao giờ tin trạng thái trong payload của job. Khi job chạy, Worker mở transaction DB, khoá dòng cabin (`FOR UPDATE`) và đọc lại trạng thái thực tế trong MySQL. Nếu khách đã kịp thanh toán (`isPaid = true`), Worker bỏ qua an toàn; ngược lại nếu Worker chạy trước và chuyển sang `cancelled`, webhook thanh toán đến sau sẽ bị từ chối (`409 BOOKING_ALREADY_CANCELLED`) dưới cùng cơ chế khoá dòng.
2. **Hỏi:** *"Tại sao vừa dùng Redis Cache vừa cần Event Invalidation?"*
   - **Đáp:** Nếu chỉ dựa vào TTL 60s, nhân viên vừa tạo đơn xong mà quay ra Dashboard sẽ không thấy đơn mới (gây hoang mang thao tác lặp). Event Invalidation xoá cache ngay thời điểm ghi thành công để bảo đảm **Read-Your-Own-Writes consistency**.

---

## 6. Bản đồ Áp dụng trong Dự án
- Kết nối Redis & cơ chế fallback: [`server/src/lib/redis.js`](../server/src/lib/redis.js)
- Dịch vụ Cache-Aside & Invalidation: [`server/src/services/cacheService.js`](../server/src/services/cacheService.js)
- Hàng đợi & Worker tự huỷ đơn: [`server/src/queues/bookingExpiryQueue.js`](../server/src/queues/bookingExpiryQueue.js)
- Event Bus Pub/Sub xuyên tiến trình: [`server/src/realtime/realtimeBus.js`](../server/src/realtime/realtimeBus.js)
- Socket.IO Server & Hook đồng bộ phía React: [`server/src/realtime/socketServer.js`](../server/src/realtime/socketServer.js), [`src/hooks/useRealtimeBookings.js`](../src/hooks/useRealtimeBookings.js)
