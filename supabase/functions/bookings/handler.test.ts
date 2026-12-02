import { describe, expect, it, vi } from "vitest";
import { handleBookingsRequest, type BookingsGateway } from "./handler";

function makeGateway(overrides: Partial<BookingsGateway> = {}): BookingsGateway {
  return {
    getUserFromToken: vi.fn().mockResolvedValue(null),
    isAdminEmail: vi.fn().mockResolvedValue(false),
    listActiveRooms: vi.fn().mockResolvedValue([
      { id: "a", name: "Phòng A", capacity: 6, location: "Tầng 2" },
    ]),
    getDailyBookings: vi.fn().mockResolvedValue([]),
    getMyBookings: vi.fn().mockResolvedValue([]),
    createBookingAtomic: vi.fn(),
    cancelBookingAtomic: vi.fn(),
    ...overrides,
  };
}

describe("Edge Function bookings handler", () => {
  it("returns 204 with CORS headers on OPTIONS preflight", async () => {
    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings", {
        method: "OPTIONS",
        headers: { Origin: "https://roombook.vercel.app" },
      }),
      makeGateway(),
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://roombook.vercel.app",
    );
  });

  it("returns 401 when POST /bookings has no Authorization token", async () => {
    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: "a",
          startAt: "2026-12-03T02:00:00Z",
          endAt: "2026-12-03T03:00:00Z",
          title: "Test",
        }),
      }),
      makeGateway(),
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("ignores spoofed userId in POST body and uses JWT user identity", async () => {
    const createBookingAtomic = vi.fn().mockResolvedValue({
      id: "b-1",
      room_id: "a",
      title: "Học nhóm",
      start_at: "2026-12-03T02:00:00Z",
      end_at: "2026-12-03T03:00:00Z",
      status: "active",
      created_at: "2026-12-02T03:00:00Z",
      cancelled_at: null,
      cancelled_by_role: null,
      user_name: "Real User",
      user_email: "real@example.com",
    });

    const gateway = makeGateway({
      getUserFromToken: vi.fn().mockResolvedValue({
        id: "jwt-user-id",
        email: "real@example.com",
        name: "Real User",
      }),
      createBookingAtomic,
    });

    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-jwt",
        },
        body: JSON.stringify({
          userId: "spoofed-user-id",
          roomId: "a",
          startAt: "2026-12-03T02:00:00Z",
          endAt: "2026-12-03T03:00:00Z",
          title: "Học nhóm",
        }),
      }),
      gateway,
    );

    expect(res.status).toBe(201);
    expect(createBookingAtomic).toHaveBeenCalledWith({
      roomId: "a",
      startAt: "2026-12-03T02:00:00Z",
      endAt: "2026-12-03T03:00:00Z",
      title: "Học nhóm",
      userId: "jwt-user-id",
      userEmail: "real@example.com",
      userName: "Real User",
    });
    const body = await res.json();
    expect(body.booking.roomId).toBe("a");
    expect(body.booking.isMine).toBe(true);
  });

  it("maps PostgreSQL 23P01 exclusion_violation to HTTP 409", async () => {
    const gateway = makeGateway({
      getUserFromToken: vi.fn().mockResolvedValue({
        id: "u1",
        email: "u1@example.com",
        name: "U1",
      }),
      createBookingAtomic: vi.fn().mockRejectedValue({
        code: "23P01",
        message: "conflicting key value violates exclusion constraint",
      }),
    });

    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer jwt",
        },
        body: JSON.stringify({
          roomId: "a",
          startAt: "2026-12-03T02:00:00Z",
          endAt: "2026-12-03T03:00:00Z",
          title: "Overlap",
        }),
      }),
      gateway,
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("BOOKING_CONFLICT");
  });

  it("maps FORBIDDEN error on PATCH /bookings/:id/cancel to HTTP 403", async () => {
    const gateway = makeGateway({
      getUserFromToken: vi.fn().mockResolvedValue({
        id: "u2",
        email: "u2@example.com",
        name: "U2",
      }),
      cancelBookingAtomic: vi.fn().mockRejectedValue({
        code: "P0001",
        message: "FORBIDDEN",
      }),
    });

    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings/550e8400-e29b-41d4-a716-446655440000/cancel", {
        method: "PATCH",
        headers: { Authorization: "Bearer jwt" },
      }),
      gateway,
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("FORBIDDEN");
  });

  it("returns 403 when non-admin calls GET /bookings/mine?scope=all", async () => {
    const gateway = makeGateway({
      getUserFromToken: vi.fn().mockResolvedValue({
        id: "u1",
        email: "u1@example.com",
        name: "U1",
      }),
      isAdminEmail: vi.fn().mockResolvedValue(false),
    });

    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings/mine?scope=all", {
        method: "GET",
        headers: { Authorization: "Bearer jwt" },
      }),
      gateway,
    );

    expect(res.status).toBe(403);
  });

  it("returns 200 public schedule with camelCase DTOs and respects date param", async () => {
    const gateway = makeGateway({
      getDailyBookings: vi.fn().mockResolvedValue([
        {
          id: "b1",
          room_id: "a",
          title: "Nhóm AI",
          start_at: "2026-12-03T02:00:00Z",
          end_at: "2026-12-03T03:00:00Z",
          status: "active",
          is_mine: false,
          user_name: null,
          user_email: null,
        },
      ]),
    });

    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings?date=2026-12-03&roomId=a"),
      gateway,
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.rooms).toHaveLength(1);
    expect(body.isAdmin).toBe(false);
    expect(body.bookings[0]).toEqual({
      id: "b1",
      roomId: "a",
      title: "Nhóm AI",
      startAt: "2026-12-03T02:00:00Z",
      endAt: "2026-12-03T03:00:00Z",
      status: "active",
      isMine: false,
      userName: null,
      userEmail: null,
    });
  });

  it("returns 400 VALIDATION_ERROR for non-existent calendar date like 2026-02-31", async () => {
    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings?date=2026-02-31"),
      makeGateway(),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 VALIDATION_ERROR when POST body is JSON null or array", async () => {
    const gateway = makeGateway({
      getUserFromToken: vi.fn().mockResolvedValue({
        id: "u1",
        email: "u1@example.com",
        name: "U1",
      }),
    });

    for (const rawBody of ["null", "[]", "123"]) {
      const res = await handleBookingsRequest(
        new Request("https://edge.test/bookings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer jwt",
          },
          body: rawBody,
        }),
        gateway,
      );
      expect(res.status).toBe(400);
    }
  });

  it("returns 400 VALIDATION_ERROR for invalid startAt timestamp or PG 22007/22008", async () => {
    const gateway = makeGateway({
      getUserFromToken: vi.fn().mockResolvedValue({
        id: "u1",
        email: "u1@example.com",
        name: "U1",
      }),
      createBookingAtomic: vi.fn().mockRejectedValue({
        code: "22008",
        message: "date/time field value out of range",
      }),
    });

    const badStringRes = await handleBookingsRequest(
      new Request("https://edge.test/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer jwt",
        },
        body: JSON.stringify({
          roomId: "a",
          startAt: "not-a-date",
          endAt: "2026-12-03T10:00:00+07:00",
          title: "Test",
        }),
      }),
      gateway,
    );
    expect(badStringRes.status).toBe(400);

    const pgOverflowRes = await handleBookingsRequest(
      new Request("https://edge.test/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer jwt",
        },
        body: JSON.stringify({
          roomId: "a",
          startAt: "2026-12-03T09:00:00+07:00",
          endAt: "2026-12-03T10:00:00+07:00",
          title: "Test",
        }),
      }),
      gateway,
    );
    expect(pgOverflowRes.status).toBe(400);
  });

  it("maps CANC_ALREADY to 409, PAST_CANCEL to 400, NOT_FOUND to 404, bad UUID to 400", async () => {
    const baseUser = vi.fn().mockResolvedValue({
      id: "u1",
      email: "u1@example.com",
      name: "U1",
    });

    const badUuid = await handleBookingsRequest(
      new Request("https://edge.test/bookings/not-uuid/cancel", {
        method: "PATCH",
        headers: { Authorization: "Bearer jwt" },
      }),
      makeGateway({ getUserFromToken: baseUser }),
    );
    expect(badUuid.status).toBe(400);

    const already = await handleBookingsRequest(
      new Request("https://edge.test/bookings/550e8400-e29b-41d4-a716-446655440000/cancel", {
        method: "PATCH",
        headers: { Authorization: "Bearer jwt" },
      }),
      makeGateway({
        getUserFromToken: baseUser,
        cancelBookingAtomic: vi.fn().mockRejectedValue({ code: "P0001", message: "CANC_ALREADY" }),
      }),
    );
    expect(already.status).toBe(409);

    const past = await handleBookingsRequest(
      new Request("https://edge.test/bookings/550e8400-e29b-41d4-a716-446655440000/cancel", {
        method: "PATCH",
        headers: { Authorization: "Bearer jwt" },
      }),
      makeGateway({
        getUserFromToken: baseUser,
        cancelBookingAtomic: vi.fn().mockRejectedValue({ code: "P0001", message: "PAST_CANCEL" }),
      }),
    );
    expect(past.status).toBe(400);

    const notFound = await handleBookingsRequest(
      new Request("https://edge.test/bookings/550e8400-e29b-41d4-a716-446655440000/cancel", {
        method: "PATCH",
        headers: { Authorization: "Bearer jwt" },
      }),
      makeGateway({
        getUserFromToken: baseUser,
        cancelBookingAtomic: vi.fn().mockRejectedValue({ code: "P0002", message: "NOT_FOUND" }),
      }),
    );
    expect(notFound.status).toBe(404);
  });

  it("includes CORS headers when getUserFromToken throws unexpectedly", async () => {
    const res = await handleBookingsRequest(
      new Request("https://edge.test/bookings", {
        method: "GET",
        headers: {
          Origin: "https://roombook.vercel.app",
          Authorization: "Bearer bad",
        },
      }),
      makeGateway({
        getUserFromToken: vi.fn().mockRejectedValue(new Error("Auth outage")),
      }),
    );
    expect(res.status).toBe(500);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://roombook.vercel.app",
    );
  });
});
