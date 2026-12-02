import { describe, expect, it } from "vitest";
import type { BookingSlot } from "../types/booking";
import { mapBookingsToGridCells } from "../lib/scheduleGridModel";

function makeBooking(
  id: string,
  roomId: string,
  startAt: string,
  endAt: string,
  isMine = false,
): BookingSlot {
  return {
    id,
    roomId,
    title: `Booking ${id}`,
    startAt,
    endAt,
    status: "active",
    isMine,
    userName: isMine ? "Me" : null,
    userEmail: isMine ? "me@example.com" : null,
  };
}

describe("mapBookingsToGridCells", () => {
  it("maps 09:30-11:00 to slot index 1 with colSpan 3", () => {
    const cells = mapBookingsToGridCells(
      [
        makeBooking(
          "1",
          "a",
          "2026-12-03T09:30:00+07:00",
          "2026-12-03T11:00:00+07:00",
          true,
        ),
      ],
      "a",
      "2026-12-03",
    );

    expect(cells[0]).toEqual({ kind: "empty", startTime: "09:00", endTime: "09:30" });
    expect(cells[1]).toMatchObject({
      kind: "booking",
      colSpan: 3,
      startTime: "09:30",
      endTime: "11:00",
    });
    // Total spanned columns must equal 17
    const totalCols = cells.reduce(
      (sum, cell) => sum + (cell.kind === "booking" ? cell.colSpan : 1),
      0,
    );
    expect(totalCols).toBe(17);
  });

  it("places adjacent bookings 09:00-10:00 and 10:00-11:00 side-by-side cleanly", () => {
    const cells = mapBookingsToGridCells(
      [
        makeBooking(
          "1",
          "a",
          "2026-12-03T09:00:00+07:00",
          "2026-12-03T10:00:00+07:00",
        ),
        makeBooking(
          "2",
          "a",
          "2026-12-03T10:00:00+07:00",
          "2026-12-03T11:00:00+07:00",
        ),
      ],
      "a",
      "2026-12-03",
    );

    expect(cells[0]).toMatchObject({ kind: "booking", colSpan: 2 });
    expect(cells[1]).toMatchObject({ kind: "booking", colSpan: 2 });
    expect(cells[2]).toEqual({ kind: "empty", startTime: "11:00", endTime: "11:30" });
    const totalCols = cells.reduce(
      (sum, cell) => sum + (cell.kind === "booking" ? cell.colSpan : 1),
      0,
    );
    expect(totalCols).toBe(17);
  });

  it("ignores bookings belonging to other rooms", () => {
    const cells = mapBookingsToGridCells(
      [
        makeBooking(
          "1",
          "b",
          "2026-12-03T09:00:00+07:00",
          "2026-12-03T10:00:00+07:00",
        ),
      ],
      "a",
      "2026-12-03",
    );

    expect(cells).toHaveLength(17);
    expect(cells.every((c) => c.kind === "empty")).toBe(true);
  });
});
