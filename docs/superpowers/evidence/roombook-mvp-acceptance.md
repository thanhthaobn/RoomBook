# RoomBook MVP — Hồ sơ bằng chứng nghiệm thu (AC-01 → AC-12)

**Nhánh triển khai:** `feat/roombook-mvp`  
**Supabase Cloud Project:** `yrpldzrpbsmhfrfktebj` (`https://yrpldzrpbsmhfrfktebj.supabase.co`, region `ap-southeast-2`, Postgres `17.12`)  
**Spec:** [2026-12-02-roombook-mvp-design.md](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/docs/superpowers/specs/2026-12-02-roombook-mvp-design.md)  
**Plan:** [2026-12-02-roombook-mvp.md](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/docs/superpowers/plans/2026-12-02-roombook-mvp.md)

## 1. Kiểm chứng tự động cục bộ & Supabase Cloud (Đã chạy)

- `npm test`: **27/27 unit tests PASS** (`src/lib/timeSlots.test.ts`, `src/lib/bookingsApi.test.ts`, `src/components/ScheduleGrid.test.ts`, `supabase/functions/bookings/handler.test.ts`)
- `npm run test:integration`: **2/2 suites E2E PASS trên Supabase Cloud thật (`25.49s`)** (`tests/integration/roombook.e2e.test.ts`: `AC-01`, `AC-03`–`AC-08`, `AC-10`–`AC-11`, gồm concurrency `Promise.all` `[201, 409]`, cross-user `403`, double-cancel `409`, Admin override `200`, chặn PostgREST `anon`).
- `npx oxlint src supabase/functions tests`: **0 errors, 0 warnings**
- `npm run build` (`tsc -b && vite build`): **PASS**
- **Supabase MCP Migrations (`list_migrations`):** Đã áp dụng `roombook_schema`, `roombook_rpcs`, `roombook_grants_and_extension_schema`, `roombook_service_role_grants`.
- **Supabase Security Advisors (`get_advisors`):** **0 WARN / 0 ERROR** (chỉ còn 2 `INFO` chủ đích `rls_enabled_no_policy` trên `admin_emails` & `bookings` vì đã khóa toàn bộ qua `REVOKE ALL`).
- **SQL Verification (`execute_sql` trong transaction rollback):** PASS toàn bộ assertions: `23P01` trùng giờ, liền kề `10:00–11:00`, ẩn `user_email` công khai, `FORBIDDEN` khi hủy chéo, Admin hủy `cancelled_by_role='admin'`, `CANC_ALREADY`, đặt lại khung đã hủy, `anon` đọc `rooms` >= 3 nhưng bị từ chối `insufficient_privilege` trên `bookings`.
- **Live Edge Function `bookings` (version 1, `ACTIVE`, `verify_jwt: false`):**
  - `GET /functions/v1/bookings?date=2026-12-03` → **HTTP `200`** trả 3 phòng thật từ DB (`Phòng A`, `Phòng B`, `Phòng C`).
  - `POST /functions/v1/bookings` (không JWT) → **HTTP `401 UNAUTHORIZED`**.
  - `GET /rest/v1/bookings?select=*` (anon key trực tiếp) → **HTTP `401` (`42501 permission denied for table bookings`)**.

## 2. Nghiệm thu còn lại (Chờ `SUPABASE_SERVICE_ROLE_KEY`, Google OAuth & Vercel)

| AC ID | Tình huống kiểm chứng | Kết quả mong đợi | Trạng thái | Bằng chứng / Ghi chú |
|---|---|---|---|---|
| AC-01 | Google Sign-In + reload giữ session; chưa login gọi API bị `401` | Đăng nhập thành công; `401` khi thiếu JWT | Đạt phần `401` E2E; chờ sửa `redirect_uri_mismatch` Google | `POST/GET mine/PATCH cancel` không JWT trả `401` trên Cloud |
| AC-02 | Nhận diện Admin từ `admin_emails` | Hiển thị badge Admin và bật `Tất cả lịch hệ thống` | Đạt (E2E Cloud); chờ gán Gmail Admin thật | E2E `adminTestEmail` nhận `isAdmin: true` & `scope=all` `200` |
| AC-03 | Đọc 3 phòng thật, lọc ngày/phòng, ẩn danh tính công khai | Chỉ hiện mục đích & giờ với khách | Đạt (E2E Cloud) | `GET` trả 3 phòng; public row có `userEmail: null`, `userName: null` |
| AC-04 | Đặt lịch hợp lệ `09:30–11:00`, `F5` reload vẫn còn | `201` + hiển thị lại từ PostgreSQL | Đạt API/DB (E2E Cloud); chờ test UI reload | E2E `POST` `201` + `GET` đọc lại từ Postgres |
| AC-05 | Từ chối dữ liệu sai (`08:30`, `09:15`, quá khứ, `+31d`, rỗng) | `400`, DB không đổi | Đạt (Unit + E2E Cloud) | E2E 10 ca input sai đều trả `400` |
| AC-06 | Trùng một phần / toàn phần / bao chứa | `409`, DB không đổi | Đạt (E2E Cloud) | E2E trùng một phần/khớp/bao chứa trả `409` |
| AC-07 | Liền kề `09:00–10:00` + `10:00–11:00` & khác phòng | `201` cả hai | Đạt (E2E Cloud) | E2E liền kề cùng phòng & cùng giờ phòng `b` đều `201` |
| AC-08 | `Promise.all` 2 request song song cùng phòng/giờ | Đúng `[201, 409]`, 1 bản ghi `active` | Đạt (E2E Cloud) | E2E `Promise.all` trả đúng `[201, 409]`, DB có đúng 1 `active` |
| AC-09 | `Lịch của tôi` dưới bảng lịch, phím tắt avatar, giữ Stitch UI ở `375px` | Đủ tính năng, không vỡ layout | Chờ kiểm tra trình duyệt | Kiểm tra trên dev & Vercel URL sau khi Google login xong |
| AC-10 | Chủ lịch hủy trước `start_at`, đặt lại slot vừa hủy | `200` `cancelled`, đặt lại `201` | Đạt (E2E Cloud) | E2E hủy `200`, hủy lần 2 `409` giữ nguyên `cancelled_at`, đặt lại `201` |
| AC-11 | User khác hủy -> `403`; Admin hủy hộ -> `200` (`admin`) | `403` giữ nguyên DB; Admin hủy `cancelled` | Đạt (E2E Cloud) | E2E user B hủy trả `403` giữ `active`; Admin hủy trả `200` (`admin`) |
| AC-12 | Deploy Vercel + Supabase Cloud & smoke test URL thật | Production URL chạy trọn vòng | Supabase đã live; chờ Google OAuth + Vercel | Đã kết nối `.env.local` tới `yrpldzrpbsmhfrfktebj` |
