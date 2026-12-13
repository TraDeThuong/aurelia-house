# Lộ trình Kiến trúc Hệ thống The Wild Oasis (Tài liệu Học tập 7 Bài toán)

Tài liệu này là **bản đồ học tập tổng thể** biến *The Wild Oasis* từ một ứng dụng quản lý phòng đơn giản thành một **Hệ thống Hotel PMS (Property Management System) 2 mặt** hoàn chỉnh.

Thay vì liệt kê code hay tên file rời rạc, trang này tóm tắt **7 bài toán theo đúng 3 câu hỏi cốt lõi để học System Design**:
1. **Vấn đề thực tế là gì?** *(Nếu không có kiến trúc này thì hệ thống hỏng ở đâu?)*
2. **Dùng kiến trúc / Design Pattern gì?** *(Tên chuẩn trong kỹ thuật phần mềm để bạn tra cứu và trả lời phỏng vấn.)*
3. **Kiến trúc đó giải quyết vấn đề như thế nào?** *(Cơ chế vận hành từng bước theo tư duy nhân quả.)*

---

## 1. Bảng Bản đồ 7 Kiến trúc Cốt lõi

| Bài toán | Vấn đề thực tế | Kiến trúc / Pattern sử dụng | Cơ chế giải quyết cốt lõi | Tài liệu học sâu |
| :---: | :--- | :--- | :--- | :--- |
| **01** | Hai khách đặt trùng 1 phòng cùng mili-giây; bấm đúp nút tạo 2 đơn; nhảy cóc trạng thái. | **Layered Architecture + Pessimistic Row Locking + Idempotency Key + Finite State Machine + Transactional Audit Log** | Khoá dòng phòng trong transaction để các yêu cầu phải **xếp hàng tuần tự**, nhận diện yêu cầu trùng bằng khoá định danh, và ép vòng đời đơn đi qua bảng chuyển trạng thái hợp lệ. | [Bài toán 01](./01-booking-integrity-and-concurrency.md) |
| **02** | Đơn giữ chỗ bỏ ngang gây giam phòng mãi mãi; dashboard đếm doanh thu làm chậm DB; màn hình lễ tân bị cũ dữ liệu. | **Cache-Aside + Event-Driven Invalidation + Delayed Job Queue (Producer–Consumer) + Redis Pub/Sub over WebSocket** | Đọc thống kê từ RAM trước và chỉ xoá cache khi có biến động; hẹn giờ tự huỷ đơn quá hạn ở tiến trình nền; phát sóng sự kiện xuyên tiến trình để mọi trình duyệt tự làm mới. | [Bài toán 02](./02-realtime-redis-cache-and-bullmq.md) |
| **03** | API nội bộ mở công khai cho khách; lễ tân xoá được dữ liệu chủ resort; token đánh cắp dùng được lâu; brute-force đăng nhập. | **RBAC (4 vai trò) + Dual-Token Rotation & Family Reuse Detection + Distributed Rate Limiting + Schema-First Boundary Validation** | Tách token ngắn hạn trên RAM và refresh token tự xoay vòng trong cookie khoá chặt; kiểm tra cả vai trò lẫn đầu vào ngay tại cổng API; giới hạn tần suất gọi bằng bộ đếm dùng chung. | [Bài toán 03](./03-rbac-and-security-hardening.md) |
| **04** | Hệ thống mới chỉ là công cụ nội bộ; thanh toán trực tuyến dễ bị gọi giả mạo hoặc cộng tiền 2 lần khi cổng thanh toán gửi lại webhook. | **Two-Sided Product + Soft-Hold Payment Intent + HMAC-SHA256 Raw-Body Verification + Idempotent Webhook Consumer** | Tạo đơn giữ chỗ đếm ngược cho khách tự đặt; xác thực chữ ký cổng thanh toán trên dữ liệu thô nguyên bản; khử trùng webhook bằng mã sự kiện và huỷ hẹn giờ thu hồi phòng tức thì. | [Bài toán 04](./04-public-guest-portal-and-payment-webhook.md) |
| **05** | Khách và lễ tân giao tiếp rời rạc qua kênh ngoài; nhân viên phải hỏi lại mã đơn; tin nhắn mất khi server khởi động lại. | **Multi-Namespace WebSocket + Room Isolation + Persistence-First Messaging + Verified Context Linking** | Tách kênh chat riêng khỏi kênh đồng bộ vận hành; chia phòng chat để không rò tin nhắn; ghi tin nhắn vào DB trước khi phát sóng thời gian thực và gắn sẵn hồ sơ đơn vào khung chat. | [Bài toán 05](./05-realtime-guest-staff-chat.md) |
| **06** | Lễ tân trực đêm quá tải câu hỏi lặp lại; tra số liệu phải lọc nhiều bảng; khó chạy đồng nhất trên máy khác nhau. | **Read-Only Tool Calling + Dynamic RAG + Human-in-the-Loop Delayed Auto-Responder + Multi-Container Micro-Process** | Cấp cho AI các công cụ chỉ-đọc để truy vấn số liệu thật thay vì bịa; tự động trả lời nếu lễ tân không phản hồi kịp; đóng gói API, Worker, DB, Cache thành các container độc lập. | [Bài toán 06](./06-ai-copilot-and-production-packaging.md) |
| **07** | Lỗ hổng Stored XSS qua file ảnh; lệch thu tiền cọc 30% lúc check-in; healthcheck giả; rác token tích tụ; gói tải đầu quá nặng. | **Defense-in-Depth + Payment Reconciliation State + Deep Observability + Automated DB Hygiene + Route-Based Code Splitting** | Chặn file thực thi và tách tên file khỏi đầu vào; tính số tiền còn lại theo hiệu số đã trả; gắn mã truy vết cho mỗi request và kiểm tra DB thật; dọn rác theo lịch và tách mã giao diện theo trang. | [Bài toán 07](./07-audit-remediation-and-resilience.md) |

