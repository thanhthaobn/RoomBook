# RoomBook MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nâng cấp RoomBook từ React/Vite starter dữ liệu tĩnh thành ứng dụng đặt phòng học nhóm chạy thật với Google Sign-In, lịch 30 phút (`09:00–17:30`), chống trùng đồng thời ở PostgreSQL, quyền chủ lịch/Admin và deploy lên Supabase Cloud + Vercel.

**Architecture:** Giữ nguyên ngôn ngữ giao diện Google Stitch hiện tại trên React 19 + Vite 8 + TypeScript + GSAP (`src/App.tsx`, `src/App.css`, `src/index.css`). Tách logic nghiệp vụ thời gian vào module thuần để kiểm thử đơn vị, còn toàn bộ dữ liệu thật lưu trên **Supabase Cloud (PostgreSQL + Auth Google)** đi qua **Supabase Edge Function `bookings`** và database functions (`SECURITY DEFINER` + `EXCLUDE USING gist`) nhằm trả đúng mã HTTP `400/401/403/409/201` và khóa chống trùng đồng thời ở tầng DB; không dùng `localStorage` hay hằng số `src/data.ts` để giả lập persistence.

**Tech Stack:** React 19, TypeScript 7, Vite 8, GSAP, `@supabase/supabase-js`, Supabase Cloud (Auth Google, PostgreSQL 15+ với `btree_gist`, Edge Functions/Deno), Vitest (unit + integration test), Vercel Hosting.

**Spec:** [2026-12-02-roombook-mvp-design.md](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/docs/superpowers/specs/2026-12-02-roombook-mvp-design.md)

---

## Global Constraints

- **Giữ nguyên thiết kế UI hiện tại:** Không đổi layout, bảng màu, typography của trang `overview` và `learning` trong [App.tsx](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/App.tsx), [App.css](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/App.css), [index.css](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/index.css); chỉ nâng cấp Header (AuthButton) và view `schedule` (bảng 30p, Modal Đặt phòng, Lịch của tôi thay `.rb-panel-grid`).
- **Múi giờ & khung giờ cố định:** Chuẩn hóa mọi tính toán theo `Asia/Ho_Chi_Minh` (`UTC+7`), khung `09:00 – 17:30`, bước nhảy `30 phút`, đặt trước tối đa `30 ngày`, thời lượng tối thiểu `30 phút`, độ dài mục đích `1–120` ký tự sau `trim`.
- **Không persistence giả:** Tuyệt đối không dùng `localStorage`, `sessionStorage`, hoặc fallback về mảng `bookings` mẫu trong [data.ts](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/data.ts) cho dữ liệu lịch thật.
- **Bảo mật & danh tính thật:** Server/Edge Function chỉ đọc danh tính từ JWT Supabase đã xác thực (`auth.users`); mọi `user_id` hoặc `role` gửi từ body client bị bỏ qua hoàn toàn.
- **Chất lượng mã nguồn:** Luôn pass `npm run build` (`tsc -b && vite build`) và `npm run lint` (`oxlint`) sau các thay đổi frontend.

---

## Review Focus

1. **Lệch múi giờ `Asia/Ho_Chi_Minh` vs UTC quanh nửa đêm (`00:00–06:59` giờ VN):** Tính "hôm nay", "+30 ngày", và trích giờ `09:00–17:30` từ `timestamptz` phải luôn chuyển sang `Asia/Ho_Chi_Minh` (`AT TIME ZONE 'Asia/Ho_Chi_Minh'`) cả trên frontend lẫn PostgreSQL, tránh lỗi qua `00:00` VN vẫn bị tính là hôm qua theo UTC. (Kiểm thử ở Task 1 & Task 3)
2. **Đặt sát biên hoặc phút lẻ (`09:15`, `17:00–18:00`, vắt qua 2 ngày):** Payload có giây/mili-giây khác `0`, phút không thuộc `{0, 30}`, `start_at` trước `now()`, hoặc `end_at` vượt `17:30` cùng ngày phải bị server từ chối `400` và DB không đổi. (Kiểm thử ở Task 2 & Task 3)
3. **Hủy trùng lặp hoặc hủy lịch đã bắt đầu:** Chủ lịch hủy lịch đã `cancelled` hoặc khi `now() >= start_at` phải bị từ chối sạch (`409`/`400`), không ghi đè `cancelled_at` cũ; riêng Admin hủy được lịch `active` khi chưa kết thúc (hoặc mọi lịch `active` theo quyết định chốt). (Kiểm thử ở Task 1, Task 2 & Task 7)
4. **Rò rỉ email người đặt qua PostgREST anon key:** Bảng `bookings` và `admin_emails` phải khóa RLS không cho `anon`/`authenticated` `SELECT` trực tiếp; mọi truy vấn lịch công khai đi qua `get_daily_bookings` chỉ trả `user_name`/`user_email` khi là chính chủ hoặc Admin. (Kiểm thử ở Task 1 & Task 7)
5. **Trạng thái loading/error trên UI thay vì hiển thị dữ liệu mẫu cũ:** Khi mất mạng hoặc API Supabase lỗi trên `schedule` view, UI phải hiện error banner/retry rõ ràng và không render mảng mẫu [data.ts](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/data.ts). (Kiểm thử ở Task 5 & Task 6)

---

## Danh mục Acceptance Criteria (AC ID)

- **AC-01:** Đăng nhập Google thật qua Supabase Auth, reload giữ session; chưa đăng nhập gọi tạo/hủy bị từ chối `401`.
- **AC-02:** Nhận diện Admin từ bảng `admin_emails` trên server/DB; hiển thị badge Admin và công tắc xem toàn hệ thống chỉ cho Admin.
- **AC-03:** Tải 3 phòng thật từ DB và lọc lịch theo phòng + ngày (`09:00–17:30`, bước 30p, `Asia/Ho_Chi_Minh`); khách chưa đăng nhập xem được lịch công khai nhưng ẩn danh tính người đặt.
- **AC-04:** Tạo lịch hợp lệ lưu vào PostgreSQL (`201`); tải lại trang vẫn thấy trên bảng lịch và `Lịch của tôi`.
- **AC-05:** Từ chối dữ liệu sai (`400`, DB không đổi): quá khứ, ngoài `09:00–17:30`, bước không phải 30p, `start >= end`, quá +30 ngày, mục đích rỗng/`>120` ký tự.
- **AC-06:** Chống trùng `[start, end)` (`409`, DB không đổi): trùng một phần (`09:00–10:00` vs `09:30–10:30`), trùng hoàn toàn, bao chứa.
- **AC-07:** Liền kề (`09:00–10:00` và `10:00–11:00`) và cùng giờ khác phòng được phép (`201`).
- **AC-08:** Chống đồng thời (Concurrency): 2 request đặt cùng phòng & khung giờ gửi song song → đúng 1 `201`, 1 `409`, DB có đúng 1 bản ghi `active`.
- **AC-09:** `Lịch của tôi` đặt dưới bảng lịch (thay `.rb-panel-grid`), lọc `Đang hoạt động` / `Đã hủy`, phím tắt avatar cuộn tới đúng vùng; trang `overview` giữ nguyên Stitch UI và bảng lịch hiển thị tốt ở `375px`.
- **AC-10:** Chủ lịch hủy lịch `active` trước `start_at` → `status = 'cancelled'`, đặt lại khung giờ vừa hủy thành công (`201`).
- **AC-11:** User khác hủy lịch người thứ nhất → `403`, DB giữ `active`; Admin hủy hộ lịch người khác → `200`, `status = 'cancelled'`, `cancelled_by_role = 'admin'`.
- **AC-12:** Deploy hoàn chỉnh lên **Supabase Cloud + Vercel**, pass `npm run build`, `npm run lint` và toàn bộ AC trên URL production.

