import { randArray, randInt } from '../trace';
import type { Item } from '../types';
import { randWord } from './common';

const he = (path: string, name: string) => ({ name: `HackerEarth: ${name}`, url: `https://www.hackerearth.com/${path}/` });
const S = 'hackerearth' as const;
const ADAPTED = 'HackerEarth reads input and prints output; here the function receives the values and returns the answer.';

/** Max-heap helpers shared by the heap problems (inserted into the shown code). */
const HEAP = `
  function push(x) {
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0 && heap[(i - 1) >> 1] < heap[i]) {
      t.c('heap steps');
      [heap[(i - 1) >> 1], heap[i]] = [heap[i], heap[(i - 1) >> 1]];
      i = (i - 1) >> 1;
    }
  }
  function pop() {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      while (true) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l] > heap[m]) m = l;
        if (r < heap.length && heap[r] > heap[m]) m = r;
        if (m === i) break;
        t.c('heap steps');
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  }`;

export const HACKEREARTH: Item[] = [
  {
    id: 'count-divisors',
    title: 'Count Divisors',
    section: S,
    group: 'Basic programming',
    difficulty: 'Easy',
    summary: 'How many numbers between l and r are divisible by k? A loop checks each one; a formula answers instantly.',
    statement: ['Given integers l, r and k, return how many numbers in the range l..r (both included) are divisible by k.', ADAPTED],
    idea: ['Loop: test every number with x % k === 0. O(r − l).', 'Formula: multiples of k up to r are ⌊r / k⌋; up to l − 1 are ⌊(l − 1) / k⌋. The difference is the answer. O(1).'],
    params: ['l', 'r', 'k'],
    examples: [
      { args: [1, 10, 1], out: 10 },
      { args: [5, 20, 4], out: 4, explain: '8, 12, 16, 20.' },
    ],
    approaches: [
      {
        name: 'Check every number',
        idea: 'Loop from l to r.',
        time: 'O(r − l)',
        space: 'O(1)',
        src: `
function solve(l, r, k) {
  let count = 0;
  for (let x = l; x <= r; x++) {
    t.c('checks');
    if (x % k === 0) count++;
    t.d(x + (x % k === 0 ? ' is divisible by ' + k : ' is not'), { x, count });
  }
  return count;
}`,
      },
      {
        name: 'Count multiples with division',
        idea: '⌊r / k⌋ − ⌊(l − 1) / k⌋.',
        time: 'O(1)',
        space: 'O(1)',
        src: `
function solve(l, r, k) {
  t.c('checks');
  t.s('Multiples of ' + k + ' up to ' + r + ': ' + Math.floor(r / k) + '; up to ' + (l - 1) + ': ' + Math.floor((l - 1) / k), { l, r, k });
  return Math.floor(r / k) - Math.floor((l - 1) / k);
}`,
      },
    ],
    gen: (n, r) => [randInt(r, 1, 5), 10 * n, randInt(r, 2, 9)],
    maxNumber: 100000,
    source: he('practice/basic-programming/input-output/basics-of-input-output/practice-problems/algorithm/count-divisors', 'Count Divisors'),
    notes: ['The constraints here are tiny (r ≤ 1000), so the loop passes; the formula is what scales and what interviewers look for.', 'Off-by-one: use l − 1, not l, so that l itself is counted when it is a multiple.'],
    edge: ['l = r.', 'k bigger than r: 0.'],
    realWorld: ['Counting how many billing periods, sprints or scheduled runs fall inside a date range.'],
    related: ['divisor-conundrum', 'fizzbuzz'],
  },
  {
    id: 'toggle-string',
    title: 'Toggle String',
    section: S,
    group: 'Basic programming',
    difficulty: 'Easy',
    summary: 'Swap the case of every letter: upper becomes lower and lower becomes upper.',
    statement: ['Given a string of English letters, change every uppercase letter to lowercase and every lowercase letter to uppercase, and return the result.', ADAPTED],
    idea: ['For each character, compare it with its upper-case form to tell which case it is, then flip it.', 'In ASCII the two cases differ only in one bit (32), so code ^ 32 flips a letter’s case.'],
    params: ['s'],
    examples: [
      { args: ['abcdE'], out: 'ABCDe' },
      { args: ['HackerEarth'], out: 'hACKEReARTH' },
    ],
    approaches: [
      {
        name: 'Flip each character',
        idea: 'Upper to lower, lower to upper.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    out += ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase();
    t.c('steps');
    t.d('"' + ch + '" → "' + out[i] + '"', { i, out }, t.arr('s', s.split(''), { marks: t.m(t.r(0, i - 1, 'done'), { [i]: 'active' }) }), t.arr('out', out.split(''), { marks: { [i]: 'found' } }));
  }
  return out;
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(n)' },
    source: he('practice/basic-programming/input-output/basics-of-input-output/practice-problems/algorithm/modify-the-string', 'Toggle String'),
    notes: ['Building a string with += in a loop is fine in modern JavaScript engines; in Java use a StringBuilder.', 'The XOR-32 trick only works for ASCII letters; toUpperCase handles other alphabets.'],
    edge: ['All one case.', 'One character.'],
    realWorld: ['Case folding before comparisons (usernames, emails, search queries).'],
  },
  {
    id: 'monk-friends',
    title: 'Monk and his Friends',
    section: S,
    group: 'Hashing and trees',
    difficulty: 'Easy',
    summary: 'Students enter a class one by one; each wants to sit with someone who has exactly the same number of candies. Answer YES or NO for each newcomer.',
    statement: ['The first n numbers are the candies of students already in the class. Each remaining number is a new student who enters in order. For every new student, answer "YES" if someone in the class (including earlier newcomers) has the same count, else "NO". The newcomer then stays in the class.', ADAPTED],
    idea: ['Scanning the class for every newcomer is O(class size) per student: O((n + m)²) in total.', 'A hash set of counts already in the class answers each newcomer in O(1). (The original lists it under binary search trees; a balanced BST set gives O(log n) per student.)'],
    params: ['n', 'candies'],
    examples: [
      { args: [2, [3, 2, 9, 11, 2]], out: ['NO', 'NO', 'YES'] },
      { args: [1, [5, 5, 5, 1]], out: ['YES', 'YES', 'NO'] },
    ],
    approaches: [
      {
        name: 'Scan the class',
        idea: 'Compare the newcomer with everyone present.',
        time: 'O((n + m)²)',
        space: 'O(1) extra',
        src: `
function solve(n, candies) {
  const out = [];
  for (let i = n; i < candies.length; i++) {
    let found = false;
    for (let j = 0; j < i && !found; j++) {
      t.c('checks');
      if (candies[j] === candies[i]) found = true;
    }
    out.push(found ? 'YES' : 'NO');
    t.d('Student with ' + candies[i] + ' candies: ' + out[out.length - 1], { i, found }, t.arr('candies (class | newcomers)', candies, { marks: t.m(t.r(0, i - 1, 'visited'), { [i]: found ? 'found' : 'bad' }), ptr: { new: i } }));
  }
  return out;
}`,
      },
      {
        name: 'Hash set of counts',
        idea: 'Look up the newcomer’s count, then add it.',
        time: 'O(n + m)',
        space: 'O(n + m)',
        src: `
function solve(n, candies) {
  const inClass = new Set(candies.slice(0, n));
  const out = [];
  for (let i = n; i < candies.length; i++) {
    t.c('checks');
    out.push(inClass.has(candies[i]) ? 'YES' : 'NO');
    inClass.add(candies[i]);
    t.d('Student with ' + candies[i] + ' candies: ' + out[out.length - 1], { i }, t.arr('candies (class | newcomers)', candies, { marks: { [i]: out[out.length - 1] === 'YES' ? 'found' : 'bad' }, ptr: { new: i } }), t.map('counts in the class', inClass, candies[i]));
  }
  return out;
}`,
      },
    ],
    gen: (n, r) => [Math.max(1, Math.floor(n / 2)), randArray(r, n, 1, 4 * n)],
    source: he('practice/data-structures/trees/binary-search-tree/practice-problems/algorithm/monk-and-his-friends', 'Monk and his Friends'),
    notes: ['With n and m up to 10⁵, the scan needs up to 4 × 10¹⁰ comparisons and times out; the set needs 2 × 10⁵ operations.', 'Values go up to 10¹²: still fine as JavaScript numbers (exact up to 2⁵³) and as Set keys.'],
    edge: ['All counts equal.', 'n = 1.'],
    realWorld: ['"Have we seen this before?" checks on a stream: duplicate detection, session lookups.'],
    related: ['contains-duplicate', 'two-sum'],
  },
  {
    id: 'magical-candy-bags',
    title: 'Monk and the Magical Candy Bags',
    section: S,
    group: 'Heaps',
    difficulty: 'Easy',
    summary: 'Each minute, eat all candies from one bag; the bag then refills to half. Greedy (always the fullest bag) is optimal, and a max-heap finds the fullest bag in log n.',
    statement: ['There are n bags of candies. Each minute you may empty one bag; after you eat its X candies it magically holds ⌊X / 2⌋. Return the most candies you can eat in k minutes.', ADAPTED],
    idea: ['Eating the fullest bag now is never worse: every bag only shrinks when eaten, so the largest value available should be taken first.', 'Scanning for the fullest bag each minute is O(n) per minute.', 'A max-heap gives the fullest bag in O(log n): pop X, add it, push ⌊X / 2⌋.'],
    params: ['bags', 'k'],
    examples: [
      { args: [[2, 1, 7, 4, 2], 3], out: 14, explain: '7 + 4 + 3.' },
      { args: [[10], 4], out: 18, explain: '10 + 5 + 2 + 1.' },
    ],
    approaches: [
      {
        name: 'Scan for the fullest bag',
        idea: 'Find the maximum every minute.',
        time: 'O(k · n)',
        space: 'O(n)',
        src: `
function solve(bags, k) {
  const b = bags.slice();
  let eaten = 0;
  for (let minute = 1; minute <= k; minute++) {
    let best = 0;
    for (let i = 1; i < b.length; i++) {
      t.c('steps');
      if (b[i] > b[best]) best = i;
    }
    eaten += b[best];
    t.d('Minute ' + minute + ': eat ' + b[best] + ' from bag ' + best + ' (total ' + eaten + ')', { minute, eaten }, t.arr('bags', b, { bars: true, marks: { [best]: 'found' } }));
    b[best] = Math.floor(b[best] / 2);
  }
  return eaten;
}`,
      },
      {
        name: 'Max-heap',
        idea: 'Pop the fullest bag, push back half.',
        time: 'O((n + k) log n)',
        space: 'O(n)',
        src: `
function solve(bags, k) {
  const heap = [];
  for (const x of bags) push(x);
  let eaten = 0;
  for (let minute = 1; minute <= k; minute++) {
    const x = pop();
    eaten += x;
    t.c('steps');
    t.d('Minute ' + minute + ': the heap gives the fullest bag, ' + x + ' (total ' + eaten + ')', { minute, x, eaten }, t.heap('max-heap of bags', heap));
    push(Math.floor(x / 2));
  }
  return eaten;
${HEAP}
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, 1, 1000), n],
    source: he('practice/data-structures/trees/heapspriority-queues/practice-problems/algorithm/monk-and-the-magical-candy-bags', 'Monk and the Magical Candy Bags'),
    notes: ['The growth table uses k = n minutes: the scan grows with n², the heap with n log n.', 'Values reach 10¹⁰ in the original, so totals need 64-bit integers in C++ or Java.'],
    edge: ['k = 0: 0.', 'Bags of 0 candies.', 'k larger than useful: the bags reach 0 and stay there.'],
    realWorld: ['Priority queues schedule "most valuable next" work: job schedulers, Huffman coding, bandwidth allocation.'],
    related: ['champions-league', 'heap-sort', 'top-k-frequent'],
  },
  {
    id: 'champions-league',
    title: 'Monk and Champions League',
    section: S,
    group: 'Heaps',
    difficulty: 'Easy',
    summary: 'A ticket costs as many pounds as its row has empty seats. Sell tickets to n fans one by one for the most money: always sell from the emptiest row, found with a max-heap.',
    statement: ['A stadium has rows with given numbers of empty seats. A ticket in a row with K empty seats costs K pounds. n fans buy one ticket each, in order. Return the most money the club can make.', ADAPTED],
    idea: ['Each sale should use the row with the most empty seats (greedy): prices only go down as seats fill.', 'Max-heap of empty-seat counts: pop K, earn K, push K − 1 if it is still above 0.'],
    params: ['seats', 'fans'],
    examples: [
      { args: [[1, 2, 4], 4], out: 11, explain: '4 + 3 + 2 + 2.' },
      { args: [[3, 3], 3], out: 8, explain: '3 + 3 + 2.' },
    ],
    approaches: [
      {
        name: 'Scan for the emptiest row',
        idea: 'Find the maximum for each fan.',
        time: 'O(n · M)',
        space: 'O(M)',
        src: `
function solve(seats, fans) {
  const s = seats.slice();
  let money = 0;
  for (let f = 1; f <= fans; f++) {
    let best = 0;
    for (let i = 1; i < s.length; i++) {
      t.c('steps');
      if (s[i] > s[best]) best = i;
    }
    money += s[best];
    t.d('Fan ' + f + ' buys in row ' + best + ' for ' + s[best] + ' (total ' + money + ')', { f, money }, t.arr('empty seats per row', s, { bars: true, marks: { [best]: 'found' } }));
    s[best]--;
  }
  return money;
}`,
      },
      {
        name: 'Max-heap',
        idea: 'Pop the emptiest row, push it back with one seat fewer.',
        time: 'O((M + n) log M)',
        space: 'O(M)',
        src: `
function solve(seats, fans) {
  const heap = [];
  for (const x of seats) push(x);
  let money = 0;
  for (let f = 1; f <= fans; f++) {
    const k = pop();
    money += k;
    t.c('steps');
    t.d('Fan ' + f + ' pays ' + k + ' (total ' + money + ')', { f, k, money }, t.heap('max-heap of empty seats', heap));
    if (k > 1) push(k - 1);
  }
  return money;
${HEAP}
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, 1, 20), n],
    source: he('practice/data-structures/trees/heapspriority-queues/practice-problems/algorithm/monk-and-champions-league', 'Monk and Champions League'),
    notes: ['Same pattern as the candy bags: repeatedly take the largest, change it, put it back. Recognizing "repeated max with updates" means heap.'],
    edge: ['Rows of 1 seat (they leave the heap).', 'More fans than one row can hold.'],
    realWorld: ['Dynamic pricing by remaining capacity, load balancing to the least loaded server (a min-heap).'],
    related: ['magical-candy-bags', 'heap-sort'],
  },
  {
    id: 'divisor-conundrum',
    title: 'Monk and Divisor Conundrum',
    section: S,
    group: 'Number theory',
    difficulty: 'Medium',
    summary: 'Many queries ask how many array values are divisible by p, by q, or by both. Precompute, for every d, how many values d divides; then each query is inclusion-exclusion in O(1).',
    statement: ['Given an integer array and a list of queries (p, q), answer each query with the number of array elements divisible by p or by q (or both).', ADAPTED],
    idea: ['Per query, scanning the array costs O(n): O(n · queries) total.', 'Precompute freq[v] (how many times v appears) and cnt[d] = Σ freq[d], freq[2d], freq[3d]… for every d up to the maximum value. That sum over all d is M/1 + M/2 + … ≈ M log M.', 'Answer = cnt[p] + cnt[q] − cnt[lcm(p, q)] (the ones divisible by both were counted twice).'],
    params: ['a', 'queries'],
    examples: [
      { args: [[2, 3, 5, 7], [[2, 3], [2, 5], [3, 7]]], out: [2, 2, 2] },
      { args: [[12, 6, 4, 9, 8], [[2, 3], [4, 6], [5, 7]]], out: [5, 4, 0] },
    ],
    approaches: [
      {
        name: 'Scan per query',
        idea: 'Check every element for every query.',
        time: 'O(n · queries)',
        space: 'O(1)',
        src: `
function solve(a, queries) {
  const out = [];
  for (const [p, q] of queries) {
    let count = 0;
    for (const x of a) {
      t.c('steps');
      if (x % p === 0 || x % q === 0) count++;
    }
    out.push(count);
    t.d('Query (' + p + ', ' + q + '): ' + count, { p, q, count }, t.arr('a', a, { marks: t.ks(a.map((x, i) => (x % p === 0 || x % q === 0 ? i : -1)).filter((i) => i >= 0), 'found') }));
  }
  return out;
}`,
      },
      {
        name: 'Precompute multiples, inclusion-exclusion',
        idea: 'cnt[d] for every d; each query in O(1).',
        time: 'O(M log M + queries)',
        space: 'O(M)',
        src: `
function solve(a, queries) {
  const M = Math.max(...a);
  const freq = new Array(M + 1).fill(0);
  for (const x of a) freq[x]++;
  const cnt = new Array(M + 1).fill(0);
  for (let d = 1; d <= M; d++) {
    for (let m = d; m <= M; m += d) {
      cnt[d] += freq[m];
      t.c('steps');
    }
  }
  t.s('cnt[d] = how many values d divides', null, t.arr('cnt', cnt.slice(0, 40), { marks: {} }));
  const gcd = (x, y) => (y ? gcd(y, x % y) : x);
  const out = [];
  for (const [p, q] of queries) {
    const l = (p / gcd(p, q)) * q;
    const both = l <= M ? cnt[l] : 0;
    out.push((p <= M ? cnt[p] : 0) + (q <= M ? cnt[q] : 0) - both);
    t.c('steps');
    t.d('Query (' + p + ', ' + q + '): cnt[' + p + '] + cnt[' + q + '] − cnt[lcm ' + l + '] = ' + out[out.length - 1], { p, q, l });
  }
  return out;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, 1, 2 * n), Array.from({ length: n }, () => [randInt(r, 2, 9), randInt(r, 2, 9)])],
    source: he('problem/algorithm/monk-and-divisor-conundrum-56e0eb99', 'Monk and Divisor Conundrum'),
    notes: ['The growth table uses as many queries as elements: the scan grows with n², the precomputation with n log n.', 'The harmonic sum trick (looping d over its multiples) also builds divisor counts and a sieve of smallest prime factors.', 'p and q can be equal; then lcm = p and the formula still works.'],
    edge: ['p or q larger than every value.', 'p = q.'],
    realWorld: ['Precompute once, answer many queries fast: the idea behind indexes, prefix sums and materialized views.'],
    related: ['count-divisors', 'count-primes', 'gcd-array'],
  },
];
