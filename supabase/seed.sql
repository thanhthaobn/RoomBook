-- RoomBook MVP seed data
INSERT INTO public.rooms (id, name, capacity, location, is_active)
VALUES
  ('a', 'Phòng A', 6, 'Tầng 2', true),
  ('b', 'Phòng B', 10, 'Tầng 2', true),
  ('c', 'Phòng C', 4, 'Tầng 3', true)
ON CONFLICT (id) DO NOTHING;

-- Replace with real initial Admin Google email(s) at deploy time:
-- INSERT INTO public.admin_emails (email) VALUES ('admin@example.com') ON CONFLICT DO NOTHING;