---

## 2. Sơ đồ Tiến hoá Kiến trúc Tổng thể (Sau cả 7 Bài toán)

Để dễ hình dung cách 7 bài toán ghép lại thành một hệ thống hoàn chỉnh, hãy nhìn theo **4 tầng chạy từ ngoài vào trong**:

```mermaid
flowchart TB
    subgraph L1["Tầng 1: Hai Mặt Giao Diện (Route-Based Code Splitting)"]
        GuestUI["Guest Portal + Chat Widget\n(Tìm phòng, Thanh toán QR, Tra cứu, Hỏi đáp)"]
        AdminUI["Admin PMS + Live Inbox + AI Copilot\n(Vận hành theo RBAC, Chăm sóc khách, Hỏi số liệu)"]
    end

    subgraph L2["Tầng 2: Cổng Bảo Vệ & Giao Tiếp Thời Gian Thực"]
        HTTP["HTTP Gateway\n(Helmet, CORS, X-Request-Id, Rate Limit, Zod, RBAC)"]
        WS["WebSocket Gateway\n(/ops cho đồng bộ lịch, /chat tách Room từng khách)"]
    end

    subgraph L3["Tầng 3: Xử Lý Nghiệp Vụ & Tác Vụ Nền"]
        Core["Business Services\n(Booking FSM, HMAC Webhook, Persistence-First Chat, AI Tool Calling)"]
        Worker["Background Worker (BullMQ)\n(Hết hạn giữ chỗ 15p, AI Fallback 15s, Dọn rác DB 1h/lần)"]
    end

    subgraph L4["Tầng 4: Lưu Trữ, Bộ Nhớ Đệm & Tích Hợp Ngoài"]
        MySQL[("MySQL (ACID + Row Lock)\nĐơn đặt phòng, Audit Log, Chat, Token")]
        Redis[("Redis\nCache-Aside, Pub/Sub, Hàng đợi Job, Rate Limit")]
        Ext["Cổng Thanh Toán (HMAC) & LLM API (Tool Calling + RAG)"]
    end

    GuestUI -->|REST| HTTP
    GuestUI <-->|Namespace /chat| WS
    AdminUI -->|REST + HttpOnly Cookie| HTTP
    AdminUI <-->|Namespace /ops & /chat| WS

    HTTP --> Core
    Ext -->|Webhook chữ ký HMAC| HTTP
    Core --> MySQL
    Core --> Redis
    Core --> Worker
    Core <--> Ext
    Worker --> MySQL
    Worker --> Redis
    Redis -->|Pub/Sub phát sóng| WS
```

