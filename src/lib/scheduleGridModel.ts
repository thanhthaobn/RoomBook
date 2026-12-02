import {
  getVnTimeString,
  HALF_HOUR_SLOTS,
  OPEN_MINUTES,
  SLOT_MINUTES,
  toVnIsoString,
} from "./timeSlots";
import type { BookingSlot } from "../types/booking";

export type GridCell =
  | {
      kind: "empty";
      startTime: string;
      endTime: string;
    }
  | {
      kind: "booking";
      booking: BookingSlot;
      colSpan: number;
      startTime: string;
      endTime: string;
    };

export function mapBookingsToGridCells(
  bookings: BookingSlot[],
  roomId: string,
  dateStr: string,
): GridCell[] {
  const dayStartMs = Date.parse(toVnIsoString(dateStr, "09:00"));
  const totalSlots = HALF_HOUR_SLOTS.length;

  const roomBookings = bookings
    .filter((b) => b.roomId === roomId && b.status === "active")
    .map((b) => {
      const startMs = Date.parse(b.startAt);
      const endMs = Date.parse(b.endAt);
      const rawStartIdx = Math.floor((startMs - dayStartMs) / (SLOT_MINUTES * 60_000));
      const rawEndIdx = Math.ceil((endMs - dayStartMs) / (SLOT_MINUTES * 60_000));
      const startIdx = Math.max(0, Math.min(totalSlots - 1, rawStartIdx));
      const endIdx = Math.max(startIdx + 1, Math.min(totalSlots, rawEndIdx));
      return {
        booking: b,
        startIdx,
        colSpan: endIdx - startIdx,
        startTime: getVnTimeString(b.startAt),
        endTime: getVnTimeString(b.endAt),
      };
    })
    .sort((a, b) => a.startIdx - b.startIdx);

  const cells: GridCell[] = [];
  let cursor = 0;

  while (cursor < totalSlots) {
    const match = roomBookings.find((item) => item.startIdx === cursor);
    if (match) {
      cells.push({
        kind: "booking",
        booking: match.booking,
        colSpan: match.colSpan,
        startTime: match.startTime,
        endTime: match.endTime,
      });
      cursor += match.colSpan;
      continue;
    }

    const slot = HALF_HOUR_SLOTS[cursor];
    const endMin = OPEN_MINUTES + (cursor + 1) * SLOT_MINUTES;
    const endHh = String(Math.floor(endMin / 60)).padStart(2, "0");
    const endMm = String(endMin % 60).padStart(2, "0");
    cells.push({
      kind: "empty",
      startTime: slot.time,
      endTime: `${endHh}:${endMm}`,
    });
    cursor += 1;
  }

  return cells;
}
