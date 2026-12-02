GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON TABLE public.rooms TO anon, authenticated;
GRANT ALL ON TABLE public.rooms, public.bookings, public.admin_emails TO service_role;
CREATE SCHEMA IF NOT EXISTS extensions;
ALTER EXTENSION btree_gist SET SCHEMA extensions;
