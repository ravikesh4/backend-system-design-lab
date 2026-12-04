// Movie ticket booking: hold seats for a few minutes, pay, then confirm. No seat is ever sold twice.

export type SeatState = { kind: 'free' } | { kind: 'held'; holdId: string; until: number } | { kind: 'booked'; bookingId: string };

export interface Show {
  id: string;
  movie: string;
  startsAt: number;
  seats: Map<string, SeatState>; // "A1" -> state
}

export interface Hold {
  id: string;
  showId: string;
  userId: string;
  seats: string[];
  until: number;
}

/** Observer: who wants to hear about bookings (email, analytics, the seat map on other screens). */
export interface BookingListener {
  onBooked(showId: string, seats: string[], userId: string): void;
}

export class BookingService {
  private holds = new Map<string, Hold>();
  private listeners: BookingListener[] = [];
  private seq = 0;

  constructor(
    private shows: Map<string, Show>,
    private holdMs = 5 * 60_000,
  ) {}

  subscribe(l: BookingListener) {
    this.listeners.push(l);
  }

  private seatFree(s: SeatState, now: number) {
    return s.kind === 'free' || (s.kind === 'held' && s.until <= now); // an expired hold counts as free
  }

  /**
   * All or nothing: either every seat is held for this user, or none is. In a database this is one
   * transaction: UPDATE seats SET hold_id = ?, hold_until = ? WHERE show_id = ? AND seat IN (...)
   * AND (hold_until IS NULL OR hold_until < now()) AND booking_id IS NULL, then check the row count.
   */
  hold(showId: string, seats: string[], userId: string, now: number): Hold {
    const show = this.shows.get(showId);
    if (!show) throw new Error(`no show ${showId}`);
    if (!seats.length || seats.length > 10) throw new Error('choose 1 to 10 seats');
    for (const seat of seats) {
      const s = show.seats.get(seat);
      if (!s) throw new Error(`no seat ${seat}`);
      if (!this.seatFree(s, now)) throw new Error(`seat ${seat} is taken`);
    }
    const hold: Hold = { id: `H${++this.seq}`, showId, userId, seats, until: now + this.holdMs };
    for (const seat of seats) show.seats.set(seat, { kind: 'held', holdId: hold.id, until: hold.until });
    this.holds.set(hold.id, hold);
    return hold;
  }

  /**
   * Called after the payment provider confirms. Idempotent: confirming the same hold twice returns
   * the same booking, because webhooks and client retries do happen.
   */
  confirm(holdId: string, now: number): { bookingId: string; seats: string[] } {
    const hold = this.holds.get(holdId);
    if (!hold) throw new Error(`unknown hold ${holdId}`);
    const show = this.shows.get(hold.showId)!;
    const bookingId = `B-${holdId}`;
    const states = hold.seats.map((s) => show.seats.get(s)!);
    if (states.every((s) => s.kind === 'booked' && s.bookingId === bookingId)) return { bookingId, seats: hold.seats };
    const stillHeld = states.every((s) => s.kind === 'held' && s.holdId === holdId && s.until > now);
    if (!stillHeld) throw new Error('hold expired: refund the payment and ask the user to choose again');
    for (const seat of hold.seats) show.seats.set(seat, { kind: 'booked', bookingId });
    for (const l of this.listeners) l.onBooked(show.id, hold.seats, hold.userId);
    return { bookingId, seats: hold.seats };
  }

  release(holdId: string) {
    const hold = this.holds.get(holdId);
    if (!hold) return;
    const show = this.shows.get(hold.showId)!;
    for (const seat of hold.seats) {
      const s = show.seats.get(seat)!;
      if (s.kind === 'held' && s.holdId === holdId) show.seats.set(seat, { kind: 'free' });
    }
    this.holds.delete(holdId);
  }

  /** Seat map for the UI. */
  seatMap(showId: string, now: number): Record<string, 'free' | 'held' | 'booked'> {
    const out: Record<string, 'free' | 'held' | 'booked'> = {};
    for (const [seat, s] of this.shows.get(showId)!.seats) out[seat] = this.seatFree(s, now) ? 'free' : s.kind === 'booked' ? 'booked' : 'held';
    return out;
  }
}
