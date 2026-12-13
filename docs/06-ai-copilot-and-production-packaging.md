# Bài toán 06: Trợ lý AI Thực dụng (Tool Calling + RAG) & Đóng gói Chuẩn Production

## 1. Bối cảnh thực tế: Tại sao Chatbot AI thông thường lại vô dụng trong PMS?

Nhiều dự án gắn một mô hình LLM thẳng vào chat box kiểu *"Hãy hỏi bất cứ điều gì"* và gặp **3 vấn đề chí mạng**:

1. **AI Bịa số liệu (Hallucination):**
   - Khi khách hỏi *"Cuối tuần này còn phòng cho 4 người không, giá bao nhiêu?"*, một LLM thuần không có kết nối tới cơ sở dữ liệu thật sẽ tự bịa ra tên phòng, giá tiền hoặc báo "còn phòng" dù thực tế đã kín lịch → gây thảm hoạ vận hành.
2. **Quá tải Lễ tân khi khách nhắn ngoài giờ:**
   - Khách nhắn tin lúc nửa đêm hoặc giờ cao điểm lễ tân đang bận check-in. Nếu không có cơ chế tự động đỡ lời tạm thời dựa trên dữ liệu thật, khách sẽ bỏ sang đối thủ đặt phòng.
3. **Dự án khó triển khai & khó kiểm chứng khi mang đi phỏng vấn:**
   - Thiếu tài liệu API chuẩn (OpenAPI), mỗi máy dev phải tự cài MySQL/Redis thủ công rất dễ lỗi phiên bản, thiếu CI tự động kiểm tra mỗi lần sửa code, và chưa chứng minh được hệ thống chịu tải đồng thời thật sự.

---

## 2. Tên Các Kiến trúc & Mô hình Thiết kế Áp dụng

### Phần A — Kiến trúc AI Thực dụng
1. **Function Calling / Tool Use Pattern (AI Gọi Công cụ Chỉ-Đọc):** AI không trả lời trực tiếp từ trí nhớ mô hình mà phải gọi các hàm truy vấn **chỉ đọc (Read-Only Tools)** vào MySQL thật rồi mới tổng hợp câu trả lời dựa trên kết quả DB trả về.
2. **RAG (Retrieval-Augmented Generation) trên Tri thức Động:** Kết hợp văn bản quy định vận hành resort với **dữ liệu cấu hình sống từ bảng `settings`**, truy xuất đúng đoạn chính sách liên quan theo ngữ cảnh câu hỏi trước khi sinh câu trả lời.
3. **Human-in-the-Loop + Delayed Auto-Responder (BullMQ):** Dùng hàng đợi trễ `ai-chat-fallback` để ưu tiên con người (lễ tân) trả lời trước; AI chỉ tự động hỗ trợ nếu lễ tân không phản hồi sau `N` giây, hoặc đóng vai trò **Draft Assistant** gợi ý câu trả lời cho lễ tân duyệt.
4. **Structured Action Cards + Tool Audit Trace:** Mọi câu trả lời của Copilot đều trả kèm danh sách tool đã thực thi và các **Thẻ hành động** liên kết thẳng tới từng Booking/Cabin thật.

### Phần B — Kiến trúc Đóng gói & Vận hành Production
1. **Contract-First API Documentation (OpenAPI 3.0.3 + Swagger UI):** Chuẩn hoá đặc tả toàn bộ API công khai và nội bộ.
2. **Multi-Container Micro-Process Architecture (Docker Compose 5 Services):** Tách `client` (Nginx Reverse Proxy + SPA), `api` (HTTP + Socket.IO), `worker` (BullMQ Consumers độc lập), `mysql`, và `redis`.
3. **Automated Quality Gate (GitHub Actions CI + Playwright E2E + Grafana k6 Load Test).**

---

## 3. Cơ chế Kiến trúc Giải quyết Từng Vấn đề như thế nào?

### 3.1. AI Function Calling + RAG chống Bịa Số liệu như thế nào?

