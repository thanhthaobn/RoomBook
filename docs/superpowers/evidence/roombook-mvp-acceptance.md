# RoomBook MVP — Hồ sơ bằng chứng nghiệm thu (AC-01 → AC-12)

**Nhánh triển khai:** `feat/roombook-mvp`  
**Spec:** [2026-12-02-roombook-mvp-design.md](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/docs/superpowers/specs/2026-12-02-roombook-mvp-design.md)  
**Plan:** [2026-12-02-roombook-mvp.md](file:///d:/AI_THUC_CHIEN/RoomBook/project_demo_slot_3_4/docs/superpowers/plans/2026-12-02-roombook-mvp.md)

## 1. Kiểm chứng tự động cục bộ (Đã chạy)

- `npm test`: **27/27 unit tests PASS** (`src/lib/timeSlots.test.ts`, `src/lib/bookingsApi.test.ts`, `src/components/ScheduleGrid.test.ts`, `supabase/functions/bookings/handler.test.ts`)
- `npx oxlint src supabase/functions tests`: **0 errors, 0 warnings**
- `npm run build` (`tsc -b && vite build`): **PASS**

## 2. Nghiệm thu Cloud & Production (Chờ cấu hình credentials ngoài)

| AC ID | Tình huống kiểm chứng | Kết quả mong đợi | Trạng thái | Bằng chứng / Ghi chú |
|---|---|---|---|---|
| AC-01 | Google Sign-In + reload giữ session; chưa login gọi API bị `401` | Đăng nhập thành công; `401` khi thiếu JWT | Chưa chạy Cloud | Chờ đẩy Supabase + Google OAuth |
| AC-02 | Nhận diện Admin từ `admin_emails` | Hiển thị badge Admin và bật `Tất cả lịch hệ thống` | Chưa chạy Cloud | Chờ seed email Admin thật |
| AC-03 | Đọc 3 phòng thật, lọc ngày/phòng, ẩn danh tính công khai | Chỉ hiện mục đích & giờ với khách | Chưa chạy Cloud | Chờ `supabase db push` & `functions deploy` |
| AC-04 | Đặt lịch hợp lệ `09:30–11:00`, `F5` reload vẫn còn | `201` + hiển thị lại từ PostgreSQL | Chưa chạy Cloud | Không dùng `localStorage` |
| AC-05 | Từ chối dữ liệu sai (`08:30`, `09:15`, quá khứ, `+31d`, rỗng) | `400`, DB không đổi | Chưa chạy Cloud | Chạy `npm run test:integration` |
| AC-06 | Trùng một phần / toàn phần / bao chứa | `409`, DB không đổi | Chưa chạy Cloud | Chạy `npm run test:integration` |
| AC-07 | Liền kề `09:00–10:00` + `10:00–11:00` & khác phòng | `201` cả hai | Chưa chạy Cloud | Chạy `npm run test:integration` |
| AC-08 | `Promise.all` 2 request song song cùng phòng/giờ | Đúng `[201, 409]`, 1 bản ghi `active` | Chưa chạy Cloud | Chạy `npm run test:integration` |
| AC-09 | `Lịch của tôi` dưới bảng lịch, phím tắt avatar, giữ Stitch UI ở `375px` | Đủ tính năng, không vỡ layout | Chờ kiểm tra trình duyệt | Kiểm tra trên dev & Vercel URL |
| AC-10 | Chủ lịch hủy trước `start_at`, đặt lại slot vừa hủy | `200` `cancelled`, đặt lại `201` | Chưa chạy Cloud | Chạy `npm run test:integration` |
| AC-11 | User khác hủy -> `403`; Admin hủy hộ -> `200` (`admin`) | `403` giữ nguyên DB; Admin hủy `cancelled` | Chưa chạy Cloud | Chạy `npm run test:integration` |
| AC-12 | Deploy Vercel + Supabase Cloud & smoke test URL thật | Production URL chạy trọn vòng | Chờ cấp Vercel/Supabase | Chạy sau khi có `.env` & token |
