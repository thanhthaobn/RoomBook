import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { features } from "./data";
import { AuthButton } from "./components/AuthButton";
import { BookingDetailModal } from "./components/BookingDetailModal";
import { BookingModal } from "./components/BookingModal";
import { MyBookingsPanel } from "./components/MyBookingsPanel";
import { ScheduleGrid } from "./components/ScheduleGrid";
import {
  cancelBooking,
  createBooking,
  fetchDailySchedule,
  fetchMyBookings,
} from "./lib/bookingsApi";
import {
  getSupabaseClient,
  isSupabaseConfigured,
  mapSupabaseUser,
  signInWithGoogle,
  signOutUser,
} from "./lib/supabase";
import {
  addDaysVn,
  getTodayVnDate,
  MAX_ADVANCE_DAYS,
  MAX_PAST_VIEW_DAYS,
} from "./lib/timeSlots";
import {
  BookingApiError,
  type AuthSessionUser,
  type BookingSlot,
  type CreateBookingPayload,
  type MyBookingItem,
  type Room,
} from "./types/booking";
import "./App.css";

gsap.registerPlugin(ScrollTrigger);

type View = "overview" | "schedule" | "learning";

const IMAGES = {
  hero: "https://lh3.googleusercontent.com/aida-public/AB6AXuAOLWpCFHlZLUoxLjS0zyOxuOeXZxPej026bb4IA6PcAOryU6m2H4kJjM-aT9_KoznVlDY0L3E4Uu9fyXBfC6pQkO6T2i7f4HjA_03j0PxdSIrfqIPDizlJXoi1sl5j8U8DpTZ7c6TMi9Q0wk39D78P-RQtWdCA2CsfKipu1vSD8jttmHfNFh1N3wqG5Vm47tpu0Iaz9kcSH10igi9l0ke6CSgZTBLjy7nLAb0TRNrrXJI_aPFwkSUWIRVejpsnazw",
  roomA:
    "https://lh3.googleusercontent.com/aida-public/AB6AXuBNYg1_Rv_fvEEGvBaBj3V1-thJ1UPgoNN9EgYaH4UTI3pJiDNb-yRaRrazj5XA3e6mvsDydKpT7YHX1Lt08sNTsMGelGC2d1l7iKdmHcWB6XkjpAqn3AFF7gXvJMcgK9tJ9XVWvJkPxpM_puj90j6pXQC76Ks07UbNw4dc3NsHwe5oFKMKklrEyR-iWh51nAzCpjuH_8U2Qc-bMk-D8D8bQKqvZmmZWtr-dbWTIna1DxC4v9FZEGuf_6I9scfUYDo",
  roomC:
    "https://lh3.googleusercontent.com/aida-public/AB6AXuBCz79fMT4crxP8MwUSQCQrbvD3gkR5zXRedHWDmo9GOzQlA40kNjxX908a2VLuDKeb4R8qaLH3avTBqNERk3thETibZ2r1LaIJ0-88y6repB6HBtgiRtBhOxH8leyu4X5uCEuXQZyOgZcixLOi3oL5261SKlEKytecNUslG8NcY98wwnuvdlPvSLgYJteMqqhaRCQ9dB_5umWTyKE0LbS-vpxX5nE-fDSv04wZjAgXbubBsfZU_b2me7tcf_Uir1A",
};

const FEATURED_CARDS = [
  {
    id: "a",
    badge: "Tầng 2 · 6 chỗ",
    title: "Phòng A",
    subtitle: "Học nhóm React · 09:00",
    location: "Khu A, Tầng 2",
    image: IMAGES.roomA,
  },
  {
    id: "b",
    badge: "Tầng 2 · 10 chỗ",
    title: "Phòng B",
    subtitle: "Team meeting · 10:00",
    location: "Khu Thư viện, Tầng 2",
    image: IMAGES.hero,
  },
  {
    id: "c",
    badge: "Tầng 3 · 4 chỗ",
    title: "Phòng C",
    subtitle: "Ôn tập cá nhân · 08:00",
    location: "Khu Yên tĩnh, Tầng 3",
    image: IMAGES.roomC,
  },
  {
    id: "all",
    badge: "02/12/2026",
    title: "Lịch phòng mẫu",
    subtitle: "Khung giờ 08:00 – 12:00",
    location: "Tất cả phòng học",
    image: IMAGES.roomA,
  },
];

