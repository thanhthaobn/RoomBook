# RoomBook MVP — Tài liệu thiết kế sản phẩm & kỹ thuật

**Ngày chốt:** 2026-12-02  
**Phạm vi:** MVP hoàn chỉnh giữ nguyên ngôn ngữ thiết kế UI hiện tại (`Google Stitch` / React + Vite + TypeScript + GSAP)  
**Trạng thái:** Chờ khách hàng duyệt trước khi lập kế hoạch triển khai và viết code

---

## 1. Mục tiêu và lý do

Biến bản starter RoomBook hiện tại (chỉ có giao diện giới thiệu và lịch mẫu cố định trong `src/data.ts`, chưa có đăng nhập, API hay database) thành một ứng dụng web đặt phòng học nhóm chạy thật, phục vụ toàn bộ vòng đời: **đăng nhập Google → xem lịch → đặt phòng → chống trùng đồng thời → quản lý lịch của tôi → hủy & kiểm soát quyền sở hữu → nghiệm thu & deploy**.

### Mục tiêu (Goals)
- **Auth:** Đăng nhập bằng Google qua Supabase Auth; mọi thao tác ghi/hủy đều xác thực danh tính từ JWT phía server/database (không tin `userId` do client tự gửi). Hỗ trợ 2 vai trò: **Người dùng thường** và **Admin**.
- **Xem lịch:** Xem danh sách phòng và lịch đặt phòng thực tế từ database theo ngày và bộ lọc phòng, khung hoạt động `09:00 – 17:30` theo bước nhảy 30 phút (`Asia/Ho_Chi_Minh`). Người chưa đăng nhập vẫn xem được lịch công khai; tải lại trang giữ nguyên dữ liệu đã lưu.
- **Đặt phòng:** Đặt phòng theo bước nhảy 30 phút trong khung `09:00 – 17:30` (thời lượng tối thiểu 30 phút, từ thời điểm hiện tại trở đi, đặt trước tối đa 30 ngày, bắt buộc nhập mục đích).
- **Chống trùng & đồng thời:** Áp dụng khoảng nửa mở `[start, end)` — hai lịch liền kề (ví dụ `09:00–10:00` và `10:00–11:00`) được phép; mọi trường hợp chồng lấn đang hoạt động đều bị từ chối ở tầng database (kể cả khi 2 yêu cầu gửi cùng lúc) và không làm thay đổi dữ liệu.
- **Lịch của tôi:** Hiển thị danh sách lịch cá nhân ngay bên dưới bảng lịch trên trang Lịch phòng (thay thế 2 thẻ mô tả mẫu hiện tại), kèm phím tắt từ avatar người dùng trên header.
- **Hủy & quyền sở hữu:** Hủy theo cơ chế đổi trạng thái (`active` → `cancelled`) để lưu lịch sử và giải phóng ngay khung giờ cho người khác đặt lại; chủ lịch được hủy trước giờ bắt đầu, Admin được hủy hộ bất kỳ lịch nào đang hoạt động, người dùng khác cố tình hủy sẽ bị từ chối (`403`).
- **Nghiệm thu & Deploy:** Có bộ tiêu chí nghiệm thu (AC) kiểm chứng được cho từng module và triển khai bản chạy thật lên **Vercel** (Frontend) + **Supabase** (Auth, PostgreSQL, API/RPC).

### Ngoài phạm vi MVP (Non-Goals)
- Giao diện web quản trị phòng (thêm/sửa/xóa/khóa phòng) và giao diện cấp quyền Admin (danh sách phòng khởi tạo từ 3 phòng mẫu và cấu hình Admin quản lý qua DB/seed).
- Hạn mức số lượt đặt tối đa hoặc giới hạn thời lượng tối đa/lượt (MVP áp dụng gói linh hoạt; xử lý bất thường qua quyền hủy hộ của Admin).
- Đặt lịch lặp định kỳ, thanh toán, thông báo email/SMS, quy trình duyệt nhiều cấp, check-in QR.

### Anti-Goals (Điều tuyệt đối tránh)
- Không thiết kế lại hoặc làm mất phong cách UI Stitch hiện tại (trang Tổng quan, hero, card phòng, bảng màu navy/slate/trắng, footer).
- Không chỉ kiểm tra trùng giờ hoặc phân quyền trên trình duyệt (frontend) mà thiếu ràng buộc server/database.
- Không đánh dấu đạt nghiệm thu chỉ vì `build` thành công hay render lại dữ liệu mẫu.

---

## 2. Ràng buộc hệ thống