```mermaid
flowchart TB
    Q["Câu hỏi tiếng Việt / Anh\n(Từ Khách hàng hoặc Quản lý)"]
    Planner["AI Concierge / Copilot Engine\n(OpenAI Tool Calling hoặc Local Grounded Planner)"]
    T1["Tool 1: Tìm Cabin trống trong MySQL\n(Kiểm tra lịch trùng thực tế)"]
    T2["Tool 2: Tổng hợp Doanh thu & Đơn chưa trả tiền"]
    T3["Tool 3: Tình hình Check-in/out & Ghi chú hôm nay"]
    T4["Tool 4: Resort RAG\n(Nội quy + Bảng Settings sống)"]
    Out["Câu trả lời bám sát 100% dữ liệu thật\n+ Tool Trace + Action Cards"]

    Q --> Planner
    Planner --> T1
    Planner --> T2
    Planner --> T3
    Planner --> T4
    T1 --> Out
    T2 --> Out
    T3 --> Out
    T4 --> Out
```

- **Nguyên tắc "Read-Only Grounding" (Chỉ đọc, không tự ý sửa dữ liệu):** Các tool AI được cấp chỉ có quyền đọc (`SELECT`) — AI tuyệt đối không có quyền tự xoá phòng, tự sửa giá hay tự xác nhận thanh toán. Điều này loại bỏ rủi ro Prompt Injection phá hoại dữ liệu.
- **Hybrid Resilience (Chạy được cả Online lẫn Offline):** Khi có `OPENAI_API_KEY`, hệ thống dùng vòng lặp Function Calling của OpenAI; khi chưa cấu hình API key ngoài (hoặc API ngoài lỗi/hết hạn mức), hệ thống chuyển mượt sang **Local Grounded Tool Engine** tự phân tích ý định tiếng Việt có/không dấu (*"cuối tuần này"*, *"4 người"*, *"7 ngày qua"*, *"chưa thanh toán"*) và gọi đúng các tool MySQL + RAG tương ứng.

### 3.2. Luồng AI Auto-Responder & Draft Reply trong Chat Box
1. Khách gửi tin nhắn → hệ thống đặt một **BullMQ Delayed Job (`ai-chat-fallback`)** hẹn chạy sau 15 giây (tuỳ chỉnh qua env).
2. **Nếu Lễ tân kịp trả lời trước 15 giây:** Job hẹn giờ tự động bị huỷ ngay lập tức → AI không chen ngang vào cuộc trò chuyện.
3. **Nếu quá 15 giây chưa có nhân viên nào phản hồi:** Worker thức dậy, kiểm tra lại DB một lần nữa trong transaction để chắc chắn chưa có tin `STAFF`/`AI` mới hơn, sau đó gọi AI Tool + RAG tạo câu trả lời chuẩn xác (gắn nhãn `Aria (AI Concierge)`) và phát real-time về cho khách qua Socket.IO `/chat`.
4. **AI Draft Reply ("Gợi ý trả lời"):** Khi lễ tân bấm nút gợi ý trong Inbox, AI đọc lịch sử chat + ngữ cảnh Booking đã liên kết + kiểm tra RAG/phòng trống rồi điền sẵn câu nháp vào ô chat để nhân viên kiểm tra lại trước khi bấm gửi (**Human-in-the-Loop**).

### 3.3. Kiến trúc Docker Compose 5 Services & Tách Process Worker

```text
[Trình duyệt]
      │ (Port 8080)
      ▼
[client: Nginx Alpine] ── phục vụ file tĩnh React SPA
      │ (/api/*, /uploads/*, /socket.io/*)
      ▼
[api: Node Express + Socket.IO] ◄──────► [redis:7] (Cache + Queue + Pub/Sub)
      │                                       ▲
      ▼                                       │
[mysql:8.0] ◄─────────────────────── [worker: Node BullMQ Worker]
                                     (Chạy ngầm expiry + AI fallback độc lập)
```

- **Tại sao tách riêng container `api` và `worker`?**
  - Nếu chạy chung một process, một tác vụ nặng ở Worker có thể làm nghẽn Event Loop của API đang phục vụ khách đặt phòng; và khi cần scale thêm 3 container `api` chịu tải web, ta chỉ cần 1–2 container `worker` chạy ngầm để tránh nhân bản trùng lịch xử lý.
  - Nhờ thiết kế **Redis Pub/Sub** từ Bài toán 02 và 05, container `worker` sau khi tự huỷ đơn quá hạn hoặc gửi tin nhắn AI fallback vẫn phát tín hiệu qua Redis để container `api` đẩy WebSocket về trình duyệt mượt mà.

---

## 4. So sánh Lựa chọn Kiến trúc & Đánh đổi (Trade-offs)

