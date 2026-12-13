# Bài toán 03: Phân quyền RBAC & Gia cố Bảo mật Chuẩn Production

## 1. Bối cảnh thực tế: Những lỗ hổng chết người trước khi mở cổng Public

Trước khi mở trang web cho khách bên ngoài truy cập, một hệ thống chỉ kiểm tra *"đã đăng nhập hay chưa"* tồn tại **4 lỗ hổng bảo mật nghiêm trọng**:

1. **Lộ thông tin cá nhân khách hàng (PII Leakage):**
   - Các API đọc danh sách khách (`guests`) và đặt phòng (`bookings`) chưa kiểm tra đăng nhập. Bất kỳ ai ngoài Internet cũng có thể gọi thẳng API để lấy cắp họ tên, email, số CCCD/Passport và doanh thu của toàn resort.
2. **Leo thang đặc quyền theo chiều ngang (Broken Function-Level Authorization):**
   - Một nhân viên buồng phòng hoặc lễ tân có tài khoản hợp lệ đều gọi được API quản trị tối cao như xoá trắng dữ liệu (`/api/seed/all`), chỉnh sửa tỷ lệ thuế VAT, đổi giá ăn sáng hoặc xoá tài khoản của Giám đốc.
3. **Token JWT sống quá lâu & Không thể thu hồi (Long-Lived Unrevocable JWT):**
   - Nếu cấp 1 JWT sống 7 ngày và lưu trong `localStorage`: khi nhân viên nghỉ việc hoặc bị mất máy, dù Admin khoá tài khoản hay đổi mật khẩu, kẻ gian vẫn có thể lấy token đó giải mã/dùng tiếp hoặc không có cơ chế kiểm soát trộm phiên.
4. **Tấn công vét cạn mật khẩu & Dữ liệu đầu vào bẩn (Brute-Force & Missing Input Validation):**
   - Kẻ tấn công có thể viết script thử 10.000 mật khẩu/giây vào API đăng nhập, hoặc gửi payload thiếu kiểm tra (như giá giảm > giá gốc, định dạng giờ `25:99`) làm hỏng dữ liệu.

---

## 2. Tên Các Kiến trúc & Mô hình Bảo mật Áp dụng

1. **RBAC (Role-Based Access Control — Kiểm soát truy cập dựa trên vai trò):** Quyền hạn được gán cho **Vai trò** (`ADMIN`, `MANAGER`, `RECEPTIONIST`, `HOUSEKEEPING`), không gán trực tiếp lắt nhắt cho từng người dùng, và được kiểm tra theo **Defense-in-Depth** ở cả Server Middleware lẫn React UI.
2. **Dual-Token Architecture với Refresh Token Rotation & Reuse Detection:** Tách thành **Access Token ngắn hạn (15 phút)** và **Refresh Token xoay vòng 1 lần duy nhất** cất trong **HttpOnly Cookie** (tránh JavaScript/XSS đọc trộm).
3. **Distributed Rate Limiting (Redis-backed Sliding/Fixed Window) + Security Headers (Helmet):** Chặn tấn công brute-force xuyên nhiều instance server và vá các lỗ hổng HTTP header mặc định.
4. **Schema-First Boundary Validation:** Mọi đầu vào HTTP ở mọi module đều phải đi qua bộ lọc kiểm định cấu trúc (Zod) trước khi chạm tới tầng nghiệp vụ.

---

## 3. Cơ chế Kiến trúc Giải quyết Từng Vấn đề như thế nào?

### 3.1. Kiến trúc RBAC & Nguyên tắc Đặc quyền Tối thiểu (Least Privilege)

Hệ thống phân chia 4 vai trò theo đúng nghiệp vụ vận hành khách sạn:

| Vai trò | Phạm vi công việc thực tế | Ranh giới bảo vệ ở Backend |
| :--- | :--- | :--- |
| **`ADMIN`** | Quản trị viên / Chủ resort | Toàn quyền: tạo/sửa/xoá tài khoản nhân viên, gán role, xoá cabin, chạy seed dữ liệu. |
| **`MANAGER`** | Quản lý vận hành | Xem danh sách nhân viên (không được sửa role/xoá tài khoản), sửa cấu hình giá/thuế, tạo/sửa cabin, xoá booking. |
| **`RECEPTIONIST`** | Lễ tân | Nghiệp vụ quầy: tạo/sửa/check-in/out/huỷ booking, quản lý hồ sơ khách hàng, trả lời Inbox & hỏi AI Copilot. **Bị chặn** xoá booking, sửa Settings, sửa Cabin, xem Staff. |
| **`HOUSEKEEPING`** | Buồng phòng | Chỉ xem Dashboard tình trạng phòng (Phòng nào có khách, phòng nào sắp đến, ghi chú dọn phòng) và danh mục Cabin. **Bị chặn** toàn bộ dữ liệu doanh thu, công nợ, danh sách khách hàng (PII), và không được sửa bất kỳ booking nào. |

