import { useEffect, useRef, useState } from "react";
import type { AuthSessionUser } from "../types/booking";

interface AuthButtonProps {
  user: AuthSessionUser | null;
  isAdmin: boolean;
  loading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onGoMyBookings: () => void;
}

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim();
  if (!source) return "RB";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AuthButton({
  user,
  isAdmin,
  loading,
  onSignIn,
  onSignOut,
  onGoMyBookings,
}: AuthButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onPointerDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  if (!user) {
    return (
      <button
        type="button"
        className="rb-btn rb-btn-outline rb-auth-signin-btn"
        disabled={loading}
        onClick={onSignIn}
      >
        {loading ? "Đang kết nối..." : "Đăng nhập Google"}
      </button>
    );
  }

  return (
    <div className="rb-auth-wrap" ref={wrapRef}>
      <button
        type="button"
        className="rb-user-pill"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="rb-avatar-btn" aria-hidden="true">
          {getInitials(user.name, user.email)}
        </span>
        <span className="rb-user-meta">
          <span className="rb-user-name">{user.name}</span>
          {isAdmin && <span className="rb-admin-badge">Admin</span>}
        </span>
      </button>

      {open && (
        <div className="rb-auth-menu" role="menu">
          <div className="rb-auth-menu-head">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
          <button
            type="button"
            role="menuitem"
            className="rb-auth-menu-item"
            onClick={() => {
              setOpen(false);
              onGoMyBookings();
            }}
          >
            Lịch của tôi
          </button>
          <button
            type="button"
            role="menuitem"
            className="rb-auth-menu-item danger"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
          >
            Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}