| Thành phần | Kiến trúc đã chọn | Phương án thay thế | Đánh đổi (Trade-off) |
| :--- | :--- | :--- | :--- |
| **Cách kết nối AI với DB** | **Read-Only Function Calling + RAG** | **Text-to-SQL tự do (AI tự viết câu SQL)** | Text-to-SQL rất nguy hiểm (dễ sinh SQL sai, lộ bảng nhạy cảm như `users`/`refresh_tokens`, hoặc câu query chậm làm treo DB). Read-only Tool Calling chỉ cho phép AI gọi đúng các hàm nghiệp vụ đã được kiểm soát chặt và kiểm thử tự động. |
| **Tài liệu hợp đồng API** | **OpenAPI 3.0.3 + Swagger UI (`/api/docs`)** | **Chuyển toàn bộ codebase sang TypeScript + tRPC** | Giữ Express JS + Zod + OpenAPI giúp toàn bộ hệ sinh thái chạy ngay không phải viết lại 100% file sang TS, đồng thời vẫn có giao diện Swagger UI trực quan cho Frontend/QA/External Webhook thử nghiệm. |
| **Kiểm thử toàn trình** | **Vitest (Integration) + Playwright (E2E) + Grafana k6 (Load)** | **Chỉ viết Unit Test với Mock** | Tốn thời gian setup Docker/DB/Chromium hơn mock, nhưng chứng minh được 0% double-booking và giao diện thật chạy trơn tru từ Guest sang Admin. |

---

## 5. Câu hỏi Phỏng vấn Cốt lõi & Hướng Trả lời

1. **Hỏi:** *"Tại sao không cho AI tự viết câu lệnh SQL (Text-to-SQL) để trả lời mọi câu hỏi của Quản lý?"*
   - **Đáp:** Thứ nhất là bảo mật: AI có thể vô tình truy vấn bảng `users`, `refresh_tokens` hoặc chạy câu query `JOIN` toàn bảng gây sập DB. Thứ hai là độ chính xác nghiệp vụ: công thức tính phòng trống `[start, end)` hay tính doanh thu loại trừ đơn `cancelled` rất dễ bị LLM viết sai điều kiện. Dùng **Tool Calling** ép AI đi qua chính các hàm Service chuẩn đã kiểm thử của hệ thống.
2. **Hỏi:** *"Trong kiến trúc tách container `api` và `worker`, làm sao khi Worker tự động trả lời tin nhắn AI thì trình duyệt của khách nhận được ngay lập tức?"*
   - **Đáp:** Container `worker` không giữ kết nối WebSocket với trình duyệt. Thay vào đó, `worker` ghi tin nhắn `AI` vào MySQL rồi **Publish** sự kiện `chat:message` lên kênh **Redis Pub/Sub**. Container `api` đang giữ kết nối Socket.IO `/chat` nhận thông điệp từ Redis và đẩy thẳng xuống room `conversation:<id>` của khách.

---

## 6. Bản đồ Áp dụng trong Dự án
- Resort Knowledge Base (RAG): [`server/src/services/ragService.js`](../server/src/services/ragService.js)
- Read-Only AI Tools: [`server/src/services/aiToolsService.js`](../server/src/services/aiToolsService.js)
- AI Concierge & Operations Copilot: [`server/src/services/aiConciergeService.js`](../server/src/services/aiConciergeService.js), [`server/src/routes/ai.js`](../server/src/routes/ai.js)
- BullMQ AI Fallback Queue: [`server/src/queues/aiChatFallbackQueue.js`](../server/src/queues/aiChatFallbackQueue.js)
- Giao diện AI Copilot: [`src/pages/Copilot.jsx`](../src/pages/Copilot.jsx)
- OpenAPI Spec & Standalone Worker: [`server/src/docs/openapi.js`](../server/src/docs/openapi.js), [`server/src/worker.js`](../server/src/worker.js)
- Đóng gói & Kiểm thử nâng cao: [`docker-compose.yml`](../docker-compose.yml), [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), [`e2e/guest-to-admin.spec.js`](../e2e/guest-to-admin.spec.js), [`loadtests/booking-concurrency.js`](../loadtests/booking-concurrency.js)
- Kiểm thử AI & OpenAPI: [`server/tests/aiCopilotAndDocs.test.js`](../server/tests/aiCopilotAndDocs.test.js)
