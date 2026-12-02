import { useEffect, useState } from "react";
import {
  addDaysVn,
  END_TIME_SLOTS,
  getTodayVnDate,
  HALF_HOUR_SLOTS,
  MAX_ADVANCE_DAYS,
  toVnIsoString,
  validateBookingDraft,
} from "../lib/timeSlots";
import type { CreateBookingPayload, Room } from "../types/booking";

interface BookingModalProps {
  open: boolean;
  rooms: Room[];
  initialRoomId: string;
  initialDate: string;
  initialStartTime: string;
  submitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateBookingPayload) => Promise<void>;
}

function getNextSlotTime(startTime: string): string {
  const idx = HALF_HOUR_SLOTS.findIndex((s) => s.time === startTime);
  if (idx >= 0 && idx < END_TIME_SLOTS.length) {
    return END_TIME_SLOTS[idx].time;
  }
  return "10:00";
}

export function BookingModal({
  open,
  rooms,
  initialRoomId,
  initialDate,
  initialStartTime,
  submitting,
  serverError,
  onClose,
  onSubmit,
}: BookingModalProps) {
  const todayVn = getTodayVnDate();
  const maxDateVn = addDaysVn(todayVn, MAX_ADVANCE_DAYS);

  const [roomId, setRoomId] = useState(
    () => rooms.find((r) => r.id === initialRoomId)?.id ?? rooms[0]?.id ?? "a",
  );
  const [date, setDate] = useState(() =>
    initialDate < todayVn ? todayVn : initialDate,
  );
  const [startTime, setStartTime] = useState(initialStartTime);
  const [endTime, setEndTime] = useState(() => getNextSlotTime(initialStartTime));
  const [title, setTitle] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  function handleStartChange(nextStart: string) {
    setStartTime(nextStart);
    if (endTime <= nextStart) {
      setEndTime(getNextSlotTime(nextStart));
    }
    setLocalError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validateBookingDraft({
      roomId,
      date,
      startTime,
      endTime,
      title,
    });
    if (validationError) {
      setLocalError(validationError);
      return;
    }
    setLocalError(null);
    await onSubmit({
      roomId,
      startAt: toVnIsoString(date, startTime),
      endAt: toVnIsoString(date, endTime),
      title: title.trim(),
    });
  }

  const displayedError = localError || serverError;

  return (
    <div
      className="rb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rb-booking-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="rb-modal-card">
        <div className="rb-modal-head">
          <div>
            <div className="rb-eyebrow" style={{ marginBottom: 6 }}>
              <span>Đặt phòng mới</span>
            </div>
            <h2 id="rb-booking-modal-title">Chọn phòng &amp; khung giờ</h2>
          </div>
          <button
            type="button"
            className="rb-modal-close"
            aria-label="Đóng hộp thoại"
            disabled={submitting}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form className="rb-modal-form" onSubmit={handleSubmit}>
          <div className="rb-form-row">
            <label className="rb-field">
              <span>Phòng học</span>
              <select
                value={roomId}
                disabled={rooms.length === 0}
                onChange={(e) => {
                  setRoomId(e.target.value);
                  setLocalError(null);
                }}
              >
                {rooms.length === 0 ? (
                  <option value="">Đang tải danh sách phòng...</option>
                ) : (
                  rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.capacity} chỗ ({r.location})
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="rb-field">
              <span>Ngày (Asia/Ho_Chi_Minh)</span>
              <input
                type="date"
                value={date}
                min={todayVn}
                max={maxDateVn}
                onChange={(e) => {
                  setDate(e.target.value);
                  setLocalError(null);
                }}
              />
            </label>
          </div>

          <div className="rb-form-row">
            <label className="rb-field">
              <span>Từ giờ</span>
              <select
                value={startTime}
                onChange={(e) => handleStartChange(e.target.value)}
              >
                {HALF_HOUR_SLOTS.map((s) => (
                  <option key={s.time} value={s.time}>
                    {s.time}
                  </option>
                ))}
              </select>
            </label>

            <label className="rb-field">
              <span>Đến giờ</span>
              <select
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setLocalError(null);
                }}
              >
                {END_TIME_SLOTS.map((s) => (
                  <option
                    key={s.time}
                    value={s.time}
                    disabled={s.time <= startTime}
                  >
                    {s.time}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="rb-field">
            <span>Mục đích sử dụng (1–120 ký tự)</span>
            <input
              type="text"
              value={title}
              maxLength={120}
              placeholder="Ví dụ: Học nhóm React, Thảo luận đồ án..."
              autoFocus
              onChange={(e) => {
                setTitle(e.target.value);
                setLocalError(null);
              }}
            />
          </label>

          {displayedError && (
            <div className="rb-notice rb-notice-error" role="alert">
              <span>{displayedError}</span>
            </div>
          )}

          <div className="rb-modal-actions">
            <button
              type="button"
              className="rb-btn rb-btn-outline"
              disabled={submitting}
              onClick={onClose}
            >
              Đóng
            </button>
            <button
              type="submit"
              className="rb-btn rb-btn-navy"
              disabled={submitting || rooms.length === 0}
            >
              {submitting ? "Đang lưu..." : "Xác nhận đặt phòng"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
