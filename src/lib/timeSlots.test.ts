import { describe, expect, it } from "vitest";
import {
  addDaysVn,
  END_TIME_SLOTS,
  getTodayVnDate,
  HALF_HOUR_SLOTS,
  intervalsOverlap,
  toVnIsoString,
  validateBookingDraft,
} from "./timeSlots";

describe("timeSlots domain rules", () => {
  it("defines 17 start slots (09:00..17:00) and 17 end slots (09:30..17:30)", () => {
    expect(HALF_HOUR_SLOTS).toHaveLength(17);
    expect(HALF_HOUR_SLOTS[0].time).toBe("09:00");
    expect(HALF_HOUR_SLOTS[16].time).toBe("17:00");

    expect(END_TIME_SLOTS).toHaveLength(17);
    expect(END_TIME_SLOTS[0].time).toBe("09:30");
    expect(END_TIME_SLOTS[16].time).toBe("17:30");
  });

  it("computes Asia/Ho_Chi_Minh date across UTC midnight boundary", () => {
    // 2026-12-01T18:30:00Z is 2026-12-02 01:30:00 in UTC+7
    expect(getTodayVnDate(new Date("2026-12-01T18:30:00Z"))).toBe("2026-12-02");
  });

  it("adds calendar days cleanly across month and year boundaries", () => {
    expect(addDaysVn("2026-12-02", 30)).toBe("2027-01-01");
    expect(addDaysVn("2026-12-02", -7)).toBe("2026-11-25");
  });

  it("formats VN ISO string with +07:00 offset", () => {
    expect(toVnIsoString("2026-12-02", "09:30")).toBe("2026-12-02T09:30:00+07:00");
  });

  it("rejects invalid booking drafts and accepts valid ones", () => {
    const now = new Date("2026-12-02T02:00:00Z"); // 09:00 VN on 2026-12-02

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2026-12-02",
          startTime: "10:00",
          endTime: "10:00",
          title: "Họp nhóm",
        },
        now,
      ),
    ).toBeTruthy();

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2026-12-02",
          startTime: "09:15",
          endTime: "10:15",
          title: "Phút lẻ",
        },
        now,
      ),
    ).toBeTruthy();

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2026-12-02",
          startTime: "08:30",
          endTime: "09:30",
          title: "Sớm quá",
        },
        now,
      ),
    ).toBeTruthy();

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2026-12-02",
          startTime: "17:00",
          endTime: "18:00",
          title: "Muộn quá",
        },
        now,
      ),
    ).toBeTruthy();

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2026-12-01",
          startTime: "10:00",
          endTime: "11:00",
          title: "Quá khứ",
        },
        now,
      ),
    ).toBeTruthy();

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2027-01-02", // +31 days from 2026-12-02
          startTime: "10:00",
          endTime: "11:00",
          title: "Xa quá",
        },
        now,
      ),
    ).toBeTruthy();

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2026-12-02",
          startTime: "09:30",
          endTime: "11:00",
          title: "   ",
        },
        now,
      ),
    ).toBeTruthy();

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2026-12-02",
          startTime: "09:30",
          endTime: "11:00",
          title: "a".repeat(121),
        },
        now,
      ),
    ).toBeTruthy();

    expect(
      validateBookingDraft(
        {
          roomId: "a",
          date: "2026-12-02",
          startTime: "09:30",
          endTime: "11:00",
          title: "Ôn tập React",
        },
        now,
      ),
    ).toBeNull();
  });

  it("checks half-open [start, end) interval overlaps accurately", () => {
    const t0900 = Date.parse("2026-12-02T09:00:00+07:00");
    const t0930 = Date.parse("2026-12-02T09:30:00+07:00");
    const t1000 = Date.parse("2026-12-02T10:00:00+07:00");
    const t1030 = Date.parse("2026-12-02T10:30:00+07:00");
    const t1100 = Date.parse("2026-12-02T11:00:00+07:00");

    // Adjacent [09:00, 10:00) and [10:00, 11:00) do NOT overlap
    expect(intervalsOverlap(t0900, t1000, t1000, t1100)).toBe(false);
    // Partial [09:00, 10:00) and [09:30, 10:30) overlap
    expect(intervalsOverlap(t0900, t1000, t0930, t1030)).toBe(true);
    // Containment [09:00, 11:00) and [09:30, 10:30) overlap
    expect(intervalsOverlap(t0900, t1100, t0930, t1030)).toBe(true);
  });
});
