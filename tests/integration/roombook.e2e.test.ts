import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDaysVn, getTodayVnDate, toVnIsoString } from "../../src/lib/timeSlots";

function loadEnvFallback() {
  for (const file of [".env.local", ".env"]) {
    const full = resolve(process.cwd(), file);
    if (!existsSync(full)) continue;
    const content = readFileSync(full, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

loadEnvFallback();

const SUPABASE_URL = (process.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

describe("RoomBook Supabase Cloud E2E Integration", () => {
  const createdUserIds: string[] = [];
  const createdBookingIds: string[] = [];
  let adminTestEmail = "";

  let userAToken = "";
  let userBToken = "";
  let adminToken = "";
  let testDate = "";

  const endpointBase = `${SUPABASE_URL}/functions/v1/bookings`;

  async function callApi(
    path: string,
    init: RequestInit,
    token?: string,
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const headers: Record<string, string> = {
      apikey: SUPABASE_ANON_KEY,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${endpointBase}${path}`, { ...init, headers });
    const body = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body };
  }

  beforeAll(async () => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(
        "Missing VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY for Supabase integration tests.",
      );
    }

    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const password = `RoomBookTest!${suffix}`;
    const emailA = `e2e-user-a-${suffix}@example.com`;
    const emailB = `e2e-user-b-${suffix}@example.com`;
    adminTestEmail = `e2e-admin-${suffix}@example.com`;

    for (const [email, name] of [
      [emailA, "E2E User A"],
      [emailB, "E2E User B"],
      [adminTestEmail, "E2E Admin"],
    ] as const) {
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name },
      });
      if (error || !data.user) {
        throw new Error(`Failed to provision test user ${email}: ${error?.message}`);
      }
      createdUserIds.push(data.user.id);
    }

    const { error: adminInsertErr } = await adminClient
      .from("admin_emails")
      .insert({ email: adminTestEmail });
    if (adminInsertErr) {
      throw new Error(`Failed to seed test admin email: ${adminInsertErr.message}`);
    }

    const signIn = async (email: string) => {
      const { data, error } = await anonClient.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.session?.access_token) {
        throw new Error(`Failed to sign in ${email}: ${error?.message}`);
      }
      return data.session.access_token;
    };

    [userAToken, userBToken, adminToken] = await Promise.all([
      signIn(emailA),
      signIn(emailB),
      signIn(adminTestEmail),
    ]);

    testDate = addDaysVn(getTodayVnDate(), 5);
  });

  afterAll(async () => {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (createdBookingIds.length > 0) {
      await adminClient.from("bookings").delete().in("id", createdBookingIds);
    }
    if (adminTestEmail) {
      await adminClient.from("admin_emails").delete().eq("email", adminTestEmail);
    }
    for (const uid of createdUserIds) {
      await adminClient.auth.admin.deleteUser(uid);
    }
  });

  it("AC-01 & AC-03: rejects unauthenticated writes/mine with 401 and blocks direct PostgREST table reads", async () => {
    const unauthPost = await callApi("", {
      method: "POST",
      body: JSON.stringify({
        roomId: "a",
        startAt: toVnIsoString(testDate, "09:00"),
        endAt: toVnIsoString(testDate, "10:00"),
        title: "Unauth attempt",
      }),
    });
    expect(unauthPost.status).toBe(401);

    const unauthMine = await callApi("/mine", { method: "GET" });
    expect(unauthMine.status).toBe(401);

    const unauthCancel = await callApi(
      "/550e8400-e29b-41d4-a716-446655440000/cancel",
      { method: "PATCH" },
    );
    expect(unauthCancel.status).toBe(401);

    // Direct PostgREST table access with anon key must be denied on bookings & admin_emails
    const anonBookingsRes = await fetch(`${SUPABASE_URL}/rest/v1/bookings?select=*`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    });
    expect([401, 403]).toContain(anonBookingsRes.status);

    const anonAdminsRes = await fetch(`${SUPABASE_URL}/rest/v1/admin_emails?select=*`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    });
    expect([401, 403]).toContain(anonAdminsRes.status);

    const publicGet = await callApi(`?date=${testDate}&roomId=all`, {
      method: "GET",
    });
    expect(publicGet.status).toBe(200);
    expect(Array.isArray(publicGet.body.rooms)).toBe(true);
    expect((publicGet.body.rooms as unknown[]).length).toBeGreaterThanOrEqual(3);
  });

  it("AC-04..AC-08 & AC-10..AC-11: executes full booking, validation, overlap, concurrency, ownership 403, cancel and admin override", async () => {
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 1. AC-04: User A creates 09:00-10:00 on room a; public GET must hide User A's email/name
    const createA = await callApi(
      "",
      {
        method: "POST",
        body: JSON.stringify({
          roomId: "a",
          startAt: toVnIsoString(testDate, "09:00"),
          endAt: toVnIsoString(testDate, "10:00"),
          title: "E2E User A Session",
        }),
      },
      userAToken,
    );
    expect(createA.status).toBe(201);
    const bookingA = createA.body.booking as { id: string; status: string };
    createdBookingIds.push(bookingA.id);
    expect(bookingA.status).toBe("active");

    const publicAfterA = await callApi(`?date=${testDate}&roomId=a`, {
      method: "GET",
    });
    expect(publicAfterA.status).toBe(200);
    const publicRow = (publicAfterA.body.bookings as Array<Record<string, unknown>>).find(
      (b) => b.id === bookingA.id,
    );
    expect(publicRow).toBeDefined();
    expect(publicRow?.userEmail).toBeNull();
    expect(publicRow?.userName).toBeNull();
    expect(publicRow?.isMine).toBe(false);

    // 2. AC-05: Reject invalid inputs (400) and verify DB count does not change
    const invalidPayloads = [
      { startAt: toVnIsoString(testDate, "08:30"), endAt: toVnIsoString(testDate, "09:30"), title: "Early" },
      { startAt: toVnIsoString(testDate, "17:00"), endAt: toVnIsoString(testDate, "18:00"), title: "After 17:30" },
      { startAt: toVnIsoString(testDate, "09:15"), endAt: toVnIsoString(testDate, "10:15"), title: "Odd minute" },
      { startAt: `${testDate}T09:00:15+07:00`, endAt: `${testDate}T10:00:15+07:00`, title: "Odd seconds" },
      { startAt: toVnIsoString(testDate, "17:00"), endAt: toVnIsoString(addDaysVn(testDate, 1), "09:30"), title: "Cross day" },
      { startAt: toVnIsoString(testDate, "10:00"), endAt: toVnIsoString(testDate, "10:00"), title: "Zero length" },
      { startAt: toVnIsoString(testDate, "11:00"), endAt: toVnIsoString(testDate, "12:00"), title: "   " },
      { startAt: toVnIsoString(testDate, "11:00"), endAt: toVnIsoString(testDate, "12:00"), title: "x".repeat(121) },
    ];
    for (const bad of invalidPayloads) {
      const res = await callApi(
        "",
        {
          method: "POST",
          body: JSON.stringify({
            roomId: "a",
            startAt: bad.startAt,
            endAt: bad.endAt,
            title: bad.title,
          }),
        },
        userAToken,
      );
      expect(res.status).toBe(400);
    }

    const badCalendarRes = await callApi("?date=2026-02-31", { method: "GET" });
    expect(badCalendarRes.status).toBe(400);

    const tooFarDate = addDaysVn(getTodayVnDate(), 31);
    const tooFarRes = await callApi(
      "",
      {
        method: "POST",
        body: JSON.stringify({
          roomId: "a",
          startAt: toVnIsoString(tooFarDate, "10:00"),
          endAt: toVnIsoString(tooFarDate, "11:00"),
          title: "Too far",
        }),
      },
      userAToken,
    );
    expect(tooFarRes.status).toBe(400);

    // 3. AC-06: Partial overlap, exact duplicate, and containment rejected with 409
    for (const overlap of [
      { start: "09:30", end: "10:30" },
      { start: "09:00", end: "10:00" },
      { start: "09:00", end: "11:00" },
    ]) {
      const overlapRes = await callApi(
        "",
        {
          method: "POST",
          body: JSON.stringify({
            roomId: "a",
            startAt: toVnIsoString(testDate, overlap.start),
            endAt: toVnIsoString(testDate, overlap.end),
            title: "Overlap",
          }),
        },
        userBToken,
      );
      expect(overlapRes.status).toBe(409);
    }

    // 4. AC-07: Adjacent 10:00-11:00 allowed (201) and other room 09:00-10:00 allowed (201)
    const adjacentRes = await callApi(
      "",
      {
        method: "POST",
        body: JSON.stringify({
          roomId: "a",
          startAt: toVnIsoString(testDate, "10:00"),
          endAt: toVnIsoString(testDate, "11:00"),
          title: "Adjacent",
        }),
      },
      userBToken,
    );
    expect(adjacentRes.status).toBe(201);
    createdBookingIds.push((adjacentRes.body.booking as { id: string }).id);

    const otherRoomRes = await callApi(
      "",
      {
        method: "POST",
        body: JSON.stringify({
          roomId: "b",
          startAt: toVnIsoString(testDate, "09:00"),
          endAt: toVnIsoString(testDate, "10:00"),
          title: "Room B same hour",
        }),
      },
      userBToken,
    );
    expect(otherRoomRes.status).toBe(201);
    createdBookingIds.push((otherRoomRes.body.booking as { id: string }).id);

    // 5. AC-08: Concurrency race on 13:00-14:00 room a
    const [race1, race2] = await Promise.all([
      callApi(
        "",
        {
          method: "POST",
          body: JSON.stringify({
            roomId: "a",
            startAt: toVnIsoString(testDate, "13:00"),
            endAt: toVnIsoString(testDate, "14:00"),
            title: "Race 1",
          }),
        },
        userAToken,
      ),
      callApi(
        "",
        {
          method: "POST",
          body: JSON.stringify({
            roomId: "a",
            startAt: toVnIsoString(testDate, "13:00"),
            endAt: toVnIsoString(testDate, "14:00"),
            title: "Race 2",
          }),
        },
        userBToken,
      ),
    ]);
    for (const r of [race1, race2]) {
      if (r.status === 201) {
        createdBookingIds.push((r.body.booking as { id: string }).id);
      }
    }
    expect([race1.status, race2.status].sort((x, y) => x - y)).toEqual([201, 409]);

    const { data: raceRows } = await adminClient
      .from("bookings")
      .select("id, status")
      .eq("room_id", "a")
      .eq("status", "active")
      .gte("start_at", toVnIsoString(testDate, "13:00"))
      .lte("end_at", toVnIsoString(testDate, "14:00"));
    expect(raceRows).toHaveLength(1);

    // 6. AC-11: User B cannot cancel User A's booking (403) nor read scope=all (403)
    const forbidCancel = await callApi(
      `/${bookingA.id}/cancel`,
      { method: "PATCH" },
      userBToken,
    );
    expect(forbidCancel.status).toBe(403);

    const { data: stillActive } = await adminClient
      .from("bookings")
      .select("status")
      .eq("id", bookingA.id)
      .single();
    expect(stillActive?.status).toBe("active");

    const forbidScope = await callApi("/mine?scope=all", { method: "GET" }, userBToken);
    expect(forbidScope.status).toBe(403);

    // 7. AC-10: User A cancels own booking (200) -> double-cancel fails 409 -> User B rebooks 09:00-10:00 (201)
    const ownerCancel = await callApi(
      `/${bookingA.id}/cancel`,
      { method: "PATCH" },
      userAToken,
    );
    expect(ownerCancel.status).toBe(200);
    const firstCancelledAt = (ownerCancel.body.booking as { status: string; cancelledAt: string }).cancelledAt;
    expect((ownerCancel.body.booking as { status: string }).status).toBe("cancelled");

    const doubleCancel = await callApi(
      `/${bookingA.id}/cancel`,
      { method: "PATCH" },
      userAToken,
    );
    expect(doubleCancel.status).toBe(409);

    const { data: afterDoubleCancel } = await adminClient
      .from("bookings")
      .select("cancelled_at")
      .eq("id", bookingA.id)
      .single();
    expect(new Date(afterDoubleCancel?.cancelled_at as string).getTime()).toBe(
      new Date(firstCancelledAt).getTime(),
    );

    const rebookRes = await callApi(
      "",
      {
        method: "POST",
        body: JSON.stringify({
          roomId: "a",
          startAt: toVnIsoString(testDate, "09:00"),
          endAt: toVnIsoString(testDate, "10:00"),
          title: "Rebooked by User B",
        }),
      },
      userBToken,
    );
    expect(rebookRes.status).toBe(201);
    const bookingRebooked = rebookRes.body.booking as { id: string };
    createdBookingIds.push(bookingRebooked.id);

    // 8. AC-02 & AC-11: Admin lists scope=all and cancels User B's booking
    const adminList = await callApi("/mine?scope=all", { method: "GET" }, adminToken);
    expect(adminList.status).toBe(200);
    expect(adminList.body.isAdmin).toBe(true);

    const adminCancel = await callApi(
      `/${bookingRebooked.id}/cancel`,
      { method: "PATCH" },
      adminToken,
    );
    expect(adminCancel.status).toBe(200);
    expect(adminCancel.body.booking).toMatchObject({
      id: bookingRebooked.id,
      status: "cancelled",
      cancelledByRole: "admin",
    });
  });
});
