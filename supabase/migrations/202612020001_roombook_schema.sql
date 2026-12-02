-- RoomBook MVP Schema: rooms, admin_emails, bookings with EXCLUDE overlap lock and strict RLS.

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS public.rooms (
  id text PRIMARY KEY,
  name text NOT NULL,
  capacity integer NOT NULL CHECK (capacity > 0),
  location text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_emails (
  email text PRIMARY KEY CHECK (email = lower(trim(email)) AND length(trim(email)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id text NOT NULL REFERENCES public.rooms(id),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  time_range tstzrange GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz NULL,
  cancelled_by uuid NULL,
  cancelled_by_role text NULL CHECK (
    cancelled_by_role IS NULL OR cancelled_by_role IN ('owner', 'admin')
  ),
  CONSTRAINT bookings_end_after_start CHECK (end_at > start_at),
  CONSTRAINT bookings_no_active_overlap EXCLUDE USING gist (
    room_id WITH =,
    time_range WITH &&
  ) WHERE (status = 'active')
);

CREATE INDEX IF NOT EXISTS bookings_room_active_start_idx
  ON public.bookings (room_id, start_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS bookings_user_created_idx
  ON public.bookings (user_id, created_at DESC);

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active rooms" ON public.rooms;
CREATE POLICY "Public read active rooms"
  ON public.rooms
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- Lock down direct PostgREST access to bookings and admin_emails; all reads/writes go via Edge Function + RPCs.
REVOKE ALL ON TABLE public.bookings FROM anon, authenticated;
REVOKE ALL ON TABLE public.admin_emails FROM anon, authenticated;

-- Seed default rooms matching src/data.ts
INSERT INTO public.rooms (id, name, capacity, location, is_active)
VALUES
  ('a', 'Phòng A', 6, 'Tầng 2', true),
  ('b', 'Phòng B', 10, 'Tầng 2', true),
  ('c', 'Phòng C', 4, 'Tầng 3', true)
ON CONFLICT (id) DO NOTHING;
