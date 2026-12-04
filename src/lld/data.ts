import type { InterviewQA } from '../engine/types';

export interface LldClass {
  name: string;
  kind?: 'class' | 'interface' | 'type';
  fields?: string[];
  methods: string[];
  relations?: { to: string; type: 'has' | 'uses' | 'implements' | 'creates' }[];
}

export interface LldDesign {
  id: string;
  title: string;
  icon: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  summary: string;
  clarify: string[];
  requirements: string[];
  /** How to run the 45 minutes. */
  steps: string[];
  classes: LldClass[];
  patterns: { name: string; where: string }[];
  /** File name under src/lld/code (without .ts). */
  code: string;
  concurrency: string[];
  mistakes: string[];
  followUps: InterviewQA[];
  labs: string[];
  /** Related system design question in the question bank. */
  question?: string;
}

export interface ApiIssue {
  /** Exact text in `before` that the issue is about; it is highlighted. */
  find: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  why: string;
  fix: string;
}

export interface ApiReview {
  id: string;
  title: string;
  icon: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  context: string;
  before: string;
  issues: ApiIssue[];
  after: string;
  labs: string[];
}

const qa = (q: string, a: string): InterviewQA => ({ q, a });

/** The usual way to run a low-level design round, shown at the top of the LLD pages. */
export const LLD_METHOD = [
  'Clarify for 3 to 5 minutes: who uses it, the main actions, what is out of scope. Write the requirements down.',
  'Find the objects: nouns in the requirements become classes (Ticket, Spot), verbs become methods (enter, exit).',
  'Ask what will change: pricing rules, algorithms, states. Put those behind an interface so a new one is a new class, not an edited if/else.',
  'Draw the classes and how they relate (has, uses, implements). Keep data and the behaviour that changes it together.',
  'Write the core flow in real code: the one or two methods the interviewer cares about, with validation and errors.',
  'Finish with concurrency (two users, one resource), testing (inject the clock and storage) and extensions.',
];

