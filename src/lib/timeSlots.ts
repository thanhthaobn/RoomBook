export const ROOMBOOK_TIMEZONE = "Asia/Ho_Chi_Minh";
export const SLOT_MINUTES = 30;
export const OPEN_MINUTES = 9 * 60; // 09:00
export const CLOSE_MINUTES = 17 * 60 + 30; // 17:30
export const MAX_ADVANCE_DAYS = 30;
export const MAX_PAST_VIEW_DAYS = 7;

export interface TimeSlotOption {
  index: number;
  time: string;
  minutes: number;
}

function formatMinutes(totalMinutes: number): string {
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mm = String(totalMinutes % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export const HALF_HOUR_SLOTS: readonly TimeSlotOption[] = Array.from(
  { length: (CLOSE_MINUTES - OPEN_MINUTES) / SLOT_MINUTES },
  (_, index) => {
    const minutes = OPEN_MINUTES + index * SLOT_MINUTES;
    return { index, time: formatMinutes(minutes), minutes };
  },
);

export const END_TIME_SLOTS: readonly TimeSlotOption[] = Array.from(
  { length: (CLOSE_MINUTES - OPEN_MINUTES) / SLOT_MINUTES },
  (_, index) => {
    const minutes = OPEN_MINUTES + (index + 1) * SLOT_MINUTES;
    return { index, time: formatMinutes(minutes), minutes };
  },
);

const VN_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: ROOMBOOK_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const VN_TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: ROOMBOOK_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function getTodayVnDate(now: Date = new Date()): string {
  return VN_DATE_FORMATTER.format(now);
}

export function addDaysVn(dateStr: string, days: number): string {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  const utcDate = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days),
  );
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utcDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toVnIsoString(dateStr: string, timeStr: string): string {
  return `${dateStr}T${timeStr}:00+07:00`;
}

export function getVnDateString(isoStr: string): string {
  return VN_DATE_FORMATTER.format(new Date(isoStr));
}

export function getVnTimeString(isoStr: string): string {
  return VN_TIME_FORMATTER.format(new Date(isoStr));
}

export function formatVnDateLabel(dateStr: string): string {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function parseSlotMinutes(timeStr: string): number | null {
  const match = timeStr.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function validateBookingDraft(
  input: {
    roomId: string;
    date: string;
    startTime: string;
    endTime: string;
    title: string;
  },
  now: Date = new Date(),
): string | null {
  if (!input.roomId.trim()) {
    return "Vui lòng chọn phòng học.";
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return "Ngày đặt phòng không hợp lệ.";
  }

  const startMinutes = parseSlotMinutes(input.startTime);
  const endMinutes = parseSlotMinutes(input.endTime);

  if (startMinutes === null || endMinutes === null) {
    return "Giờ bắt đầu và kết thúc không hợp lệ.";
  }

  if (startMinutes % SLOT_MINUTES !== 0 || endMinutes % SLOT_MINUTES !== 0) {
    return "Giờ đặt phải theo bội số 30 phút (ví dụ 09:00, 09:30).";
  }

  if (startMinutes < OPEN_MINUTES || endMinutes > CLOSE_MINUTES) {
    return "Chỉ hỗ trợ đặt phòng trong khung 09:00 – 17:30.";
  }

  if (endMinutes <= startMinutes) {
    return "Giờ kết thúc phải sau giờ bắt đầu ít nhất 30 phút.";
  }

  const startMs = Date.parse(toVnIsoString(input.date, input.startTime));
  if (Number.isNaN(startMs) || startMs < now.getTime()) {
    return "Không thể đặt khung giờ đã trôi qua.";
  }

  const maxDate = addDaysVn(getTodayVnDate(now), MAX_ADVANCE_DAYS);
  if (input.date > maxDate) {
    return "Chỉ có thể đặt trước tối đa 30 ngày.";
  }

  const cleanTitle = input.title.trim();
  if (cleanTitle.length === 0) {
    return "Vui lòng nhập mục đích đặt phòng.";
  }
  if (cleanTitle.length > 120) {
    return "Mục đích đặt phòng tối đa 120 ký tự.";
  }

  return null;
}

export function intervalsOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number,
): boolean {
  return aStartMs < bEndMs && bStartMs < aEndMs;
}