---

## 3. Hiểu Sâu Từng Bài Toán: "Kiến Trúc Gì & Giải Quyết Ra Sao?"

### Bài toán 01 — Toàn vẹn Dữ liệu Đặt phòng & Tranh chấp Đồng thời
- **Kiến trúc sử dụng:** **Layered Architecture** + **Pessimistic Concurrency Control (`FOR UPDATE`)** + **Half-Open Interval (`[start, end)`)** + **Idempotency Key** + **Finite State Machine** + **Transactional Audit Log**.
- **Giải quyết vấn đề thế nào:**
  - Nếu chỉ dùng câu kiểm tra *"phòng có trống không rồi mới tạo đơn"*, hai người bấm cùng lúc đều thấy trống và cùng tạo thành công → **bán trùng phòng (double booking)**.
  - Giải pháp biến dòng cabin thành **"chốt kiểm soát tuần tự"**: mọi transaction đặt phòng phải khoá dòng cabin mục tiêu trước khi kiểm tra trùng lịch `[ngày nhận, ngày trả)`, nhờ đó các yêu cầu trùng phòng phải đứng xếp hàng chờ nhau.
  - Kết hợp thêm **Idempotency Key** (ngăn bấm đúp tạo 2 đơn) và **máy trạng thái** (bắt buộc mọi cập nhật phải ghi vết lịch sử cùng transaction) để tiền và trạng thái không bao giờ lệch nhau.
- **Đọc bài học đầy đủ:** [`01-booking-integrity-and-concurrency.md`](./01-booking-integrity-and-concurrency.md)

### Bài toán 02 — Bộ nhớ đệm, Hàng đợi Trì hoãn & Đồng bộ Thời gian thực
- **Kiến trúc sử dụng:** **Cache-Aside + Event-Driven Invalidation** + **Producer–Consumer Delayed Job Queue (BullMQ)** + **Redis Pub/Sub over WebSocket (`Socket.IO`)**.
- **Giải quyết vấn đề thế nào:**
  - Nếu khách vào giữ chỗ rồi thoát trình duyệt, phòng bị treo vô thời hạn nếu không có người canh huỷ. Kiến trúc **Delayed Job Queue** giao cho một tiến trình Worker chạy ngầm tự kiểm tra sau 15 phút: nếu chưa trả tiền thì huỷ đơn, nhả phòng.
  - Với Dashboard thống kê nặng, **Cache-Aside** trả kết quả từ RAM Redis và chủ động xoá cache ngay khi có sự kiện đổi dữ liệu, tránh dùng số liệu cũ.
  - Mọi biến động phòng sau khi xong đều đi qua **Redis Pub/Sub → Socket.IO** để báo cho mọi máy lễ tân đang mở tự làm mới giao diện mà không cần bấm F5 hay hỏi server liên tục.
- **Đọc bài học đầy đủ:** [`02-realtime-redis-cache-and-bullmq.md`](./02-realtime-redis-cache-and-bullmq.md)

### Bài toán 03 — Phân quyền Đa vai trò & Gia cố Bảo mật
- **Kiến trúc sử dụng:** **Role-Based Access Control (RBAC)** + **Dual-Token Architecture (Access Token + HttpOnly Refresh Token Rotation with Reuse Detection)** + **Distributed Rate Limiting** + **Schema-First Boundary Validation**.
- **Giải quyết vấn đề thế nào:**
  - Không thể vừa mở cổng cho khách đặt phòng vừa để lộ danh sách khách hàng hay doanh thu. RBAC phân tách 4 vai trò (`ADMIN`, `MANAGER`, `RECEPTIONIST`, `HOUSEKEEPING`) và ẩn thông tin nhạy cảm khi chưa đăng nhập.
  - Để giải quyết mâu thuẫn giữa *"giữ phiên đăng nhập tiện lợi"* và *"chống đánh cắp token"*, hệ thống dùng cặp Access Token sống ngắn và Refresh Token tự xoay vòng sau mỗi lần dùng; nếu một token cũ đã dùng bị gửi lại (dấu hiệu bị trộm), toàn bộ "gia đình phiên" bị thu hồi ngay.
  - Cổng API đặt sẵn lớp **Schema Validation** và **Rate Limiter dùng chung trên Redis** để chặn dữ liệu rác và tấn công dò mật khẩu trước khi chạm vào nghiệp vụ.
