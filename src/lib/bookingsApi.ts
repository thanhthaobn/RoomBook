import {
  BookingApiError,
  type BookingSlot,
  type CreateBookingPayload,
  type MyBookingItem,
  type Room,
} from "../types/booking";
import { getAccessToken, getSupabaseEnv } from "./supabase";

export interface ApiRequestOptions {
  supabaseUrl?: string;
  anonKey?: string;
  accessToken?: string | null;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

async function resolveRequestContext(options?: ApiRequestOptions) {
  const env = getSupabaseEnv();
  const supabaseUrl = (options?.supabaseUrl ?? env.url).replace(/\/+$/, "");
  const anonKey = options?.anonKey ?? env.anonKey;
  if (!supabaseUrl || !anonKey) {
    throw new BookingApiError(
      500,
      "CONFIG_MISSING",
      "Chưa cấu hình kết nối Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).",
    );
  }

  const accessToken =
    options && "accessToken" in options
      ? (options.accessToken ?? null)
      : await getAccessToken();

  const fetchImpl = options?.fetchImpl ?? fetch;
  return { supabaseUrl, anonKey, accessToken, fetchImpl };
}

async function requestJson<T>(
  path: string,
  init: RequestInit,
  options?: ApiRequestOptions,
): Promise<T> {
  const { supabaseUrl, anonKey, accessToken, fetchImpl } =
    await resolveRequestContext(options);

  const headers: Record<string, string> = {
    apikey: anonKey,
    ...(init.body ? { "Content-Type": "application/json" } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetchImpl(`${supabaseUrl}/functions/v1/bookings${path}`, {
    ...init,
    signal: options?.signal,
    headers,
  });

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errObj = (payload?.error ?? null) as {
      code?: string;
      message?: string;
    } | null;
    throw new BookingApiError(
      response.status,
      errObj?.code ?? "API_ERROR",
      errObj?.message ?? `Yêu cầu thất bại (HTTP ${response.status}).`,
    );
  }

  return payload as T;
}

export async function fetchDailySchedule(
  date: string,
  roomId = "all",
  options?: ApiRequestOptions,
): Promise<{ rooms: Room[]; bookings: BookingSlot[]; isAdmin: boolean }> {
  const query = new URLSearchParams({ date, roomId });
  return requestJson<{
    rooms: Room[];
    bookings: BookingSlot[];
    isAdmin: boolean;
  }>(`?${query.toString()}`, { method: "GET" }, options);
}

export async function fetchMyBookings(
  scope: "mine" | "all" = "mine",
  status: "active" | "cancelled" | "all" = "all",
  options?: ApiRequestOptions,
): Promise<{ bookings: MyBookingItem[]; isAdmin: boolean }> {
  const query = new URLSearchParams({ scope, status });
  return requestJson<{ bookings: MyBookingItem[]; isAdmin: boolean }>(
    `/mine?${query.toString()}`,
    { method: "GET" },
    options,
  );
}

export async function createBooking(
  payload: CreateBookingPayload,
  options?: ApiRequestOptions,
): Promise<MyBookingItem> {
  const data = await requestJson<{ booking: MyBookingItem }>(
    "",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    options,
  );
  return data.booking;
}

export async function cancelBooking(
  bookingId: string,
  options?: ApiRequestOptions,
): Promise<MyBookingItem> {
  const data = await requestJson<{ booking: MyBookingItem }>(
    `/${encodeURIComponent(bookingId)}/cancel`,
    { method: "PATCH" },
    options,
  );
  return data.booking;
}