export const LLD: LldDesign[] = [
  {
    id: 'parking-lot',
    title: 'Parking lot',
    icon: '🅿️',
    level: 'Beginner',
    summary: 'The classic first LLD question: spots of different sizes, tickets at the gate and a fee at the exit.',
    clarify: ['How many floors and gates? Can several gates work at the same time?', 'Which vehicle sizes, and may a motorcycle use a car spot?', 'How is the fee calculated: hourly, daily maximum, different per size?', 'Do we need reservations, EV charging spots or monthly passes now, or later?', 'What happens with a lost ticket?'],
    requirements: ['Floors with small, medium and large spots.', 'A vehicle parks in the smallest free spot that fits, on the lowest floor.', 'Entry issues a ticket; exit frees the spot and charges by duration and size.', 'A board at the entrance shows free spots per size.', 'Several entry and exit gates work at the same time.'],
    steps: ['Agree the requirements above and say what is out of scope (reservations, payments provider).', 'Classes: ParkingLot, Spot, Vehicle, Ticket, plus PricingStrategy and SpotFinder for the parts that change.', 'Write enter() and exit() with their errors: lot full, vehicle already inside, unknown or reused ticket.', 'Discuss two gates picking the same spot, then how to make finding a spot O(1).'],
    classes: [
      { name: 'ParkingLot', fields: ['spots: Spot[]', 'tickets: Map<id, Ticket>'], methods: ['enter(vehicle, now): Ticket', 'exit(ticketId, now): { fee, spotId }', 'available(): counts per size'], relations: [{ to: 'Spot', type: 'has' }, { to: 'Ticket', type: 'creates' }, { to: 'PricingStrategy', type: 'uses' }, { to: 'SpotFinder', type: 'uses' }] },
      { name: 'Spot', fields: ['id', 'floor', 'size', 'vehicle | null'], methods: ['fits(vehicle): boolean', 'free: boolean'] },
      { name: 'Vehicle', kind: 'type', fields: ['plate', 'size'], methods: [] },
      { name: 'Ticket', kind: 'type', fields: ['id', 'plate', 'spotId', 'size', 'enteredAt'], methods: [] },
      { name: 'PricingStrategy', kind: 'interface', methods: ['fee(size, minutes): cents'] },
      { name: 'HourlyPricing', methods: ['fee(size, minutes)'], relations: [{ to: 'PricingStrategy', type: 'implements' }] },
      { name: 'SpotFinder', kind: 'interface', methods: ['find(spots, vehicle): Spot?'] },
      { name: 'SmallestFitFinder', methods: ['find(spots, vehicle)'], relations: [{ to: 'SpotFinder', type: 'implements' }] },
    ],
    patterns: [
      { name: 'Strategy', where: 'PricingStrategy and SpotFinder: weekend pricing or "nearest to the lift" is a new class, ParkingLot does not change.' },
      { name: 'Facade', where: 'Gates only talk to ParkingLot.enter and exit; they do not touch spots or tickets directly.' },
    ],
    code: 'parking-lot',
    concurrency: ['Two entry gates can pick the same free spot. Make "find and take" atomic: a lock per size, or in a database UPDATE spots SET plate = ? WHERE id = ? AND plate IS NULL and try the next spot if no row changed.', 'Keep a queue of free spot ids per size so finding a spot is O(1) instead of a scan; push the id back on exit.', 'Update the entrance board from events (spot taken, spot freed) rather than counting on every request.'],
    mistakes: ['Classes with only getters and setters, and all the logic in one big manager class.', 'Using floating-point numbers for money; use integer cents.', 'A global singleton ParkingLot: it makes testing harder. Create it once and pass it in.', 'Hard-coding pricing in exit() with if/else on vehicle type.'],
    followUps: [
      qa('How do you stop two gates from giving out the same spot?', 'Make choosing and taking the spot one atomic step: a lock around the free list for that size, or a conditional update in the database (set the plate only where it is still empty) and retry with the next spot if it fails. Never read "free" and write "taken" as two separate steps without a guard.'),
      qa('How would you make finding a spot O(1)?', 'Keep a free list per size (a queue or a min-heap ordered by floor). enter pops from the smallest size that fits; exit pushes the spot back. The board reads the list sizes.'),
      qa('How would you add reservations or EV charging?', 'EV charging is a spot feature plus a different PricingStrategy (energy used). Reservations add a Reservation with a time window; the SpotFinder skips spots reserved soon and a reserved vehicle gets its spot. Neither change should require editing enter() beyond passing the vehicle.'),
      qa('What do you do about a lost ticket?', 'Look the ticket up by plate (cameras at entry record it), or charge a fixed lost-ticket fee such as the daily maximum. This is why storing the plate on the ticket is useful.'),
    ],
    labs: ['race-conditions', 'transactions', 'distributed-lock'],
  },
  {
    id: 'vending-machine',
    title: 'Vending machine',
    icon: '🥤',
    level: 'Beginner',
    summary: 'The textbook use of the State pattern: the same button does different things depending on the machine\'s state.',
    clarify: ['Which coins or notes are accepted? Cards?', 'Must the machine give change, and what if it cannot?', 'Can the user cancel and get money back?', 'Is there an admin mode to restock and collect money?'],
    requirements: ['Accept coins of fixed values and keep a balance.', 'Select a product: check stock and balance, give the product and change.', 'Cancel returns the coins inserted.', 'Refuse sales when exact change cannot be given.'],
    steps: ['List the states (idle, has money) and which actions are valid in each.', 'Classes: VendingMachine, MachineState with one class per state, Product.', 'Write select() in the has-money state, including change-making and errors.', 'Discuss change-making with limited coins and how a fleet of machines reports stock.'],
    classes: [
      { name: 'VendingMachine', fields: ['balance', 'inserted: coins[]', 'state: MachineState', 'coins: Map<value, count>', 'products: Map<code, Product>'], methods: ['insert(coin)', 'select(code): { product, change }', 'cancel(): coins'], relations: [{ to: 'MachineState', type: 'has' }, { to: 'Product', type: 'has' }] },
      { name: 'MachineState', kind: 'interface', methods: ['insert(machine, coin)', 'select(machine, code)', 'cancel(machine)'] },
      { name: 'IdleState', methods: ['insert: accept and move to has-money', 'select: error', 'cancel: nothing'], relations: [{ to: 'MachineState', type: 'implements' }] },
      { name: 'HasMoneyState', methods: ['insert: add to balance', 'select: sell and give change', 'cancel: refund'], relations: [{ to: 'MachineState', type: 'implements' }] },
      { name: 'Product', kind: 'type', fields: ['name', 'price', 'count'], methods: [] },
    ],
    patterns: [
      { name: 'State', where: 'Each state is an object with insert, select and cancel. Adding a "maintenance" state is a new object, not new branches in every method.' },
      { name: 'Strategy (optional)', where: 'Change-making: greedy for normal coin sets, a dynamic program when supply is limited.' },
    ],
    code: 'vending-machine',
    concurrency: ['One person uses a machine at a time, so in-process locking is not the issue. The fleet is: thousands of machines report sales and stock to a backend.', 'Send events (sold, low stock) with ids so the backend can drop duplicates, and buffer them on the machine when offline.'],
    mistakes: ['A switch on a state string inside every method; states then leak into each other.', 'Refunding by computing change, which can fail; return the coins that were inserted.', 'Money as floats.'],
    followUps: [
      qa('Why use the State pattern instead of if/else?', 'With if/else every method checks the state and the rules for one state are spread over many methods. With State, all behaviour for "has money" is in one place, invalid actions are explicit, and a new state does not touch the others.'),
      qa('How do you make change when the machine has only a few coins of each kind?', 'Greedy (largest coin first) is optimal for normal coin systems with unlimited coins, but with a limited supply it can fail when a solution exists, such as 30 from one 25 and three 10s. A small dynamic program over amounts (bounded coin change) finds a solution if one exists; refuse the sale or ask for exact money if none does.'),
      qa('How would 10,000 machines report their stock?', 'Each machine sends small events (sale, restock, fault) over MQTT or HTTPS to a queue, with an id and a local sequence number so the backend can drop duplicates and spot gaps. Machines buffer events while offline. The backend keeps the current stock per machine and plans restocking routes from it.'),
    ],
    labs: ['message-queue', 'idempotency'],
  },
  {
    id: 'rate-limiter-class',
    title: 'Rate limiter library',
    icon: '🚦',
    level: 'Intermediate',
    summary: 'Design the class behind an API gateway\'s limits: rules from config, pluggable algorithms and storage, testable with a fake clock.',
    clarify: ['Limit by user, API key, IP, route, or a mix? Several rules at once?', 'Which algorithm, and should it be swappable?', 'One process or many? (Changes where state lives.)', 'What should the caller get back: yes/no, or remaining and retry-after?', 'If the shared store is down, allow or block?'],
    requirements: ['Rules defined in config: route, what to count by, algorithm and limits.', 'check(request) applies every matching rule and returns allowed, remaining and retry-after.', 'Token bucket and fixed window to start; new algorithms without changing the limiter.', 'State in memory now, Redis later, without changing the algorithms.', 'Deterministic tests: time comes from an injected clock.'],
    steps: ['Agree the interface first: check(request) returns a Decision.', 'Separate the three things that vary: the algorithm, where state is stored, and the clock.', 'Write TokenBucket.tryAcquire and RateLimiter.check.', 'Discuss distributed state (Redis and atomic scripts), failure mode and the order of rules.'],
    classes: [
      { name: 'RateLimiter', fields: ['rules: Rule[]', 'clock: Clock'], methods: ['check(request, cost): Decision'], relations: [{ to: 'Rule', type: 'has' }, { to: 'Clock', type: 'uses' }] },
      { name: 'Rule', kind: 'type', fields: ['name', 'match(request)', 'key(request)', 'algorithm'], methods: [], relations: [{ to: 'Algorithm', type: 'has' }] },
      { name: 'Algorithm', kind: 'interface', methods: ['tryAcquire(key, now, cost): Decision'] },
      { name: 'TokenBucket', methods: ['tryAcquire(...)'], relations: [{ to: 'Algorithm', type: 'implements' }, { to: 'Store', type: 'uses' }] },
      { name: 'FixedWindow', methods: ['tryAcquire(...)'], relations: [{ to: 'Algorithm', type: 'implements' }, { to: 'Store', type: 'uses' }] },
      { name: 'Store', kind: 'interface', methods: ['get(key)', 'set(key, value)'] },
      { name: 'Clock', kind: 'interface', methods: ['now(): ms'] },
      { name: 'Decision', kind: 'type', fields: ['allowed', 'remaining', 'retryAfterMs'], methods: [] },
    ],
    patterns: [
      { name: 'Strategy', where: 'Algorithm: token bucket, fixed window, sliding window are interchangeable.' },
      { name: 'Factory', where: 'rulesFromConfig turns plain config into Rule objects, so limits change without a deploy.' },
      { name: 'Dependency injection', where: 'Store and Clock are passed in: tests use a fake clock; production uses Redis.' },
      { name: 'Middleware (decorator)', where: 'An HTTP middleware wraps handlers, calls check, and sets 429 and RateLimit headers.' },
    ],
    code: 'rate-limiter',
    concurrency: ['In one process, two requests for the same key can both read "1 token left". Use a per-key lock or atomic compare-and-set.', 'Across servers, keep state in Redis and run read-refill-take as one Lua script so it is atomic.', 'Rules run in order and an earlier rule counts the request even if a later rule rejects it. Fix it by checking all rules first and committing only if all allow (one Redis script can do both).', 'Decide the failure mode: most public APIs fail open (allow) when Redis is down, with a local in-memory limit as a backstop; login and payment endpoints may fail closed.'],
    mistakes: ['Calling Date.now() inside the algorithm, which makes tests slow and flaky.', 'One class that mixes HTTP parsing, algorithms and Redis calls.', 'Forgetting the response: 429 with Retry-After is part of the design.'],
    followUps: [
      qa('How do you test time-based code like this?', 'Inject a Clock (or pass now as a parameter) and use a fake one in tests that you move forward by hand. Tests then run instantly and cover edges such as exactly at the refill boundary or time going backwards.'),
      qa('The limiter state is in Redis and Redis goes down. What happens?', 'Decide per endpoint. Fail open (allow requests) keeps the product working, usually with a coarse in-memory limit per server as a backstop. Fail closed protects sensitive endpoints such as login from brute force. Either way, alert on it, and use short timeouts so Redis problems do not add latency.'),
      qa('An earlier rule counts a request that a later rule rejects. Is that a problem, and how would you fix it?', 'It makes limits slightly stricter than configured, which is usually acceptable. To fix it, evaluate all matching rules without changing state, then commit all of them only if every rule allows. In Redis, do both in one Lua script so it stays atomic.'),
    ],
    labs: ['rate-limiting', 'reverse-proxy'],
    question: 'rate-limiter',
  },
  {
    id: 'elevator',
    title: 'Elevator system',
    icon: '🛗',
    level: 'Intermediate',
    summary: 'Several cars, hall calls and car buttons: choose which car answers and in what order each car stops.',
    clarify: ['How many cars and floors? Do all cars serve all floors?', 'What should we optimize: average wait, longest wait, energy?', 'Are there special modes: fire, maintenance, VIP, rush hour?', 'Do we model doors, weight limits and the display?'],
    requirements: ['Hall calls (floor and direction) are assigned to one car.', 'Each car serves its stops in an efficient order without starving anyone.', 'Car buttons add stops for that car.', 'Time advances in ticks so the system can be simulated and tested.'],
    steps: ['Separate the two decisions: which car takes a hall call (dispatching) and in which order a car serves its stops (scheduling).', 'Classes: ElevatorSystem, Elevator, Dispatcher interface, Direction.', 'Write Elevator.tick with the LOOK algorithm and a simple dispatcher cost function.', 'Discuss starvation, rush hour and how requests reach the controller safely.'],
    classes: [
      { name: 'ElevatorSystem', fields: ['cars: Elevator[]', 'dispatcher: Dispatcher'], methods: ['call(floor, direction): Elevator', 'press(carId, floor)', 'tick(): doors opened'], relations: [{ to: 'Elevator', type: 'has' }, { to: 'Dispatcher', type: 'uses' }] },
      { name: 'Elevator', fields: ['floor', 'direction: Direction', 'stops: Set<floor>'], methods: ['addStop(floor)', 'tick(): floor | null', 'onTheWay(floor, direction)'] },
      { name: 'Dispatcher', kind: 'interface', methods: ['choose(cars, floor, direction): Elevator'] },
      { name: 'NearestCarDispatcher', methods: ['choose(...)'], relations: [{ to: 'Dispatcher', type: 'implements' }] },
      { name: 'Direction', kind: 'type', fields: ["'up' | 'down' | 'idle'"], methods: [] },
    ],
    patterns: [
      { name: 'Strategy', where: 'Dispatcher: nearest car, zoning for rush hour, or destination dispatch.' },
      { name: 'State', where: 'Each car is idle, moving, doors open or out of service; a fuller model gives each its own object.' },
      { name: 'Observer', where: 'Floor displays and button lights subscribe to car events.' },
      { name: 'Command and queue', where: 'Button presses become request objects on a queue that one controller processes.' },
    ],
    code: 'elevator',
    concurrency: ['Buttons are pressed from many places at once. Put requests on a queue and let one controller (or one per car) handle them, so car state is changed by one thread only.', 'Advancing time with tick() makes the system deterministic, which is what you want in tests and simulations.'],
    mistakes: ['Serving requests first come first served, which sends cars back and forth.', 'Mixing dispatching and per-car scheduling into one method.', 'Not saying how you would test it.'],
    followUps: [
      qa('Why LOOK instead of first come, first served?', 'FCFS makes a car zigzag across the building, so it travels far and everyone waits longer. LOOK (like a disk head) keeps moving in one direction while there are stops ahead, then turns around. It serves everyone along the way and nobody waits more than about two passes.'),
      qa('How would you handle the morning rush?', 'Most traffic goes from the lobby up. Park idle cars at the lobby, split upper floors into zones per car, or use destination dispatch: people enter their floor in the lobby and the system groups people going to nearby floors into the same car.'),
      qa('How do you test an elevator system?', 'Drive it with ticks instead of real time, inject the dispatcher, and write scenarios: one call, calls in both directions, a car full of stops, a car out of service. Then run random simulations and check invariants: every request is eventually served and no car goes past the top or bottom floor.'),
    ],
    labs: ['load-balancing', 'message-queue'],
  },
  {
    id: 'splitwise',
    title: 'Expense sharing (Splitwise)',
    icon: '💸',
    level: 'Intermediate',
    summary: 'Groups, expenses split several ways, balances that always add up, and a short list of payments to settle up.',
    clarify: ['Split types: equal, exact amounts, percentages, shares?', 'One currency per group or many?', 'Can expenses be edited or deleted? Is there a history?', 'Do we need "simplify debts" (fewer payments)?'],
    requirements: ['Add an expense: who paid, the total, who shares it and how.', 'Every split adds up to the total exactly (no lost cents).', 'Show each person\'s net balance in a group.', 'Suggest payments that settle the group.'],
    steps: ['Model money as integer cents from the start and say why.', 'Classes: Ledger, Expense, Split, and a SplitStrategy per split type.', 'Write the split strategies (with remainder cents) and balances().', 'Write settleUp with the greedy matching and discuss whether it is minimal.'],
    classes: [
      { name: 'Ledger', fields: ['expenses: Expense[]'], methods: ['add(group, paidBy, total, users, strategy)', 'balances(group): Map<user, cents>', 'settleUp(group): payments'], relations: [{ to: 'Expense', type: 'creates' }, { to: 'SplitStrategy', type: 'uses' }] },
      { name: 'Expense', kind: 'type', fields: ['id', 'groupId', 'paidBy', 'total', 'splits: Split[]', 'note'], methods: [], relations: [{ to: 'Split', type: 'has' }] },
      { name: 'Split', kind: 'type', fields: ['userId', 'amount'], methods: [] },
      { name: 'SplitStrategy', kind: 'interface', methods: ['split(total, users): Split[]'] },
      { name: 'EqualSplit', methods: ['split(...)'], relations: [{ to: 'SplitStrategy', type: 'implements' }] },
      { name: 'ExactSplit', methods: ['split(...)'], relations: [{ to: 'SplitStrategy', type: 'implements' }] },
      { name: 'PercentSplit', methods: ['split(...)'], relations: [{ to: 'SplitStrategy', type: 'implements' }] },
    ],
    patterns: [
      { name: 'Strategy', where: 'Equal, exact and percent splits; adding "shares" is one new class.' },
      { name: 'Append-only ledger', where: 'Expenses are never changed in place; balances are derived. Editing an expense adds a correction.' },
    ],
    code: 'splitwise',
    concurrency: ['Store expenses append-only and keep balances as a derived view, updated in the same transaction as the expense (or rebuilt from the log).', 'Two people adding expenses at once is safe because each is its own row; only the cached balances need a transaction or an atomic increment.'],
    mistakes: ['Floats: 10.00 split three ways loses or invents a cent.', 'Storing "A owes B" pairs and updating them in place, which is easy to corrupt.', 'Claiming the greedy settle-up is always minimal.'],
    followUps: [
      qa('Why integer cents?', 'Binary floating point cannot represent 0.1 exactly, so sums drift and splits lose or invent cents. Store integer minor units (cents) with a currency, and decide explicitly who gets the leftover cent.'),
      qa('Is the greedy "largest debtor pays largest creditor" settle-up minimal?', 'No. It needs at most n - 1 payments and is usually close, but finding the true minimum number of payments is NP-hard (it relates to partitioning people into zero-sum groups). Apps use a greedy like this.'),
      qa('How would you store balances for millions of users?', 'Keep the expense log as the source of truth, partitioned by group. Maintain a balance table per group and user, updated in the same transaction as each expense, or update it from an event stream. Rebuilding from the log fixes any drift.'),
    ],
    labs: ['transactions', 'event-sourcing'],
    question: 'digital-wallet',
  },
  {
    id: 'movie-booking',
    title: 'Movie ticket booking (seat holds)',
    icon: '🎟️',
    level: 'Advanced',
    summary: 'Hold seats while the user pays, confirm after payment, release on timeout, and never sell a seat twice.',
    clarify: ['How long is a hold? What if payment finishes after it expires?', 'Can a user hold seats in several shows at once? Maximum seats per booking?', 'How busy are big releases? Do we need a waiting room?', 'Who needs to know about a booking: email, the seat map on other screens, analytics?'],
    requirements: ['Show a live seat map.', 'Hold up to 10 seats atomically: all of them or none.', 'Confirm a hold after payment; confirming twice gives the same booking.', 'Holds expire and the seats become free again.', 'Notify listeners when a booking is made.'],
    steps: ['Draw the seat states: free, held (until a time), booked. That is the heart of the design.', 'Classes: BookingService, Show, SeatState, Hold, BookingListener.', 'Write hold() as all-or-nothing and confirm() as idempotent.', 'Spend the rest on concurrency: the database statement, expiry, and the payment race.'],
    classes: [
      { name: 'BookingService', fields: ['shows', 'holds', 'listeners'], methods: ['hold(show, seats, user, now): Hold', 'confirm(holdId, now): booking', 'release(holdId)', 'seatMap(show, now)'], relations: [{ to: 'Show', type: 'has' }, { to: 'Hold', type: 'creates' }, { to: 'BookingListener', type: 'uses' }] },
      { name: 'Show', kind: 'type', fields: ['id', 'movie', 'startsAt', 'seats: Map<seat, SeatState>'], methods: [], relations: [{ to: 'SeatState', type: 'has' }] },
      { name: 'SeatState', kind: 'type', fields: ['free', 'held(holdId, until)', 'booked(bookingId)'], methods: [] },
      { name: 'Hold', kind: 'type', fields: ['id', 'showId', 'userId', 'seats', 'until'], methods: [] },
      { name: 'BookingListener', kind: 'interface', methods: ['onBooked(show, seats, user)'] },
    ],
    patterns: [
      { name: 'State', where: 'SeatState as a tagged union: only valid moves are free → held → booked, or held → free.' },
      { name: 'Observer', where: 'BookingListener: email, analytics and live seat maps subscribe without the service knowing them.' },
      { name: 'Idempotency', where: 'confirm(holdId) can be called twice (webhook retries) and returns the same booking.' },
    ],
    code: 'movie-booking',
    concurrency: ['The core is one conditional update in a transaction: set the hold on all requested seats only where they are free or the hold expired, then check that the row count equals the number of seats; otherwise roll back.', 'Alternatively SELECT ... FOR UPDATE on the seat rows in a fixed order (to avoid deadlocks), or Redis SET seat NX PX 300000 per seat for holds with the database as the final record.', 'Expired holds are treated as free when read (lazy expiry), and a background job cleans them up.', 'Payment can succeed after a hold expired and someone else took the seat. Detect it at confirm, refund automatically and apologise; a short grace period on holds makes it rare.'],
    mistakes: ['Checking "is the seat free?" and then booking it as two separate steps.', 'Holding seats with no expiry, so abandoned checkouts block seats.', 'Making confirm non-idempotent, so a retried webhook fails or double-books.'],
    followUps: [
      qa('Two users click the same seat at the same moment. What happens?', 'Both send hold requests; the database applies the conditional update for one first. The second update finds the seat no longer free, changes zero rows, and rolls back its whole hold. The second user sees "seat taken" and picks again. Correctness comes from the atomic statement, not from the app checking first.'),
      qa('The payment succeeded but the hold had already expired. What do you do?', 'If the seats are still free, book them anyway. If someone else took them, refund automatically and tell the user, or offer nearby seats. Make holds slightly longer than the payment page timeout to keep this rare, and log it as a metric.'),
      qa('How would you handle a huge on-sale like a stadium tour?', 'Put a virtual waiting room in front: users get a queue position and are let in at a rate the booking system can handle. Shard seat inventory by show and section, keep holds in memory (Redis) with the database as the record, and protect the system with rate limits and per-user seat caps.'),
    ],
    labs: ['race-conditions', 'transactions', 'distributed-lock', 'idempotency'],
    question: 'ticketmaster',
  },
];