- **Đọc bài học đầy đủ:** [`03-rbac-and-security-hardening.md`](./03-rbac-and-security-hardening.md)

### Bài toán 04 — Cổng Đặt phòng Công khai & Thanh toán Webhook Bất đồng bộ
- **Kiến trúc sử dụng:** **Two-Sided Product Architecture** + **Soft-Hold Payment Intent Pattern** + **HMAC-SHA256 Raw-Body Signature Verification** + **Idempotent Webhook Consumer + Pessimistic Row Lock**.
- **Giải quyết vấn đề thế nào:**
  - Thanh toán trực tuyến không tin vào màn hình trình duyệt của khách (dễ bị sửa thông số) mà tin vào **Webhook Server-to-Server** do cổng thanh toán gọi về.
  - Để chống kẻ xấu giả mạo webhook, backend giữ lại **dữ liệu thô (raw body)** trước khi parse JSON, băm bằng khoá bí mật và so sánh bằng hàm **thời gian hằng số (`timingSafeEqual`)** chống tấn công dò từng byte.
  - Vì cổng thanh toán có thể gửi lại một webhook nhiều lần khi mạng chập chờn, tầng nhận webhook kiểm tra mã sự kiện đã xử lý chưa trong lock transaction rồi mới đánh dấu đã trả tiền và huỷ bộ đếm hết hạn giữ chỗ trên BullMQ.
- **Đọc bài học đầy đủ:** [`04-public-guest-portal-and-payment-webhook.md`](./04-public-guest-portal-and-payment-webhook.md)

### Bài toán 05 — Hệ thống Chat Thời gian thực Hai chiều Theo Ngữ cảnh
- **Kiến trúc sử dụng:** **Multi-Namespace Socket.IO (`/ops` vs `/chat`)** + **Room-Based Isolation (`conversation:<id>` vs `staff:inbox`)** + **Persistence-First Messaging + REST Fallback** + **Verified Context Linking**.
- **Giải quyết vấn đề thế nào:**
  - Tách riêng kênh `/chat` khỏi kênh `/ops` để kết nối của khách công khai không bao giờ nghe lén được sự kiện vận hành nội bộ.
  - Chia phòng riêng cho từng hội thoại giúp tin nhắn của khách A không bao giờ lọt sang khách B; đồng thời áp dụng nguyên tắc **lưu DB xong mới phát WebSocket** (và có REST fallback) để khách rớt mạng hay tải lại trang không mất lịch sử trò chuyện.
  - Khi khách bắt đầu chat từ trang đơn đặt phòng đã xác thực, hệ thống gắn sẵn mã booking vào hội thoại để nhân viên mở hộp thư là thấy ngay trạng thái phòng và thanh toán của khách.
- **Đọc bài học đầy đủ:** [`05-realtime-guest-staff-chat.md`](./05-realtime-guest-staff-chat.md)

### Bài toán 06 — AI Copilot Dữ liệu Thật & Đóng gói Production
- **Kiến trúc sử dụng:** **Read-Only Function Calling (Tool Use)** + **Dynamic RAG** + **Human-in-the-Loop + Delayed Auto-Responder** + **Multi-Container Micro-Process Architecture (Docker Compose)** + **Automated Quality Gate**.
- **Giải quyết vấn đề thế nào:**
  - Thay vì cho AI trả lời đoán mò từ văn bản tĩnh, kiến trúc **Tool Calling chỉ-đọc** bắt buộc AI gọi đúng công cụ truy vấn MySQL/Setting để lấy phòng trống, doanh thu hay quy định mới nhất rồi mới tổng hợp câu trả lời, kèm theo thẻ bằng chứng các tool đã chạy.
  - Trong khung chat, **Human-in-the-Loop** giúp lễ tân kiểm soát câu trả lời qua tính năng *Gợi ý nháp*, còn khi quá tải không ai trực sau N giây thì BullMQ kích hoạt **Auto-Responder** trả lời thay bằng ngữ cảnh thật của resort.
  - Toàn bộ hệ thống được tách thành các container độc lập (`client`, `api`, `worker`, `mysql`, `redis`), mô tả chuẩn hoá bằng **OpenAPI 3.0.3**, và kiểm soát chất lượng qua **CI + Playwright E2E + k6**.
