import { createClient } from "npm:@supabase/supabase-js@2";
import {
  handleBookingsRequest,
  type BookingsGateway,
  type DailyBookingRow,
  type MyBookingRow,
  type RoomRow,
} from "./handler.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const gateway: BookingsGateway = {
  async getUserFromToken(token) {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) return null;
    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    const name =
      (typeof meta.full_name === "string" && meta.full_name) ||
      (typeof meta.name === "string" && meta.name) ||
      data.user.email ||
      "";
    return {
      id: data.user.id,
      email: data.user.email ?? "",
      name,
    };
  },

  async isAdminEmail(email) {
    const { data, error } = await supabaseAdmin.rpc("is_admin_email", {
      p_email: email,
    });
    if (error) throw error;
    return Boolean(data);
  },

  async listActiveRooms() {
    const { data, error } = await supabaseAdmin
      .from("rooms")
      .select("id, name, capacity, location")
      .eq("is_active", true)
      .order("id", { ascending: true });
    if (error) throw error;
    return (data ?? []) as RoomRow[];
  },

  async getDailyBookings(params) {
    const { data, error } = await supabaseAdmin.rpc("get_daily_bookings", {
      p_date: params.date,
      p_room_id: params.roomId,
      p_actor_id: params.actorId,
      p_actor_email: params.actorEmail,
    });
    if (error) throw error;
    return (data ?? []) as DailyBookingRow[];
  },

  async getMyBookings(params) {
    const { data, error } = await supabaseAdmin.rpc("get_my_bookings", {
      p_actor_id: params.actorId,
      p_actor_email: params.actorEmail,
      p_scope: params.scope,
      p_status: params.status,
    });
    if (error) throw error;
    return (data ?? []) as MyBookingRow[];
  },

  async createBookingAtomic(params) {
    const { data, error } = await supabaseAdmin.rpc("create_booking_atomic", {
      p_room_id: params.roomId,
      p_start_at: params.startAt,
      p_end_at: params.endAt,
      p_title: params.title,
      p_user_id: params.userId,
      p_user_email: params.userEmail,
      p_user_name: params.userName,
    });
    if (error) throw error;
    return data as MyBookingRow;
  },

  async cancelBookingAtomic(params) {
    const { data, error } = await supabaseAdmin.rpc("cancel_booking_atomic", {
      p_booking_id: params.bookingId,
      p_actor_id: params.actorId,
      p_actor_email: params.actorEmail,
    });
    if (error) throw error;
    return data as MyBookingRow;
  },
};

Deno.serve((req) => handleBookingsRequest(req, gateway));