function Icon({
  name,
  size = 20,
}: {
  name:
    | "search"
    | "arrow"
    | "compass"
    | "calendar"
    | "shield"
    | "room"
    | "grid"
    | "clock"
    | "pin"
    | "chevron-left"
    | "chevron-right"
    | "route"
    | "bookmark"
    | "user-check";
  size?: number;
}) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "search":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...props}>
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      );
    case "compass":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4M16 2v4M3 10h18" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 3 4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-3Z" />
          <path d="m9.5 12 1.8 1.8 3.7-3.8" />
        </svg>
      );
    case "room":
      return (
        <svg {...props}>
          <path d="M4 20V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v15" />
          <path d="M16 11h2a2 2 0 0 1 2 2v7" />
          <path d="M2 20h20" />
          <path d="M11 11h.01" />
        </svg>
      );
    case "grid":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "pin":
      return (
        <svg {...props}>
          <path d="M12 21s6-5.4 6-10a6 6 0 1 0-12 0c0 4.6 6 10 6 10Z" />
          <circle cx="12" cy="11" r="2" />
        </svg>
      );
    case "chevron-left":
      return (
        <svg {...props}>
          <path d="m15 18-6-6 6-6" />
        </svg>
      );
    case "chevron-right":
      return (
        <svg {...props}>
          <path d="m9 18 6-6-6-6" />
        </svg>
      );
    case "route":
      return (
        <svg {...props}>
          <circle cx="6" cy="18" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <path d="M8.5 18H14a3 3 0 0 0 0-6H10a3 3 0 0 1 0-6h5.5" />
        </svg>
      );
    case "bookmark":
      return (
        <svg {...props}>
          <path d="M6 4h12v17l-6-4-6 4V4Z" />
        </svg>
      );
    case "user-check":
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 19a6 6 0 0 1 12 0" />
          <path d="m16 11 2 2 4-4" />
        </svg>
      );
  }
}

