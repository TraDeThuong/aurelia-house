# Bài toán 05: Kiến trúc Chat Box Thời gian thực Hai Chiều (Guest ↔ Staff)

## 1. Bối cảnh thực tế: Chat Box khác gì so với thông báo Dashboard?

Ở Bài toán 02, ta đã dùng Socket.IO để đẩy sự kiện 1 chiều từ Server xuống màn hình Admin. Nhưng khi xây dựng **Chat Box trực tiếp giữa Khách và Lễ tân**, bài toán phức tạp hơn nhiều:

1. **Hai nhóm người dùng khác hẳn nhau về cơ chế định danh:**
   - **Lễ tân (Staff)** đã đăng nhập bằng JWT + RBAC (`ADMIN`, `MANAGER`, `RECEPTIONIST`).
   - **Khách hàng (Guest)** trên Guest Portal chưa hề có tài khoản đăng nhập. Nếu không tách ranh giới chặt chẽ, một người lạ có thể kết nối Socket vào xem trộm toàn bộ tin nhắn của khách khác hoặc giả mạo làm nhân viên!
2. **Dữ liệu Chat không được phép mất khi F5 / Mất mạng:**
   - Redis Pub/Sub bản chất là *fire-and-forget* (bắn xong là quên). Nếu chỉ gửi qua Socket.IO mà không lưu DB, khách bấm F5 tải lại trang là trắng trơn lịch sử chat.
3. **Lễ tân trả lời bị "mù ngữ cảnh":**
   - Nếu khách nhắn *"Cho mình đổi giờ check-in sớm nhé"* mà lễ tân phải hỏi lại tên, hỏi mã đơn rồi tự đi tìm tab Bookings thì trải nghiệm rất chậm. Hệ thống phải tự gắn ngữ cảnh đặt phòng của vị khách đó ngay bên cạnh khung chat.

---

## 2. Tên Các Kiến trúc & Mô hình Thiết kế Áp dụng

1. **Multi-Namespace Socket.IO Architecture (`/ops` vs `/chat`):** Tách luồng vận hành nội bộ (`/ops`) khỏi luồng giao tiếp khách hàng (`/chat`) trên cùng một kết nối TCP/WebSocket server, áp đặt chính sách xác thực riêng cho từng namespace.
2. **Room-Based Isolation Pattern (`conversation:<id>` vs `staff:inbox`):** Cô lập từng cuộc hội thoại vào phòng riêng để khách A không bao giờ nghe lén được khách B, trong khi lễ tân nghe được tổng đài `staff:inbox`.
3. **Persistence-First Messaging + REST Fallback (Ghi DB trước, phát Pub/Sub sau):** Bảo đảm mọi tin nhắn đều có độ bền ACID trên MySQL trước khi phát real-time qua Redis Pub/Sub; hỗ trợ gửi/tải lại qua HTTP REST khi WebSocket chập chờn.
4. **Verified Context Linking (Liên kết ngữ cảnh có xác thực):** Chỉ gắn thông tin đặt phòng (`bookingID`, `guestID`) vào hội thoại sau khi xác thực được quyền sở hữu (`bookingCode` + `email` hoặc `lookupToken`).

---

## 3. Cơ chế Kiến trúc Giải quyết Từng Vấn đề như thế nào?

```mermaid
flowchart LR
    Guest["Khách hàng (/stay)\nGuestChatWidget"]
    Staff["Lễ tân (/inbox & Sidebar)\nStaff Live Inbox"]
    ChatNS["Socket.IO Namespace /chat\n(Middleware tách Guest vs Staff)"]
    Rooms["Room Cô lập:\n- conversation:<id>\n- staff:inbox"]
    Bus["Redis Pub/Sub\n(Kênh :chat liên tiến trình)"]
    DB[("MySQL\nConversation + Message")]

    Guest <-->|"1. Xác thực guestSessionToken\nChỉ được vào conversation:<id>"| ChatNS
    Staff <-->|"2. Xác thực Staff JWT + RBAC\nVào staff:inbox + conversation:<id>"| ChatNS

    ChatNS -->|"3. Persistence-First: Ghi Message & cập nhật unread"| DB
    ChatNS -->|"4. Phát sự kiện sau khi DB đã lưu"| Bus
    Bus -->|"5. Đẩy chat:message / chat:read / chat:conversation-updated"| Rooms
    Rooms --> Guest
    Rooms --> Staff
```

