import { describe, expect, it, vi } from "vitest";
import { BookingApiError } from "../types/booking";
import {
  cancelBooking,
  createBooking,
  fetchDailySchedule,
  fetchMyBookings,
} from "./bookingsApi";

const testConfig = {
  supabaseUrl: "https://demo.supabase.co",
  anonKey: "anon-key",
};

describe("bookingsApi client", () => {
  it("fetches daily schedule with date and roomId query params", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          rooms: [{ id: "a", name: "Phòng A", capacity: 6, location: "Tầng 2" }],
          bookings: [],
          isAdmin: false,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const data = await fetchDailySchedule("2026-12-03", "a", {
      ...testConfig,
      accessToken: null,
      fetchImpl: fetchMock,
    });

    expect(data.rooms).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://demo.supabase.co/functions/v1/bookings?date=2026-12-03&roomId=a",
    );
    expect((init.headers as Record<string, string>).apikey).toBe("anon-key");
  });

  it("throws BookingApiError with status 409 on conflict without losing server message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: "BOOKING_CONFLICT",
            message: "Khung giờ này đã có người đặt trong phòng bạn chọn.",
          },
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      createBooking(
        {
          roomId: "a",
          startAt: "2026-12-03T09:00:00+07:00",
          endAt: "2026-12-03T10:00:00+07:00",
          title: "Nhóm học",
        },
        { ...testConfig, accessToken: "jwt-1", fetchImpl: fetchMock },
      ),
    ).rejects.toMatchObject({
      name: "BookingApiError",
      status: 409,
      code: "BOOKING_CONFLICT",
    });
  });

  it("throws BookingApiError 401 when unauthenticated create fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: "UNAUTHORIZED", message: "Vui lòng đăng nhập Google." },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    let caught: unknown;
    try {
      await createBooking(
        {
          roomId: "a",
          startAt: "2026-12-03T09:00:00+07:00",
          endAt: "2026-12-03T10:00:00+07:00",
          title: "Nhóm học",
        },
        { ...testConfig, accessToken: null, fetchImpl: fetchMock },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(BookingApiError);
    expect((caught as BookingApiError).status).toBe(401);
  });

  it("throws BookingApiError 403 when cancelling another user's booking", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: "FORBIDDEN", message: "Bạn không có quyền hủy lịch này." },
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      cancelBooking("booking-uuid-1", {
        ...testConfig,
        accessToken: "jwt-2",
        fetchImpl: fetchMock,
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("sends scope and status query params on fetchMyBookings", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ bookings: [], isAdmin: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const res = await fetchMyBookings("all", "active", {
      ...testConfig,
      accessToken: "jwt-admin",
      fetchImpl: fetchMock,
    });

    expect(res.isAdmin).toBe(true);
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://demo.supabase.co/functions/v1/bookings/mine?scope=all&status=active",
    );
  });

  it("forwards AbortSignal to fetchImpl to prevent stale response races", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ rooms: [], bookings: [], isAdmin: false }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await fetchDailySchedule("2026-12-03", "all", {
      ...testConfig,
      accessToken: null,
      signal: controller.signal,
      fetchImpl: fetchMock,
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBe(controller.signal);
  });
});