- **Giao diện giữ nguyên thiết kế hiện có:** Xây dựng trên `src/App.tsx`, `src/App.css`, `src/index.css` hiện tại; không thay đổi cấu trúc trang Tổng quan (`overview`) và Lộ trình (`learning`).
- **Múi giờ & khung giờ chuẩn:** Toàn bộ logic ngày giờ chuẩn hóa theo `Asia/Ho_Chi_Minh` (`UTC+7`), khung đặt phòng `09:00 – 17:30`, bội số 30 phút.
- **Chi phí hạ tầng:** Sử dụng gói miễn phí của **Supabase**, **Vercel** và **Google Cloud OAuth** (không yêu cầu thẻ thanh toán).
- **Quy trình:** Chưa viết code ứng dụng hay tạo công việc trên GitHub/ngoài GitHub trước khi tài liệu này được duyệt.

---

## 3. Các phương án kiến trúc đã cân nhắc

Ba phương án khả thi đã được đặt lên bàn cân (loại bỏ lưu trữ `localStorage` vì không đáp ứng được xác thực thật, phân quyền và chống trùng giữa nhiều người dùng):

1. **Phương án 1 — Node.js/TypeScript API trong repo + PostgreSQL + Google Sign-In (Vercel + Neon/Render):** Tự viết API REST (`Express/Fastify`), kiểm soát 100% mã HTTP và viết integration test độc lập trong repo, nhưng phải tự dựng luồng xác thực Google/session và vận hành 2 thành phần riêng.
2. **Phương án 2 — Supabase (Google Auth + PostgreSQL + RPC/Edge) + Vercel (ĐÃ CHỌN):** Dùng sẵn Google OAuth của Supabase Auth, lưu trữ PostgreSQL với ràng buộc `EXCLUDE USING gist` chống trùng tuyệt đối ở tầng DB, deploy miễn phí không cần thẻ thanh toán. Đánh đổi là phụ thuộc dự án Supabase khi chạy kiểm thử end-to-end.
3. **Phương án 3 — Firebase (Firebase Auth + Firestore + Cloud Functions) + Firebase Hosting:** Hệ sinh thái Google đồng nhất, nhưng Firestore không có constraint loại trừ khoảng giờ tự nhiên (phải tự khóa transaction theo cặp phòng–ngày) và Cloud Functions yêu cầu bật gói Blaze có gắn thẻ thanh toán.

**Lý do chọn Phương án 2:** Đáp ứng nhanh nhất phần đăng nhập Google thật, vẫn đảm bảo chống trùng đồng thời ở cấp độ PostgreSQL và triển khai miễn phí trên Vercel + Supabase.

---

## 4. Thiết kế chi tiết theo từng module

### 4.1. Module `auth` (Đăng nhập Google & Vai trò)
- **Xác thực:** Sử dụng `Supabase Auth` với provider Google OAuth. Trình duyệt giữ session qua Supabase SDK; mọi lời gọi tạo/hủy/xem lịch cá nhân gửi JWT đã ký kèm theo request.
- **Vai trò:**
  - `user` (mặc định): Mọi tài khoản Google đăng nhập thành công.
  - `admin`: Xác định ở tầng server/database bằng cách đối chiếu email đã xác thực trong JWT (`auth.jwt() ->> 'email'`) với bảng cấu hình `admin_emails` (chỉ database function `SECURITY DEFINER` được phép đọc, không mở RLS đọc công khai).
- **UI tích hợp trên Header (`src/App.tsx`):**
  - Khi chưa đăng nhập: Nút avatar `RB` ở góc phải header đổi thành nút **Đăng nhập Google** (vẫn giữ phong cách pill/outline gọn gàng).
  - Khi đã đăng nhập: Hiển thị **Avatar chữ cái đầu / ảnh Google + tên ngắn** (kèm nhãn nhỏ `Admin` nếu là Admin), bấm vào mở menu gọn gồm **Lịch của tôi** (chuyển sang trang Lịch phòng và cuộn xuống khu vực Lịch của tôi) và **Đăng xuất**.

