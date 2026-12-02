export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

export interface RoomRow {
  id: string;
  name: string;
  capacity: number;
  location: string;
}

export interface DailyBookingRow {
  id: string;
  room_id: string;
  title: string;
  start_at: string;
  end_at: string;
  status: "active" | "cancelled";
  is_mine: boolean;
  user_name: string | null;
  user_email: string | null;
}

export interface MyBookingRow {
  id: string;
  room_id: string;
  room_name?: string;
  room_location?: string;
  title: string;
  start_at: string;
  end_at: string;
  status: "active" | "cancelled";
  created_at: string;
  cancelled_at: string | null;
  cancelled_by_role: "owner" | "admin" | null;
  is_mine?: boolean;
  user_name: string | null;
  user_email: string | null;
}

export interface BookingsGateway {
  getUserFromToken(token: string): Promise<AuthenticatedUser | null>;
  isAdminEmail(email: string): Promise<boolean>;
  listActiveRooms(): Promise<RoomRow[]>;
  getDailyBookings(params: {
    date: string;
    roomId: string | null;
    actorId: string | null;
    actorEmail: string | null;
  }): Promise<DailyBookingRow[]>;
  getMyBookings(params: {
    actorId: string;
    actorEmail: string;
    scope: "mine" | "all";
    status: "active" | "cancelled" | "all";
  }): Promise<MyBookingRow[]>;
  createBookingAtomic(params: {
    roomId: string;
    startAt: string;
    endAt: string;
    title: string;
    userId: string;
    userEmail: string;
    userName: string;
  }): Promise<MyBookingRow>;
  cancelBookingAtomic(params: {
    bookingId: string;
    actorId: string;
    actorEmail: string;
  }): Promise<MyBookingRow>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const VALIDATION_MESSAGES: Record<string, string> = {
  INVALID_ROOM: "Phòng học không tồn tại hoặc tạm ngưng hoạt động.",
  INVALID_TITLE: "Mục đích đặt phòng phải từ 1 đến 120 ký tự.",
  INVALID_TIME_RANGE: "Giờ kết thúc phải sau giờ bắt đầu.",
  CROSS_DAY_NOT_ALLOWED: "Không thể đặt lịch kéo dài qua ngày hôm sau.",
  INVALID_SLOT_INCREMENT: "Giờ đặt phải theo bội số 30 phút (ví dụ 09:00, 09:30).",
  OUTSIDE_OPERATING_HOURS: "Chỉ hỗ trợ đặt phòng trong khung 09:00 – 17:30.",
  PAST_BOOKING_NOT_ALLOWED: "Không thể đặt khung giờ đã trôi qua.",
  MAX_ADVANCE_DAYS_EXCEEDED: "Chỉ có thể đặt trước tối đa 30 ngày.",
};

function corsHeaders(req: Request): HeadersInit {
  const origin = req.headers.get("Origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(
  req: Request,
  status: number,
  payload: unknown,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(req),
    },
  });
}

function errorResponse(
  req: Request,
  status: number,
  code: string,
  message: string,
): Response {
  return jsonResponse(req, status, { error: { code, message } });
}

function getTodayVnDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function toDailyDto(row: DailyBookingRow) {
  return {
    id: row.id,
    roomId: row.room_id,
    title: row.title,
    startAt: row.start_at,
    endAt: row.end_at,
    status: row.status,
    isMine: row.is_mine,
    userName: row.user_name,
    userEmail: row.user_email,
  };
}