### 3.1. Cơ chế Xác thực & Cô lập Room trên Namespace `/chat`
- Khi kết nối vào namespace `/chat`, middleware bắt buộc phân loại rõ 2 đối tượng:
  - **Nếu kết nối là Guest:** Phải mang theo `guestSessionToken` hợp lệ đã được cấp qua API khởi tạo phiên. Server tra ra đúng `conversationId` gắn với token đó và **chỉ cho phép socket này vào duy nhất room `conversation:<id>` của chính mình**. Nếu khách cố tình gửi sự kiện `chat:join` sang `conversation:<khác>`, server từ chối ngay (`Forbidden`).
  - **Nếu kết nối là Staff:** Phải mang theo JWT hợp lệ và thuộc nhóm vai trò được phép (`ADMIN`, `MANAGER`, `RECEPTIONIST` — nhân viên `HOUSEKEEPING` bị chặn cả ở REST lẫn Socket.IO). Nhân viên tự động vào room tổng đài `staff:inbox` để nhận thông báo badge chưa đọc dù đang ở bất kỳ trang Admin nào.

### 3.2. Persistence-First & Đồng bộ Trạng thái Thời gian thực
- **Chu trình một tin nhắn (Message Lifecycle):**
  1. Khách (hoặc Lễ tân) gửi tin qua sự kiện `chat:send` trên Socket.IO (nếu socket mất kết nối tạm thời, UI tự fallback gọi HTTP POST tương ứng).
  2. Server mở transaction MySQL: lưu `Message`, cập nhật thời gian tin nhắn cuối (`lastMessageAt`), tăng bộ đếm tin chưa đọc của phía đối diện (`unreadForStaff` hoặc `unreadForGuest`), và nếu hội thoại đang ở trạng thái `RESOLVED` mà khách nhắn lại thì tự động mở lại thành `OPEN`.
  3. **Chỉ sau khi MySQL commit thành công**, server mới phát 2 sự kiện qua **Redis Pub/Sub**:
     - `chat:message`: đẩy tin nhắn mới vào đúng `conversation:<id>` và `staff:inbox` (Socket.IO tự khử trùng lặp nếu nhân viên nằm ở cả 2 room).
     - `chat:conversation-updated`: giúp danh sách hội thoại của lễ tân tự nhảy lên đầu và cập nhật số badge chưa đọc trên Sidebar ngay lập tức.
- **Tín hiệu phụ trợ (Ephemeral vs Persistent):**
  - `chat:typing` (đang gõ phím) mang tính tức thời nên đi thẳng qua Socket room mà **không cần ghi xuống MySQL**, tránh làm rác database.
  - `chat:read` (đã xem) cập nhật trường `readAt` và đưa `unreadForStaff` / `unreadForGuest` về `0` trong DB rồi phát sự kiện để bên kia thấy trạng thái `Read`.

### 3.3. Liên kết Ngữ cảnh Đặt phòng An toàn (Verified Context Linking)
- Khách hàng có thể bắt đầu chat ở 2 trạng thái:
  - **Khách vãng lai trên `/stay`:** Chưa có booking, chỉ cần nhập tên (hoặc bỏ trống) để hỏi phòng trống/giá cả.
  - **Khách đã đặt phòng trên `/stay/lookup`:** Hệ thống tự đính kèm `bookingCode` kèm `email` hoặc `lookupToken`. Server xác minh cặp thông tin này khớp với đơn thật rồi mới gắn `bookingID` và `guestID` vào `Conversation`.
- Nhờ cơ chế kiểm tra chéo này, kẻ xấu dù gõ mò mã `TWO-261213-A1B2` nhưng không có email/token khớp sẽ **không thể liên kết** để lừa nhân viên hoặc moi thông tin. Khi liên kết thành công, màn hình **Inbox 3 cột** của lễ tân tự động hiển thị toàn bộ thông tin khách, Cabin, ngày ở, trạng thái thanh toán và nút mở nhanh sang trang Check-in.