- **Data Sanitization theo ngữ cảnh xác thực (`optionalAuth`):** Với API công khai như danh sách Cabin (cần cho Guest Portal sau này), nếu người gọi là **khách vãng lai**, server tự động tước bỏ các trường nội bộ (`currentGuestName`, `totalRevenue`, `bookingsCount`) trước khi trả về; chỉ **nhân viên đã xác thực** mới nhận được số liệu vận hành đầy đủ.
- **Bảo vệ hai lớp (UI + API):** Giao diện React ẩn menu và nút thao tác không thuộc quyền của user để trải nghiệm gọn gàng, **nhưng ranh giới bảo mật thực sự nằm ở Express Middleware `requireRole(...)`**. Nếu kẻ gian dùng Postman giả mạo request gọi thẳng API, server vẫn trả `403 FORBIDDEN_ROLE`.

### 3.2. Refresh Token Rotation & Reuse Detection hoạt động như thế nào?

```mermaid
sequenceDiagram
    autonumber
    participant Client as Trình duyệt (React)
    participant API as Express Auth Server
    participant DB as MySQL (Bảng refresh_tokens)

    Client->>API: Đăng nhập (Email + Password)
    API->>DB: Sinh Refresh Token ngẫu nhiên -> Băm SHA-256 -> Lưu kèm familyId
    API-->>Client: Trả Access JWT (sống 15 phút) + Gắn Refresh Token vào HttpOnly Cookie

    Note over Client,API: Sau 15 phút, Access JWT hết hạn -> Request nhận lỗi 401
    Client->>API: Tự động gọi /api/auth/refresh (Trình duyệt tự gửi kèm HttpOnly Cookie)
    API->>DB: Tra cứu mã băm SHA-256 của Refresh Token

    alt Trường hợp 1: Token hợp lệ và chưa từng dùng
        API->>DB: Transaction: Đánh dấu token cũ ĐÃ THU HỒI + Tạo token mới cùng familyId
        API-->>Client: Cấp Access JWT mới + Ghi đè HttpOnly Cookie mới
        Note over Client: Client tự gửi lại request bị 401 ban đầu (Người dùng không hề biết!)
    else Trường hợp 2: Kẻ gian hoặc nạn nhân dùng lại token cũ đã xoay vòng (Token Reuse!)
        API->>DB: BÁO ĐỘNG ĐỎ -> Thu hồi TOÀN BỘ token thuộc familyId này!
        API-->>Client: Trả 401 TOKEN_REUSE_DETECTED + Xoá Cookie (Buộc đăng nhập lại)
    end
```

**Tại sao kiến trúc này bảo vệ được phiên đăng nhập?**
1. **Giảm thiểu cửa sổ rủi ro:** Nếu Access Token bị lộ, kẻ gian chỉ dùng được tối đa 15 phút.
2. **Chống XSS trộm token dài hạn:** Refresh Token nằm trong `HttpOnly Cookie` nên mã JavaScript trên trình duyệt (kể cả bị dính XSS) không thể đọc được.
3. **Phát hiện trộm token (Token Reuse Detection):** Vì mỗi Refresh Token chỉ được phép dùng **đúng 1 lần rồi bị đánh dấu đã thu hồi (Rotation)**, nếu kẻ gian ăn cắp được cookie và dùng trước (hoặc dùng sau khi chủ nhân đã refresh), lần sử dụng thứ hai của token cũ sẽ kích hoạt **thu hồi dây chuyền toàn bộ gia đình token (`familyId`)** — đá văng kẻ gian ra khỏi hệ thống ngay lập tức.
4. **Thu hồi tức thì khi có biến cố:** Khi người dùng đăng xuất, đổi mật khẩu, bị Admin khoá (`isActive = false`), hoặc bị đổi vai trò, toàn bộ Refresh Token của họ trong DB bị thu hồi ngay lập tức.
5. **Silent Deduplicated Refresh phía Frontend:** Nếu cùng lúc Dashboard bắn 5 API đều nhận `401` do Access Token vừa hết hạn, `apiClient` gộp cả 5 chờ chung **1 lời gọi `/api/auth/refresh` duy nhất** (tránh gọi refresh 5 lần làm kích hoạt nhầm báo động Token Reuse!).

