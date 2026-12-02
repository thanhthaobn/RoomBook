-- RoomBook MVP Atomic RPCs with Asia/Ho_Chi_Minh timezone enforcement and ownership checks.

CREATE OR REPLACE FUNCTION public.is_admin_email(p_email text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_emails
    WHERE email = lower(trim(COALESCE(p_email, '')))
  );
$$;

CREATE OR REPLACE FUNCTION public.get_daily_bookings(
  p_date date,
  p_room_id text DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL,
  p_actor_email text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  room_id text,
  title text,
  start_at timestamptz,
  end_at timestamptz,
  status text,
  is_mine boolean,
  user_name text,
  user_email text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_day_start timestamptz := (p_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');
  v_day_end timestamptz := ((p_date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');
  v_is_admin boolean := public.is_admin_email(p_actor_email);
BEGIN
  RETURN QUERY
  SELECT
    b.id,
    b.room_id,
    b.title,
    b.start_at,
    b.end_at,
    b.status,
    (p_actor_id IS NOT NULL AND b.user_id = p_actor_id) AS is_mine,
    CASE
      WHEN v_is_admin OR (p_actor_id IS NOT NULL AND b.user_id = p_actor_id) THEN b.user_name
      ELSE NULL
    END AS user_name,
    CASE
      WHEN v_is_admin OR (p_actor_id IS NOT NULL AND b.user_id = p_actor_id) THEN b.user_email
      ELSE NULL
    END AS user_email
  FROM public.bookings b
  WHERE b.status = 'active'
    AND b.start_at < v_day_end
    AND b.end_at > v_day_start
    AND (p_room_id IS NULL OR p_room_id = 'all' OR b.room_id = p_room_id)
  ORDER BY b.room_id ASC, b.start_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_bookings(
  p_actor_id uuid,
  p_actor_email text,
  p_scope text DEFAULT 'mine',
  p_status text DEFAULT 'all'
)
RETURNS TABLE (
  id uuid,
  room_id text,
  room_name text,
  room_location text,
  title text,
  start_at timestamptz,
  end_at timestamptz,
  status text,
  created_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by_role text,
  is_mine boolean,
  user_name text,
  user_email text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_admin boolean := public.is_admin_email(p_actor_email);
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  IF p_scope = 'all' AND NOT v_is_admin THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  SELECT
    b.id,
    b.room_id,
    r.name AS room_name,
    r.location AS room_location,
    b.title,
    b.start_at,
    b.end_at,
    b.status,
    b.created_at,
    b.cancelled_at,
    b.cancelled_by_role,
    (b.user_id = p_actor_id) AS is_mine,
    b.user_name,
    b.user_email
  FROM public.bookings b
  JOIN public.rooms r ON r.id = b.room_id
  WHERE (p_scope = 'all' OR b.user_id = p_actor_id)
    AND (p_status = 'all' OR b.status = p_status)
  ORDER BY b.start_at DESC, b.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_room_id text,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_title text,
  p_user_id uuid,
  p_user_email text,
  p_user_name text DEFAULT ''
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_title text := trim(COALESCE(p_title, ''));
  v_start_vn timestamp;
  v_end_vn timestamp;
  v_today_vn date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_room_exists boolean;
  v_row public.bookings;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.rooms WHERE id = p_room_id AND is_active = true
  ) INTO v_room_exists;

  IF NOT v_room_exists THEN
    RAISE EXCEPTION 'INVALID_ROOM' USING ERRCODE = 'P0001';
  END IF;

  IF length(v_clean_title) < 1 OR length(v_clean_title) > 120 THEN
    RAISE EXCEPTION 'INVALID_TITLE' USING ERRCODE = 'P0001';
  END IF;

  IF p_start_at IS NULL OR p_end_at IS NULL OR p_end_at <= p_start_at THEN
    RAISE EXCEPTION 'INVALID_TIME_RANGE' USING ERRCODE = 'P0001';
  END IF;

  v_start_vn := p_start_at AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_end_vn := p_end_at AT TIME ZONE 'Asia/Ho_Chi_Minh';

  IF v_start_vn::date <> v_end_vn::date THEN
    RAISE EXCEPTION 'CROSS_DAY_NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;

  IF EXTRACT(SECOND FROM v_start_vn) <> 0
     OR EXTRACT(SECOND FROM v_end_vn) <> 0
     OR EXTRACT(MINUTE FROM v_start_vn)::int NOT IN (0, 30)
     OR EXTRACT(MINUTE FROM v_end_vn)::int NOT IN (0, 30) THEN
    RAISE EXCEPTION 'INVALID_SLOT_INCREMENT' USING ERRCODE = 'P0001';
  END IF;

  IF v_start_vn::time < TIME '09:00' OR v_end_vn::time > TIME '17:30' THEN
    RAISE EXCEPTION 'OUTSIDE_OPERATING_HOURS' USING ERRCODE = 'P0001';
  END IF;

  IF p_start_at < now() THEN
    RAISE EXCEPTION 'PAST_BOOKING_NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;

  IF v_start_vn::date > (v_today_vn + 30) THEN
    RAISE EXCEPTION 'MAX_ADVANCE_DAYS_EXCEEDED' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.bookings (
    room_id,
    user_id,
    user_email,
    user_name,
    title,
    start_at,
    end_at,
    status
  )
  VALUES (
    p_room_id,
    p_user_id,
    lower(trim(COALESCE(p_user_email, ''))),
    trim(COALESCE(p_user_name, '')),
    v_clean_title,
    p_start_at,
    p_end_at,
    'active'
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_booking_atomic(
  p_booking_id uuid,
  p_actor_id uuid,
  p_actor_email text
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_booking public.bookings;
  v_is_admin boolean := public.is_admin_email(p_actor_email);
  v_is_owner boolean;
  v_updated public.bookings;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  v_is_owner := (v_booking.user_id = p_actor_id);
  IF NOT v_is_owner AND NOT v_is_admin THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = 'P0001';
  END IF;

  IF v_booking.status <> 'active' THEN
    RAISE EXCEPTION 'CANC_ALREADY' USING ERRCODE = 'P0001';
  END IF;

  IF v_is_admin AND NOT v_is_owner THEN
    IF now() >= v_booking.end_at THEN
      RAISE EXCEPTION 'PAST_CANCEL' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    IF now() >= v_booking.start_at THEN
      RAISE EXCEPTION 'PAST_CANCEL' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE public.bookings
  SET
    status = 'cancelled',
    cancelled_at = now(),
    cancelled_by = p_actor_id,
    cancelled_by_role = CASE WHEN v_is_owner THEN 'owner' ELSE 'admin' END
  WHERE id = p_booking_id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin_email(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_daily_bookings(date, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_my_bookings(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_booking_atomic(text, timestamptz, timestamptz, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_booking_atomic(uuid, uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_admin_email(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_daily_bookings(date, text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_my_bookings(uuid, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_booking_atomic(text, timestamptz, timestamptz, text, uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, uuid, text) TO service_role;
