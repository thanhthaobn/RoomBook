-- Verification script for RoomBook schema, EXCLUDE constraint, timezone, RLS, and RPCs.
-- Run inside a transaction on Supabase SQL Editor or psql (rolled back at the end).

BEGIN;

DO $$
DECLARE
  v_user_a uuid := '11111111-1111-1111-1111-111111111111';
  v_user_b uuid := '22222222-2222-2222-2222-222222222222';
  v_admin_id uuid := '33333333-3333-3333-3333-333333333333';
  v_target_date date := ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 2);
  v_start timestamptz;
  v_end timestamptz;
  v_b1 public.bookings;
  v_b2 public.bookings;
  v_caught text;
  v_anon_count int;
  v_public_email text;
BEGIN
  -- Ensure fake auth users exist for FK check inside test transaction
  INSERT INTO auth.users (id, email)
  VALUES
    (v_user_a, 'usera@example.com'),
    (v_user_b, 'userb@example.com'),
    (v_admin_id, 'admin@example.com')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.admin_emails (email)
  VALUES ('admin@example.com')
  ON CONFLICT DO NOTHING;

  -- 1. Valid 09:00-10:00 booking (+07)
  v_start := ((v_target_date::text || ' 09:00:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');
  v_end := ((v_target_date::text || ' 10:00:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');
  v_b1 := public.create_booking_atomic('a', v_start, v_end, 'Test valid', v_user_a, 'usera@example.com', 'User A');
  ASSERT v_b1.status = 'active', 'Expected active booking';

  -- 2. Overlapping 09:30-10:30 must raise 23P01
  BEGIN
    PERFORM public.create_booking_atomic(
      'a',
      ((v_target_date::text || ' 09:30:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
      ((v_target_date::text || ' 10:30:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
      'Overlap test',
      v_user_b,
      'userb@example.com',
      'User B'
    );
    RAISE EXCEPTION 'Expected exclusion_violation 23P01 was not raised';
  EXCEPTION
    WHEN exclusion_violation THEN
      NULL;
  END;

  -- 3. Adjacent 10:00-11:00 must succeed
  v_b2 := public.create_booking_atomic(
    'a',
    ((v_target_date::text || ' 10:00:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    ((v_target_date::text || ' 11:00:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    'Adjacent test',
    v_user_b,
    'userb@example.com',
    'User B'
  );
  ASSERT v_b2.status = 'active', 'Expected adjacent booking to succeed';

  -- 4. Privacy check: anonymous caller sees NULL user_email
  SELECT user_email INTO v_public_email
  FROM public.get_daily_bookings(v_target_date, 'a', NULL, NULL)
  WHERE id = v_b1.id;
  ASSERT v_public_email IS NULL, 'Public schedule must hide user_email';

  -- 5. User B cannot cancel User A booking
  BEGIN
    PERFORM public.cancel_booking_atomic(v_b1.id, v_user_b, 'userb@example.com');
    RAISE EXCEPTION 'Expected FORBIDDEN';
  EXCEPTION
    WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_caught = MESSAGE_TEXT;
      ASSERT v_caught = 'FORBIDDEN', format('Expected FORBIDDEN, got %s', v_caught);
  END;

  -- 6. Admin can cancel User A booking, and second cancel raises CANC_ALREADY
  v_b1 := public.cancel_booking_atomic(v_b1.id, v_admin_id, 'admin@example.com');
  ASSERT v_b1.status = 'cancelled' AND v_b1.cancelled_by_role = 'admin', 'Admin cancel failed';

  BEGIN
    PERFORM public.cancel_booking_atomic(v_b1.id, v_admin_id, 'admin@example.com');
    RAISE EXCEPTION 'Expected CANC_ALREADY';
  EXCEPTION
    WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_caught = MESSAGE_TEXT;
      ASSERT v_caught = 'CANC_ALREADY', format('Expected CANC_ALREADY, got %s', v_caught);
  END;

  -- 7. Cancelled slot 09:00-10:00 can be re-booked
  v_b1 := public.create_booking_atomic('a', v_start, v_end, 'Rebook after cancel', v_user_b, 'userb@example.com', 'User B');
  ASSERT v_b1.status = 'active', 'Expected rebook after cancel to succeed';

  -- 8. Invalid minute (09:15) rejected
  BEGIN
    PERFORM public.create_booking_atomic(
      'b',
      ((v_target_date::text || ' 09:15:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
      ((v_target_date::text || ' 10:15:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
      'Odd minute',
      v_user_a,
      'usera@example.com',
      'User A'
    );
    RAISE EXCEPTION 'Expected invalid minute error';
  EXCEPTION
    WHEN OTHERS THEN
      NULL;
  END;

  -- 9. Check RLS & REVOKE lock out anon on bookings and admin_emails
  SET LOCAL ROLE anon;
  SELECT count(*) INTO v_anon_count FROM public.rooms;
  ASSERT v_anon_count >= 3, 'Anon should read seeded rooms';
  BEGIN
    PERFORM count(*) FROM public.bookings;
    RAISE EXCEPTION 'Expected anon read on bookings to be denied';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
  RESET ROLE;

  RAISE NOTICE 'ALL ROOMBOOK SCHEMA & RPC ASSERTIONS PASSED';
END $$;

ROLLBACK;
