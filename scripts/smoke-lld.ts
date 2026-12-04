/**
 * Runs the low-level design code sketches through short scenarios, so the code shown on the LLD
 * pages is known to work, and checks the LLD and API review content.
 */
import { existsSync } from 'node:fs';
import { API_REVIEWS, LLD } from '../src/lld/data';
import { DOC_REVIEWS, LEGACY_MOVES, STAFF_QA } from '../src/staff/data';
import { ElevatorSystem } from '../src/lld/code/elevator';
import { BookingService, type SeatState, type Show } from '../src/lld/code/movie-booking';
import { HourlyPricing, ParkingLot, Spot } from '../src/lld/code/parking-lot';
import { RateLimiter, rulesFromConfig } from '../src/lld/code/rate-limiter';
import { EqualSplit, ExactSplit, Ledger, PercentSplit } from '../src/lld/code/splitwise';
import { VendingMachine } from '../src/lld/code/vending-machine';
import { SERVICES } from '../src/cloud/services';
import { labs } from '../src/labs';
import { QUESTION } from '../src/interview/questions';

export interface LldReport {
  failures: string[];
  designs: number;
  reviews: number;
  scenarios: number;
}

export function checkLld(): LldReport {
  const f: string[] = [];
  let scenarios = 0;
  const check = (name: string, fn: () => void) => {
    scenarios++;
    try {
      fn();
    } catch (e) {
      f.push(`lld scenario "${name}": ${(e as Error).message}`);
    }
  };
  const eq = (a: unknown, b: unknown, msg: string) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
  };
  const throws = (fn: () => unknown, msg: string) => {
    try {
      fn();
    } catch {
      return;
    }
    throw new Error(`${msg}: expected an error`);
  };

  check('parking lot', () => {
    const spots = [new Spot('1-S1', 1, 'small'), new Spot('1-M1', 1, 'medium'), new Spot('2-M1', 2, 'medium'), new Spot('2-L1', 2, 'large')];
    const lot = new ParkingLot(spots, new HourlyPricing({ small: 100, medium: 200, large: 400 }));
    const bike = lot.enter({ plate: 'B1', size: 'small' }, 0);
    eq(bike.spotId, '1-S1', 'bike takes the small spot');
    const car = lot.enter({ plate: 'C1', size: 'medium' }, 0);
    eq(car.spotId, '1-M1', 'car takes the lowest medium spot');
    const bike2 = lot.enter({ plate: 'B2', size: 'small' }, 0);
    eq(bike2.spotId, '2-M1', 'second bike gets the smallest free spot that fits');
    throws(() => lot.enter({ plate: 'C1', size: 'medium' }, 0), 'same car twice');
    const van = lot.enter({ plate: 'V1', size: 'large' }, 0);
    eq(van.spotId, '2-L1', 'van');
    throws(() => lot.enter({ plate: 'C2', size: 'medium' }, 0), 'lot full');
    eq(lot.exit(car.id, 5 * 60000).fee, 0, 'grace period');
    eq(lot.exit(van.id, 61 * 60000).fee, 800, 'two started hours for a van');
    throws(() => lot.exit(van.id, 0), 'ticket used twice');
    eq(lot.available(), { small: 0, medium: 1, large: 1 }, 'free spots');
  });

  check('elevator', () => {
    const sys = new ElevatorSystem(2, 0, 10);
    const a = sys.call(5, 'up');
    sys.press(a.id, 8);
    const opened: string[] = [];
    for (let i = 0; i < 12; i++) for (const o of sys.tick()) opened.push(`${o.car}@${o.floor}`);
    eq(opened, [`${a.id}@5`, `${a.id}@8`], 'car serves 5 then 8');
    eq(a.direction, 'idle', 'idle after serving');
    // LOOK: going up with stops above and below serves the ones above first.
    const car = sys.cars[0];
    car.floor = 3;
    car.addStop(6);
    car.addStop(1);
    car.tick();
    eq(car.direction, 'up', 'an idle car with a stop above goes up first');
    const order: number[] = [];
    for (let i = 0; i < 20; i++) {
      const fl = car.tick();
      if (fl !== null) order.push(fl);
    }
    eq(order, [6, 1], 'finishes the up run, then turns');
    throws(() => sys.press(0, 11), 'floor out of range');
    // Dispatcher prefers a car already heading that way.
    const s2 = new ElevatorSystem(2, 0, 20);
    s2.cars[0].floor = 2;
    s2.cars[0].addStop(15);
    s2.cars[0].tick();
    s2.cars[1].floor = 9;
    s2.cars[1].addStop(0);
    s2.cars[1].tick();
    eq(s2.call(6, 'up').id, 0, 'car going up from 3 answers an up call at 6');
  });

  check('rate limiter', () => {
    let now = 0;
    const limiter = new RateLimiter(
      rulesFromConfig([
        { name: 'global-ip', route: '*', per: 'ip', type: 'fixed-window', limit: 5, windowMs: 1000 },
        { name: 'login', route: '/login', per: 'ip', type: 'token-bucket', capacity: 2, perSecond: 1 },
      ]),
      { now: () => now },
    );
    const login = { route: '/login', ip: '1.2.3.4' };
    eq(limiter.check(login).allowed, true, 'login 1');
    eq(limiter.check(login).allowed, true, 'login 2');
    const third = limiter.check(login);
    eq([third.allowed, third.rule, third.retryAfterMs], [false, 'login', 1000], 'login 3 limited by the login rule');
    const home = { route: '/home', ip: '1.2.3.4' };
    // The rejected third login still used one slot of the global window: rules are applied in order.
    eq(limiter.check(home).allowed, true, 'home 1 (global 4 of 5)');
    eq(limiter.check(home).allowed, true, 'home 2 (global 5 of 5)');
    const sixth = limiter.check(home);
    eq([sixth.allowed, sixth.rule], [false, 'global-ip'], 'sixth request in the window');
    now = 1000;
    eq(limiter.check(home).allowed, true, 'new window');
    eq(limiter.check({ route: '/home', ip: '9.9.9.9' }).allowed, true, 'other ip');
  });

  check('vending machine', () => {
    const m = new VendingMachine(new Map([['A1', { name: 'Water', price: 65, count: 1 }]]), { 25: 2, 10: 2, 5: 1 });
    throws(() => m.select('A1'), 'select before paying');
    m.insert(100);
    eq(m.stateName, 'has-money', 'state after a coin');
    eq(m.select('A1'), { product: 'Water', change: [25, 10] }, 'change for 100 - 65');
    eq(m.stateName, 'idle', 'back to idle');
    m.insert(25);
    m.insert(25);
    throws(() => m.select('A1'), 'sold out');
    eq(m.cancel(), [25, 25], 'refund the inserted coins');
    throws(() => m.insert(3), 'bad coin');
  });

  check('movie booking', () => {
    const seats = new Map<string, SeatState>(['A1', 'A2', 'A3'].map((s) => [s, { kind: 'free' }]));
    const show: Show = { id: 's1', movie: 'Film', startsAt: 0, seats };
    const svc = new BookingService(new Map([['s1', show]]), 300000);
    const booked: string[] = [];
    svc.subscribe({ onBooked: (_, s) => booked.push(...s) });
    const h1 = svc.hold('s1', ['A1', 'A2'], 'u1', 0);
    throws(() => svc.hold('s1', ['A2', 'A3'], 'u2', 1000), 'A2 is held');
    eq(svc.seatMap('s1', 1000), { A1: 'held', A2: 'held', A3: 'free' }, 'all-or-nothing: A3 stays free');
    const b = svc.confirm(h1.id, 2000);
    eq(svc.confirm(h1.id, 3000), b, 'confirm is idempotent');
    eq(booked, ['A1', 'A2'], 'listener called once');
    const h2 = svc.hold('s1', ['A3'], 'u2', 0);
    const h3 = svc.hold('s1', ['A3'], 'u3', 300001);
    throws(() => svc.confirm(h2.id, 300002), 'expired hold cannot be confirmed after someone else took the seat');
    svc.confirm(h3.id, 300002);
    eq(svc.seatMap('s1', 400000), { A1: 'booked', A2: 'booked', A3: 'booked' }, 'final map');
  });

  check('splitwise', () => {
    eq(new EqualSplit().split(1000, ['a', 'b', 'c']).map((s) => s.amount), [334, 333, 333], 'equal split keeps every cent');
    eq(new PercentSplit({ a: 50, b: 25, c: 25 }).split(999, ['a', 'b', 'c']).map((s) => s.amount), [500, 250, 249], 'percent split keeps every cent');
    throws(() => new ExactSplit({ a: 1 }).split(5, ['a']), 'exact must add up');
    const l = new Ledger();
    l.add('trip', 'a', 9000, ['a', 'b', 'c'], new EqualSplit(), 'hotel');
    l.add('trip', 'b', 3000, ['a', 'b', 'c'], new EqualSplit(), 'dinner');
    l.add('trip', 'c', 1500, ['b', 'c'], new ExactSplit({ b: 1000, c: 500 }), 'taxi');
    const bal = Object.fromEntries(l.balances('trip'));
    eq(bal, { a: 5000, b: -2000, c: -3000 }, 'balances');
    eq(Object.values(bal).reduce((s, v) => s + v, 0), 0, 'balances sum to 0');
    eq(l.settleUp('trip'), [{ from: 'c', to: 'a', amount: 3000 }, { from: 'b', to: 'a', amount: 2000 }], 'two payments');
  });

  // Content checks.
  const labIds = new Set([...labs.map((l) => l.id), ...SERVICES.map((x) => `cloud:${x.id}`)]);
  const ids = new Set<string>();
  for (const d of LLD) {
    const where = `lld ${d.id}`;
    if (ids.has(d.id)) f.push(`${where}: duplicate id`);
    ids.add(d.id);
    if (!existsSync(new URL(`../src/lld/code/${d.code}.ts`, import.meta.url))) f.push(`${where}: missing code file ${d.code}.ts`);
    if (d.classes.length < 3 || d.patterns.length < 1 || d.requirements.length < 3 || d.followUps.length < 3 || d.steps.length < 3) f.push(`${where}: needs 3+ requirements, steps, classes and follow-ups and a pattern`);
    for (const l of d.labs) if (!labIds.has(l)) f.push(`${where}: unknown lab "${l}"`);
    if (d.question && !QUESTION.has(d.question)) f.push(`${where}: unknown question "${d.question}"`);
    for (const c of d.classes) for (const r of c.relations ?? []) if (!d.classes.some((x) => x.name === r.to)) f.push(`${where}: ${c.name} relates to unknown class ${r.to}`);
  }
  for (const m of LEGACY_MOVES) for (const l of m.labs) if (!labIds.has(l)) f.push(`legacy move ${m.name}: unknown lab "${l}"`);
  if (STAFF_QA.length < 4 || STAFF_QA.some((x) => x.a.length < 80)) f.push('staff Q&A: need 4 questions with full answers');
  for (const r of [...API_REVIEWS, ...DOC_REVIEWS]) {
    const where = `review ${r.id}`;
    if (ids.has(r.id)) f.push(`${where}: duplicate id`);
    ids.add(r.id);
    if (r.issues.length < 4) f.push(`${where}: only ${r.issues.length} issues`);
    for (const i of r.issues) if (!r.before.includes(i.find)) f.push(`${where}: issue "${i.title}" points at "${i.find}", which is not in the API`);
    const spans = r.issues.map((i) => [r.before.indexOf(i.find), r.before.indexOf(i.find) + i.find.length, i.title] as const).sort((a, b) => a[0] - b[0]);
    for (let k = 1; k < spans.length; k++) if (spans[k][0] < spans[k - 1][1]) f.push(`${where}: marks for "${spans[k - 1][2]}" and "${spans[k][2]}" overlap`);
    if (!r.issues.some((i) => i.severity === 'high')) f.push(`${where}: no high-severity issue`);
    for (const l of r.labs) if (!labIds.has(l)) f.push(`${where}: unknown lab "${l}"`);
  }
  return { failures: f, designs: LLD.length, reviews: API_REVIEWS.length + DOC_REVIEWS.length, scenarios };
}

if (process.argv[1]?.endsWith('smoke-lld.ts')) {
  const r = checkLld();
  for (const x of r.failures) console.log('✖', x);
  console.log(`lld: ${r.designs} designs, ${r.reviews} API reviews, ${r.scenarios} scenarios, ${r.failures.length} failures`);
}
