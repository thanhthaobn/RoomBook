import { useEffect } from "react";
import {
  formatVnDateLabel,
  getVnDateString,
  getVnTimeString,
} from "../lib/timeSlots";
import type { BookingSlot, Room } from "../types/booking";

interface BookingDetailModalProps {
  booking: BookingSlot | null;
  rooms: Room[];
  isAdmin: boolean;
  nowMs: number;
  cancelling: boolean;
  error: string | null;
  onClose: () => void;
  onConfirmCancel: (bookingId: string) => Promise<void>;
}

export function BookingDetailModal({
  booking,
  rooms,
  isAdmin,
  nowMs,
  cancelling,
  error,
  onClose,
  onConfirmCancel,
}: BookingDetailModalProps) {
  useEffect(() => {
    if (!booking) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !cancelling) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [booking, cancelling, onClose]);

  if (!booking) return null;

  const room = rooms.find((r) => r.id === booking.roomId);
  const dateLabel = formatVnDateLabel(getVnDateString(booking.startAt));
  const timeRange = `${getVnTimeString(booking.startAt)} – ${getVnTimeString(booking.endAt)}`;
  const startMs = Date.parse(booking.startAt);
  const endMs = Date.parse(booking.endAt);
  const canCancel = booking.isMine
    ? nowMs < startMs
    : isAdmin && nowMs < endMs;

  return (
    <div
      className="rb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rb-detail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !cancelling) onClose();
      }}
    >
      <div className="rb-modal-card">
        <div className="rb-modal-head">
          <div>
            <div className="rb-eyebrow" style={{ marginBottom: 6 }}>
              <span>Chi tiết lịch đặt phòng</span>
            </div>
            <h2 id="rb-detail-modal-title">{booking.title}</h2>
          </div>
          <button
            type="button"
            className="rb-modal-close"
            aria-label="Đóng chi tiết"
            disabled={cancelling}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="rb-detail-list">
          <div>
            <span>Phòng</span>
            <strong>
              {room ? `${room.name} (${room.location})` : booking.roomId}
            </strong>
          </div>
          <div>
            <span>Thời gian</span>
            <strong>
              {dateLabel} · {timeRange}
            </strong>
          </div>
          {(booking.userName || booking.userEmail) && (
            <div>
              <span>Người đặt</span>
              <strong>
                {booking.userName || booking.userEmail}
                {booking.isMine ? " (Bạn)" : ""}
              </strong>
            </div>
          )}
        </div>

        {error && (
          <div className="rb-notice rb-notice-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="rb-modal-actions">
          <button
            type="button"
            className="rb-btn rb-btn-outline"
            disabled={cancelling}
            onClick={onClose}
          >
            Đóng
          </button>
          {canCancel && (
            <button
              type="button"
              className="rb-btn rb-btn-danger"
              disabled={cancelling}
              onClick={() => onConfirmCancel(booking.id)}
            >
              {cancelling
                ? "Đang hủy..."
                : booking.isMine
                  ? "Hủy lịch của tôi"
                  : "Admin hủy hộ lịch này"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
