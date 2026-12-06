import { randArray, randInt } from '../trace';
import type { Item } from '../types';
import { randWord } from './common';

const hr = (slug: string, name: string) => ({ name: `HackerRank: ${name}`, url: `https://www.hackerrank.com/challenges/${slug}/problem` });
const S = 'hackerrank' as const;
const WARM = 'Warm-up';
const ARR = 'Interview kit: arrays';
const HASH = 'Interview kit: hash maps';
const shuffle = <T,>(a: T[], r: () => number) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(r, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const ADAPTED = 'HackerRank reads input and prints output; here the function receives the values and returns the answer.';

export const HACKERRANK: Item[] = [
  {
    id: 'simple-array-sum',
    title: 'Simple Array Sum',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'Add up the numbers in an array: the first problem most people solve on HackerRank.',
    statement: ['Given an array of integers, return the sum of its elements.', ADAPTED],
    idea: ['Keep a running total and add each element. One pass, O(n).'],
    params: ['ar'],
    examples: [
      { args: [[1, 2, 3, 4, 10, 11]], out: 31 },
      { args: [[5]], out: 5 },
    ],
    approaches: [
      {
        name: 'Running total',
        idea: 'Add each element to a total.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(ar) {
  let total = 0;
  for (let i = 0; i < ar.length; i++) {
    total += ar[i];
    t.c('additions');
    t.d('Add ' + ar[i] + ': total = ' + total, { i, total }, t.arr('ar', ar, { marks: t.m(t.r(0, i - 1, 'done'), { [i]: 'active' }) }));
  }
  return total;
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    source: hr('simple-array-sum', 'Simple Array Sum'),
    notes: ['ar.reduce((s, x) => s + x, 0) is the one-line version.', 'In languages with 32-bit int, large sums overflow: use a 64-bit type (see A Very Big Sum).'],
    edge: ['One element.', 'Negative numbers.'],
    realWorld: ['Totals in reports and metrics; the running-accumulator pattern behind every reduce.'],
    related: ['mini-max-sum'],
  },
  {
    id: 'compare-the-triplets',
    title: 'Compare the Triplets',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'Two people are rated in three categories; one point to whoever scores higher in each category.',
    statement: ['Alice and Bob each have three ratings. For each position, the one with the higher rating gets a point (no point on a tie). Return [Alice’s points, Bob’s points].', ADAPTED],
    idea: ['Compare position by position and count.'],
    params: ['a', 'b'],
    examples: [
      { args: [[5, 6, 7], [3, 6, 10]], out: [1, 1] },
      { args: [[17, 28, 30], [99, 16, 8]], out: [2, 1] },
    ],
    approaches: [
      {
        name: 'Compare each position',
        idea: 'One comparison per category.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(a, b) {
  let alice = 0;
  let bob = 0;
  for (let i = 0; i < a.length; i++) {
    t.c('comparisons');
    if (a[i] > b[i]) alice++;
    else if (b[i] > a[i]) bob++;
    t.d('Category ' + i + ': ' + a[i] + ' vs ' + b[i] + ' → Alice ' + alice + ', Bob ' + bob, { i, alice, bob }, t.arr('Alice', a, { marks: { [i]: a[i] > b[i] ? 'found' : 'compare' } }), t.arr('Bob', b, { marks: { [i]: b[i] > a[i] ? 'found' : 'compare' } }));
  }
  return [alice, bob];
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    source: hr('compare-the-triplets', 'Compare the Triplets'),
    notes: ['Ties give nobody a point: the else-if (not a plain else) handles it.'],
    edge: ['All ties: [0, 0].'],
    realWorld: ['Head-to-head comparisons, A/B metric scorecards.'],
  },
  {
    id: 'diagonal-difference',
    title: 'Diagonal Difference',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'The absolute difference between the sums of the two diagonals of a square matrix.',
    statement: ['Given an n × n matrix, return |sum of the main diagonal − sum of the other diagonal|.', ADAPTED],
    idea: ['The main diagonal is m[i][i]; the other one is m[i][n − 1 − i]. One loop over i adds both.'],
    params: ['m'],
    examples: [
      { args: [[[11, 2, 4], [4, 5, 6], [10, 8, -12]]], out: 15, explain: '|4 − 19| = 15.' },
      { args: [[[1, 2], [3, 4]]], out: 0 },
    ],
    approaches: [
      {
        name: 'One loop, both diagonals',
        idea: 'Index arithmetic instead of scanning the whole matrix.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(m) {
  const n = m.length;
  let main = 0;
  let other = 0;
  for (let i = 0; i < n; i++) {
    main += m[i][i];
    other += m[i][n - 1 - i];
    t.c('additions', 2);
    t.d('Row ' + i + ': add ' + m[i][i] + ' and ' + m[i][n - 1 - i], { i, main, other }, t.grid('matrix', m, { marks: t.m(t.ks(Array.from({ length: i }, (_, k) => k + ',' + k), 'done'), t.ks(Array.from({ length: i }, (_, k) => k + ',' + (n - 1 - k)), 'visited'), { [i + ',' + i]: 'active', [i + ',' + (n - 1 - i)]: 'compare' }) }));
  }
  return Math.abs(main - other);
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    source: hr('diagonal-difference', 'Diagonal Difference'),
    notes: ['A double loop over every cell checking i === j works but does n² work for an O(n) answer.'],
    edge: ['1 × 1 matrix: 0.', 'Odd n: the centre cell is on both diagonals and cancels out.'],
    realWorld: ['Index arithmetic on matrices is everywhere in image processing and games (board diagonals in tic-tac-toe).'],
  },
  {
    id: 'plus-minus',
    title: 'Plus Minus',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'The share of positive, negative and zero values, printed with six decimals.',
    statement: ['Given an array, return the fractions of elements that are positive, negative and zero, each as text with exactly 6 digits after the decimal point.', ADAPTED],
    idea: ['Count the three kinds in one pass, divide each count by n, format with toFixed(6).'],
    params: ['arr'],
    examples: [
      { args: [[-4, 3, -9, 0, 4, 1]], out: ['0.500000', '0.333333', '0.166667'] },
      { args: [[1, 1, 0, -1, -1]], out: ['0.400000', '0.400000', '0.200000'] },
    ],
    approaches: [
      {
        name: 'Count and divide',
        idea: 'Three counters, then format.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(arr) {
  let pos = 0;
  let neg = 0;
  let zero = 0;
  for (let i = 0; i < arr.length; i++) {
    t.c('steps');
    if (arr[i] > 0) pos++;
    else if (arr[i] < 0) neg++;
    else zero++;
    t.d(arr[i] + (arr[i] > 0 ? ' is positive' : arr[i] < 0 ? ' is negative' : ' is zero'), { pos, neg, zero }, t.arr('arr', arr, { marks: { [i]: arr[i] > 0 ? 'found' : arr[i] < 0 ? 'bad' : 'dim' } }));
  }
  return [pos, neg, zero].map((c) => (c / arr.length).toFixed(6));
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    source: hr('plus-minus', 'Plus Minus'),
    notes: ['The catch is formatting, not the counting: integer division in some languages gives 0, and the output needs six decimals.'],
    edge: ['All zeros.', 'One element.'],
    realWorld: ['Percent-of-total metrics in dashboards (error rate, share of traffic).'],
  },
  {
    id: 'staircase',
    title: 'Staircase',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'Draw a right-aligned staircase of # characters with n steps.',
    statement: ['Return n lines: line i (from 1) has n − i spaces followed by i # characters, so the staircase is aligned to the right.', ADAPTED],
    idea: ['For i from 1 to n, build " ".repeat(n − i) + "#".repeat(i).'],
    params: ['n'],
    examples: [
      { args: [4], out: ['   #', '  ##', ' ###', '####'] },
      { args: [1], out: ['#'] },
    ],
    approaches: [
      {
        name: 'Pad and repeat',
        idea: 'Spaces then hashes on each line.',
        time: 'O(n²) characters',
        space: 'O(n²) output',
        src: `
function solve(n) {
  const lines = [];
  for (let i = 1; i <= n; i++) {
    lines.push(' '.repeat(n - i) + '#'.repeat(i));
    t.c('characters', n);
    t.d('Line ' + i + ': ' + (n - i) + ' spaces and ' + i + ' #', { i }, t.text('staircase', lines.join('\\n')));
  }
  return lines;
}`,
      },
    ],
    complexity: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)', space: 'O(n²)' },
    maxNumber: 40,
    source: hr('staircase', 'Staircase'),
    notes: ['The output itself has n² characters, so nothing can be faster than O(n²).', 'padStart: "#".repeat(i).padStart(n) does the same.'],
    edge: ['n = 1.', 'Trailing spaces are not allowed in the original checker.'],
    realWorld: ['Text layout and alignment (console tables, log formatting).'],
  },
  {
    id: 'mini-max-sum',
    title: 'Mini-Max Sum',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'The smallest and largest sums of four of five numbers. Sorting works; one pass for the total, the minimum and the maximum is enough.',
    statement: ['Given five positive integers, find the minimum and the maximum sums you can get by adding exactly four of them. Return [min, max]. (Here any length of 2 or more works: add all but one.)', ADAPTED],
    idea: ['The smallest sum leaves out the largest number; the biggest sum leaves out the smallest.', 'So min = total − max and max = total − min. One pass, no sort.'],
    params: ['arr'],
    examples: [
      { args: [[1, 2, 3, 4, 5]], out: [10, 14] },
      { args: [[7, 69, 2, 221, 8974]], out: [299, 9271] },
    ],
    approaches: [
      {
        name: 'Sort, then sum the ends',
        idea: 'Sum the first n − 1 and the last n − 1.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(arr) {
  const a = arr.slice().sort((x, y) => {
    t.c('steps');
    return x - y;
  });
  let low = 0;
  let high = 0;
  for (let i = 0; i < a.length - 1; i++) {
    low += a[i];
    high += a[i + 1];
    t.c('steps');
  }
  t.s('Sorted: leave out the last value for the minimum, the first for the maximum', { low, high }, t.arr('sorted', a, { marks: { 0: 'min', [a.length - 1]: 'found' } }));
  return [low, high];
}`,
      },
      {
        name: 'One pass: total, min, max',
        idea: 'min sum = total − max, max sum = total − min.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(arr) {
  let total = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    total += arr[i];
    min = Math.min(min, arr[i]);
    max = Math.max(max, arr[i]);
    t.c('steps');
    t.d('total ' + total + ', min ' + min + ', max ' + max, { i, total, min, max }, t.arr('arr', arr, { marks: t.m({ [arr.indexOf(min)]: 'min', [arr.indexOf(max)]: 'found' }, { [i]: 'active' }) }));
  }
  return [total - max, total - min];
}`,
      },
    ],
    gen: (n, r) => [randArray(r, Math.max(2, n), 1, 1000)],
    source: hr('mini-max-sum', 'Mini-Max Sum'),
    notes: ['With 5 numbers the difference does not matter; the reasoning (remove the extreme) is what the problem tests, and it scales to any n.', 'The sums exceed 32-bit integers in the original constraints: use 64-bit (long) in Java or C++.'],
    edge: ['All equal: min equals max.', 'Large values: overflow in 32-bit languages.'],
    realWorld: ['Trimmed totals (drop the best and worst score, as in judged sports).'],
    related: ['simple-array-sum', 'birthday-cake-candles'],
  },
  {
    id: 'birthday-cake-candles',
    title: 'Birthday Cake Candles',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'How many candles are the tallest? Track the maximum and how often it appears in one pass.',
    statement: ['Given candle heights, return how many candles have the maximum height.', ADAPTED],
    idea: ['Keep max and count. A taller candle resets count to 1; an equal one adds 1.'],
    params: ['candles'],
    examples: [
      { args: [[3, 2, 1, 3]], out: 2 },
      { args: [[4, 4, 1, 3]], out: 2 },
    ],
    approaches: [
      {
        name: 'One pass',
        idea: 'Reset the count on a new maximum.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(candles) {
  let max = -Infinity;
  let count = 0;
  for (let i = 0; i < candles.length; i++) {
    t.c('steps');
    if (candles[i] > max) {
      max = candles[i];
      count = 1;
    } else if (candles[i] === max) {
      count++;
    }
    t.d('Candle ' + candles[i] + ': tallest is ' + max + ', seen ' + count + ' time(s)', { i, max, count }, t.arr('candles', candles, { bars: true, marks: t.m(t.ks(candles.slice(0, i + 1).map((c, k) => (c === max ? k : -1)).filter((k) => k >= 0), 'found'), { [i]: 'active' }) }));
  }
  return count;
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    source: hr('birthday-cake-candles', 'Birthday Cake Candles'),
    notes: ['Two passes (find the max, then count it) are also O(n) and just as fine; one pass shows the reset trick.'],
    edge: ['All equal: n.', 'One candle: 1.'],
    realWorld: ['"How many items share the top score" in leaderboards.'],
    related: ['mini-max-sum'],
  },
  {
    id: 'time-conversion',
    title: 'Time Conversion',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'Convert a 12-hour time like 07:05:45PM into 24-hour time 19:05:45. The trap is 12 AM and 12 PM.',
    statement: ['Given a time in 12-hour format hh:mm:ssAM or hh:mm:ssPM, return it in 24-hour format hh:mm:ss.', ADAPTED],
    idea: ['Take the hour modulo 12 (so 12 becomes 0), then add 12 for PM.', '12:xx AM → 00:xx, 12:xx PM → 12:xx, 01 PM → 13.'],
    params: ['s'],
    examples: [
      { args: ['07:05:45PM'], out: '19:05:45' },
      { args: ['12:01:00AM'], out: '00:01:00' },
      { args: ['12:45:54PM'], out: '12:45:54' },
    ],
    approaches: [
      {
        name: 'Hour modulo 12, plus 12 for PM',
        idea: 'One rule covers all four cases.',
        time: 'O(1)',
        space: 'O(1)',
        src: `
function solve(s) {
  const pm = s.endsWith('PM');
  const hour = Number(s.slice(0, 2)) % 12 + (pm ? 12 : 0);
  t.c('steps');
  t.s('Hour ' + s.slice(0, 2) + ' mod 12 = ' + (Number(s.slice(0, 2)) % 12) + (pm ? ', plus 12 for PM' : '') + ' → ' + hour, { pm, hour });
  return String(hour).padStart(2, '0') + s.slice(2, 8);
}`,
      },
    ],
    complexity: { best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(1)' },
    source: hr('time-conversion', 'Time Conversion'),
    notes: ['Most wrong answers handle 12 AM or 12 PM incorrectly. The modulo removes the special cases.', 'In real code, use a date library and store times in UTC.'],
    edge: ['12:00:00AM → 00:00:00.', '12:00:00PM → 12:00:00.'],
    realWorld: ['Parsing user-entered times; the reason APIs should exchange ISO 8601 (24-hour) timestamps.'],
  },
  {
    id: 'sock-merchant',
    title: 'Sales by Match (sock pairs)',
    section: S,
    group: HASH,
    difficulty: 'Easy',
    summary: 'Count the pairs of socks with matching colours. Sorting puts pairs side by side; a set of unmatched colours finds them in one pass.',
    statement: ['Given the colour of each sock in a pile, return how many pairs of the same colour can be made.', ADAPTED],
    idea: ['Sort: walk the sorted colours and count adjacent equal pairs. O(n log n).', 'Set: keep the colours waiting for a partner. If the colour is already waiting, a pair is made and it leaves the set; otherwise it joins. O(n).'],
    params: ['ar'],
    examples: [
      { args: [[10, 20, 20, 10, 10, 30, 50, 10, 20]], out: 3 },
      { args: [[1, 2, 1, 2, 1, 3, 2]], out: 2 },
    ],
    approaches: [
      {
        name: 'Sort, count neighbours',
        idea: 'Equal colours end up next to each other.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(ar) {
  const a = ar.slice().sort((x, y) => {
    t.c('steps');
    return x - y;
  });
  let pairs = 0;
  for (let i = 0; i + 1 < a.length; i++) {
    t.c('steps');
    if (a[i] === a[i + 1]) {
      pairs++;
      t.d('a[' + i + '] and a[' + (i + 1) + '] match: pair ' + pairs, { i, pairs }, t.arr('sorted', a, { marks: { [i]: 'found', [i + 1]: 'found' } }));
      i++;
    }
  }
  return pairs;
}`,
      },
      {
        name: 'Set of unmatched colours',
        idea: 'A colour already waiting makes a pair.',
        time: 'O(n)',
        space: 'O(colours)',
        src: `
function solve(ar) {
  const waiting = new Set();
  let pairs = 0;
  for (let i = 0; i < ar.length; i++) {
    t.c('steps');
    if (waiting.has(ar[i])) {
      waiting.delete(ar[i]);
      pairs++;
    } else {
      waiting.add(ar[i]);
    }
    t.d('Sock colour ' + ar[i] + ': ' + (waiting.has(ar[i]) ? 'waits for a partner' : 'pair ' + pairs), { i, pairs }, t.arr('ar', ar, { marks: { [i]: waiting.has(ar[i]) ? 'frontier' : 'found' } }), t.map('waiting', waiting, ar[i]));
  }
  return pairs;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, 1, Math.max(2, n / 2))],
    source: hr('sock-merchant', 'Sales by Match'),
    notes: ['Counting per colour and summing ⌊count / 2⌋ is the other O(n) answer.'],
    edge: ['No pairs.', 'Odd number of one colour.'],
    realWorld: ['Matching orders with payments by ID, pairing request and response log lines.'],
    related: ['contains-duplicate', 'ransom-note'],
  },
  {
    id: 'counting-valleys',
    title: 'Counting Valleys',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'A hike is a string of U (up) and D (down) steps from sea level. Count the valleys: stretches below sea level.',
    statement: ['Given a path of U and D steps that starts and ends at sea level, return how many valleys were walked through. A valley starts with a step down from sea level and ends with a step up back to sea level.', ADAPTED],
    idea: ['Track the level. A valley ends exactly when a U step brings the level from −1 to 0, so count those moments.'],
    params: ['path'],
    examples: [
      { args: ['UDDDUDUU'], out: 1 },
      { args: ['DDUUDDUDUUUD'], out: 2 },
    ],
    approaches: [
      {
        name: 'Track the level',
        idea: 'Count every return to sea level from below.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(path) {
  let level = 0;
  let valleys = 0;
  const heights = [];
  for (let i = 0; i < path.length; i++) {
    level += path[i] === 'U' ? 1 : -1;
    heights.push(level);
    t.c('steps');
    if (path[i] === 'U' && level === 0) valleys++;
    t.d('Step ' + path[i] + ': level ' + level + (path[i] === 'U' && level === 0 ? ', back at sea level from below: valley ' + valleys : ''), { i, level, valleys }, t.scatter('altitude', [{ x: -1, y: 0 }, ...heights.map((h, k) => ({ x: k, y: h, mark: k === i ? 'active' : h < 0 ? 'bad' : undefined }))], { lines: [{ x1: -1, y1: 0, x2: path.length, y2: 0, c: 6, dash: true }, ...heights.map((h, k) => ({ x1: k - 1, y1: k ? heights[k - 1] : 0, x2: k, y2: h, c: 0 }))] }));
  }
  return valleys;
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    source: hr('counting-valleys', 'Counting Valleys'),
    notes: ['The heights array exists only to draw the chart; the answer needs just level and valleys.', 'Counting "level goes 0 → −1 on a D step" (valley starts) gives the same answer.'],
    edge: ['No valleys (only mountains).', 'Back-to-back valleys.'],
    realWorld: ['Running balance below zero (overdraft periods), counting incidents as threshold crossings in monitoring.'],
  },
  {
    id: 'jumping-on-clouds',
    title: 'Jumping on the Clouds',
    section: S,
    group: WARM,
    difficulty: 'Easy',
    summary: 'Clouds are safe (0) or thunderheads (1). Jump 1 or 2 clouds at a time; find the fewest jumps to the end. Greedy works: jump 2 whenever it is safe.',
    statement: ['Given a list of clouds (0 safe, 1 dangerous) where the first and last are safe, return the minimum jumps to reach the last cloud, jumping 1 or 2 clouds each time and only landing on safe clouds.', ADAPTED],
    idea: ['Two dangerous clouds never sit next to each other (the original guarantees the game can be won).', 'From each cloud, jump 2 if that cloud is safe, else jump 1. Going farther never hurts here, so greedy is optimal.'],
    params: ['c'],
    examples: [
      { args: [[0, 0, 1, 0, 0, 1, 0]], out: 4 },
      { args: [[0, 0, 0, 0, 1, 0]], out: 3 },
    ],
    approaches: [
      {
        name: 'Greedy: prefer the 2-jump',
        idea: 'Jump 2 when safe, otherwise 1.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(c) {
  let i = 0;
  let jumps = 0;
  while (i < c.length - 1) {
    const step = i + 2 < c.length && c[i + 2] === 0 ? 2 : 1;
    t.c('jumps');
    t.s('From cloud ' + i + ': ' + (step === 2 ? 'cloud ' + (i + 2) + ' is safe, jump 2' : 'jump 1'), { i, jumps }, t.arr('clouds', c, { marks: t.m(t.ks(c.map((x, k) => (x ? k : -1)).filter((k) => k >= 0), 'bad'), { [i]: 'active', [i + step]: 'found' }), ptr: { i } }));
    i += step;
    jumps++;
  }
  return jumps;
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    source: hr('jumping-on-the-clouds', 'Jumping on the Clouds'),
    notes: ['Explain why greedy is safe: with no two thunderheads in a row, the 2-jump can never strand you. Without that guarantee, use BFS or DP.', 'Jump Game (LeetCode 55/45) is the general version with variable jump lengths.'],
    edge: ['Two clouds: one jump.', 'Every other cloud dangerous.'],
    realWorld: ['Greedy choices with a proof of safety appear in scheduling and network hop planning.'],
  },
  {
    id: 'repeated-string',
    title: 'Repeated String',
    section: S,
    group: 'Strings',
    difficulty: 'Easy',
    summary: 'A short string repeats forever; how many a’s are in the first n letters? Building the string fails for n = 10¹²; counting full copies plus the leftover is instant.',
    statement: ['A string s is repeated infinitely. Return how many times the letter a appears in the first n characters.', ADAPTED],
    idea: ['Full copies: ⌊n / |s|⌋, each with count(a in s) a’s.', 'Leftover: the first n mod |s| characters of s.', 'Work depends on |s|, not on n.'],
    params: ['s', 'n'],
    examples: [
      { args: ['aba', 10], out: 7, explain: '"abaabaabaa".' },
      { args: ['abcac', 1000], out: 400 },
    ],
    approaches: [
      {
        name: 'Build the string',
        idea: 'Repeat s until it is n long, then count.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(s, n) {
  let built = '';
  while (built.length < n) {
    built += s;
    t.c('char work', s.length);
  }
  built = built.slice(0, n);
  let count = 0;
  for (const ch of built) {
    t.c('char work');
    if (ch === 'a') count++;
  }
  t.s('Built ' + n + ' characters and counted ' + count + ' a’s', { count }, t.text('first characters', built.slice(0, 120)));
  return count;
}`,
      },
      {
        name: 'Full copies + leftover',
        idea: 'Arithmetic on |s| instead of n.',
        time: 'O(|s|)',
        space: 'O(1)',
        src: `
function solve(s, n) {
  const perCopy = [...s].filter((ch) => ch === 'a').length;
  const copies = Math.floor(n / s.length);
  const rest = [...s.slice(0, n % s.length)].filter((ch) => ch === 'a').length;
  t.c('char work', s.length + (n % s.length));
  t.s(copies + ' full copies × ' + perCopy + ' + ' + rest + ' in the leftover "' + s.slice(0, n % s.length) + '"', { perCopy, copies, rest });
  return copies * perCopy + rest;
}`,
      },
    ],
    gen: (n) => ['abcab', 10 * n],
    maxNumber: 200000,
    source: hr('repeated-string', 'Repeated String'),
    notes: ['HackerRank tests n up to 10¹²: building that string needs about a terabyte, while the arithmetic answer takes microseconds. The visualizer caps n at 200,000 so the first approach still runs.', 'Recognizing that the answer is periodic is the whole problem.'],
    edge: ['n smaller than |s|.', 'No a in s: 0.'],
    realWorld: ['Computing totals of repeating schedules (billing cycles, rotations) without simulating every day.'],
  },
  {
    id: 'hourglass-sum',
    title: '2D Array: hourglass sum',
    section: S,
    group: ARR,
    difficulty: 'Easy',
    summary: 'In a 6 × 6 grid, an hourglass is 7 cells shaped like I. Find the hourglass with the largest sum.',
    statement: ['An hourglass at (r, c) is the cells (r, c), (r, c+1), (r, c+2), (r+1, c+1), (r+2, c), (r+2, c+1), (r+2, c+2). Given a grid, return the largest hourglass sum.', ADAPTED],
    idea: ['Try every top-left corner (r, c) with room for the shape: (rows − 2) × (cols − 2) positions, 7 cells each.', 'Start best at −∞, not 0: every value may be negative.'],
    params: ['arr'],
    examples: [
      { args: [[[1, 1, 1, 0, 0, 0], [0, 1, 0, 0, 0, 0], [1, 1, 1, 0, 0, 0], [0, 0, 2, 4, 4, 0], [0, 0, 0, 2, 0, 0], [0, 0, 1, 2, 4, 0]]], out: 19 },
      { args: [[[-1, -1, -1], [-1, -1, -1], [-1, -1, -1]]], out: -7 },
    ],
    approaches: [
      {
        name: 'Every hourglass',
        idea: 'Sum the 7 cells at every position.',
        time: 'O(rows · cols)',
        space: 'O(1)',
        src: `
function solve(arr) {
  let best = -Infinity;
  for (let r = 0; r + 2 < arr.length; r++) {
    for (let c = 0; c + 2 < arr[0].length; c++) {
      const sum = arr[r][c] + arr[r][c + 1] + arr[r][c + 2] + arr[r + 1][c + 1] + arr[r + 2][c] + arr[r + 2][c + 1] + arr[r + 2][c + 2];
      best = Math.max(best, sum);
      t.c('cells', 7);
      t.d('Hourglass at (' + r + ', ' + c + ') sums to ' + sum + ', best ' + best, { r, c, sum, best }, t.grid('grid', arr, { marks: t.ks([r + ',' + c, r + ',' + (c + 1), r + ',' + (c + 2), r + 1 + ',' + (c + 1), r + 2 + ',' + c, r + 2 + ',' + (c + 1), r + 2 + ',' + (c + 2)], sum === best ? 'found' : 'active') }));
    }
  }
  return best;
}`,
      },
    ],
    complexity: { best: 'O(rows · cols)', average: 'O(rows · cols)', worst: 'O(rows · cols)', space: 'O(1)' },
    source: hr('2d-array', '2D Array - DS'),
    notes: ['A fixed-shape window over a grid: the same loop applies to convolution kernels in image processing.', 'Initializing best = 0 is the bug that fails all-negative grids.'],
    edge: ['All negative values.', 'Grid smaller than 3 × 3 has no hourglass.'],
    realWorld: ['Convolution filters (blur, edge detection) slide a small mask over an image the same way.'],
  },
  {
    id: 'new-year-chaos',
    title: 'New Year Chaos',
    section: S,
    group: ARR,
    difficulty: 'Medium',
    summary: 'People in a queue bribed the person in front to swap places, at most twice each. Given the final queue, count the bribes or say it is too chaotic.',
    statement: ['People 1..n stood in order. Anyone could bribe the person directly in front to swap, at most 2 times per person. Given the final order, return the minimum number of bribes, or "Too chaotic" if someone moved forward more than 2 places.', ADAPTED],
    idea: ['Too chaotic: person p ended at index i with p − (i + 1) > 2.', 'Each bribe is one inversion. Counting all inversions is O(n²).', 'Faster: someone who overtook p must have started behind p and can now be at most one place in front of p’s original spot. So only check positions max(0, p − 2) to i − 1.'],
    params: ['q'],
    examples: [
      { args: [[2, 1, 5, 3, 4]], out: 3 },
      { args: [[2, 5, 1, 3, 4]], out: 'Too chaotic' },
      { args: [[1, 2, 5, 3, 7, 8, 6, 4]], out: 7 },
    ],
    approaches: [
      {
        name: 'Count every inversion',
        idea: 'Every larger number in front of p bribed p.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(q) {
  let bribes = 0;
  for (let i = 0; i < q.length; i++) {
    if (q[i] - (i + 1) > 2) return 'Too chaotic';
    for (let j = 0; j < i; j++) {
      t.c('checks');
      if (q[j] > q[i]) bribes++;
    }
    t.d('Person ' + q[i] + ' was overtaken by everyone bigger in front: bribes so far ' + bribes, { i, bribes }, t.arr('queue', q, { marks: t.m(t.ks(q.slice(0, i).map((v, j) => (v > q[i] ? j : -1)).filter((j) => j >= 0), 'compare'), { [i]: 'active' }) }));
  }
  return bribes;
}`,
      },
      {
        name: 'Check only the two-place window',
        idea: 'Overtakers can only be near p’s original position.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(q) {
  let bribes = 0;
  for (let i = 0; i < q.length; i++) {
    t.s('Person ' + q[i] + ' at position ' + (i + 1) + (q[i] - (i + 1) > 2 ? ' moved more than 2 forward: too chaotic' : ''), { i, bribes }, t.arr('queue', q, { marks: t.m(t.r(Math.max(0, q[i] - 2), i - 1, 'frontier'), { [i]: q[i] - (i + 1) > 2 ? 'bad' : 'active' }) }));
    if (q[i] - (i + 1) > 2) return 'Too chaotic';
    for (let j = Math.max(0, q[i] - 2); j < i; j++) {
      t.c('checks');
      if (q[j] > q[i]) bribes++;
    }
  }
  return bribes;
}`,
      },
    ],
    gen: (n, r) => {
      const q = Array.from({ length: n }, (_, k) => k + 1);
      const used = new Array(n + 1).fill(0);
      for (let k = 0; k < n; k++) {
        const i = randInt(r, 1, n - 1);
        if (used[q[i]] < 2) {
          used[q[i]]++;
          [q[i - 1], q[i]] = [q[i], q[i - 1]];
        }
      }
      return [q];
    },
    source: hr('new-year-chaos', 'New Year Chaos'),
    notes: ['The window is max(0, p − 2) in 0-based indexes: anyone who passed p started behind p and can be at most one place ahead of where p started.', 'In general, counting inversions takes O(n log n) with merge sort; the "at most 2 moves" rule is what makes O(n) possible here.'],
    edge: ['Nobody moved: 0.', 'Someone moved 3 forward: too chaotic.'],
    realWorld: ['Counting inversions measures how far a ranking is from another (Kendall tau distance between two search result orders).'],
    related: ['bubble-sort', 'minimum-swaps-2', 'merge-sort'],
  },
  {
    id: 'minimum-swaps-2',
    title: 'Minimum Swaps 2',
    section: S,
    group: ARR,
    difficulty: 'Medium',
    summary: 'Sort a permutation of 1..n with the fewest swaps of any two elements. Searching for each value is n²; a position map makes each fix O(1).',
    statement: ['Given an unordered array of the distinct integers 1..n, return the minimum number of swaps (of any two elements) needed to sort it ascending.', ADAPTED],
    idea: ['Walk i from left to right. If arr[i] is not i + 1, swap it with the position holding i + 1. Each swap places one value for good, which gives the minimum.', 'Finding where i + 1 is by scanning costs O(n) per swap. A map value → index, updated on each swap, costs O(1).', 'Equivalently: the answer is n minus the number of cycles in the permutation.'],
    params: ['arr'],
    examples: [
      { args: [[4, 3, 1, 2]], out: 3 },
      { args: [[2, 3, 4, 1, 5]], out: 3 },
      { args: [[1, 3, 5, 2, 4, 6, 7]], out: 3 },
    ],
    approaches: [
      {
        name: 'Scan for the right value',
        idea: 'Find i + 1 by searching the rest of the array.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(arr) {
  const a = arr.slice();
  let swaps = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === i + 1) continue;
    let j = i + 1;
    while (a[j] !== i + 1) {
      j++;
      t.c('steps');
    }
    [a[i], a[j]] = [a[j], a[i]];
    swaps++;
    t.c('steps');
    t.d('Value ' + (i + 1) + ' was at ' + j + ': swap it into place ' + i, { i, j, swaps }, t.arr('a', a, { marks: t.m(t.r(0, i - 1, 'done'), { [i]: 'swap', [j]: 'swap' }) }));
  }
  return swaps;
}`,
      },
      {
        name: 'Position map',
        idea: 'Know where every value is; update on each swap.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(arr) {
  const a = arr.slice();
  const pos = new Array(a.length + 1);
  for (let i = 0; i < a.length; i++) pos[a[i]] = i;
  let swaps = 0;
  for (let i = 0; i < a.length; i++) {
    t.c('steps');
    if (a[i] === i + 1) continue;
    const j = pos[i + 1];
    pos[a[i]] = j;
    pos[i + 1] = i;
    [a[i], a[j]] = [a[j], a[i]];
    swaps++;
    t.d('pos says ' + (i + 1) + ' is at ' + j + ': swap it into place ' + i, { i, j, swaps }, t.arr('a', a, { marks: t.m(t.r(0, i - 1, 'done'), { [i]: 'swap', [j]: 'swap' }) }), t.arr('pos (value → index)', pos, { marks: {} }));
  }
  return swaps;
}`,
      },
    ],
    gen: (n, r) => [shuffle(Array.from({ length: n }, (_, k) => k + 1), r)],
    source: hr('minimum-swaps-2', 'Minimum Swaps 2'),
    notes: ['Why is this the minimum? Each cycle of length L in the permutation needs exactly L − 1 swaps, and each swap here fixes one element without breaking any other.', 'Adjacent swaps only (bubble sort) would need the number of inversions instead, often far more.'],
    edge: ['Already sorted: 0.', 'Reversed array.'],
    realWorld: ['Reordering items with the fewest moves (rearranging files, applying a ranking change with minimal writes).'],
    related: ['new-year-chaos', 'selection-sort'],
  },
  {
    id: 'sherlock-and-anagrams',
    title: 'Sherlock and Anagrams',
    section: S,
    group: HASH,
    difficulty: 'Medium',
    summary: 'Count pairs of substrings that are anagrams of each other. Comparing every pair of substrings is n⁴; a hash map of letter signatures counts the pairs in n³.',
    statement: ['Given a string, count the unordered pairs of substrings (at different positions) that are anagrams of each other.', ADAPTED],
    idea: ['Two substrings can only be anagrams if they have the same length.', 'Give each substring a signature: its sorted letters. Substrings with equal signatures are anagrams.', 'If a signature occurs c times, it contributes c(c − 1)/2 pairs. Count signatures in a map while scanning, adding the current count each time it repeats.'],
    params: ['s'],
    examples: [
      { args: ['abba'], out: 4, explain: '[a, a], [b, b], [ab, ba], [abb, bba].' },
      { args: ['abcd'], out: 0 },
      { args: ['ifailuhkqq'], out: 3 },
    ],
    approaches: [
      {
        name: 'Compare every pair of substrings',
        idea: 'For equal lengths, check each pair with an anagram test.',
        time: 'O(n⁴)',
        space: 'O(n)',
        src: `
function solve(s) {
  const n = s.length;
  let pairs = 0;
  for (let len = 1; len < n; len++) {
    for (let i = 0; i + len <= n; i++) {
      for (let j = i + 1; j + len <= n; j++) {
        t.c('steps', len);
        if (sig(s.slice(i, i + len)) === sig(s.slice(j, j + len))) pairs++;
      }
    }
    t.d('All substring pairs of length ' + len + ' checked: ' + pairs + ' pair(s) so far', { len, pairs });
  }
  return pairs;

  function sig(x) {
    return x.split('').sort().join('');
  }
}`,
      },
      {
        name: 'Count signatures in a map',
        idea: 'Equal sorted letters means anagrams; count pairs per signature.',
        time: 'O(n³ log n)',
        space: 'O(n²)',
        src: `
function solve(s) {
  const count = new Map();
  let pairs = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j <= s.length; j++) {
      const key = s.slice(i, j).split('').sort().join('');
      t.c('steps', j - i);
      pairs += count.get(key) ?? 0;
      count.set(key, (count.get(key) ?? 0) + 1);
      t.d('Substring "' + s.slice(i, j) + '" has signature "' + key + '" (seen ' + (count.get(key) - 1) + ' time(s) before): pairs ' + pairs, { i, j, pairs }, t.arr('s', s.split(''), { marks: t.r(i, j - 1, 'active') }), t.map('signature counts', count, key));
    }
  }
  return pairs;
}`,
      },
    ],
    gen: (n, r) => [randWord(r, n, 3)],
    sizes: [4, 8, 12, 16, 24],
    maxString: 24,
    source: hr('sherlock-and-anagrams', 'Sherlock and Anagrams'),
    notes: ['A letter-count signature (26 numbers) instead of sorting brings the map version to O(26 · n²) when you extend substrings one letter at a time.', 'Adding the old count before incrementing counts each pair exactly once.'],
    edge: ['All letters the same: many pairs.', 'One character: 0.'],
    realWorld: ['Canonical signatures plus a hash map is how near-duplicate detection groups records.'],
    related: ['group-anagrams', 'valid-anagram'],
  },
  {
    id: 'balanced-brackets',
    title: 'Balanced Brackets',
    section: S,
    group: 'Stacks and queues',
    difficulty: 'Medium',
    summary: 'Return YES if every bracket is closed in the right order, NO otherwise. The stack solution from Valid Parentheses with HackerRank’s output format.',
    statement: ['Given a string of ( ) [ ] { }, return "YES" if the brackets are balanced (each closer matches the most recent unclosed opener) and "NO" otherwise.', ADAPTED],
    idea: ['Push openers. On a closer, pop and check that the popped opener matches. At the end the stack must be empty.'],
    params: ['s'],
    examples: [
      { args: ['{[()]}'], out: 'YES' },
      { args: ['{[(])}'], out: 'NO' },
      { args: ['{{[[(())]]}}'], out: 'YES' },
    ],
    approaches: [
      {
        name: 'Stack',
        idea: 'The last opener must be closed first.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(s) {
  const match = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (let i = 0; i < s.length; i++) {
    t.c('steps');
    t.s(match[s[i]] ? 'Closer "' + s[i] + '": pop and compare with "' + match[s[i]] + '"' : 'Opener "' + s[i] + '": push', { i }, t.arr('s', s.split(''), { marks: t.m(t.r(0, i - 1, 'visited'), { [i]: 'active' }) }), t.list('stack', [...stack].reverse(), 'stack', 0));
    if (!match[s[i]]) stack.push(s[i]);
    else if (stack.pop() !== match[s[i]]) return 'NO';
  }
  return stack.length ? 'NO' : 'YES';
}`,
      },
    ],
    complexity: { best: 'O(1) (first char is a closer)', average: 'O(n)', worst: 'O(n)', space: 'O(n)' },
    source: hr('balanced-brackets', 'Balanced Brackets'),
    notes: ['Identical to LeetCode Valid Parentheses; see that page for the slower "delete pairs" approach compared with the stack.'],
    edge: ['Only openers: NO.', 'Empty string: YES.'],
    realWorld: ['Linters and editors highlighting the matching bracket; validating nested markup.'],
    related: ['valid-parentheses', 'min-remove-parens'],
  },
  {
    id: 'ransom-note',
    title: 'Hash Tables: Ransom Note',
    section: S,
    group: HASH,
    difficulty: 'Easy',
    summary: 'Can a note be built from whole words cut out of a magazine? Searching the magazine for every word is m × n; counting magazine words in a hash map is m + n.',
    statement: ['Given the words of a magazine and the words of a note (case-sensitive), return "Yes" if every note word can be taken from the magazine (each magazine word used at most once), otherwise "No".', ADAPTED],
    idea: ['Count each magazine word in a map.', 'For each note word, its count must be above 0; take one.', 'O(m + n) instead of searching (and removing from) the magazine array for every note word.'],
    params: ['magazine', 'note'],
    examples: [
      { args: [['give', 'me', 'one', 'grand', 'today', 'night'], ['give', 'one', 'grand', 'today']], out: 'Yes' },
      { args: [['two', 'times', 'three', 'is', 'not', 'four'], ['two', 'times', 'two', 'is', 'four']], out: 'No', explain: '"two" appears only once in the magazine.' },
    ],
    approaches: [
      {
        name: 'Search and remove',
        idea: 'Find each note word in the remaining magazine words.',
        time: 'O(m · n)',
        space: 'O(m)',
        src: `
function solve(magazine, note) {
  const left = magazine.slice();
  for (const w of note) {
    let k = 0;
    while (k < left.length && left[k] !== w) {
      k++;
      t.c('checks');
    }
    t.c('checks');
    t.s(k < left.length ? 'Found "' + w + '": cut it out' : '"' + w + '" is not left in the magazine', { w, k }, t.arr('magazine words left', left, { marks: { [k]: k < left.length ? 'found' : 'bad' } }));
    if (k === left.length) return 'No';
    left.splice(k, 1);
  }
  return 'Yes';
}`,
      },
      {
        name: 'Count magazine words',
        idea: 'A map of word counts; spend one per note word.',
        time: 'O(m + n)',
        space: 'O(m)',
        src: `
function solve(magazine, note) {
  const count = new Map();
  for (const w of magazine) {
    count.set(w, (count.get(w) ?? 0) + 1);
    t.c('checks');
  }
  for (const w of note) {
    t.c('checks');
    t.s('Need "' + w + '": the magazine has ' + (count.get(w) ?? 0) + ' left', { w }, t.map('magazine word counts', count, w));
    if (!count.get(w)) return 'No';
    count.set(w, count.get(w) - 1);
  }
  return 'Yes';
}`,
      },
    ],
    gen: (n, r) => {
      const words = Array.from({ length: n }, () => randWord(r, 3, 4));
      return [words, shuffle(words.slice(), r).slice(0, Math.max(1, n - 1))];
    },
    source: hr('ctci-ransom-note', 'Hash Tables: Ransom Note'),
    notes: ['The random inputs always succeed (the worst case for searching): the search version scans about half the magazine per word.', 'LeetCode 383 is the same problem with letters instead of words.'],
    edge: ['Case matters ("Give" ≠ "give").', 'The note asks for a word twice.'],
    realWorld: ['Checking that inventory covers an order (each item with a quantity) is the same count-and-spend logic.'],
    related: ['valid-anagram', 'sock-merchant'],
  },
];