function App() {
  const [view, setView] = useState<View>("overview");
  const [room, setRoom] = useState("all");
  const [selectedDate, setSelectedDate] = useState(() => getTodayVnDate());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [searchQuery, setSearchQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [activeCardOffset, setActiveCardOffset] = useState(0);

  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [authLoading, setAuthLoading] = useState(() => isSupabaseConfigured());
  const [isAdmin, setIsAdmin] = useState(false);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [dailyBookings, setDailyBookings] = useState<BookingSlot[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const [myBookings, setMyBookings] = useState<MyBookingItem[]>([]);
  const [myScope, setMyScope] = useState<"mine" | "all">("mine");
  const [myStatusFilter, setMyStatusFilter] = useState<
    "active" | "cancelled" | "all"
  >("active");
  const [myLoading, setMyLoading] = useState(false);
  const [myError, setMyError] = useState<string | null>(null);
  const [myActionError, setMyActionError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [modalRoomId, setModalRoomId] = useState("a");
  const [modalStartTime, setModalStartTime] = useState("09:00");
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingModalError, setBookingModalError] = useState<string | null>(
    null,
  );

  const [selectedBooking, setSelectedBooking] = useState<BookingSlot | null>(
    null,
  );
  const [detailCancelling, setDetailCancelling] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const scheduleReqIdRef = useRef(0);
  const scheduleAbortRef = useRef<AbortController | null>(null);
  const myReqIdRef = useRef(0);
  const myAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      return;
    }
    const client = getSupabaseClient();
    let active = true;

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUser(mapSupabaseUser(data.session?.user ?? null));
        setAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setAuthLoading(false);
      });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      setUser(mapSupabaseUser(session?.user ?? null));
      setAuthLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const loadDailySchedule = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    scheduleAbortRef.current?.abort();
    const controller = new AbortController();
    scheduleAbortRef.current = controller;
    const reqId = ++scheduleReqIdRef.current;

    setScheduleLoading(true);
    setScheduleError(null);
    try {
      const data = await fetchDailySchedule(selectedDate, room, {
        signal: controller.signal,
      });
      if (reqId !== scheduleReqIdRef.current) return;
      setRooms(data.rooms);
      setDailyBookings(data.bookings);
      setIsAdmin(data.isAdmin);
    } catch (err) {
      if (controller.signal.aborted || reqId !== scheduleReqIdRef.current) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : "Không thể tải lịch phòng từ Supabase.";
      setScheduleError(message);
    } finally {
      if (reqId === scheduleReqIdRef.current) {
        setScheduleLoading(false);
      }
    }
  }, [selectedDate, room]);

  const loadMyBookings = useCallback(async () => {
    if (!user || !isSupabaseConfigured()) {
      myAbortRef.current?.abort();
      myReqIdRef.current += 1;
      setMyBookings([]);
      setMyError(null);
      setMyActionError(null);
      setMyLoading(false);
      return;
    }
    myAbortRef.current?.abort();
    const controller = new AbortController();
    myAbortRef.current = controller;
    const reqId = ++myReqIdRef.current;

    setMyLoading(true);
    setMyError(null);
    try {
      const data = await fetchMyBookings(myScope, myStatusFilter, {
        signal: controller.signal,
      });
      if (reqId !== myReqIdRef.current) return;
      setMyBookings(data.bookings);
      setIsAdmin(data.isAdmin);
    } catch (err) {
      if (controller.signal.aborted || reqId !== myReqIdRef.current) {
        return;
      }
      const message =
        err instanceof Error ? err.message : "Không thể tải lịch của bạn.";
      setMyError(message);
    } finally {
      if (reqId === myReqIdRef.current) {
        setMyLoading(false);
      }
    }
  }, [user, myScope, myStatusFilter]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const id = window.setTimeout(() => {
      void loadDailySchedule();
    }, 0);
    return () => {
      window.clearTimeout(id);
      scheduleAbortRef.current?.abort();
    };
  }, [user?.id, view, loadDailySchedule]);

  useEffect(() => {
    if (view !== "schedule") return;
    const id = window.setTimeout(() => {
      void loadMyBookings();
    }, 0);
    return () => {
      window.clearTimeout(id);
      myAbortRef.current?.abort();
    };
  }, [view, loadMyBookings]);

  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (view === "overview") {
          const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
          heroTl
            .from(".js-hero-bg", { scale: 1.08, duration: 1.2 })
            .from(
              ".js-hero-item",
              { y: 28, opacity: 0, duration: 0.75, stagger: 0.1 },
              "-=0.9",
            );
        }

        gsap.utils.toArray<HTMLElement>(".js-reveal").forEach((el) => {
          gsap.from(el, {
            y: 34,
            opacity: 0,
            duration: 0.75,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 86%",
              once: true,
            },
          });
        });

        gsap.utils.toArray<HTMLElement>(".js-stagger-group").forEach((group) => {
          const items = group.querySelectorAll(".js-stagger-item");
          if (!items.length) return;
          gsap.from(items, {
            y: 38,
            opacity: 0,
            scale: 0.97,
            duration: 0.7,
            stagger: 0.12,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: group,
              start: "top 84%",
              once: true,
            },
          });
        });
      });
    }, rootRef);

    return () => {
      ctx.revert();
      mm.revert();
    };
  }, [view]);

  function navigateTo(nextView: View, roomFilter = "all") {
    setView(nextView);
    setRoom(roomFilter);
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleGoMyBookings() {
    setView("schedule");
    setNotice("");
    setTimeout(() => {
      document
        .getElementById("my-bookings-section")
        ?.scrollIntoView({ behavior: "smooth" });
    }, 80);
  }

  async function handleSignIn() {
    if (!isSupabaseConfigured()) {
      setNotice(
        "Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY để đăng nhập Google.",
      );
      setView("schedule");
      return;
    }
    try {
      await signInWithGoogle();
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : "Không thể khởi tạo đăng nhập Google.",
      );
    }
  }

  async function handleSignOut() {
    try {
      await signOutUser();
      setIsAdmin(false);
      setMyScope("mine");
      setMyBookings([]);
      setNotice("Bạn đã đăng xuất khỏi RoomBook.");
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Đăng xuất không thành công.",
      );
    }
  }

  function openBookingModal(preferredRoomId?: string, startTime = "09:00") {
    if (view !== "schedule") {
      setView("schedule");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (!user) {
      setNotice("Vui lòng đăng nhập Google để đặt phòng học.");
      return;
    }
    if (rooms.length === 0 && !scheduleLoading) {
      void loadDailySchedule();
    }
    const targetRoom =
      preferredRoomId && preferredRoomId !== "all"
        ? preferredRoomId
        : room !== "all"
          ? room
          : (rooms[0]?.id ?? "a");
    setModalRoomId(targetRoom);
    setModalStartTime(startTime);
    setBookingModalError(null);
    setBookingModalOpen(true);
  }

  async function handleCreateBooking(payload: CreateBookingPayload) {
    setBookingSubmitting(true);
    setBookingModalError(null);
    try {
      await createBooking(payload);
      setBookingModalOpen(false);
      setNotice("Đặt phòng thành công và đã lưu vào hệ thống.");
      await Promise.all([loadDailySchedule(), loadMyBookings()]);
    } catch (err) {
      if (err instanceof BookingApiError) {
        setBookingModalError(err.message);
      } else {
        setBookingModalError("Không thể tạo lịch lúc này. Vui lòng thử lại.");
      }
    } finally {
      setBookingSubmitting(false);
    }
  }

  async function handleCancelFromPanel(bookingId: string): Promise<boolean> {
    setCancellingId(bookingId);
    setMyActionError(null);
    try {
      await cancelBooking(bookingId);
      setNotice("Đã hủy lịch và giải phóng khung giờ.");
      await Promise.all([loadDailySchedule(), loadMyBookings()]);
      return true;
    } catch (err) {
      setMyActionError(
        err instanceof Error ? err.message : "Không thể hủy lịch lúc này.",
      );
      return false;
    } finally {
      setCancellingId(null);
    }
  }

  async function handleCancelFromDetail(bookingId: string) {
    setDetailCancelling(true);
    setDetailError(null);
    try {
      await cancelBooking(bookingId);
      setSelectedBooking(null);
      setNotice("Đã hủy lịch và giải phóng khung giờ.");
      await Promise.all([loadDailySchedule(), loadMyBookings()]);
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : "Không thể hủy lịch lúc này.",
      );
    } finally {
      setDetailCancelling(false);
    }
  }

  function scrollToSection(id: string) {
    if (view !== "overview") {
      setView("overview");
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }, 60);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleFeatured = FEATURED_CARDS.filter(
    (card) =>
      !normalizedQuery ||
      card.title.toLowerCase().includes(normalizedQuery) ||
      card.subtitle.toLowerCase().includes(normalizedQuery) ||
      card.location.toLowerCase().includes(normalizedQuery) ||
      card.badge.toLowerCase().includes(normalizedQuery),
  );

  const orderedFeatured =
    visibleFeatured.length > 1 && activeCardOffset > 0
      ? [
          ...visibleFeatured.slice(activeCardOffset % visibleFeatured.length),
          ...visibleFeatured.slice(0, activeCardOffset % visibleFeatured.length),
        ]
      : visibleFeatured;

  return (
    <div className="rb-page" ref={rootRef}>
      <header className="rb-header">
        <div className="rb-container rb-header-inner">
          <div className="rb-header-left">
            <button
              type="button"
              className="rb-logo"
              onClick={() => navigateTo("overview")}
            >
              RoomBook<span>.</span>
            </button>
            <nav className="rb-nav" aria-label="Điều hướng chính">
              <button
                type="button"
                className={`rb-nav-link ${view === "overview" ? "active" : ""}`}
                onClick={() => navigateTo("overview")}
              >
                Tổng quan
              </button>
              <button
                type="button"
                className="rb-nav-link"
                onClick={() => scrollToSection("rooms-showcase")}
              >
                Phòng học
              </button>
              <button
                type="button"
                className={`rb-nav-link ${view === "schedule" ? "active" : ""}`}
                onClick={() => navigateTo("schedule")}
              >
                Lịch phòng
              </button>
              <button
                type="button"
                className="rb-nav-link"
                onClick={() => scrollToSection("bento-features")}
              >
                Chức năng
              </button>
              <button
                type="button"
                className={`rb-nav-link ${view === "learning" ? "active" : ""}`}
                onClick={() => navigateTo("learning")}
              >
                Lộ trình
              </button>
            </nav>
          </div>

          <div className="rb-header-right">
            <label className="rb-search" aria-label="Tìm kiếm phòng học">
              <Icon name="search" size={16} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (view !== "overview") setView("overview");
                }}
                placeholder="Tìm phòng học, tầng, sức chứa..."
              />
            </label>
            <button
              type="button"
              className="rb-btn rb-btn-navy"
              onClick={() => openBookingModal()}
            >
              Đặt phòng ngay
            </button>
            <AuthButton
              user={user}
              isAdmin={isAdmin}
              loading={authLoading}
              onSignIn={() => void handleSignIn()}
              onSignOut={() => void handleSignOut()}
              onGoMyBookings={handleGoMyBookings}
            />
          </div>
        </div>
      </header>

      <main className="rb-main">
        <div className="rb-container">
          {view === "overview" && (
            <div className="rb-stack">
              {/* 1. Hero Section */}
              <section className="rb-hero">
                <div
                  className="rb-hero-bg js-hero-bg"
                  style={{ backgroundImage: `url(${IMAGES.hero})` }}
                />
                <div className="rb-hero-overlay" />
                <div className="rb-hero-content">
                  <div className="rb-hero-pill js-hero-item">
                    <span className="rb-hero-dot" />
                    <span>Campus Edition · Slot 3 &amp; 4</span>
                  </div>
                  <div className="rb-hero-title-row js-hero-item">
                    <h1 className="rb-hero-title">ROOMBOOK</h1>
                    <span className="rb-hero-badge">Khuôn viên số</span>
                  </div>
                  <p className="rb-hero-sub js-hero-item">
                    Đúng phòng. Đúng giờ. Sẵn sàng cộng tác. RoomBook giúp sinh
                    viên tìm phòng, xem lịch và đặt không gian cho buổi học nhóm
                    tiếp theo.
                  </p>
                  <div className="rb-hero-actions js-hero-item">
                    <button
                      type="button"
                      className="rb-btn rb-btn-white"
                      onClick={() => navigateTo("schedule")}
                    >
                      <span>Đặt phòng ngay</span>
                      <Icon name="arrow" size={16} />
                    </button>
                    <button
                      type="button"
                      className="rb-btn rb-btn-glass"
                      onClick={() => scrollToSection("rooms-showcase")}
                    >
                      Khám phá phòng học
                    </button>
                  </div>
                </div>
              </section>

              {/* 2. Value Proposition & Stacked Feature Cards */}
              <section className="rb-split">
                <div className="js-reveal">
                  <div className="rb-eyebrow">
                    <span className="rb-eyebrow-line" />
                    <span>Tiện ích tối ưu</span>
                  </div>
                  <h2 className="rb-h2">
                    Tại sao sinh viên chọn RoomBook cho mỗi buổi học nhóm
                  </h2>
                  <p className="rb-lead">
                    Từ không gian yên tĩnh đến phòng thảo luận nhóm, RoomBook
                    giúp tìm phòng theo nhu cầu, kiểm tra lịch trống và ngăn
                    trùng giờ chính xác đến từng phút.
                  </p>
                  <div className="rb-icon-pills" aria-hidden="true">
                    <span className="rb-icon-circle">
                      <Icon name="compass" size={18} />
                    </span>
                    <span className="rb-icon-circle">
                      <Icon name="calendar" size={18} />
                    </span>
                    <span className="rb-icon-circle">
                      <Icon name="shield" size={18} />
                    </span>
                  </div>
                  <div className="rb-stats">
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="room" size={16} />
                      </span>
                      <div className="rb-stat-val">3 Phòng</div>
                      <div className="rb-stat-label">Tầng 2 &amp; Tầng 3</div>
                    </div>
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="grid" size={16} />
                      </span>
                      <div className="rb-stat-val">6 Mô-đun</div>
                      <div className="rb-stat-label">Phạm vi MVP UI</div>
                    </div>
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="clock" size={16} />
                      </span>
                      <div className="rb-stat-val">08–12h</div>
                      <div className="rb-stat-label">Lịch mẫu 02/12</div>
                    </div>
                  </div>
                </div>

                <div className="rb-feature-stack js-stagger-group">
                  {features.slice(0, 3).map((item, idx) => (
                    <article
                      key={item.title}
                      className="rb-slate-card js-stagger-item"
                    >
                      <div className="rb-slate-icon-box">
                        <Icon
                          name={
                            idx === 0
                              ? "search"
                              : idx === 1
                                ? "calendar"
                                : "clock"
                          }
                          size={24}
                        />
                      </div>
                      <div>
                        <h3>{item.title}</h3>
                        <p>{item.description}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              {/* 3. Featured Rooms Showcase */}
              <section id="rooms-showcase" className="rb-showcase js-reveal">
                <div className="rb-showcase-head">
                  <div>
                    <div className="rb-eyebrow">
                      <span>Không gian học tập</span>
                    </div>
                    <h2 className="rb-h2" style={{ marginBottom: 0 }}>
                      Không gian học nổi bật
                    </h2>
                  </div>
                  <p>
                    Từ phòng cá nhân yên tĩnh đến phòng họp nhóm lớn, chọn nơi
                    phù hợp nhất cho nhu cầu trao đổi chuyên đề của bạn.
                  </p>
                </div>

                <div className="rb-room-grid js-stagger-group">
                  {orderedFeatured.length > 0 ? (
                    orderedFeatured.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        className="rb-room-card js-stagger-item"
                        onClick={() => navigateTo("schedule", card.id)}
                      >
                        <div
                          className="rb-room-card-bg"
                          style={{ backgroundImage: `url(${card.image})` }}
                        />
                        <div className="rb-room-card-grad" />
                        <div className="rb-room-card-top">
                          <span className="rb-room-pill">{card.badge}</span>
                        </div>
                        <div className="rb-room-card-bottom">
                          <h3>{card.title}</h3>
                          <p>{card.subtitle}</p>
                          <span className="rb-room-loc">
                            <Icon name="pin" size={14} />
                            <span>{card.location}</span>
                          </span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <p style={{ gridColumn: "1 / -1", color: "var(--slate)" }}>
                      Không tìm thấy phòng phù hợp với từ khóa "{searchQuery}".
                    </p>
                  )}
                </div>

                <div className="rb-showcase-foot">
                  <button
                    type="button"
                    className="rb-btn rb-btn-navy"
                    onClick={() => navigateTo("schedule")}
                  >
                    Xem lịch phòng
                  </button>
                  <div className="rb-arrow-group">
                    <button
                      type="button"
                      className="rb-circle-arrow"
                      aria-label="Xoay thẻ phòng sang trái"
                      onClick={() =>
                        setActiveCardOffset((prev) =>
                          prev === 0 ? FEATURED_CARDS.length - 1 : prev - 1,
                        )
                      }
                    >
                      <Icon name="chevron-left" size={18} />
                    </button>
                    <button
                      type="button"
                      className="rb-circle-arrow"
                      aria-label="Xoay thẻ phòng sang phải"
                      onClick={() =>
                        setActiveCardOffset(
                          (prev) => (prev + 1) % FEATURED_CARDS.length,
                        )
                      }
                    >
                      <Icon name="chevron-right" size={18} />
                    </button>
                  </div>
                </div>
              </section>

              {/* 4. Capabilities & Roadmap Bento */}
              <section
                id="bento-features"
                className="rb-bento js-stagger-group"
              >
                <div className="rb-bento-slate js-stagger-item">
                  <div>
                    <span className="rb-bento-icon-soft">
                      <Icon name="route" size={20} />
                    </span>
                    <h3>Chức năng &amp; Lộ trình</h3>
                    <p>
                      Từ bản starter React tinh gọn đến luồng tương tác
                      UI–API–database hoàn chỉnh trong lộ trình học tập Slot 3
                      &amp; Slot 4.
                    </p>
                  </div>
                  <div style={{ paddingTop: 24 }}>
                    <button
                      type="button"
                      className="rb-btn rb-btn-navy"
                      onClick={() => navigateTo("learning")}
                    >
                      Xem tất cả chức năng
                    </button>
                  </div>
                </div>

                <article className="rb-bento-photo js-stagger-item">
                  <div
                    className="rb-bento-photo-bg"
                    style={{ backgroundImage: `url(${IMAGES.roomA})` }}
                  />
                  <div className="rb-bento-photo-grad" />
                  <span className="rb-bento-badge">
                    <Icon name="clock" size={20} />
                  </span>
                  <div className="rb-bento-photo-text">
                    <h4>{features[2].title}</h4>
                    <p>{features[2].description}</p>
                  </div>
                </article>

                <article className="rb-bento-photo js-stagger-item">
                  <div
                    className="rb-bento-photo-bg"
                    style={{ backgroundImage: `url(${IMAGES.roomC})` }}
                  />
                  <div className="rb-bento-photo-grad" />
                  <span className="rb-bento-badge">
                    <Icon name="bookmark" size={20} />
                  </span>
                  <div className="rb-bento-photo-text">
                    <h4>Quản lý &amp; Lưu lịch</h4>
                    <p>
                      Xem lại các lịch đã đặt, hủy khi kế hoạch thay đổi và kết
                      nối API/database để lưu dữ liệu bền vững.
                    </p>
                  </div>
                </article>
              </section>

              {/* 5. 3-Step Booking */}
              <section className="rb-steps-section js-reveal">
                <div className="rb-eyebrow" style={{ justifyContent: "center" }}>
                  <span>Quy trình đơn giản</span>
                </div>
                <h2 className="rb-h2">Đặt phòng dễ dàng chỉ với 3 bước.</h2>

                <div className="rb-steps-grid js-stagger-group">
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="search" size={26} />
                    </span>
                    <h3>1. Tìm không gian</h3>
                    <p>Xem phòng theo nhu cầu, sức chứa và vị trí tầng học.</p>
                  </div>
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="calendar" size={26} />
                    </span>
                    <h3>2. Chọn thời gian</h3>
                    <p>Kiểm tra lịch trống trước khi đặt để tránh chồng chéo.</p>
                  </div>
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="user-check" size={26} />
                    </span>
                    <h3>3. Quản lý lịch hẹn</h3>
                    <p>Xem và hủy lịch của mình linh hoạt khi cần thiết.</p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {view === "schedule" && (() => {
            const todayVn = getTodayVnDate(new Date(nowMs));
            const minViewDate = addDaysVn(todayVn, -MAX_PAST_VIEW_DAYS);
            const maxViewDate = addDaysVn(todayVn, MAX_ADVANCE_DAYS);

            return (
              <div className="js-reveal">
                <div className="rb-subpage-head">
                  <div className="rb-eyebrow">
                    <span className="rb-eyebrow-line" />
                    <span>Lịch phòng trực tuyến · Asia/Ho_Chi_Minh</span>
                  </div>
                  <h1>Lịch phòng học</h1>
                  <p>
                    Hoạt động từ 09:00 – 17:30 theo bước nhảy 30 phút. Mọi lịch
                    đặt và hủy được lưu trữ trực tiếp trên Supabase Cloud.
                  </p>
                </div>

                <div className="rb-toolbar">
                  <div
                    className="rb-filter-group"
                    role="group"
                    aria-label="Lọc theo phòng"
                  >
                    <button
                      type="button"
                      className={`rb-chip ${room === "all" ? "active" : ""}`}
                      onClick={() => setRoom("all")}
                    >
                      Tất cả phòng
                    </button>
                    {rooms.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`rb-chip ${room === item.id ? "active" : ""}`}
                        onClick={() => setRoom(item.id)}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>

                  <div className="rb-filter-group">
                    <div className="rb-date-nav">
                      <button
                        type="button"
                        className="rb-chip"
                        aria-label="Ngày trước"
                        disabled={selectedDate <= minViewDate}
                        onClick={() =>
                          setSelectedDate((prev) => addDaysVn(prev, -1))
                        }
                      >
                        ‹
                      </button>
                      <input
                        type="date"
                        className="rb-date-input"
                        aria-label="Chọn ngày xem lịch"
                        value={selectedDate}
                        min={minViewDate}
                        max={maxViewDate}
                        onChange={(e) => {
                          if (e.target.value) setSelectedDate(e.target.value);
                        }}
                      />
                      <button
                        type="button"
                        className="rb-chip"
                        aria-label="Ngày tiếp theo"
                        disabled={selectedDate >= maxViewDate}
                        onClick={() =>
                          setSelectedDate((prev) => addDaysVn(prev, 1))
                        }
                      >
                        ›
                      </button>
                      {selectedDate !== todayVn && (
                        <button
                          type="button"
                          className="rb-chip"
                          onClick={() => setSelectedDate(todayVn)}
                        >
                          Hôm nay
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      className="rb-btn rb-btn-navy"
                      onClick={() => openBookingModal()}
                    >
                      + Đặt phòng
                    </button>
                  </div>
                </div>

                {notice && (
                  <div className="rb-notice" role="status">
                    <span>{notice}</span>
                    <button
                      type="button"
                      aria-label="Đóng thông báo"
                      onClick={() => setNotice("")}
                    >
                      ×
                    </button>
                  </div>
                )}

                <ScheduleGrid
                  rooms={rooms}
                  bookings={dailyBookings}
                  selectedDate={selectedDate}
                  roomFilter={room}
                  nowMs={nowMs}
                  isAdmin={isAdmin}
                  loading={scheduleLoading}
                  error={scheduleError}
                  onRetry={() => void loadDailySchedule()}
                  onSelectEmptySlot={(roomId, startTime) =>
                    openBookingModal(roomId, startTime)
                  }
                  onSelectBooking={(booking) => {
                    setDetailError(null);
                    setSelectedBooking(booking);
                  }}
                />

                <MyBookingsPanel
                  user={user}
                  isAdmin={isAdmin}
                  bookings={myBookings}
                  scope={myScope}
                  statusFilter={myStatusFilter}
                  nowMs={nowMs}
                  loading={myLoading}
                  error={myError}
                  actionError={myActionError}
                  cancellingId={cancellingId}
                  onChangeScope={(nextScope) => {
                    setMyActionError(null);
                    setMyScope(nextScope);
                  }}
                  onChangeStatusFilter={(nextStatus) => {
                    setMyActionError(null);
                    setMyStatusFilter(nextStatus);
                  }}
                  onRetry={() => void loadMyBookings()}
                  onSignIn={() => void handleSignIn()}
                  onCancelBooking={handleCancelFromPanel}
                />
              </div>
            );
          })()}

          {view === "learning" && (
            <div className="rb-stack" style={{ gap: 48 }}>
              <div className="rb-subpage-head js-reveal">
                <div className="rb-eyebrow">
                  <span className="rb-eyebrow-line" />
                  <span>Learn by building</span>
                </div>
                <h1>Từ bản giới thiệu đến chức năng chạy thật.</h1>
                <p>
                  Dùng chính RoomBook để thực hành theo slide, với đầu ra rõ
                  ràng ở mỗi chặng.
                </p>
              </div>

              <section className="rb-grid-3 js-stagger-group">
                <article className="rb-card-white js-stagger-item">
                  <span className="rb-tag">Điểm xuất phát</span>
                  <h2>React starter</h2>
                  <p>Trang giới thiệu và lịch minh họa có bộ lọc.</p>
                  <ul>
                    <li>Dữ liệu mẫu trong src/data.ts</li>
                    <li>Chưa có đăng nhập, API, database</li>
                    <li>Chưa có nghiệp vụ đặt và hủy phòng</li>
                  </ul>
                </article>
                <article className="rb-card-white js-stagger-item">
                  <span className="rb-tag">Slot 3 · Spec-v1</span>
                  <h2>Làm rõ và thiết kế</h2>
                  <p>Rà soát yêu cầu với AI trước khi triển khai.</p>
                  <ul>
                    <li>PRD, user story, tiêu chí nghiệm thu</li>
                    <li>Quy tắc trùng giờ và quyền sở hữu</li>
                    <li>Luồng UI / API / dữ liệu, quyết định thiết kế</li>
                  </ul>
                </article>
                <article className="rb-card-white js-stagger-item">
                  <span className="rb-tag">Slot 4 · MVP-v1</span>
                  <h2>Triển khai và xác minh</h2>
                  <p>Hoàn thành một luồng xuyên suốt bằng AI agent.</p>
                  <ul>
                    <li>UI kết nối API và dữ liệu thật</li>
                    <li>Review diff, kiểm tra và lưu bằng chứng</li>
                    <li>Tái sử dụng Skill, dùng Plugin và MCP</li>
                  </ul>
                </article>
              </section>

              <section className="js-reveal">
                <div className="rb-eyebrow">
                  <span className="rb-eyebrow-line" />
                  <span>Phạm vi sản phẩm</span>
                </div>
                <h2 className="rb-h2">6 chức năng dự kiến.</h2>
                <div className="rb-grid-3 js-stagger-group">
                  {features.map((item) => (
                    <article
                      key={item.title}
                      className="rb-card-white js-stagger-item"
                    >
                      <span className="rb-tag">{item.icon}</span>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                      <div className="rb-rule-foot">{item.rule}</div>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>

      <footer className="rb-footer">
        <div className="rb-container">
          <div className="rb-footer-grid">
            <div>
              <div className="rb-logo" style={{ marginBottom: 10 }}>
                RoomBook<span>.</span>
              </div>
              <p style={{ fontSize: 13.5, color: "var(--slate-muted)" }}>
                Không gian tốt, ý tưởng hay. Nền tảng tra cứu và đặt phòng học
                nhóm cho sinh viên — React starter cho Slot 3 &amp; 4.
              </p>
            </div>
            <div>
              <h4>Phòng học mẫu</h4>
              <ul>
                <li>Phòng A · 6 chỗ · Tầng 2</li>
                <li>Phòng B · 10 chỗ · Tầng 2</li>
                <li>Phòng C · 4 chỗ · Tầng 3</li>
              </ul>
            </div>
            <div>
              <h4>Điều hướng</h4>
              <ul>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("overview")}
                  >
                    Tổng quan
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("schedule")}
                  >
                    Lịch phòng mẫu
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("learning")}
                  >
                    Hành trình phát triển
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h4>Phạm vi bài thực hành</h4>
              <ul>
                <li>Slot 3 · Spec-v1</li>
                <li>Slot 4 · MVP-v1</li>
                <li>6 chức năng dự kiến</li>
              </ul>
            </div>
          </div>
          <div className="rb-footer-bottom">
            <span>© 2026 RoomBook. React starter · Slot 3 &amp; 4.</span>
            <span>Thiết kế trên Google Stitch · Hiệu ứng GSAP ScrollTrigger</span>
          </div>
        </div>
      </footer>

      {bookingModalOpen && (
        <BookingModal
          key={`${modalRoomId}-${selectedDate}-${modalStartTime}`}
          open={bookingModalOpen}
          rooms={rooms}
          initialRoomId={modalRoomId}
          initialDate={selectedDate}
          initialStartTime={modalStartTime}
          submitting={bookingSubmitting}
          serverError={bookingModalError}
          onClose={() => setBookingModalOpen(false)}
          onSubmit={handleCreateBooking}
        />
      )}

      <BookingDetailModal
        booking={selectedBooking}
        rooms={rooms}
        isAdmin={isAdmin}
        nowMs={nowMs}
        cancelling={detailCancelling}
        error={detailError}
        onClose={() => setSelectedBooking(null)}
        onConfirmCancel={handleCancelFromDetail}
      />
    </div>
  );
}

export default App;
