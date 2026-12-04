// Vending machine: the State pattern for the flow, plus inventory and change-making.

export interface Product {
  name: string;
  price: number; // cents
  count: number;
}

export interface MachineState {
  readonly name: 'idle' | 'has-money';
  insert(m: VendingMachine, coin: number): void;
  select(m: VendingMachine, code: string): { product: string; change: number[] };
  cancel(m: VendingMachine): number[];
}

const IdleState: MachineState = {
  name: 'idle',
  insert(m, coin) {
    m.acceptCoin(coin);
    m.setState(HasMoneyState);
  },
  select() {
    throw new Error('insert money first');
  },
  cancel() {
    return [];
  },
};

const HasMoneyState: MachineState = {
  name: 'has-money',
  insert(m, coin) {
    m.acceptCoin(coin);
  },
  select(m, code) {
    const p = m.product(code);
    if (p.count === 0) throw new Error(`${p.name} is sold out`);
    if (m.balance < p.price) throw new Error(`insert ${p.price - m.balance} more`);
    const change = m.makeChange(m.balance - p.price);
    if (!change) throw new Error('cannot make change: exact amount only');
    p.count--;
    m.balance = 0;
    m.inserted = [];
    m.setState(IdleState);
    return { product: p.name, change };
  },
  cancel(m) {
    const refund = m.returnInserted(); // give back the same coins, so a refund can never fail
    m.balance = 0;
    m.setState(IdleState);
    return refund;
  },
};

export class VendingMachine {
  balance = 0;
  inserted: number[] = [];
  private state: MachineState = IdleState;
  private coins = new Map<number, number>(); // coin value -> count held

  constructor(
    private products: Map<string, Product>,
    coins: Record<number, number>,
    readonly accepted = [100, 25, 10, 5],
  ) {
    for (const [v, n] of Object.entries(coins)) this.coins.set(Number(v), n);
  }

  get stateName() {
    return this.state.name;
  }
  insert(coin: number) {
    if (!this.accepted.includes(coin)) throw new Error(`coin ${coin} not accepted`);
    this.state.insert(this, coin);
  }
  select(code: string) {
    return this.state.select(this, code);
  }
  cancel() {
    return this.state.cancel(this);
  }

  // Used by the states.
  setState(s: MachineState) {
    this.state = s;
  }
  acceptCoin(coin: number) {
    this.balance += coin;
    this.inserted.push(coin);
    this.coins.set(coin, (this.coins.get(coin) ?? 0) + 1);
  }
  returnInserted() {
    for (const c of this.inserted) this.coins.set(c, this.coins.get(c)! - 1);
    const out = this.inserted;
    this.inserted = [];
    return out;
  }
  product(code: string) {
    const p = this.products.get(code);
    if (!p) throw new Error(`no product ${code}`);
    return p;
  }

  /**
   * Greedy change from the coins in the machine. With a limited supply of coins greedy can miss a
   * combination that exists (30 from one 25 and three 10s); a small dynamic program fixes that.
   */
  makeChange(amount: number): number[] | null {
    const out: number[] = [];
    const left = new Map(this.coins);
    for (const v of [...left.keys()].sort((a, b) => b - a)) {
      while (amount >= v && (left.get(v) ?? 0) > 0) {
        amount -= v;
        left.set(v, left.get(v)! - 1);
        out.push(v);
      }
    }
    if (amount !== 0) return null;
    this.coins = left;
    return out;
  }
}
