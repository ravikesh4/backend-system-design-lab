// Elevator system: cars that serve stops with the LOOK algorithm, and a dispatcher for hall calls.

export type Direction = 'up' | 'down' | 'idle';

export class Elevator {
  floor = 0;
  direction: Direction = 'idle';
  readonly stops = new Set<number>();

  constructor(
    readonly id: number,
    readonly minFloor: number,
    readonly maxFloor: number,
  ) {}

  addStop(floor: number) {
    if (floor < this.minFloor || floor > this.maxFloor) throw new Error(`floor ${floor} does not exist`);
    if (floor !== this.floor || this.direction !== 'idle') this.stops.add(floor);
  }

  /**
   * LOOK: keep going in the current direction while there are stops ahead, then turn around.
   * Moves one floor per tick and returns the floor if the doors open here.
   */
  tick(): number | null {
    if (this.stops.size === 0) {
      this.direction = 'idle';
      return null;
    }
    const ahead = (d: Direction) => [...this.stops].some((s) => (d === 'up' ? s > this.floor : s < this.floor));
    if (this.direction === 'idle' || !ahead(this.direction)) {
      this.direction = ahead('up') && (this.direction !== 'down' || !ahead('down')) ? 'up' : 'down';
    }
    this.floor += this.direction === 'up' ? 1 : -1;
    if (this.stops.delete(this.floor)) {
      if (this.stops.size === 0) this.direction = 'idle';
      return this.floor;
    }
    return null;
  }

  /** Would this car pass floor while moving in direction dir, without turning around? */
  onTheWay(floor: number, dir: Direction) {
    if (this.direction === 'up') return dir === 'up' && floor >= this.floor;
    if (this.direction === 'down') return dir === 'down' && floor <= this.floor;
    return true;
  }
}

/** Strategy: which car answers a hall call. */
export interface Dispatcher {
  choose(cars: Elevator[], floor: number, dir: Direction): Elevator;
}

/** Prefer an idle car or one already heading that way; break ties by distance, then by fewer stops. */
export class NearestCarDispatcher implements Dispatcher {
  choose(cars: Elevator[], floor: number, dir: Direction) {
    const cost = (c: Elevator) => (c.onTheWay(floor, dir) ? 0 : 1000) + Math.abs(c.floor - floor) * 10 + c.stops.size;
    return cars.reduce((best, c) => (cost(c) < cost(best) ? c : best));
  }
}

export class ElevatorSystem {
  readonly cars: Elevator[];

  constructor(
    count: number,
    readonly minFloor: number,
    readonly maxFloor: number,
    private dispatcher: Dispatcher = new NearestCarDispatcher(),
  ) {
    this.cars = Array.from({ length: count }, (_, i) => new Elevator(i, minFloor, maxFloor));
  }

  /** Someone on a floor pressed up or down. Returns the car that will come. */
  call(floor: number, dir: 'up' | 'down'): Elevator {
    const car = this.dispatcher.choose(this.cars, floor, dir);
    car.addStop(floor);
    return car;
  }

  /** Someone inside car id pressed a floor button. */
  press(id: number, floor: number) {
    this.cars[id].addStop(floor);
  }

  /** Advance time by one floor of travel. Returns the doors that opened. */
  tick(): { car: number; floor: number }[] {
    const opened: { car: number; floor: number }[] = [];
    for (const c of this.cars) {
      const f = c.tick();
      if (f !== null) opened.push({ car: c.id, floor: f });
    }
    return opened;
  }
}