---

## Quyền dịch vụ ngoài & Các quyết định nhỏ còn thiếu

### Phần cần quyền dịch vụ ngoài (trước khi chạy Task 1, 2, 7, 8)
1. **Supabase Cloud:** Project đã tạo (hoặc quyền tạo), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (dùng cho seed/integration test), và `SUPABASE_ACCESS_TOKEN` / `project_ref` để đẩy migration & Edge Function qua Supabase CLI.
2. **Google Cloud Console:** Quyền tạo **OAuth 2.0 Client ID & Secret** (Web Application), khai báo Authorized Redirect URI `https://<project-ref>.supabase.co/auth/v1/callback` và bật provider Google trong Supabase Auth.
3. **Vercel Hosting:** Quyền liên kết repo và cấu hình Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) để build & deploy URL production (sau đó bổ sung URL Vercel vào danh sách Redirect URLs của Supabase Auth).

### Những quyết định nhỏ còn thiếu (nên chốt khi review plan)
1. **Email Google Admin ban đầu:** Chưa có địa chỉ email cụ thể để đưa vào seed `admin_emails` (cần ít nhất 1 Gmail thật để nghiệm thu `AC-02`, `AC-11`).
2. **Mốc giờ hủy của Admin với ca đang diễn ra:** Đề xuất trong plan: User thường chỉ hủy khi `now() < start_at`; Admin hủy được mọi lịch `active` khi `now() < end_at` (hoặc kể cả sau `end_at` nếu chỉ cần dọn trạng thái). Cần xác nhận bạn chọn `now() < end_at` hay mọi thời điểm.
3. **Xem lịch ngày quá khứ (chỉ đọc):** Bộ chọn ngày trên trang Lịch phòng mặc định chỉ cho xem từ hôm nay đến `+30 ngày` hay cho phép lùi về tối đa `7 ngày` trước để tra cứu? (Plan tạm thiết kế `lùi 7 ngày để xem, chỉ cho đặt từ hôm nay trở đi`.)
4. **Chữ minh họa trên trang `Tổng quan` (`overview`):** Trang `overview` hiện ghi `"08–12h · Lịch mẫu 02/12"` trong [App.tsx](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/App.tsx#L466-L467) — giữ nguyên nguyên văn để bảo toàn UI hay cập nhật nhẹ thành `"09–17h30"` cho khớp hệ thống thật?

---

## Tổng quan cấu trúc file dự kiến

| File | Trách nhiệm |
|---|---|
| `supabase/config.toml` | Cấu hình project Supabase CLI và Edge Functions |
| `supabase/migrations/202612020001_roombook_schema.sql` | Extension `btree_gist`, bảng `rooms`, `admin_emails`, `bookings` (`EXCLUDE`), RLS, seed 3 phòng |
| `supabase/migrations/202612020002_roombook_rpcs.sql` | Functions `is_admin_email`, `get_daily_bookings`, `get_my_bookings`, `create_booking_atomic`, `cancel_booking_atomic` |
| `supabase/functions/bookings/index.ts` | REST Edge Function xác thực JWT Google và ánh xạ lỗi `400/401/403/404/409/201` |
| `.env.example` | Mẫu biến môi trường cho frontend & integration tests |
| `src/types/booking.ts` | Kiểu dữ liệu dùng chung cho phòng, lịch, user, lỗi API |
| `src/lib/timeSlots.ts` | Logic thuần `Asia/Ho_Chi_Minh`, 17 slot `09:00–17:30`, validate đầu vào, kiểm tra giao khoảng `[start, end)` |
| `src/lib/supabase.ts` | Khởi tạo Supabase client và wrapper Google OAuth |
| `src/lib/bookingsApi.ts` | Client gọi Edge Function `bookings` (không fallback `localStorage`) |
| `src/components/AuthButton.tsx` | Nút Đăng nhập Google & menu Avatar/Admin trên header |
| `src/components/ScheduleGrid.tsx` | Lưới lịch 17 mốc 30p, cột phòng sticky cho `375px`, tương tác ô trống/đã đặt |
| `src/components/BookingModal.tsx` | Modal tạo lịch giữ style Stitch, hỗ trợ bàn phím `Esc`/`Tab` |
| `src/components/MyBookingsPanel.tsx` | Khu vực Lịch của tôi & Admin xem toàn bộ ngay dưới bảng lịch |
| `src/App.tsx`, `src/App.css` | Gắn các component mới vào header & view `schedule`, giữ nguyên `overview`/`learning` |
| `src/lib/timeSlots.test.ts` | Unit tests cho logic thời gian và validate |
| `tests/integration/roombook.e2e.test.ts` | Integration tests thật trên Supabase Cloud (đa user, `403`, `409`, concurrency) |
| `vercel.json` | Cấu hình build & SPA rewrite cho Vercel |
| `docs/superpowers/evidence/roombook-mvp-acceptance.md` | Nhật ký bằng chứng nghiệm thu cho `AC-01` → `AC-12` |

---

## Kế hoạch triển khai từng Task

### Task 1: Schema PostgreSQL, Seed phòng, RLS & Hàm chống trùng nguyên tử trên Supabase Cloud

- **Mục tiêu:** Khởi tạo hạ tầng database thật trên Supabase Cloud với bảng `rooms`, `admin_emails`, `bookings`, ràng buộc `EXCLUDE USING gist` chống trùng `[start_at, end_at)` ở tầng DB, khóa RLS không cho đọc/ghi trực tiếp bảng nhạy cảm và cung cấp các Postgres RPC an toàn.
- **AC ID:** `AC-02`, `AC-03`, `AC-04`, `AC-05`, `AC-06`, `AC-07`, `AC-08`, `AC-10`, `AC-11`.
- **Input / Output:**
  - *Input:* Quyền Supabase CLI/project Cloud + danh sách email Admin ban đầu.
  - *Output:* 2 file migration áp dụng thành công trên Supabase Cloud; 3 phòng mẫu (`a`, `b`, `c`) tồn tại trong `public.rooms`; mọi ghi/hủy và truy vấn lịch đi qua các SQL functions có validate & lock cấp database.
- **Files:**
  - Create: `supabase/config.toml`
  - Create: `supabase/migrations/202612020001_roombook_schema.sql`
  - Create: `supabase/migrations/202612020002_roombook_rpcs.sql`
  - Create: `supabase/seed.sql`
- **Phụ thuộc:**
  - *Phụ thuộc Task trước:* Không có (cần quyền Supabase Cloud trước khi push migration).
  - *Interfaces Produces:*
    - Tables: `public.rooms(id, name, capacity, location, is_active)`, `public.admin_emails(email)`, `public.bookings(id, room_id, user_id, user_email, user_name, title, start_at, end_at, time_range, status, created_at, cancelled_at, cancelled_by, cancelled_by_role)`
    - RPCs (`SECURITY DEFINER`):
      - `public.is_admin_email(p_email text) -> boolean`
      - `public.get_daily_bookings(p_date date, p_room_id text default null, p_actor_id uuid default null, p_actor_email text default null)`
      - `public.get_my_bookings(p_actor_id uuid, p_actor_email text, p_scope text default 'mine', p_status text default 'all')`
      - `public.create_booking_atomic(p_room_id text, p_start_at timestamptz, p_end_at timestamptz, p_title text, p_user_id uuid, p_user_email text, p_user_name text) -> public.bookings`
      - `public.cancel_booking_atomic(p_booking_id uuid, p_actor_id uuid, p_actor_email text) -> public.bookings`
- **Các bước thực hiện:**
  - [ ] **Step 1: Viết script kiểm tra SQL kiểm chứng schema, ràng buộc `EXCLUDE`, timezone và quyền (fail trước khi chạy migration)**
    Tạo `supabase/tests/verify_schema.sql` (hoặc script test SQL chạy qua `supabase db` / `psql`) chứa các assertion: (a) chèn 2 lịch chồng lấn `09:00–10:00` và `09:30–10:30` `+07` phải văng SQLSTATE `23P01`; (b) chèn 2 lịch liền kề `09:00–10:00` và `10:00–11:00` phải thành công; (c) chèn lại khung giờ của lịch `status = 'cancelled'` phải thành công; (d) lịch lệch múi giờ `00:30+07` ngày hôm nay vs hôm qua theo UTC được tính đúng theo `Asia/Ho_Chi_Minh`; (e) role `anon` không đọc được `admin_emails` hoặc `user_email` từ `bookings`.
  - [ ] **Step 2: Chạy thử kiểm tra trước khi có schema để xác nhận fail**
    Run: `npx supabase db push --dry-run` (hoặc chạy `verify_schema.sql` trên DB trống). Expected: FAIL vì chưa có bảng/function.
  - [ ] **Step 3: Tạo `supabase/config.toml` và `supabase/migrations/202612020001_roombook_schema.sql`**
    Bật `btree_gist`, tạo bảng `rooms`, `admin_emails`, `bookings` với `time_range tstzrange GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED` và `EXCLUDE USING gist (room_id WITH =, time_range WITH &&) WHERE (status = 'active')`. Bật RLS trên cả 3 bảng: `rooms` cho phép `SELECT` công khai với `is_active = true`; `bookings` và `admin_emails` không tạo policy `SELECT/INSERT/UPDATE/DELETE` cho `anon` hoặc `authenticated` (khóa truy cập trực tiếp qua PostgREST).
  - [ ] **Step 4: Tạo `supabase/migrations/202612020002_roombook_rpcs.sql` và `supabase/seed.sql`**
    Cài đặt 5 function với `SET search_path = public, pg_temp` và `REVOKE ALL ON FUNCTION ... FROM PUBLIC; GRANT EXECUTE ... TO service_role` (trừ `rooms` public):
    - `create_booking_atomic`: kiểm tra `p_room_id` active, `trim(p_title)` dài `1..120`, quy đổi `p_start_at`/`p_end_at` `AT TIME ZONE 'Asia/Ho_Chi_Minh'` để ép cùng ngày, phút chỉ thuộc `{0, 30}`, giây `= 0`, `>= 09:00`, `<= 17:30`, `end > start`, `p_start_at >= now()`, ngày đặt `<= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 30`.
    - `cancel_booking_atomic`: kiểm tra tồn tại (`P0002`/not found), kiểm tra `status = 'active'` (nếu đã cancelled báo conflict `CANC_ALREADY`), kiểm tra quyền `user_id = p_actor_id` hoặc `is_admin_email(p_actor_email)` (nếu sai báo `FORBIDDEN`), kiểm tra thời hạn (user thường phải `now() < start_at`, Admin phải `now() < end_at`), cập nhật `status = 'cancelled'`, `cancelled_at = now()`, `cancelled_by`, `cancelled_by_role`.
    - `get_daily_bookings`: trả `id, room_id, title, start_at, end_at, status, is_mine`, chỉ trả `user_name`, `user_email` khi `user_id = p_actor_id` hoặc `is_admin_email(p_actor_email)`.
    - `supabase/seed.sql`: seed 3 phòng (`a`: `Phòng A`, `6`, `Tầng 2`; `b`: `Phòng B`, `10`, `Tầng 2`; `c`: `Phòng C`, `4`, `Tầng 3`) bằng `ON CONFLICT DO NOTHING` và placeholder seed `admin_emails`.
  - [ ] **Step 5: Đẩy migration lên Supabase Cloud và chạy kiểm chứng SQL**
    Run: `npx supabase link --project-ref <PROJECT_REF>` và `npx supabase db push` và chạy `verify_schema.sql`. Expected: Migration áp dụng thành công, toàn bộ assertion trong `verify_schema.sql` PASS.
  - [ ] **Step 6: Commit migration & config**
    Run: `git add supabase/ && git commit -m "feat(db): add roombook schema, exclusion constraint, RLS and atomic RPCs"`
- **Cách kiểm tra:** Chạy `npx supabase db push` và thực thi các ca SQL trong `verify_schema.sql` đối chiếu trực tiếp bảng `rooms`, `bookings` trên Supabase Studio/CLI.
- **Bằng chứng:** Log lệnh `supabase db push` thành công + kết quả chạy `verify_schema.sql` (chụp/lưu output `23P01` khi trùng, cho phép liền kề, `anon` bị chặn đọc `admin_emails`).
- **Điều kiện chuyển nghiệm thu:** Tất cả bảng, `EXCLUDE USING gist`, 5 RPC và 3 phòng seed đã hoạt động trên Supabase Cloud; kiểm tra trực tiếp bằng `anon` key không đọc được email người khác.

---

### Task 2: Supabase Edge Function `bookings` (Xác thực JWT Google & API REST chuẩn mã lỗi)

- **Mục tiêu:** Xây dựng tầng API REST trên Supabase Edge Functions để xác thực Google JWT từ Supabase Auth, kiểm tra quyền Admin/chủ lịch, gọi xuống các Postgres RPC ở Task 1 và trả đúng mã HTTP (`200`, `201`, `400`, `401`, `403`, `404`, `409`) cho frontend và bài test nghiệm thu.
- **AC ID:** `AC-01`, `AC-02`, `AC-03`, `AC-04`, `AC-05`, `AC-06`, `AC-07`, `AC-08`, `AC-10`, `AC-11`.
- **Input / Output:**
  - *Input:* HTTP Request với `Authorization: Bearer <supabase_jwt>` (bắt buộc cho `GET /mine`, `POST /`, `PATCH /:id/cancel`; tùy chọn cho `GET /` xem lịch công khai).
  - *Output:* JSON có cấu trúc nhất quán `{ data }` hoặc `{ error: { code, message } }` kèm status HTTP chuẩn (`401` khi thiếu/sai JWT, `403` khi hủy lịch người khác, `409` khi trùng lịch/đã hủy, `400` khi dữ liệu sai).
- **Files:**
  - Create: `supabase/functions/bookings/index.ts`
  - Create: `supabase/functions/bookings/handler.ts` (tách pure handler để test được unit/mock bằng Deno/Vitest trước khi deploy)
  - Create: `supabase/functions/bookings/index.test.ts`
- **Phụ thuộc:**
  - *Consumes (Task 1):* 5 Postgres RPC (`is_admin_email`, `get_daily_bookings`, `get_my_bookings`, `create_booking_atomic`, `cancel_booking_atomic`) qua `SUPABASE_SERVICE_ROLE_KEY`.
  - *Interfaces Produces:*
    - `GET /functions/v1/bookings?date=YYYY-MM-DD&roomId=all|a|b|c` → `200 { rooms, bookings, isAdmin }`
    - `GET /functions/v1/bookings/mine?scope=mine|all&status=active|cancelled|all` → `200 { bookings, isAdmin }` | `401` | `403` (nếu user thường đòi `scope=all`)
    - `POST /functions/v1/bookings` body `{ roomId, startAt, endAt, title }` → `201 { booking }` | `400` | `401` | `409`
    - `PATCH /functions/v1/bookings/:id/cancel` → `200 { booking }` | `401` | `403` | `404` | `409`
- **Các bước thực hiện:**
  - [ ] **Step 1: Viết failing tests trong `supabase/functions/bookings/index.test.ts`**
    Kiểm tra handler mapping: (a) `POST /bookings` không có header `Authorization` trả `401`; (b) `POST /bookings` có `userId` giả trong body vẫn bỏ qua, dùng `user.id` từ `auth.getUser()`; (c) RPC văng SQLSTATE `23P01` được map thành HTTP `409`; (d) RPC văng `FORBIDDEN` được map thành HTTP `403`; (e) `GET /bookings/mine?scope=all` bởi user không phải Admin trả `403`; (f) `OPTIONS` trả đúng CORS headers.
  - [ ] **Step 2: Chạy test để xác nhận fail**
    Run: `deno test supabase/functions/bookings/index.test.ts` (hoặc test runner tương ứng). Expected: FAIL vì chưa có `handler.ts`.
  - [ ] **Step 3: Viết `supabase/functions/bookings/handler.ts` và `index.ts`**
    Xử lý CORS cho origin local và Vercel; parse JWT bằng `supabaseAdmin.auth.getUser(token)`; điều phối 4 route và map mã lỗi Postgres (`23P01` → `409`, `FORBIDDEN` → `403`, `NOT_FOUND` → `404`, `CANC_ALREADY`/`PAST_CANCEL` → `409`/`400`, lỗi validate → `400`).
  - [ ] **Step 4: Chạy unit test xác nhận pass**
    Run: `deno test supabase/functions/bookings/index.test.ts`. Expected: PASS.
  - [ ] **Step 5: Deploy Edge Function lên Supabase Cloud & kiểm tra bằng `curl`**
    Run: `npx supabase functions deploy bookings --no-verify-jwt` (verify JWT thực hiện tường minh bên trong `handler.ts` qua `auth.getUser()` để trả `401` có CORS header đầy đủ và cho phép `GET /bookings` công khai). Gọi thử `GET /functions/v1/bookings?date=2026-12-02` và `POST /functions/v1/bookings` không token → nhận `200` và `401`.
  - [ ] **Step 6: Commit Edge Function**
    Run: `git add supabase/functions/bookings/ && git commit -m "feat(api): add bookings edge function with JWT auth and error mapping"`
- **Cách kiểm tra:** `deno test supabase/functions/bookings/index.test.ts` + gọi `curl` kiểm tra các mã HTTP `200`, `401` lên endpoint Cloud vừa deploy.
- **Bằng chứng:** Output pass của `deno test`, log `supabase functions deploy bookings`, và request/response `curl` cho `GET 200` + `POST 401`.
- **Điều kiện chuyển nghiệm thu:** Endpoint `https://<project-ref>.supabase.co/functions/v1/bookings` hoạt động trên Cloud, không tin `userId` từ client, trả đúng CORS và mã `401` khi thiếu token.

---

### Task 3: Hợp đồng dữ liệu & Thư viện quy tắc thời gian `09:00–17:30` bước 30p (`src/types/booking.ts`, `src/lib/timeSlots.ts`)

- **Mục tiêu:** Cài đặt `vitest`, định nghĩa kiểu dữ liệu TypeScript chuẩn khớp với Edge Function ở Task 2 và cài đặt toàn bộ logic thuần xử lý múi giờ `Asia/Ho_Chi_Minh`, sinh 17 mốc `09:00–17:30`, kiểm tra hợp lệ đầu vào và giao khoảng `[start, end)`.
- **AC ID:** `AC-03`, `AC-05`, `AC-06`, `AC-07`.
- **Input / Output:**
  - *Input:* Ngày `YYYY-MM-DD`, chuỗi giờ `HH:mm`, tiêu đề mục đích, mốc thời gian hiện tại `now: Date`.
  - *Output:* Danh sách 17 slot (`09:00` → `17:00`), chuỗi ISO `timestamptz` kèm `+07:00`, hoặc lỗi tiếng Việt cụ thể trước khi gửi lên server.
- **Files:**
  - Modify: `package.json` (thêm devDependency `vitest` và script `"test": "vitest run"`)
  - Create: `src/types/booking.ts`
  - Create: `src/lib/timeSlots.ts`
  - Test: `src/lib/timeSlots.test.ts`
- **Phụ thuộc:**
  - *Consumes:* Contract từ Task 2 (`Room`, `BookingSlot`, `MyBookingItem`, `ApiErrorPayload`).
  - *Interfaces Produces:*
    - Types (`src/types/booking.ts`): `Room`, `BookingSlot`, `MyBookingItem`, `BookingStatus`, `CreateBookingPayload`, `AuthSessionUser`, `BookingApiError`
    - Functions (`src/lib/timeSlots.ts`):
      - `HALF_HOUR_SLOTS: readonly TimeSlotOption[]` (17 mốc bắt đầu `09:00`..`17:00`, 17 mốc kết thúc `09:30`..`17:30`)
      - `getTodayVnDate(now?: Date): string` (`YYYY-MM-DD` theo `Asia/Ho_Chi_Minh`)
      - `addDaysVn(dateStr: string, days: number): string`
      - `toVnIsoString(dateStr: string, timeStr: string): string` (`YYYY-MM-DDTHH:mm:00+07:00`)
      - `validateBookingDraft(input: { roomId: string; date: string; startTime: string; endTime: string; title: string }, now?: Date): string | null`
      - `intervalsOverlap(aStartMs: number, aEndMs: number, bStartMs: number, bEndMs: number): boolean`
- **Các bước thực hiện:**
  - [ ] **Step 1: Cài đặt `vitest` và viết failing tests trong `src/lib/timeSlots.test.ts`**
    Cài `vitest` (`npm install -D vitest`) và viết test cases cho: (a) `HALF_HOUR_SLOTS` có đúng 17 mốc từ `09:00` đến `17:00` và end options đến `17:30`; (b) `getTodayVnDate(new Date("2026-12-01T18:30:00Z"))` trả `"2026-12-02"` (kiểm chứng ranh giới UTC vs VN `01:30` sáng); (c) `validateBookingDraft` từ chối `startTime >= endTime`, phút lẻ `"09:15"`, ngoài khung `"08:30"` hoặc `"18:00"`, thời điểm quá khứ, quá `+30 ngày`, `title` toàn khoảng trắng hoặc `> 120` ký tự; (d) `validateBookingDraft` chấp nhận `09:30–11:00` trong hiện tại/tương lai `<= 30 ngày`; (e) `intervalsOverlap` trả `false` cho `09:00–10:00` vs `10:00–11:00` (liền kề) và `true` cho `09:00–10:00` vs `09:30–10:30`.
  - [ ] **Step 2: Chạy test để xác nhận fail**
    Run: `npx vitest run src/lib/timeSlots.test.ts`. Expected: FAIL vì chưa có `src/lib/timeSlots.ts`.
  - [ ] **Step 3: Tạo `src/types/booking.ts` và cài đặt `src/lib/timeSlots.ts`**
    Dùng `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" })` cho chuyển đổi ngày VN ổn định không phụ thuộc timezone của máy người dùng hay runner CI.
  - [ ] **Step 4: Chạy lại unit test, lint và typecheck**
    Run: `npx vitest run src/lib/timeSlots.test.ts && npm run lint && npm run build`. Expected: Toàn bộ unit tests PASS, `oxlint` và `tsc -b` không lỗi.
  - [ ] **Step 5: Commit**
    Run: `git add package.json package-lock.json src/types/booking.ts src/lib/timeSlots.ts src/lib/timeSlots.test.ts && git commit -m "feat(domain): add booking types and Asia/Ho_Chi_Minh 30-min slot validation"`
- **Cách kiểm tra:** `npx vitest run src/lib/timeSlots.test.ts`, `npm run lint`, `npm run build`.
- **Bằng chứng:** Output terminal cho thấy tất cả test cases `timeSlots.test.ts` PASS (bao gồm test ranh giới `UTC` vs `UTC+7` và test liền kề).
- **Điều kiện chuyển nghiệm thu:** Logic thời gian `09:00–17:30` bước 30p và các kiểu dữ liệu được khóa chặt, pass 100% unit tests trước khi viết API client và UI.

---

### Task 4: Tích hợp Supabase Auth (Google Sign-In), API Client & AuthButton trên Header

- **Mục tiêu:** Kết nối frontend React với Supabase Auth (Google OAuth) và Edge Function `bookings` (không dùng `localStorage` giả dữ liệu), cập nhật góc phải header bằng `AuthButton` giữ đúng thẩm mỹ Stitch hiện tại.
- **AC ID:** `AC-01`, `AC-02`, `AC-03`, `AC-04`, `AC-09`.
- **Input / Output:**
  - *Input:* Biến môi trường `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, thao tác bấm Đăng nhập Google / Đăng xuất / Lịch của tôi.
  - *Output:* Session Google thật duy trì qua `F5`, trạng thái `user` + cờ `isAdmin` lấy từ server, API client ném `BookingApiError` giữ nguyên status HTTP `400/401/403/409`.
- **Files:**
  - Modify: `package.json` (thêm `@supabase/supabase-js`)
  - Create: `.env.example`
  - Create: `src/lib/supabase.ts`
  - Create: `src/lib/bookingsApi.ts`
  - Create: `src/components/AuthButton.tsx`
  - Test: `src/lib/bookingsApi.test.ts`
- **Phụ thuộc:**
  - *Consumes:* Task 2 (Edge Function endpoints) và Task 3 (`src/types/booking.ts`).
  - *Interfaces Produces:*
    - `src/lib/supabase.ts`: `supabase`, `signInWithGoogle(): Promise<void>`, `signOutUser(): Promise<void>`, `getAccessToken(): Promise<string | null>`
    - `src/lib/bookingsApi.ts`:
      - `fetchDailySchedule(date: string, roomId?: string): Promise<{ rooms: Room[]; bookings: BookingSlot[]; isAdmin: boolean }>`
      - `fetchMyBookings(scope: "mine" | "all", status: "active" | "cancelled" | "all"): Promise<{ bookings: MyBookingItem[]; isAdmin: boolean }>`
      - `createBooking(payload: CreateBookingPayload): Promise<MyBookingItem>`
      - `cancelBooking(bookingId: string): Promise<MyBookingItem>`
    - `src/components/AuthButton.tsx`: `<AuthButton user={...} isAdmin={...} loading={...} onSignIn={...} onSignOut={...} onGoMyBookings={...} />`
- **Các bước thực hiện:**
  - [ ] **Step 1: Viết failing tests trong `src/lib/bookingsApi.test.ts`**
    Mock `fetch` toàn cục để kiểm chứng: (a) khi không có token, `createBooking` vẫn không tự bịa `userId` và ném `BookingApiError` status `401` khi server trả `401`; (b) khi server trả `409` kèm thông báo trùng giờ, `createBooking` giữ đúng `status === 409` và `message` tiếng Việt; (c) khi server trả `403`, `cancelBooking` giữ đúng `status === 403`; (d) `fetchDailySchedule` gửi đúng `date` và `roomId` lên `/functions/v1/bookings`.
  - [ ] **Step 2: Chạy test để xác nhận fail**
    Run: `npx vitest run src/lib/bookingsApi.test.ts`. Expected: FAIL vì chưa có `bookingsApi.ts`.
  - [ ] **Step 3: Cài `@supabase/supabase-js`, tạo `.env.example`, `src/lib/supabase.ts`, `src/lib/bookingsApi.ts`**
    Đọc `import.meta.env.VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`; báo lỗi cấu hình rõ ràng nếu thiếu biến môi trường thay vì fallback về dữ liệu mẫu.
  - [ ] **Step 4: Tạo `src/components/AuthButton.tsx`**
    Khi `user === null`: nút pill `Đăng nhập Google` giữ chiều cao/bo góc khớp `.rb-btn-outline` trên header. Khi đã đăng nhập: nút avatar tròn giống `.rb-avatar-btn` + tên ngắn + badge `Admin` (khi `isAdmin === true`) mở menu gồm `Lịch của tôi` và `Đăng xuất`, hỗ trợ đóng bằng `Esc` và click ngoài.
  - [ ] **Step 5: Chạy unit test, lint và build**
    Run: `npx vitest run src/lib/bookingsApi.test.ts && npm run lint && npm run build`. Expected: PASS.
  - [ ] **Step 6: Commit**
    Run: `git add package.json package-lock.json .env.example src/lib/supabase.ts src/lib/bookingsApi.ts src/lib/bookingsApi.test.ts src/components/AuthButton.tsx && git commit -m "feat(auth-api): integrate Supabase Google auth client, bookings API and AuthButton"`
- **Cách kiểm tra:** `npx vitest run src/lib/bookingsApi.test.ts`, `npm run lint`, `npm run build`.
- **Bằng chứng:** Kết quả unit test pass + file `.env.example` và `AuthButton.tsx` biên dịch sạch TypeScript.
- **Điều kiện chuyển nghiệm thu:** Frontend có client Supabase thật, xử lý đủ status `401/403/409`, hoàn toàn không chứa fallback dữ liệu mẫu hay `localStorage`.

---

### Task 5: Giao diện Bảng lịch 30 phút (`09:00–17:30`), Bộ chọn ngày & Chi tiết/Hủy trên bảng (`ScheduleGrid.tsx`)

- **Mục tiêu:** Nâng cấp bảng lịch mẫu 5 cột trong [App.tsx](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/App.tsx#L748-L798) thành lưới lịch 17 mốc 30 phút (`09:00–17:30`) dùng dữ liệu thật từ Supabase, hỗ trợ chọn ngày, lọc phòng, nhấn ô trống để đặt nhanh và nhấn vào lịch hợp lệ để xem chi tiết/hủy, responsive chuẩn ở `375px`.
- **AC ID:** `AC-03`, `AC-09`, `AC-10`.
- **Input / Output:**
  - *Input:* `rooms: Room[]`, `bookings: BookingSlot[]`, `selectedDate: string`, `selectedRoom: string`, `isAdmin: boolean`, `loading: boolean`, `error: string | null`.
  - *Output:* Bảng lịch hiển thị đúng độ dài block (ví dụ `09:30–11:00` gộp `colSpan=3`), phân biệt lịch của tôi vs lịch người khác, không rò dữ liệu mẫu khi loading/error.
- **Files:**
  - Create: `src/components/ScheduleGrid.tsx`
  - Test: `src/components/ScheduleGrid.test.ts` (test pure helper tính `colSpan` & map slot 30p của grid)
- **Phụ thuộc:**
  - *Consumes:* Task 3 (`HALF_HOUR_SLOTS`, `src/types/booking.ts`).
  - *Interfaces Produces:*
    - `mapBookingsToGridCells(bookings: BookingSlot[], roomId: string, date: string)` (helper tính toán ô gộp `colSpan` chính xác theo từng slot 30p)
    - `<ScheduleGrid rooms={...} bookings={...} selectedDate={...} roomFilter={...} isAdmin={...} loading={...} error={...} onRetry={...} onSelectEmptySlot={(roomId, startTime) => void} onSelectBooking={(booking) => void} />`
- **Các bước thực hiện:**
  - [ ] **Step 1: Viết failing tests trong `src/components/ScheduleGrid.test.ts`**
    Kiểm tra helper `mapBookingsToGridCells`: (a) lịch `09:30–11:00` đặt tại cột index `1` (`09:30`) với `colSpan = 3`; (b) hai lịch liền kề `09:00–10:00` và `10:00–11:00` tạo 2 block kề nhau (`colSpan = 2` mỗi block) không đè ô; (c) ô trống trả loại `empty` với `startTime` chuẩn `HH:mm`.
  - [ ] **Step 2: Chạy test xác nhận fail**
    Run: `npx vitest run src/components/ScheduleGrid.test.ts`. Expected: FAIL vì chưa có `ScheduleGrid.tsx`.
  - [ ] **Step 3: Tạo `src/components/ScheduleGrid.tsx`**
    Giữ các class nền tảng `.rb-table-card`, `.rb-table`, `.rb-slot` trong [App.css](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/App.css#L864-L951); thêm cột tên phòng `position: sticky; left: 0` để cuộn ngang mượt ở `375px`; hiển thị trạng thái loading, empty, và error kèm nút `Thử lại` (không bao giờ rơi về `bookings` mẫu trong `src/data.ts`). Bấm ô trống ở tương lai gọi `onSelectEmptySlot`; bấm lịch `isMine || isAdmin` gọi `onSelectBooking` (hoặc mở xác nhận hủy).
  - [ ] **Step 4: Chạy unit test, lint và build**
    Run: `npx vitest run src/components/ScheduleGrid.test.ts && npm run lint && npm run build`. Expected: PASS.
  - [ ] **Step 5: Commit**
    Run: `git add src/components/ScheduleGrid.tsx src/components/ScheduleGrid.test.ts && git commit -m "feat(ui): add 30-min ScheduleGrid with sticky room column and colSpan mapping"`
- **Cách kiểm tra:** `npx vitest run src/components/ScheduleGrid.test.ts`, `npm run lint`, `npm run build`.
- **Bằng chứng:** Output test `ScheduleGrid.test.ts` PASS (kiểm chứng ghép ô `colSpan` và hai lịch liền kề) + `tsc -b` không lỗi.
- **Điều kiện chuyển nghiệm thu:** Lưới lịch 30 phút render chính xác dữ liệu API thật theo ngày/phòng, xử lý đủ loading/empty/error và sẵn sàng gắn vào `App.tsx`.

---

### Task 6: Modal Đặt phòng, Khu vực Lịch của tôi & Tích hợp hoàn chỉnh vào `App.tsx` + `App.css`

- **Mục tiêu:** Hoàn thiện giao diện người dùng cho luồng đặt phòng (`BookingModal`), danh sách quản lý cá nhân/Admin (`MyBookingsPanel` thay thế `.rb-panel-grid` dưới bảng lịch), gắn kết toàn bộ vào [App.tsx](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/src/App.tsx) và bổ sung CSS giữ nguyên thiết kế Stitch trên desktop lẫn `375px`.
- **AC ID:** `AC-01`, `AC-02`, `AC-03`, `AC-04`, `AC-05`, `AC-06`, `AC-07`, `AC-09`, `AC-10`, `AC-11`.
- **Input / Output:**
  - *Input:* Tương tác người dùng (đăng nhập Google, lọc phòng/ngày, bấm đặt phòng/ô trống, gửi form, hủy lịch ở bảng hoặc Lịch của tôi).
  - *Output:* Mọi thao tác gọi thật `bookingsApi`, tự đồng bộ lại bảng lịch + Lịch của tôi sau khi tạo/hủy thành công, hiển thị lỗi rõ ràng từ server (`400/401/403/409`) mà không làm mất dữ liệu đang nhập trong modal.
- **Files:**
  - Create: `src/components/BookingModal.tsx`
  - Create: `src/components/MyBookingsPanel.tsx`
  - Modify: `src/App.tsx`
  - Modify: `src/App.css`
- **Phụ thuộc:**
  - *Consumes:* Task 3 (`validateBookingDraft`, `HALF_HOUR_SLOTS`, `getTodayVnDate`, `addDaysVn`), Task 4 (`AuthButton`, `bookingsApi`, `supabase` auth listener), Task 5 (`ScheduleGrid`).
  - *Interfaces Produces:* Ứng dụng React hoàn chỉnh chạy được end-to-end với Supabase Cloud (lịch mẫu trong `src/data.ts` không còn được import cho view `schedule`; chỉ giữ `features` và thông tin mô tả tĩnh cho trang `overview` / `learning` nếu cần).
- **Các bước thực hiện:**
  - [ ] **Step 1: Tạo `src/components/BookingModal.tsx`**
    Form gồm: Phòng (`rooms`), Ngày (`min=todayVn`, `max=todayVn+30`), Từ giờ (`09:00..17:00`), Đến giờ (`09:30..17:30`), Mục đích (`1..120` ký tự). Chạy `validateBookingDraft` trước khi gọi `createBooking`; khi gửi giữ nút disabled `Đang lưu...`; nhận lỗi `409` hiển thị thông báo trùng giờ ngay trong modal; hỗ trợ đóng bằng `Esc` và nút `×`.
  - [ ] **Step 2: Tạo `src/components/MyBookingsPanel.tsx`**
    Đặt tại khu vực dưới bảng lịch (có `id="my-bookings-section"` để nút trên `AuthButton` cuộn mượt tới). Nếu chưa đăng nhập: hiển thị thẻ `.rb-panel` mời đăng nhập Google. Nếu đã đăng nhập: hiển thị tab `Đang hoạt động` / `Đã hủy` (Admin có thêm toggle `Tất cả lịch hệ thống`), mỗi lịch có thông tin phòng, ngày, khung giờ, mục đích, nhãn `Đã hủy bởi Admin` nếu `cancelledByRole === "admin"`, và nút `Hủy lịch` kèm xác nhận hai bước tránh bấm nhầm.
  - [ ] **Step 3: Cập nhật `src/App.tsx` và `src/App.css`**
    - Header: thay nút tròn `RB` bằng `<AuthButton />`; nút `Đặt phòng ngay` mở modal đặt phòng (hoặc điều hướng sang `schedule` + mở modal; nếu chưa đăng nhập thì nhắc/mở đăng nhập Google).
    - View `schedule`: thay ngày tĩnh `02/12/2026` bằng `<input type="date">` + nút `< / Hôm nay / >`; thay bảng 5 cột bằng `<ScheduleGrid />`; thay `.rb-panel-grid` bằng `<MyBookingsPanel />`; loại bỏ import `bookings` mẫu cho view `schedule`.
    - Giữ nguyên hoàn toàn các section của view `overview` và `learning`.
    - Thêm CSS vào `src/App.css` cho modal, dropdown auth, sticky column bảng lịch, và layout card `Lịch của tôi` ở `max-width: 640px` / `375px`.
  - [ ] **Step 4: Kiểm tra build, lint và chạy trình duyệt thực tế với `.env.local` trỏ vào Supabase Cloud**
    Run: `npm run lint && npm run build` và khởi động `npm run dev` kiểm tra trực quan trang `overview`, `schedule` (desktop & `375px`), Google login, tạo lịch, reload `F5` kiểm tra persistence, hủy lịch.
    Expected: Không lỗi `oxlint`, không lỗi `tsc`, reload giữ nguyên lịch từ Supabase, giao diện `overview` không bị xô lệch.
  - [ ] **Step 5: Commit**
    Run: `git add src/components/BookingModal.tsx src/components/MyBookingsPanel.tsx src/App.tsx src/App.css && git commit -m "feat(ui): wire BookingModal, MyBookingsPanel and live Supabase schedule into App"`
- **Cách kiểm tra:** `npm run lint && npm run build` + kiểm tra trực tiếp trên browser (`1280px` và `375px`) với dữ liệu thật từ Supabase Cloud.
- **Bằng chứng:** Output `npm run lint` + `npm run build` pass, ảnh chụp/log thao tác tạo lịch → reload `F5` → vẫn hiện lịch → hủy lịch → đặt lại cùng khung giờ thành công; kiểm tra Network tab thấy request tới `functions/v1/bookings` (không có dữ liệu từ `localStorage`).
- **Điều kiện chuyển nghiệm thu:** Toàn bộ luồng UI trên máy local chạy thông suốt với Supabase Cloud, giữ nguyên UI Stitch ở `overview`, hiển thị sạch ở `375px`.

---

### Task 7: Bộ Integration Tests tự động (Đa người dùng, Quyền sở hữu `403`, Trùng giờ & Đồng thời `409`)

- **Mục tiêu:** Viết và chạy bộ integration tests thật bắn vào Supabase Cloud (Auth + Edge Function `bookings` + PostgreSQL) để chứng minh bằng bằng chứng tự động tất cả ca nghiệp vụ khó nhất (`401`, `403`, `409`, liền kề, đặt lại khung đã hủy, Admin hủy hộ, và 2 request song song cùng mili-giây).
- **AC ID:** `AC-01`, `AC-02`, `AC-04`, `AC-05`, `AC-06`, `AC-07`, `AC-08`, `AC-10`, `AC-11`.
- **Input / Output:**
  - *Input:* `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, 1 email test trong `admin_emails`.
  - *Output:* Bộ test tự tạo 2 user test + 1 admin test tạm thời (hoặc dùng tài khoản test chuyên biệt), lấy JWT thật, chạy toàn bộ kịch bản và dọn sạch bản ghi test sau khi hoàn tất.
- **Files:**
  - Create: `tests/integration/roombook.e2e.test.ts`
  - Modify: `package.json` (thêm script `"test:integration": "vitest run tests/integration/roombook.e2e.test.ts"`)
- **Phụ thuộc:**
  - *Consumes:* Task 1 (Schema + RPC + `admin_emails`), Task 2 (Edge Function `bookings`), Task 3 (`toVnIsoString`, `addDaysVn`).
  - *Interfaces Produces:* Báo cáo pass/fail định lượng cho `AC-01` → `AC-11`.
- **Các bước thực hiện:**
  - [ ] **Step 1: Viết bộ integration test trong `tests/integration/roombook.e2e.test.ts`**
    Bao phủ tường minh từng assertion:
    - Chưa token gọi `POST` / `PATCH cancel` → `401`.
    - User A tạo lịch `09:00–10:00` → `201`; đọc lại qua `GET` thấy trong DB (`AC-04`).
    - Sai input (`08:30–09:30`, `09:15–10:15`, `10:00–10:00`, `title: "   "`, ngày quá khứ, `+31 ngày`) → `400`, DB không đổi (`AC-05`).
    - Trùng một phần `09:30–10:30`, trùng khớp `09:00–10:00`, bao chứa `09:00–11:00` (nếu có) → `409`, DB giữ nguyên (`AC-06`).
    - Liền kề `10:00–11:00` cùng phòng và `09:00–10:00` khác phòng → `201` (`AC-07`).
    - **Concurrency:** `Promise.all([create(13:00-14:00 as UserA), create(13:00-14:00 as UserB)])` trên cùng phòng & ngày → kiểm tra mảng status sau sort đúng bằng `[201, 409]` và query DB chỉ có đúng 1 bản ghi `active` (`AC-08`).
    - **Ownership (`403`):** User B gọi `PATCH /cancel` lên lịch của User A → `403`, DB giữ `status === 'active'` (`AC-11`).
    - User A hủy lịch của mình → `200`, `status === 'cancelled'`, sau đó User B đặt lại đúng khung `09:00–10:00` vừa hủy → `201` (`AC-10`).
    - **Admin override:** Admin gọi `PATCH /cancel` lên lịch của User B → `200`, `status === 'cancelled'`, `cancelled_by_role === 'admin'` (`AC-11`).
  - [ ] **Step 2: Chạy test integration với biến môi trường staging/cloud (kiểm chứng pass)**
    Run: `npm run test:integration`
    Expected: Toàn bộ test cases PASS, bản ghi test được cleanup sạch.
  - [ ] **Step 3: Commit file integration test**
    Run: `git add package.json tests/integration/roombook.e2e.test.ts && git commit -m "test(integration): add real Supabase e2e tests for auth, ownership 403, overlap and concurrency 409"`
- **Cách kiểm tra:** Chạy `npm run test:integration` trỏ vào Supabase Cloud; kiểm tra DB sau test không còn rác.
- **Bằng chứng:** Output đầy đủ từ `vitest run tests/integration/roombook.e2e.test.ts` ghi rõ status code thực tế (`[201, 409]` cho concurrency, `403` cho hủy chéo user, `200` cho Admin hủy hộ).
- **Điều kiện chuyển nghiệm thu:** 100% integration tests pass trên Supabase Cloud trước khi deploy chính thức lên Vercel.

---

### Task 8: Deploy Vercel Production, Cấu hình Google OAuth & Nghiệm thu End-to-End

- **Mục tiêu:** Đưa frontend React/Vite lên Vercel Hosting, nối cấu hình Google OAuth Redirect URLs cho tên miền production và thực hiện nghiệm thu toàn bộ `AC-01` → `AC-12` trên URL production thật kèm bảng bằng chứng đầy đủ.
- **AC ID:** `AC-01` → `AC-12`.
- **Input / Output:**
  - *Input:* Quyền project Vercel + Google Cloud Console OAuth + Supabase Auth Redirect URLs + 2 tài khoản Google thật (1 Admin, 1 User thường).
  - *Output:* URL production `https://<app>.vercel.app` chạy thật với Google Sign-In + Supabase Cloud, kèm tài liệu bằng chứng nghiệm thu hoàn chỉnh.
- **Files:**
  - Create: `vercel.json`
  - Create: `docs/superpowers/evidence/roombook-mvp-acceptance.md`
- **Phụ thuộc:**
  - *Consumes:* Toàn bộ Task 1 → Task 7 đã pass.
  - *Interfaces Produces:* Production MVP live + hồ sơ nghiệm thu có thể bàn giao.
- **Các bước thực hiện:**
  - [ ] **Step 1: Tạo `vercel.json` (SPA fallback & build command)**
    Đảm bảo `buildCommand: "npm run build"`, `outputDirectory: "dist"`, rewrite mọi path về `/index.html`.
  - [ ] **Step 2: Cấu hình biến môi trường trên Vercel & Deploy**
    Thiết lập `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` trên Vercel, deploy và kiểm tra URL production trả `200`.
  - [ ] **Step 3: Cập nhật Redirect URLs trên Supabase Auth & Google Cloud Console**
    Thêm URL production Vercel (`https://<app>.vercel.app/**`) vào Supabase Auth → URL Configuration (Site URL & Redirect URLs) và kiểm tra Google OAuth Client ID/Secret hoạt động khi đăng nhập từ URL production.
  - [ ] **Step 4: Nghiệm thu trên URL production thật & ghi `docs/superpowers/evidence/roombook-mvp-acceptance.md`**
    Kiểm tra thực tế từng `AC-01` → `AC-12` trên trình duyệt (desktop & mobile `375px`), kèm Network log, screenshot/output từ `npm test`, `npm run test:integration`, `npm run lint`, `npm run build` và điền đầy đủ bảng Evidence Index (đối chiếu tiêu chuẩn của [05-verification-checklist.md](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/docs/05-verification-checklist.md)).
  - [ ] **Step 5: Commit `vercel.json` và báo cáo nghiệm thu**
    Run: `git add vercel.json docs/superpowers/evidence/roombook-mvp-acceptance.md && git commit -m "chore(deploy): configure Vercel hosting and record MVP acceptance evidence"`
- **Cách kiểm tra:** Chạy `npm run lint && npm run build && npm test`, truy cập URL production thử trọn vòng Đăng nhập Google → Xem lịch → Đặt phòng → `F5` → Hủy lịch → Đăng nhập tài khoản Admin hủy hộ, và kiểm tra không có lỗi Console/Network.
- **Bằng chứng:** Link URL Vercel đang chạy + file [roombook-mvp-acceptance.md](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/docs/superpowers/evidence/roombook-mvp-acceptance.md) ghi rõ từng AC (`Input`, `Mong đợi`, `Quan sát`, `File/Log chứng minh`, `Trạng thái Đạt`).
- **Điều kiện chuyển nghiệm thu (Hoàn tất MVP):** Tất cả 12 AC đều đạt trên URL production, `build`/`lint`/unit/integration test đều pass sau lần sửa code cuối cùng, không dùng dữ liệu mẫu hay `localStorage` cho persistence.