function toMyBookingDto(row: MyBookingRow, forceMine = false) {
  return {
    id: row.id,
    roomId: row.room_id,
    roomName: row.room_name ?? null,
    roomLocation: row.room_location ?? null,
    title: row.title,
    startAt: row.start_at,
    endAt: row.end_at,
    status: row.status,
    createdAt: row.created_at,
    cancelledAt: row.cancelled_at,
    cancelledByRole: row.cancelled_by_role,
    isMine: forceMine ? true : (row.is_mine ?? false),
    userName: row.user_name,
    userEmail: row.user_email,
  };
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function mapPgError(req: Request, err: unknown): Response {
  const pgErr = err as { code?: string; message?: string } | null;
  const code = pgErr?.code ?? "";
  const message = pgErr?.message ?? "Lỗi hệ thống.";

  if (code === "23P01") {
    return errorResponse(
      req,
      409,
      "BOOKING_CONFLICT",
      "Khung giờ này đã có người đặt trong phòng bạn chọn.",
    );
  }
  if (code === "P0002" || message === "NOT_FOUND") {
    return errorResponse(req, 404, "NOT_FOUND", "Không tìm thấy lịch đặt phòng.");
  }
  if (message === "UNAUTHORIZED") {
    return errorResponse(
      req,
      401,
      "UNAUTHORIZED",
      "Vui lòng đăng nhập Google để tiếp tục.",
    );
  }
  if (message === "FORBIDDEN") {
    return errorResponse(
      req,
      403,
      "FORBIDDEN",
      "Bạn không có quyền thực hiện thao tác này.",
    );
  }
  if (message === "CANC_ALREADY") {
    return errorResponse(
      req,
      409,
      "ALREADY_CANCELLED",
      "Lịch này đã được hủy trước đó.",
    );
  }
  if (message === "PAST_CANCEL") {
    return errorResponse(
      req,
      400,
      "PAST_CANCEL",
      "Không thể hủy lịch đã bắt đầu hoặc đã kết thúc.",
    );
  }
  if (message in VALIDATION_MESSAGES) {
    return errorResponse(
      req,
      400,
      "VALIDATION_ERROR",
      VALIDATION_MESSAGES[message],
    );
  }
  if (code === "22P02" || code === "22007" || code === "22008" || code === "23514") {
    return errorResponse(req, 400, "VALIDATION_ERROR", "Dữ liệu không hợp lệ.");
  }

  return errorResponse(req, 500, "INTERNAL_ERROR", "Không thể xử lý yêu cầu lúc này.");
}

function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function normalizeRouteSegments(pathname: string): string[] {
  const segments = pathname.split("/").filter(Boolean);
  const bookingsIndex = segments.lastIndexOf("bookings");
  if (bookingsIndex >= 0) {
    return segments.slice(bookingsIndex + 1);
  }
  return segments;
}

export async function handleBookingsRequest(
  req: Request,
  gateway: BookingsGateway,
): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }

  try {
    const url = new URL(req.url);
    const segments = normalizeRouteSegments(url.pathname);
    const token = extractBearerToken(req);
    const user = token ? await gateway.getUserFromToken(token) : null;

    // GET /bookings?date=YYYY-MM-DD&roomId=all|a|b|c
    if (req.method === "GET" && segments.length === 0) {
      const dateParam = url.searchParams.get("date") || getTodayVnDate();
      if (!isValidCalendarDate(dateParam)) {
        return errorResponse(
          req,
          400,
          "VALIDATION_ERROR",
          "Định dạng ngày không hợp lệ (YYYY-MM-DD).",
        );
      }
      const roomParam = url.searchParams.get("roomId");
      const normalizedRoom = roomParam && roomParam !== "all" ? roomParam : null;
      const [rooms, rows, isAdmin] = await Promise.all([
        gateway.listActiveRooms(),
        gateway.getDailyBookings({
          date: dateParam,
          roomId: normalizedRoom,
          actorId: user?.id ?? null,
          actorEmail: user?.email ?? null,
        }),
        user ? gateway.isAdminEmail(user.email) : Promise.resolve(false),
      ]);

      return jsonResponse(req, 200, {
        rooms,
        bookings: rows.map(toDailyDto),
        isAdmin,
      });
    }

    // GET /bookings/mine?scope=mine|all&status=active|cancelled|all
    if (req.method === "GET" && segments.length === 1 && segments[0] === "mine") {
      if (!user) {
        return errorResponse(
          req,
          401,
          "UNAUTHORIZED",
          "Vui lòng đăng nhập Google để xem lịch của bạn.",
        );
      }
      const scopeParam = url.searchParams.get("scope") === "all" ? "all" : "mine";
      const statusRaw = url.searchParams.get("status") ?? "all";
      const statusParam =
        statusRaw === "active" || statusRaw === "cancelled" ? statusRaw : "all";
      const isAdmin = await gateway.isAdminEmail(user.email);

      if (scopeParam === "all" && !isAdmin) {
        return errorResponse(
          req,
          403,
          "FORBIDDEN",
          "Chỉ Admin mới xem được toàn bộ lịch hệ thống.",
        );
      }

      const rows = await gateway.getMyBookings({
        actorId: user.id,
        actorEmail: user.email,
        scope: scopeParam,
        status: statusParam,
      });

      return jsonResponse(req, 200, {
        bookings: rows.map((row) => toMyBookingDto(row)),
        isAdmin,
      });
    }

    // POST /bookings
    if (req.method === "POST" && segments.length === 0) {
      if (!user) {
        return errorResponse(
          req,
          401,
          "UNAUTHORIZED",
          "Vui lòng đăng nhập Google để đặt phòng.",
        );
      }

      let parsed: unknown;
      try {
        parsed = await req.json();
      } catch {
        return errorResponse(req, 400, "VALIDATION_ERROR", "Body JSON không hợp lệ.");
      }

      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return errorResponse(
          req,
          400,
          "VALIDATION_ERROR",
          "Payload phải là đối tượng JSON hợp lệ.",
        );
      }

      const body = parsed as Record<string, unknown>;
      const roomId = typeof body.roomId === "string" ? body.roomId.trim() : "";
      const startAt = typeof body.startAt === "string" ? body.startAt : "";
      const endAt = typeof body.endAt === "string" ? body.endAt : "";
      const title = typeof body.title === "string" ? body.title : "";

      if (
        !roomId ||
        !startAt ||
        !endAt ||
        !Number.isFinite(Date.parse(startAt)) ||
        !Number.isFinite(Date.parse(endAt))
      ) {
        return errorResponse(
          req,
          400,
          "VALIDATION_ERROR",
          "Thông tin phòng hoặc thời gian đặt không hợp lệ.",
        );
      }

      const created = await gateway.createBookingAtomic({
        roomId,
        startAt,
        endAt,
        title,
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
      });

      return jsonResponse(req, 201, {
        booking: toMyBookingDto(created, true),
      });
    }

    // PATCH /bookings/:id/cancel
    if (
      req.method === "PATCH" &&
      segments.length === 2 &&
      segments[1] === "cancel"
    ) {
      if (!user) {
        return errorResponse(
          req,
          401,
          "UNAUTHORIZED",
          "Vui lòng đăng nhập Google để hủy lịch.",
        );
      }
      const bookingId = segments[0];
      if (!UUID_REGEX.test(bookingId)) {
        return errorResponse(
          req,
          400,
          "VALIDATION_ERROR",
          "Mã lịch đặt phòng không hợp lệ.",
        );
      }

      const cancelled = await gateway.cancelBookingAtomic({
        bookingId,
        actorId: user.id,
        actorEmail: user.email,
      });

      return jsonResponse(req, 200, {
        booking: toMyBookingDto(cancelled),
      });
    }

    return errorResponse(req, 404, "NOT_FOUND", "Endpoint không tồn tại.");
  } catch (err) {
    return mapPgError(req, err);
  }
}
