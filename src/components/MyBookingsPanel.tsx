import { useState } from "react";
import {
  formatVnDateLabel,
  getVnDateString,
  getVnTimeString,
} from "../lib/timeSlots";
import type { AuthSessionUser, MyBookingItem } from "../types/booking";

interface MyBookingsPanelProps {
  user: AuthSessionUser | null;
  isAdmin: boolean;
  bookings: MyBookingItem[];
  scope: "mine" | "all";
  statusFilter: "active" | "cancelled" | "all";
  nowMs: number;
  loading: boolean;
  error: string | null;
  actionError: string | null;
  cancellingId: string | null;
  onChangeScope: (scope: "mine" | "all") => void;
  onChangeStatusFilter: (status: "active" | "cancelled" | "all") => void;
  onRetry: () => void;
  onSignIn: () => void;
  onCancelBooking: (bookingId: string) => Promise<boolean>;
}

export function MyBookingsPanel({
  user,
  isAdmin,
  bookings,
  scope,
  statusFilter,
  nowMs,
  loading,
  error,
  actionError,
  cancellingId,
  onChangeScope,
  onChangeStatusFilter,
  onRetry,
  onSignIn,
  onCancelBooking,
}: MyBookingsPanelProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (!user) {
    return (
      <section id="my-bookings-section" className="rb-my-bookings">
        <div className="rb-panel rb-my-guest">
          <div>
            <h3>Lịch của tôi</h3>
            <p>
              Đăng nhập Google để xem lại các lịch phòng bạn đã đặt, theo dõi
              trạng thái và hủy lịch linh hoạt khi kế hoạch thay đổi.
            </p>
          </div>
          <button
            type="button"
            className="rb-btn rb-btn-navy"
            onClick={onSignIn}
          >
            Đăng nhập Google
          </button>
        </div>
      </section>
    );
  }

  return (
    <section id="my-bookings-section" className="rb-my-bookings">
      <div className="rb-my-head">
        <div>
          <div className="rb-eyebrow" style={{ marginBottom: 6 }}>
            <span>Quản lý cá nhân</span>
          </div>
          <h2>
            {scope === "all" && isAdmin
              ? "Toàn bộ lịch đặt phòng"
              : "Lịch của tôi"}
          </h2>
        </div>

        <div className="rb-filter-group">
          {isAdmin && (
            <div className="rb-filter-group" role="group" aria-label="Phạm vi lịch">
              <button
                type="button"
                className={`rb-chip ${scope === "mine" ? "active" : ""}`}
                onClick={() => onChangeScope("mine")}
              >
                Lịch của tôi
              </button>
              <button
                type="button"
                className={`rb-chip ${scope === "all" ? "active" : ""}`}
                onClick={() => onChangeScope("all")}
              >
                Tất cả lịch hệ thống
              </button>
            </div>
          )}

          <div className="rb-filter-group" role="group" aria-label="Lọc trạng thái">
            <button
              type="button"
              className={`rb-chip ${statusFilter === "active" ? "active" : ""}`}
              onClick={() => onChangeStatusFilter("active")}
            >
              Đang hoạt động
            </button>
            <button
              type="button"
              className={`rb-chip ${statusFilter === "cancelled" ? "active" : ""}`}
              onClick={() => onChangeStatusFilter("cancelled")}
            >
              Đã hủy
            </button>
            <button
              type="button"
              className={`rb-chip ${statusFilter === "all" ? "active" : ""}`}
              onClick={() => onChangeStatusFilter("all")}
            >
              Tất cả
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rb-notice rb-notice-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onRetry} style={{ fontSize: 13, fontWeight: 700 }}>
            Thử lại
          </button>
        </div>
      )}

      {actionError && (
        <div className="rb-notice rb-notice-error" role="alert">
          <span>{actionError}</span>
        </div>
      )}

      {loading ? (
        <div className="rb-panel">
          <p style={{ color: "var(--slate-muted)" }}>Đang tải danh sách lịch...</p>
        </div>
      ) : bookings.length === 0 ? (
        <div className="rb-panel">
          <p style={{ color: "var(--slate-muted)" }}>
            Chưa có lịch nào phù hợp với bộ lọc hiện tại.
          </p>
        </div>
      ) : (
        <div className="rb-my-grid">
          {bookings.map((item) => {
            const dateStr = getVnDateString(item.startAt);
            const startTime = getVnTimeString(item.startAt);
            const endTime = getVnTimeString(item.endAt);
            const startMs = Date.parse(item.startAt);
            const endMs = Date.parse(item.endAt);
            const canCancel =
              item.status === "active" &&
              (item.isMine ? nowMs < startMs : isAdmin && nowMs < endMs);
            const isConfirming = confirmId === item.id;
            const isBusy = cancellingId === item.id;

            return (
              <article key={item.id} className="rb-card-white rb-my-card">
                <div className="rb-my-card-top">
                  <span className="rb-tag">
                    {item.roomName ?? item.roomId} · {formatVnDateLabel(dateStr)}
                  </span>
                  <span
                    className={`rb-status-pill ${
                      item.status === "active" ? "active" : "cancelled"
                    }`}
                  >
                    {item.status === "active"
                      ? "Đang hoạt động"
                      : item.cancelledByRole === "admin"
                        ? "Đã hủy bởi Admin"
                        : "Đã hủy"}
                  </span>
                </div>

                <h3>{item.title}</h3>
                <p className="rb-my-time">
                  Khung giờ: <strong>{startTime} – {endTime}</strong>
                  {item.roomLocation ? ` · ${item.roomLocation}` : ""}
                </p>

                {scope === "all" && (item.userName || item.userEmail) && (
                  <p className="rb-my-owner">
                    Người đặt: {item.userName || item.userEmail}
                  </p>
                )}

                {canCancel && (
                  <div className="rb-my-actions">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          className="rb-btn rb-btn-danger"
                          disabled={isBusy}
                          onClick={async () => {
                            const ok = await onCancelBooking(item.id);
                            if (ok) setConfirmId(null);
                          }}
                        >
                          {isBusy ? "Đang hủy..." : "Xác nhận hủy"}
                        </button>
                        <button
                          type="button"
                          className="rb-btn rb-btn-outline"
                          disabled={isBusy}
                          onClick={() => setConfirmId(null)}
                        >
                          Giữ lại
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="rb-btn rb-btn-outline"
                        onClick={() => setConfirmId(item.id)}
                      >
                        {item.isMine ? "Hủy lịch" : "Admin hủy hộ"}
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