### 4.2. Module `xem lịch` (Xem lịch phòng & Khung 30 phút)
- **Dữ liệu phòng khởi tạo:** Seed sẵn 3 phòng từ `src/data.ts` (`a`: Phòng A · 6 chỗ · Tầng 2; `b`: Phòng B · 10 chỗ · Tầng 2; `c`: Phòng C · 4 chỗ · Tầng 3).
- **Quyền xem:** Ai cũng xem được lịch phòng (kể cả khi chưa đăng nhập). Để bảo vệ riêng tư, API/RPC xem lịch công khai chỉ trả về thông tin cần thiết (`id`, `room_id`, `title`, `start_at`, `end_at`, `status`, cờ `is_mine`) — chỉ trả thông tin người đặt (`user_name`, `user_email`) khi người gọi là chính chủ hoặc Admin.
- **Giao diện trang `Lịch phòng` (`view === "schedule"`):**
  - **Toolbar:** Giữ nhóm chip lọc (`Tất cả phòng`, `Phòng A`, `Phòng B`, `Phòng C`), thay nhãn ngày tĩnh `02/12/2026` bằng **bộ chọn ngày** (mặc định hôm nay theo `Asia/Ho_Chi_Minh`, hỗ trợ điều hướng `< Hôm nay >` trong khoảng từ hôm nay đến `+30 ngày`; có thể chọn xem ngày quá khứ gần đây nếu cần tra cứu nhưng không cho đặt). Nút CTA đổi thành **Đặt phòng ngay**.
  - **Bảng lịch:** Mở rộng từ 5 cột giờ thành lưới các mốc **30 phút từ `09:00` đến `17:30`** (17 slot: `09:00–09:30`, ..., `17:00–17:30`). Bọc trong container cuộn ngang mượt (`overflow-x: auto`) với cột tên phòng cố định bên trái để đảm bảo hiển thị tốt trên màn hình `375px`.
  - **Tương tác ô lịch:**
    - Ô trống trong tương lai: bấm vào mở **Modal Đặt phòng** đã điền sẵn phòng, ngày và giờ bắt đầu tương ứng (nếu chưa đăng nhập, nhắc đăng nhập Google trước).
    - Ô có lịch `active`: hiển thị tên mục đích theo màu từng phòng; nếu là chủ lịch hoặc Admin, bấm vào xem chi tiết và có nút **Hủy lịch**.
  - **Trạng thái giao diện:** Đủ loading skeleton/spinner khi tải từ Supabase, empty state khi ngày đó chưa có lịch, error banner khi mất kết nối.

### 4.3. Module `đặt phòng`
- **Giao diện Modal Đặt phòng:** Giữ style bo tròn, chữ navy, nút pill của Stitch; hỗ trợ đóng bằng phím `Esc` và điều hướng bàn phím (`Tab`).
  - Trường nhập: **Phòng** (`a/b/c`), **Ngày** (hôm nay → `+30 ngày`), **Giờ bắt đầu** (`09:00`–`17:00`, bước 30p), **Giờ kết thúc** (`09:30`–`17:30`, bước 30p, phải lớn hơn giờ bắt đầu), **Mục đích** (text bắt buộc, 1–120 ký tự sau `trim`).
- **Quy tắc kiểm tra hợp lệ (Validate ở cả UI và bắt buộc kiểm tra lại trên server/DB):**
  1. Người dùng đã đăng nhập (`auth.uid()` hợp lệ) → nếu chưa, trả HTTP `401`.
  2. `room_id` tồn tại và đang hoạt động.
  3. `start_at` và `end_at` quy đổi sang `Asia/Ho_Chi_Minh` thuộc cùng một ngày, phút chỉ nhận `0` hoặc `30`, giây `0`, nằm trong `[09:00, 17:30]`, và `end_at - start_at >= 30 phút`.
  4. `start_at >= thời điểm hiện tại trên server` (chặn đặt khung giờ đã trôi qua) và ngày đặt không vượt quá `ngày hiện tại + 30 ngày`.
  5. `trim(title)` khác rỗng và <= 120 ký tự.
  - Mọi dữ liệu không hợp lệ trả lỗi `400` với thông điệp tiếng Việt rõ ràng; dữ liệu trong DB không đổi.

### 4.4. Module `chống trùng` & Bảo vệ đồng thời
- **Quy tắc khoảng nửa mở `[start_at, end_at)`:**
  - Hai lịch được coi là trùng nếu cùng `room_id`, đều có `status = 'active'`, và `start_a < end_b AND start_b < end_a`.
  - Hai lịch liền kề (ví dụ `09:00–10:00` và `10:00–11:00`) có `10:00 < 10:00` sai → **không trùng, được phép đặt**.
  - Lịch có `status = 'cancelled'` **không chiếm phòng** → người dùng có thể đặt lại đúng khung giờ vừa hủy.