export const API_CHECKLIST: { area: string; items: string[] }[] = [
  { area: 'Resources and status codes', items: ['Nouns for resources (/orders/{id}), HTTP methods for actions; an action that is not CRUD becomes a sub-resource (POST /orders/{id}/cancel).', 'Use the right status: 201 with Location for creates, 202 for accepted async work, 204 for no body, 400/422 for bad input, 401 not signed in, 403 not allowed, 404, 409 conflict, 429 limited.', 'One error format everywhere: { error: { code, message, details } } with a stable code clients can branch on.'] },
  { area: 'Security', items: ['Take the user from the access token, never from a body or query parameter.', 'Check that the caller owns the object on every request (object-level authorization).', 'Never trust client-computed prices, totals or roles; compute them on the server.', 'Return only what the client needs: no password hashes, internal ids or other users\' personal data.'] },
  { area: 'Reliability', items: ['POST that creates or charges accepts an Idempotency-Key so retries are safe.', 'Long work returns 202 and a job or status resource; do not hold a request open for minutes.', 'Webhooks are signed, carry an event id, and are retried with backoff (at least once).', 'Large files go straight to object storage with presigned URLs, not through API servers.'] },
  { area: 'Data shape', items: ['Lists are paginated with a cursor and a maximum page size.', 'Money is an integer in minor units plus a currency; times are ISO 8601 in UTC; ids are opaque strings.', 'No unbounded nested lists; return counts and link to a paginated sub-resource.'] },
  { area: 'Evolution and performance', items: ['Changes are additive; renames add a new field and deprecate the old one (Deprecation and Sunset headers), or go in a new version.', 'Cache what can be cached (ETag, Cache-Control) and send RateLimit headers.', 'Avoid chatty APIs that need N calls for one screen; offer an aggregate endpoint or field selection.'] },
];

