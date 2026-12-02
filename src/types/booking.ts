export type BookingStatus = "active" | "cancelled";

export interface Room {
  id: string;
  name: string;
  capacity: number;
  location: string;
}

export interface BookingSlot {
  id: string;
  roomId: string;
  title: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  isMine: boolean;
  userName: string | null;
  userEmail: string | null;
}

export interface MyBookingItem {
  id: string;
  roomId: string;
  roomName: string | null;
  roomLocation: string | null;
  title: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  createdAt: string;
  cancelledAt: string | null;
  cancelledByRole: "owner" | "admin" | null;
  isMine: boolean;
  userName: string | null;
  userEmail: string | null;
}

export interface CreateBookingPayload {
  roomId: string;
  startAt: string;
  endAt: string;
  title: string;
}

export interface AuthSessionUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export class BookingApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "BookingApiError";
    this.status = status;
    this.code = code;
  }
}