- **Cơ chế chống race condition khi 2 yêu cầu đồng thời:**
  - Trên PostgreSQL bật extension `btree_gist` và tạo cột sinh `time_range tstzrange GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED`.
  - Áp dụng ràng buộc duy nhất theo khoảng:
    `EXCLUDE USING gist (room_id WITH =, time_range WITH &&) WHERE (status = 'active')`
  - Khi hai request song song cùng chèn lịch chồng lấn, PostgreSQL đảm bảo tuyệt đối chỉ một giao dịch thành công; giao dịch còn lại nhận lỗi `23P01` (`exclusion_violation`) và được ánh xạ về mã lỗi xung đột **HTTP `409`** để UI thông báo khung giờ vừa có người đặt trước.

### 4.5. Module `lịch của tôi`
- **Vị trí trên UI:** Đặt ngay bên dưới bảng lịch trong trang `Lịch phòng` (thay thế `.rb-panel-grid` chứa 2 thẻ mô tả quy trình mẫu hiện tại), chỉ hiển thị đầy đủ khi đã đăng nhập (khi chưa đăng nhập hiển thị lời mời gọn "Đăng nhập Google để xem và quản lý lịch của bạn").
- **Chức năng hiển thị:**
  - Bộ lọc trạng thái: **Đang hoạt động** (mặc định) và **Đã hủy**.
  - Với tài khoản **Admin**, có thêm nút chuyển chế độ **Tất cả lịch hệ thống** để tra cứu và hủy hộ lịch của người dùng khác khi cần.
  - Mỗi dòng/thẻ lịch hiển thị: Tên phòng, ngày, khung giờ (`09:30 – 11:00`), mục đích, trạng thái (nếu bị Admin hủy hộ ghi rõ "Đã hủy bởi Admin"), và nút **Hủy lịch** (nếu còn hợp lệ để hủy).

### 4.6. Module `hủy và quyền sở hữu`
- **Luật sở hữu & thời điểm hủy:**
  - Chủ lịch (`booking.user_id = auth.uid()`): Được hủy lịch `active` của chính mình tại bất kỳ thời điểm nào trước `start_at` (theo giờ server). Nếu ca đã bắt đầu (`now() >= start_at`), server từ chối.
  - **Admin** (`is_admin = true`): Được hủy bất kỳ lịch `active` nào đang hoạt động (kể cả lịch của người khác) để xử lý sự cố vận hành.
  - Người dùng khác (`booking.user_id <> auth.uid()` và không phải Admin): Bị server từ chối với **HTTP `403`**, dữ liệu không đổi.
- **Tác động dữ liệu khi hủy thành công:**
  - Không xóa bản ghi; cập nhật `status = 'cancelled'`, `cancelled_at = now()`, `cancelled_by = auth.uid()`, `cancelled_by_role = ('admin' | 'owner')`.
  - Xác nhận trước khi hủy trên UI để tránh bấm nhầm; sau khi hủy thành công, cả bảng lịch chung lẫn `Lịch của tôi` tự động cập nhật và ô giờ đó cho phép đặt lại ngay.

### 4.7. Module `nghiệm thu và deploy`
- **Tiêu chí nghiệm thu (Acceptance Criteria) bắt buộc kiểm chứng trước khi bàn giao:**
  1. *Auth:* Chưa đăng nhập gọi tạo/hủy lịch bị chặn (`401`); đăng nhập Google thành công giữ phiên khi reload; Admin được nhận diện đúng qua cấu hình email.
  2. *Tạo & Lưu bền vững:* Đặt lịch hợp lệ `09:30–11:00`, reload trang vẫn thấy trên bảng lịch và trong `Lịch của tôi`.
  3. *Lọc & Giao diện:* Lọc theo phòng/ngày chính xác, hiển thị ổn định trên desktop và mobile `375px`, giữ đúng thiết kế Stitch của trang Tổng quan.
  4. *Dữ liệu sai:* Chặn đặt quá khứ, ngoài `09:00–17:30`, bước không phải 30p, `start >= end`, mục đích rỗng, quá +30 ngày; DB không đổi.
  5. *Chống trùng & Liền kề:* Từ chối `409` khi trùng một phần (`09:00–10:00` vs `09:30–10:30`), trùng hoàn toàn, bao chứa; cho phép liền kề (`09:00–10:00` + `10:00–11:00`) và cùng giờ khác phòng.
  6. *Đồng thời (Concurrency):* Bắn 2 request đặt cùng phòng & khung giờ cùng thời điểm → đúng 1 request thành công (`200/201`), 1 request bị từ chối (`409`), DB chỉ có 1 bản ghi `active`.
  7. *Hủy & Quyền sở hữu:* Chủ lịch hủy thành công (`cancelled`), đặt lại đúng khung giờ đó thành công; dùng tài khoản Google thứ 2 gọi API hủy lịch người thứ nhất → server trả `403`, DB giữ nguyên `active`; Admin hủy hộ lịch người khác → thành công (`cancelled`).