---

## 4. So sánh Lựa chọn Kiến trúc & Đánh đổi (Trade-offs)

| Khía cạnh | Kiến trúc đã chọn | Phương án thay thế | Đánh đổi (Trade-off) |
| :--- | :--- | :--- | :--- |
| **Ghi DB trước vs Phát Socket trước** | **Persistence-First (Ghi MySQL rồi mới Pub/Sub)** | **Phát Socket trước, ghi DB bất đồng bộ sau** | Ghi DB trước thêm ~5–15ms độ trễ mỗi tin nhắn, nhưng bảo đảm 100% tin nhắn có `id` thật từ DB, thứ tự chuẩn xác theo thời gian, và F5 không bao giờ bị mất tin. |
| **Tách Namespace `/chat`** | **Namespace `/chat` riêng biệt** | **Nhét chung vào namespace mặc định `/`** | Tách namespace giúp tách biệt rạch ròi quy tắc xác thực (Guest Session Token vs Staff JWT) mà không làm phức tạp hoá luồng đồng bộ Dashboard ở Bài toán 02. |
| **Quản lý phiên khách** | **`guestSessionToken` lưu ở `localStorage`** | **Bắt buộc khách tạo tài khoản đăng nhập mới được chat** | Cho phép khách nhắn ngay lập tức giúp giảm rào cản chuyển đổi đặt phòng; đánh đổi là phiên gắn theo trình duyệt (hoặc liên kết lại qua `bookingCode` + `email`). |

---

## 5. Câu hỏi Phỏng vấn Cốt lõi & Hướng Trả lời

1. **Hỏi:** *"Nếu chạy 2 container API (Scale-out) và 1 container Worker, Khách nối WebSocket vào API #1 còn Lễ tân nối vào API #2 thì làm sao họ chat được với nhau?"*
   - **Đáp:** Vì Socket.IO server trên cả API #1 và API #2 đều subscribe chung kênh **Redis Pub/Sub (`:chat`)**. Khi API #1 nhận tin nhắn từ khách, nó ghi vào MySQL rồi publish sự kiện lên Redis. Redis phát tán tới cả API #1 lẫn API #2, và API #2 đẩy tin nhắn qua WebSocket tới Lễ tân đang nối vào mình.
2. **Hỏi:** *"Tại sao sự kiện `chat:typing` không lưu vào MySQL như `chat:send`?"*
   - **Đáp:** Trạng thái "đang gõ" chỉ có giá trị trong 1–2 giây, tần suất phát rất dày theo từng nhịp gõ phím. Lưu vào đĩa cứng sẽ tạo tải ghi vô ích; truyền trực tiếp qua bộ nhớ WebSocket room giúp mượt và nhẹ hơn nhiều.

---

## 6. Bản đồ Áp dụng trong Dự án
- Schema `Conversation` & `Message`: [`server/prisma/schema.prisma`](../server/prisma/schema.prisma)
- Namespace `/chat` & phân quyền Room: [`server/src/realtime/socketServer.js`](../server/src/realtime/socketServer.js)
- Pub/Sub Bus kênh `:chat`: [`server/src/realtime/realtimeBus.js`](../server/src/realtime/realtimeBus.js)
- Nghiệp vụ Chat & Context Linking: [`server/src/services/chatService.js`](../server/src/services/chatService.js), [`server/src/routes/chat.js`](../server/src/routes/chat.js)
- Giao diện Guest Widget & Staff Live Inbox 3 cột: [`src/features/portal/GuestChatWidget.jsx`](../src/features/portal/GuestChatWidget.jsx), [`src/pages/Inbox.jsx`](../src/pages/Inbox.jsx), [`src/hooks/useRealtimeChatInbox.js`](../src/hooks/useRealtimeChatInbox.js)
- Kiểm thử 2 chiều Guest ↔ Staff: [`server/tests/realtimeChat.test.js`](../server/tests/realtimeChat.test.js)