- **Đọc bài học đầy đủ:** [`06-ai-copilot-and-production-packaging.md`](./06-ai-copilot-and-production-packaging.md)

### Bài toán 07 — Kiểm toán Hệ thống, Sửa Hổng Nghiệp vụ & Tăng Sức bền
- **Kiến trúc sử dụng:** **Defense-in-Depth Input Sanitization** + **Payment Reconciliation State Integrity** + **Observability (`X-Request-Id` + Deep Healthcheck)** + **Automated DB Hygiene** + **Route-Based Code Splitting**.
- **Giải quyết vấn đề thế nào:**
  - Một hệ thống chạy được ở mức demo vẫn có thể gãy ở các "khe hở giao thoa": cho upload file `.svg` chứa script sẽ gây **Stored XSS**; quy trình check-in chỉ hiểu 0% hoặc 100% sẽ thu sai tiền khi khách đã **cọc 30%**; healthcheck chỉ trả `OK` giả tạo sẽ khiến Docker báo khoẻ dù DB đã sập.
  - Bài toán 07 vá toàn bộ các lỗ hổng này bằng tư duy **chiều sâu vận hành**: đổi sang quyết toán theo phần tiền còn thiếu thực tế, chặn định dạng thực thi khi upload, gắn mã truy vết `X-Request-Id` xuyên suốt log, thêm worker định kỳ xoá token/idempotency hết hạn để DB không phình, và chia nhỏ gói giao diện theo trang để tải nhanh.
- **Đọc bài học đầy đủ:** [`07-audit-remediation-and-resilience.md`](./07-audit-remediation-and-resilience.md)

---

## 4. Cách Tự Học Hiệu Quả Với Bộ Tài Liệu Này

Nếu bạn đang dùng dự án này để học System Design hoặc chuẩn bị phỏng vấn Backend / Full-stack, hãy học theo thứ tự **4 chặng sau**:

1. **Chặng 1 — Hiểu "Tại sao CRUD đơn giản bị gãy":** Đọc [Bài toán 01](./01-booking-integrity-and-concurrency.md) và [Bài toán 02](./02-realtime-redis-cache-and-bullmq.md) để nắm chắc *Transaction Isolation, Row Lock, Idempotency, Cache-Aside, Delayed Queue và Pub/Sub*. Đây là xương sống của mọi câu hỏi System Design cho hệ thống đặt chỗ.
2. **Chặng 2 — Hiểu "Làm sao mở ra Internet mà không bị hack & mất tiền":** Đọc [Bài toán 03](./03-rbac-and-security-hardening.md) và [Bài toán 04](./04-public-guest-portal-and-payment-webhook.md) để nắm *Refresh Token Rotation, RBAC, Rate Limit, Raw-Body HMAC Verification và Idempotent Webhook*.
3. **Chặng 3 — Hiểu "Real-time 2 chiều & AI gắn vào nghiệp vụ thật":** Đọc [Bài toán 05](./05-realtime-guest-staff-chat.md) và [Bài toán 06](./06-ai-copilot-and-production-packaging.md) để thấy cách dùng *Socket.IO Room Isolation, Persistence-First Chat, Read-Only AI Tool Calling và Docker Multi-Container*.
4. **Chặng 4 — Tư duy Senior khi kiểm toán & vận hành:** Đọc [Bài toán 07](./07-audit-remediation-and-resilience.md) để hiểu những lỗi tinh vi mà dev mới hay bỏ sót (XSS qua SVG, lệch quyết toán cọc từng phần, lệch múi giờ ngày lịch, phình bảng DB và bundle bloat) cùng cách vá bài bản.