### 3.3. Rate Limiting phân tán (Redis) & Security Headers
- **Brute-Force Protection:** Bộ đếm số lần đăng nhập sai lưu trên **Redis** (có fallback tự động sang `MemoryStore` nếu Redis tạm tắt). Chỉ đếm các lần nhập sai (`skipSuccessfulRequests: true`) để không khoá nhầm nhân viên đăng nhập đúng trong cùng mạng văn phòng, và khoá tạm IP nếu sai quá ngưỡng (`429 LOGIN_RATE_LIMITED`).
- **HTTP Hardening (Helmet):** Gắn các header bảo mật chuẩn như `X-Content-Type-Options: nosniff` (chống trình duyệt đoán nhầm MIME type), `X-Frame-Options` (chống clickjacking), ẩn header `X-Powered-By`.

---

## 4. So sánh Lựa chọn Kiến trúc & Đánh đổi (Trade-offs)

| Khía cạnh | Kiến trúc đã chọn | Phương án thay thế | Đánh đổi (Trade-off) |
| :--- | :--- | :--- | :--- |
| **Lưu Refresh Token** | **HttpOnly Cookie + Bảng MySQL (SHA-256)** | **Stateless JWT lưu ở `localStorage`** | Stateless JWT dễ làm nhưng **không thể thu hồi** khi user bị khoá hoặc đổi mật khẩu trước khi hết hạn; HttpOnly Cookie + bảng DB giúp kiểm soát vòng đời phiên tuyệt đối và chống XSS đọc token, đổi lại cần kiểm tra DB khi refresh (15 phút/lần nên tải rất nhỏ). |
| **Phân quyền** | **RBAC 4 vai trò cứng (`requireRole`)** | **ABAC / PBAC (Policy Engine động)** | RBAC đơn giản, minh bạch, đủ chuẩn cho hệ thống PMS 4 bộ phận; ABAC linh hoạt theo từng thuộc tính bản ghi nhưng dư thừa phức tạp ở quy mô hiện tại. |
| **Rate Limit Store** | **Redis Store + Memory Fallback** | **In-memory Store thuần** | In-memory Store sẽ bị vô hiệu hoá nếu bạn scale chạy nhiều container API (mỗi container đếm riêng); dùng Redis Store giúp đồng bộ bộ đếm toàn cụm. |

---

## 5. Câu hỏi Phỏng vấn Cốt lõi & Hướng Trả lời

1. **Hỏi:** *"Tại sao lại phải băm (hash SHA-256) Refresh Token trước khi lưu vào Database, không lưu thẳng chuỗi gốc?"*
   - **Đáp:** Giống nguyên lý lưu mật khẩu: nếu database bị lộ qua SQL Injection hoặc lộ file backup, kẻ gian cầm bản ghi trong bảng `refresh_tokens` vẫn không thể dùng chuỗi hash đó để gọi API `/refresh` được.
2. **Hỏi:** *"Nếu 4 component trên Dashboard gọi API cùng lúc đúng lúc Access Token vừa hết hạn, làm sao tránh việc gọi `/refresh` 4 lần làm token rotation báo lỗi Reuse?"*
   - **Đáp:** Dùng một biến promise dùng chung (`in-flight refresh mutex`) ở lớp HTTP client phía frontend. Request 401 đầu tiên khởi tạo promise gọi `/refresh`, 3 request 401 còn lại cùng `await` chính promise đó rồi đồng loạt retry với Access Token mới.

---

## 6. Bản đồ Áp dụng trong Dự án
- Định nghĩa vai trò & Middleware RBAC: [`server/src/lib/roles.js`](../server/src/lib/roles.js), [`server/src/middleware/auth.js`](../server/src/middleware/auth.js)
- Dịch vụ Refresh Token Rotation & Reuse Detection: [`server/src/services/tokenService.js`](../server/src/services/tokenService.js)
- Rate Limiters (Redis + Fallback): [`server/src/middleware/rateLimiters.js`](../server/src/middleware/rateLimiters.js)
- Silent Auto-Refresh & RBAC trên Frontend: [`src/services/apiClient.js`](../src/services/apiClient.js), [`src/utils/rbac.js`](../src/utils/rbac.js), [`src/ui/RoleRoute.jsx`](../src/ui/RoleRoute.jsx)
- Kiểm thử bảo mật toàn diện: [`server/tests/rbacAndSecurity.test.js`](../server/tests/rbacAndSecurity.test.js)