- **Kế hoạch Deploy & Quyền hạ tầng (Phương án 1 đã chốt):**
  - **Khách hàng cung cấp quyền/biến môi trường triển khai:** URL & key của project **Supabase** (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, và `SUPABASE_SERVICE_ROLE_KEY` cho bước chạy migration/seed & test tích hợp đa người dùng), **Google Cloud OAuth Client ID/Secret**, quyền deploy lên **Vercel**, và danh sách email Google **Admin** ban đầu (cấu hình vào bảng `admin_emails` khi chạy migration/seed).
  - **Supabase:** Bật extension `btree_gist`, chạy migration tạo bảng (`rooms`, `bookings`, `admin_emails`), khóa RLS trực tiếp trên bảng (buộc mọi ghi/hủy đi qua function/API xác thực), cấu hình Google OAuth provider và thêm URL local + URL Vercel vào danh sách Redirect URLs.
  - **Vercel:** Kết nối repository, cấu hình biến môi trường (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), chạy kiểm tra `npm run build` (`tsc -b && vite build`) và `npm run lint`, chạy tự động bộ test đa người dùng/đồng thời và chạy lại toàn bộ checklist nghiệm thu trên URL production.

---

## 5. Mô hình dữ liệu tóm tắt (PostgreSQL)

- `rooms(id text PK, name text, capacity int, location text, is_active bool)`
- `admin_emails(email text PK)` — chỉ đọc nội bộ trong `SECURITY DEFINER` function.
- `bookings(id uuid PK, room_id text FK, user_id uuid FK, user_email text, user_name text, title text, start_at timestamptz, end_at timestamptz, time_range tstzrange GENERATED, status text, created_at timestamptz, cancelled_at timestamptz, cancelled_by uuid, cancelled_by_role text)`
- Ràng buộc bắt buộc: `CHECK (end_at > start_at)`, `CHECK (status IN ('active', 'cancelled'))`, `EXCLUDE USING gist (room_id WITH =, time_range WITH &&) WHERE (status = 'active')`.

---

## 6. Phần để ngỏ cho người triển khai (Left to the Builder)

- Quyết định cách bọc lớp API trên Supabase để trả mã HTTP `401 / 403 / 409` rõ ràng nhất: dùng **Supabase Edge Functions** làm lớp REST gateway gọi vào Postgres, hoặc dùng **PostgreSQL RPC (PostgREST)** kết hợp `set_config('response.status', ...)` + bắt SQLSTATE `23P01` trên client/RPC. Điều kiện bắt buộc là mọi kiểm tra quyền, validate ngày giờ và chống trùng phải nằm hoàn toàn ở server/DB và trả đúng ngữ nghĩa lỗi `401/403/409`.
- Cách tổ chức tách file component từ `src/App.tsx` (ví dụ modal đặt phòng, bảng lịch 30 phút, khu vực Lịch của tôi) và tinh chỉnh CSS responsive trên `375px` miễn giữ nguyên thẩm mỹ Stitch trong `src/App.css` và `src/index.css`.
- Thiết lập script kiểm thử tự động (ví dụ test integration gửi 2 request song song và kiểm tra quyền 2 user) trong phạm vi stack đã chốt.

---

## 7. Các điểm mặc định đã tự chốt để bạn kiểm tra lại

- **Múi giờ chuẩn:** `Asia/Ho_Chi_Minh` (`UTC+7`).
- **Quyền xem công khai & riêng tư:** Người chưa đăng nhập vẫn xem được lịch phòng để tham khảo; API công khai chỉ hiện mục đích và khung giờ (ẩn email/tên người đặt với người ngoài, chỉ hiện chi tiết chủ lịch cho chính chủ hoặc Admin).
- **Cơ chế hủy mềm:** Đổi trạng thái sang `cancelled` (không xóa hẳn bản ghi) để giữ lịch sử trong `Lịch của tôi` và giải phóng ngay slot cho phép đặt lại.
- **Danh sách phòng khởi tạo:** Seed sẵn 3 phòng hiện có từ `src/data.ts` (`Phòng A`, `Phòng B`, `Phòng C`).
- **Email Admin đầu tiên:** Sẽ cấu hình qua tham số/seed `admin_emails` tại thời điểm chạy triển khai trên Supabase.
