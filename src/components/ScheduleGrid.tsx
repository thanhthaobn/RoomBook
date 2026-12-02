import { mapBookingsToGridCells } from "../lib/scheduleGridModel";
import {
  formatVnDateLabel,
  HALF_HOUR_SLOTS,
  toVnIsoString,
} from "../lib/timeSlots";
import type { BookingSlot, Room } from "../types/booking";

function getRoomColor(roomId: string, isMine: boolean): string {
  if (isMine) return "mint";
  if (roomId === "a") return "violet";
  if (roomId === "b") return "blue";
  if (roomId === "c") return "sand";
  return "blue";
}

interface ScheduleGridProps {
  rooms: Room[];
  bookings: BookingSlot[];
  selectedDate: string;
  roomFilter: string;
  nowMs: number;
  isAdmin: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectEmptySlot: (roomId: string, startTime: string) => void;
  onSelectBooking: (booking: BookingSlot) => void;
}

export function ScheduleGrid({
  rooms,
  bookings,
  selectedDate,
  roomFilter,
  nowMs,
  isAdmin,
  loading,
  error,
  onRetry,
  onSelectEmptySlot,
  onSelectBooking,
}: ScheduleGridProps) {
  if (error) {
    return (
      <div className="rb-table-card rb-state-card" role="alert">
        <p className="rb-state-error">{error}</p>
        <button type="button" className="rb-btn rb-btn-navy" onClick={onRetry}>
          Thử lại
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rb-table-card rb-state-card" aria-busy="true">
        <div className="rb-skeleton-line" style={{ width: "42%" }} />
        <div className="rb-skeleton-line" style={{ width: "100%", height: 52 }} />
        <div className="rb-skeleton-line" style={{ width: "100%", height: 52 }} />
        <div className="rb-skeleton-line" style={{ width: "100%", height: 52 }} />
      </div>
    );
  }

  const visibleRooms = rooms.filter(
    (item) => roomFilter === "all" || item.id === roomFilter,
  );

  if (visibleRooms.length === 0) {
    return (
      <div className="rb-table-card rb-state-card">
        <p style={{ color: "var(--slate-muted)" }}>
          Không có phòng học khả dụng cho bộ lọc hiện tại.
        </p>
      </div>
    );
  }

  const activeCount = bookings.filter((b) =>
    visibleRooms.some((r) => r.id === b.roomId),
  ).length;

  return (
    <div className="rb-table-card">
      <table className="rb-table rb-table-30m">
        <caption>
          Lịch ngày {formatVnDateLabel(selectedDate)} (09:00–17:30 · bước 30 phút ·{" "}
          {activeCount > 0
            ? `${activeCount} lịch đang hoạt động`
            : "chưa có lịch đặt nào — bấm ô trống để đặt nhanh"}
          )
        </caption>
        <thead>
          <tr>
            <th scope="col" className="rb-sticky-col">
              Phòng / giờ
            </th>
            {HALF_HOUR_SLOTS.map((slot) => (
              <th scope="col" key={slot.time}>
                {slot.time}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleRooms.map((item) => {
            const cells = mapBookingsToGridCells(bookings, item.id, selectedDate);
            return (
              <tr key={item.id}>
                <th scope="row" className="rb-sticky-col">
                  <strong>{item.name}</strong>
                  <small>
                    {item.capacity} chỗ · {item.location}
                  </small>
                </th>
                {cells.map((cell) => {
                  if (cell.kind === "booking") {
                    const { booking, colSpan, startTime, endTime } = cell;
                    const canManage = booking.isMine || isAdmin;
                    const colorClass = getRoomColor(item.id, booking.isMine);

                    return (
                      <td key={`${item.id}-${booking.id}`} colSpan={colSpan}>
                        {canManage ? (
                          <button
                            type="button"
                            className={`rb-slot rb-slot-btn ${colorClass}`}
                            onClick={() => onSelectBooking(booking)}
                            title="Bấm để xem chi tiết hoặc hủy lịch"
                          >
                            <strong>
                              {booking.title}
                              {booking.isMine ? " · Của tôi" : ""}
                            </strong>
                            <small>
                              {startTime}–{endTime}
                            </small>
                          </button>
                        ) : (
                          <div className={`rb-slot ${colorClass}`}>
                            <strong>{booking.title}</strong>
                            <small>
                              {startTime}–{endTime}
                            </small>
                          </div>
                        )}
                      </td>
                    );
                  }

                  const slotStartMs = Date.parse(
                    toVnIsoString(selectedDate, cell.startTime),
                  );
                  const isPastSlot = slotStartMs < nowMs;

                  return (
                    <td key={`${item.id}-${cell.startTime}`}>
                      {isPastSlot ? (
                        <span className="rb-empty-slot" aria-label="Đã qua giờ">
                          —
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="rb-empty-slot-btn"
                          aria-label={`Đặt ${item.name} lúc ${cell.startTime}`}
                          onClick={() =>
                            onSelectEmptySlot(item.id, cell.startTime)
                          }
                        >
                          +
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