export const API_REVIEWS: ApiReview[] = [
  {
    id: 'orders-api',
    title: 'An orders API from a new team',
    icon: '🛒',
    level: 'Beginner',
    context: 'A team built the first version of an e-commerce orders API for the mobile app and asks for a review before launch.',
    before: `POST /createOrder
  body: { userId, items: [{ productId, qty, price }], total }
  → 200 { success: true, orderId }
  → 200 { success: false, error: "out of stock" }

GET /getOrders?userId=42
  → 200 [ ...every order the user ever placed... ]

POST /orders/cancel
  body: { orderId }

PUT /orders/{id}
  body: { status: "SHIPPED" }`,
    issues: [
      { find: 'price }], total', title: 'The client sends prices and the total', severity: 'high', why: 'Anyone can edit the request and buy a TV for $1. Prices, discounts and totals must come from the server\'s catalog and pricing rules.', fix: 'Accept only productId and qty; the server computes and returns the total.' },
      { find: 'GET /getOrders?userId=42', title: 'Any user can read anyone\'s orders', severity: 'high', why: 'Changing userId=42 to 43 returns another person\'s orders: an insecure direct object reference, the top item in the OWASP API Security Top 10.', fix: 'Take the user from the access token (GET /v1/orders lists the caller\'s orders) and check ownership on GET /v1/orders/{id}.' },
      { find: 'PUT /orders/{id}', title: 'Clients can set any status', severity: 'high', why: 'A customer could mark their own order as SHIPPED or REFUNDED. Status is a state machine that the server controls.', fix: 'Expose allowed transitions as actions (POST /v1/orders/{id}/cancel) and let the fulfilment service set SHIPPED internally.' },
      { find: 'body: { userId, items', title: 'Retries create duplicate orders', severity: 'high', why: 'Mobile networks drop responses. When the app retries, the server creates a second order and may charge twice.', fix: 'Require an Idempotency-Key header; store the key with the result and return the same order for a repeated key.' },
      { find: '200 { success: false', title: 'Errors return 200', severity: 'medium', why: 'Clients, proxies and monitoring treat 200 as success, so failures are invisible in dashboards and retries behave wrongly.', fix: 'Return 409 (or 422) with { error: { code: "OUT_OF_STOCK", message, details } }.' },
      { find: 'every order the user ever placed', title: 'No pagination', severity: 'medium', why: 'A long-time customer has thousands of orders: slow queries, huge responses, and memory spikes on phones.', fix: 'Cursor pagination with a default and maximum limit: ?limit=20&cursor=...' },
      { find: 'POST /createOrder', title: 'Verbs in URLs and no version', severity: 'low', why: 'createOrder, getOrders and orders/cancel follow three styles. It makes the API harder to learn and to evolve.', fix: 'Resources and methods: POST /v1/orders, GET /v1/orders, POST /v1/orders/{id}/cancel.' },
    ],
    after: `POST /v1/orders                         Idempotency-Key: 7f3c2a…
  body: { items: [{ productId, qty }], shippingAddressId }
  → 201 Created   Location: /v1/orders/ord_123
       { id: "ord_123", status: "PENDING_PAYMENT", total: { amount: 4999, currency: "USD" } }
  → 409 { error: { code: "OUT_OF_STOCK", message: "…", details: [{ productId: "p_9" }] } }

GET /v1/orders?limit=20&cursor=eyJpZCI6…     (the user comes from the access token)
  → 200 { data: [ … ], nextCursor: "eyJpZCI6…" }

POST /v1/orders/ord_123/cancel           Idempotency-Key: 9a1d…
  → 200 { id: "ord_123", status: "CANCELLED" }
  → 409 { error: { code: "ALREADY_SHIPPED" } }

Status changes such as SHIPPED come from the fulfilment service, not from clients.`,
    labs: ['rest-crud', 'idempotency', 'pagination', 'rbac'],
  },
  {
    id: 'feed-api',
    title: 'A social feed API with a breaking change',
    icon: '📰',
    level: 'Intermediate',
    context: 'The feed API serves the web app and two mobile apps. Older app versions stay installed for months.',
    before: `GET /feed?page=3&pageSize=1000
  → 200 { posts: [ … ], totalCount: 48213 }

GET /posts/{id}
  → { id, text, author: { id, name, email, phone, passwordHash },
      likes: [ …every user who liked the post… ] }

POST /posts/{id}/like
  → 200   (calling it twice counts two likes)

Friday's release: the field "text" is renamed to "body" in place.`,
    issues: [
      { find: 'email, phone, passwordHash', title: 'Leaks personal data and password hashes', severity: 'high', why: 'Every reader of a post gets the author\'s email, phone and password hash. That is a data breach waiting to be scraped.', fix: 'A separate public author shape: { id, name, avatarUrl }. Never serialize database rows directly.' },
      { find: 'renamed to "body" in place', title: 'Breaking change without a version', severity: 'high', why: 'Installed mobile apps still read "text" and will show empty posts until users update, which can take months.', fix: 'Add "body", keep "text" and mark it deprecated (Deprecation and Sunset headers), remove it only in /v2 after usage drops.' },
      { find: 'page=3', title: 'Offset pagination on a live feed', severity: 'medium', why: 'New posts shift every page, so users see duplicates or miss posts, and deep offsets are slow (the database still scans the skipped rows).', fix: 'Cursor pagination on (created_at, id): ?cursor=...&limit=20.' },
      { find: 'pageSize=1000', title: 'No maximum page size', severity: 'medium', why: 'One client asking for 1000 posts with authors and likes can overload the service.', fix: 'Default 20, maximum 50; reject or clamp larger values.' },
      { find: '…every user who liked the post…', title: 'Unbounded nested list', severity: 'medium', why: 'A viral post has millions of likes; the response grows without limit.', fix: 'Return likeCount and likedByMe; list likers through GET /v1/posts/{id}/likes with pagination.' },
      { find: 'calling it twice counts two likes', title: 'Liking is not idempotent', severity: 'medium', why: 'Double taps and retries inflate counts, and there is no way to unlike.', fix: 'PUT /v1/posts/{id}/likes/me (a unique row per user and post) and DELETE to unlike.' },
      { find: 'totalCount: 48213', title: 'An exact count on every page', severity: 'low', why: 'COUNT(*) on a big feed is expensive and users do not need it.', fix: 'Drop it, or return an estimate that is cached.' },
    ],
    after: `GET /v1/feed?limit=20&cursor=eyJ0cyI6MTcxOH0     (limit max 50)
  → 200 { data: [ … ], nextCursor: "eyJ0cyI6MTcxN30" }

GET /v1/posts/{id}
  → { id, body, text, author: { id, name, avatarUrl }, likeCount: 1204, likedByMe: true }
     "text" is deprecated (Deprecation and Sunset headers) and removed in /v2.

GET    /v1/posts/{id}/likes?limit=50&cursor=…
PUT    /v1/posts/{id}/likes/me   → 204   (liking twice is still one like)
DELETE /v1/posts/{id}/likes/me   → 204`,
    labs: ['pagination', 'rest-crud', 'graphql-vs-rest', 'http-caching'],
  },
  {
    id: 'upload-api',
    title: 'A video upload API',
    icon: '🎞️',
    level: 'Intermediate',
    context: 'Users upload videos of up to 5 GB from phones and browsers. The videos are transcoded before they can be watched.',
    before: `POST /api/upload
  Content-Type: multipart/form-data
  file: <the whole video, up to 5 GB>
  → waits until the video is transcoded, then 200 { url }

GET /api/files/{fileId}/download
  → the API server reads the file from S3 and streams it to the client`,
    issues: [
      { find: 'file: <the whole video, up to 5 GB>', title: 'Huge uploads go through the API servers', severity: 'high', why: 'Each upload ties up an API server and its memory and bandwidth for minutes; a few hundred users can take the fleet down, and load balancers time out long requests.', fix: 'The API hands out presigned URLs and the client uploads straight to object storage.' },
      { find: 'waits until the video is transcoded', title: 'Long work inside the request', severity: 'high', why: 'Transcoding takes minutes. The connection will time out, the client retries, and the video is processed twice.', fix: 'Return 202 Accepted with a video resource whose status the client polls, or notify by webhook or push.' },
      { find: 'POST /api/upload', title: 'No resume after a network failure', severity: 'medium', why: 'A phone that loses signal at 4.9 GB starts again from zero.', fix: 'Multipart upload: the file is split into parts (for example 100 MB) that are uploaded and retried independently, then completed.' },
      { find: 'Content-Type: multipart/form-data', title: 'No declared limits or checks', severity: 'medium', why: 'Without a declared size, type and checksum, the service cannot reject bad files early or detect corruption.', fix: 'The client declares size, type and SHA-256 first; the server validates, and scans the file before processing.' },
      { find: 'reads the file from S3 and streams it', title: 'Downloads go through the API servers', severity: 'medium', why: 'Every download costs API server bandwidth and is slow for users far away.', fix: 'Redirect (302) to a CDN URL or a short-lived presigned GET URL.' },
    ],
    after: `POST /v1/uploads        { fileName, sizeBytes, contentType, sha256 }
  → 201 { uploadId, parts: [{ partNumber: 1, url: "https://bucket.s3…&X-Amz-Signature=…" }, …], expiresAt }
  (the client PUTs each 100 MB part straight to object storage and retries only failed parts)

POST /v1/uploads/{uploadId}/complete     { parts: [{ partNumber, etag }] }
  → 202 Accepted { videoId: "vid_42", status: "PROCESSING" }

GET /v1/videos/vid_42
  → 200 { status: "PROCESSING" | "READY" | "FAILED", playbackUrl? }
Webhook video.ready → the app's callback URL (signed)

GET /v1/videos/vid_42/download   → 302 Location: https://cdn.example.com/…signed`,
    labs: ['cdn', 'webhooks', 'message-queue', 'cloud:s3'],
  },
  {
    id: 'payments-api',
    title: 'A payments API with webhooks',
    icon: '💳',
    level: 'Advanced',
    context: 'A startup is building a payments API for online shops. Merchants call it to charge cards and receive webhooks when a payment completes.',
    before: `POST /charge
  body: { cardNumber, cvv, expiry, amount: 49.99, currency }
  → 200 { status: "ok" }   (after calling the card network; can take 30 s)

Webhook to the merchant:
  POST https://merchant.example.com/hook
  body: { event: "charge.succeeded", chargeId, amount }
  (sent once; if the merchant is down, the event is lost)`,
    issues: [
      { find: 'cardNumber, cvv', title: 'Raw card data reaches the merchant\'s and your servers', severity: 'high', why: 'Handling card numbers puts every system they touch in PCI DSS scope, and storing a CVV after authorization is not allowed at all.', fix: 'Collect cards in a hosted field or SDK that sends them straight to the payment vault and returns a token; the API takes that payment method token.' },
      { find: 'POST /charge', title: 'No idempotency key', severity: 'high', why: 'When the 30-second call times out, the merchant retries and the customer is charged twice.', fix: 'Require an Idempotency-Key (for example the order id); a repeated key returns the first result.' },
      { find: 'amount: 49.99', title: 'Money as a floating-point number', severity: 'high', why: '49.99 cannot be represented exactly in binary floating point; rounding errors appear in sums, refunds and currency conversion.', fix: 'Integer minor units: amount: 4999 with currency "usd" (and know which currencies have no minor unit, such as JPY).' },
      { find: 'body: { event: "charge.succeeded"', title: 'Unsigned webhooks', severity: 'high', why: 'Anyone who knows the URL can send "charge.succeeded" and get goods for free.', fix: 'Sign each webhook with an HMAC over a timestamp and the body; merchants verify it and reject old timestamps to stop replays.' },
      { find: 'sent once', title: 'Webhooks are sent once', severity: 'high', why: 'Merchants deploy, crash and time out. Lost events mean orders paid but never shipped.', fix: 'Deliver at least once with retries and backoff for days, include an event id for de-duplication, and offer an events list endpoint to catch up.' },
      { find: 'can take 30 s', title: 'A slow synchronous call', severity: 'medium', why: 'Holding the merchant\'s request open for 30 seconds ties up their servers and leads to timeouts and retries.', fix: 'Create a payment object that moves through states (processing, requires_action, succeeded, failed); return quickly and report the result by webhook or polling.' },
    ],
    after: `POST /v1/payment_intents         Idempotency-Key: order_8812
  body: { amount: 4999, currency: "usd", paymentMethod: "pm_tok_…" }   (card tokenized in the browser)
  → 201 { id: "pi_123", status: "processing" }

GET /v1/payment_intents/pi_123   → { status: "succeeded" | "requires_action" | "failed" }

Webhook (at least once, retried with backoff for up to 3 days):
  POST https://merchant.example.com/hook
  Signature: t=1718000000,v1=hmac_sha256(secret, t + "." + body)
  body: { id: "evt_77", type: "payment_intent.succeeded", data: { id: "pi_123", amount: 4999 } }
  The merchant verifies the signature and timestamp, records evt_77, ignores repeats, and returns 2xx quickly.`,
    labs: ['idempotency', 'webhooks', 'retries-backoff', 'saga'],
  },
];
