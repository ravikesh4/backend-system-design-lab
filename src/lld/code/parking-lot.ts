// Parking lot: spots of three sizes on several floors, tickets at the gate, pluggable pricing.

export type Size = 'small' | 'medium' | 'large';
const ORDER: Size[] = ['small', 'medium', 'large'];

export interface Vehicle {
  plate: string;
  size: Size; // motorcycle = small, car = medium, van or truck = large
}

export class Spot {
  vehicle: Vehicle | null = null;
  constructor(
    readonly id: string,
    readonly floor: number,
    readonly size: Size,
  ) {}
  get free() {
    return this.vehicle === null;
  }
  fits(v: Vehicle) {
    return ORDER.indexOf(this.size) >= ORDER.indexOf(v.size);
  }
}

export interface Ticket {
  id: string;
  plate: string;
  spotId: string;
  size: Size;
  enteredAt: number; // ms
}

/** Strategy: how much to charge. */
export interface PricingStrategy {
  fee(size: Size, minutes: number): number;
}

export class HourlyPricing implements PricingStrategy {
  constructor(
    private perHour: Record<Size, number>,
    private graceMinutes = 10,
  ) {}
  fee(size: Size, minutes: number) {
    if (minutes <= this.graceMinutes) return 0;
    return Math.ceil(minutes / 60) * this.perHour[size];
  }
}

/** Strategy: which free spot to give a vehicle. */
export interface SpotFinder {
  find(spots: Spot[], v: Vehicle): Spot | undefined;
}

/** Smallest spot that fits, then the lowest floor, so big spots stay free for big vehicles. */
export class SmallestFitFinder implements SpotFinder {
  find(spots: Spot[], v: Vehicle) {
    let best: Spot | undefined;
    for (const s of spots) {
      if (!s.free || !s.fits(v)) continue;
      const better = !best || ORDER.indexOf(s.size) < ORDER.indexOf(best.size) || (s.size === best.size && s.floor < best.floor);
      if (better) best = s;
    }
    return best;
  }
}

export class ParkingLot {
  private tickets = new Map<string, Ticket>();
  private inside = new Set<string>(); // plates
  private seq = 0;

  constructor(
    private spots: Spot[],
    private pricing: PricingStrategy,
    private finder: SpotFinder = new SmallestFitFinder(),
  ) {}

  /** Called by an entry gate. In a real system this runs inside a lock or a conditional DB update. */
  enter(v: Vehicle, now: number): Ticket {
    if (this.inside.has(v.plate)) throw new Error(`${v.plate} is already inside`);
    const spot = this.finder.find(this.spots, v);
    if (!spot) throw new Error(`no free spot for a ${v.size} vehicle`);
    spot.vehicle = v;
    this.inside.add(v.plate);
    const ticket: Ticket = { id: `T${++this.seq}`, plate: v.plate, spotId: spot.id, size: v.size, enteredAt: now };
    this.tickets.set(ticket.id, ticket);
    return ticket;
  }

  /** Called by an exit gate: frees the spot and returns the fee. */
  exit(ticketId: string, now: number): { fee: number; spotId: string } {
    const t = this.tickets.get(ticketId);
    if (!t) throw new Error(`unknown or already used ticket ${ticketId}`);
    const spot = this.spots.find((s) => s.id === t.spotId)!;
    spot.vehicle = null;
    this.inside.delete(t.plate);
    this.tickets.delete(ticketId);
    const minutes = Math.ceil((now - t.enteredAt) / 60000);
    return { fee: this.pricing.fee(t.size, minutes), spotId: spot.id };
  }

  /** Free spots per size, for the display board at the entrance. */
  available(): Record<Size, number> {
    const out: Record<Size, number> = { small: 0, medium: 0, large: 0 };
    for (const s of this.spots) if (s.free) out[s.size]++;
    return out;
  }
}
