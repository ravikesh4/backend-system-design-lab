import { randInt } from '../trace';
import type { Item } from '../types';
import { randWord } from './common';

const lc = (slug: string, name: string) => ({ name: `LeetCode: ${name}`, url: `https://leetcode.com/problems/${slug}/` });
const shuffle = <T,>(a: T[], r: () => number) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(r, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const LOGIC: Item[] = [
  {
    id: 'fizzbuzz',
    title: 'FizzBuzz',
    section: 'logic',
    group: 'Loops and conditions',
    difficulty: 'Easy',
    summary: 'The classic screening question: numbers 1 to n, but multiples of 3 say Fizz, multiples of 5 say Buzz, and multiples of both say FizzBuzz.',
    statement: ['Return a list for the numbers 1 to n. For each number write "FizzBuzz" if it is divisible by both 3 and 5, "Fizz" if only by 3, "Buzz" if only by 5, and the number itself (as text) otherwise.'],
    idea: ['Check the combined case first: a multiple of 15 is also a multiple of 3, so testing 3 first would print "Fizz" for 15.', 'Then 3, then 5, then the number.', 'One pass, constant work per number: O(n).'],
    params: ['n'],
    examples: [
      { args: [5], out: ['1', '2', 'Fizz', '4', 'Buzz'] },
      { args: [15], out: ['1', '2', 'Fizz', '4', 'Buzz', 'Fizz', '7', '8', 'Fizz', 'Buzz', '11', 'Fizz', '13', '14', 'FizzBuzz'] },
    ],
    approaches: [
      {
        name: 'Check 15, then 3, then 5',
        idea: 'Test the most specific condition first.',
        time: 'O(n)',
        space: 'O(1) extra',
        src: `
function solve(n) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    t.c('checks');
    t.s('i = ' + i + (i % 15 === 0 ? ': divisible by 15' : i % 3 === 0 ? ': divisible by 3' : i % 5 === 0 ? ': divisible by 5' : ': neither, write the number'), { i }, t.list('output', out));
    if (i % 15 === 0) out.push('FizzBuzz');
    else if (i % 3 === 0) out.push('Fizz');
    else if (i % 5 === 0) out.push('Buzz');
    else out.push(String(i));
  }
  t.s('Done', null, t.list('output', out));
  return out;
}`,
      },
    ],
    source: lc('fizz-buzz', 'Fizz Buzz'),
    maxNumber: 200,
    notes: ['What the interviewer looks for: the order of the checks, no off-by-one in the loop, and clean code. Building the word ("Fizz" if divisible by 3, plus "Buzz" if by 5) extends better when a new rule (7 → "Bazz") is added.'],
    edge: ['n = 0: empty list.', 'n = 15: the first FizzBuzz.'],
    realWorld: ['A quick check that a candidate can write a loop with conditions; the "rules table" version is how real rule engines are built.'],
    related: ['count-primes'],
  },
  {
    id: 'valid-palindrome',
    title: 'Valid palindrome',
    section: 'logic',
    group: 'Strings',
    difficulty: 'Easy',
    summary: 'Does a sentence read the same backwards when you ignore case, spaces and punctuation? Reversing a cleaned copy is simple; two pointers do it without the copy.',
    statement: ['Given a string, ignore everything that is not a letter or a digit and treat upper and lower case as the same. Return true if what is left reads the same from both ends.'],
    idea: ['Clean and reverse: build the cleaned lower-case string, reverse it, compare. O(n) time and O(n) extra memory.', 'Two pointers: i from the left, j from the right. Skip characters that are not letters or digits; compare the rest case-insensitively; move both inward. O(1) extra memory.'],
    params: ['s'],
    examples: [
      { args: ['A man, a plan, a canal: Panama'], out: true },
      { args: ['race a car'], out: false },
    ],
    approaches: [
      {
        name: 'Clean, reverse, compare',
        idea: 'Make a cleaned copy and its reverse.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(s) {
  const clean = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const reversed = clean.split('').reverse().join('');
  t.c('char work', s.length + 2 * clean.length);
  t.s('Compare "' + clean + '" with its reverse "' + reversed + '"', { clean, reversed }, t.arr('clean', clean.split(''), { marks: {} }), t.arr('reversed', reversed.split(''), { marks: {} }));
  return clean === reversed;
}`,
      },
      {
        name: 'Two pointers',
        idea: 'Walk inward from both ends, skipping punctuation.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(s) {
  const ok = (c) => /[a-z0-9]/i.test(c);
  let i = 0;
  let j = s.length - 1;
  while (i < j) {
    t.c('char work');
    t.s(!ok(s[i]) ? 'Skip "' + s[i] + '" on the left' : !ok(s[j]) ? 'Skip "' + s[j] + '" on the right' : 'Compare "' + s[i] + '" and "' + s[j] + '"', { i, j }, t.arr('s', s.split(''), { marks: t.m(t.r(0, i - 1, 'dim'), t.r(j + 1, s.length - 1, 'dim'), { [i]: 'compare', [j]: 'compare' }), ptr: { i, j } }));
    if (!ok(s[i])) i++;
    else if (!ok(s[j])) j--;
    else if (s[i].toLowerCase() !== s[j].toLowerCase()) return false;
    else {
      i++;
      j--;
    }
  }
  t.s('The pointers met: it is a palindrome', { i, j }, t.arr('s', s.split(''), { marks: t.r(0, s.length - 1, 'found') }));
  return true;
}`,
      },
    ],
    gen: (n, r) => {
      const half = randWord(r, Math.ceil(n / 2), 3);
      const word = half + half.split('').reverse().join('').slice(n % 2);
      return [r() < 0.5 ? word.toUpperCase().split('').join(r() < 0.5 ? ' ' : ',') : word + 'x'];
    },
    source: lc('valid-palindrome', 'Valid Palindrome'),
    maxString: 120,
    notes: ['Both are O(n); the two-pointer version needs no copy, which matters for very long strings and is what interviewers expect as the follow-up.', 'Follow-up: Valid Palindrome II allows deleting one character (see the company section).'],
    edge: ['Empty string or only punctuation: true.', 'Digits count ("0P" is false).'],
    realWorld: ['Text normalization before comparison (case folding, stripping punctuation) is the same first step in search engines.'],
    related: ['valid-palindrome-ii', 'reverse-string', 'palindrome-number'],
  },
  {
    id: 'reverse-string',
    title: 'Reverse a string',
    section: 'logic',
    group: 'Strings',
    difficulty: 'Easy',
    summary: 'Reverse an array of characters. Copying backwards uses extra memory; swapping from both ends works in place.',
    statement: ['Given an array of characters, reverse their order. The original problem asks you to do it in place with O(1) extra memory; here the function returns the reversed array.'],
    idea: ['Copy: walk from the last character to the first, pushing each into a new array. O(n) extra memory.', 'In place: swap s[i] and s[j] with i at the start and j at the end, move them inward until they meet. n/2 swaps, O(1) memory.'],
    params: ['s'],
    examples: [
      { args: [['h', 'e', 'l', 'l', 'o']], out: ['o', 'l', 'l', 'e', 'h'] },
      { args: [['H', 'a', 'n', 'n', 'a', 'h']], out: ['h', 'a', 'n', 'n', 'a', 'H'] },
    ],
    approaches: [
      {
        name: 'Copy backwards',
        idea: 'Build a new array from the end.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(s) {
  const out = [];
  for (let i = s.length - 1; i >= 0; i--) {
    out.push(s[i]);
    t.c('writes');
    t.d('Copy s[' + i + '] = "' + s[i] + '"', { i }, t.arr('s', s, { marks: { [i]: 'active' } }), t.arr('out', out, { marks: { [out.length - 1]: 'found' } }));
  }
  return out;
}`,
      },
      {
        name: 'Two-pointer swap in place',
        idea: 'Swap the ends and move inward.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(s) {
  let i = 0;
  let j = s.length - 1;
  while (i < j) {
    [s[i], s[j]] = [s[j], s[i]];
    t.c('writes', 2);
    t.d('Swap s[' + i + '] and s[' + j + ']', { i, j }, t.arr('s', s, { marks: t.m(t.r(0, i - 1, 'done'), t.r(j + 1, s.length - 1, 'done'), { [i]: 'swap', [j]: 'swap' }), ptr: { i, j } }));
    i++;
    j--;
  }
  t.s('The pointers met: reversed', null, t.arr('s', s, { marks: t.r(0, s.length - 1, 'done') }));
  return s;
}`,
      },
    ],
    gen: (n, r) => [randWord(r, n, 26).split('')],
    source: lc('reverse-string', 'Reverse String'),
    notes: ['Both do n writes, so the growth lines match; the difference is memory: O(n) for the copy, O(1) in place.', 'The two-pointer swap is the building block for reversing words in a sentence and rotating an array by k (reverse all, then reverse each part).'],
    edge: ['Empty or one character.', 'Unicode: characters outside the basic plane (emoji) take two JavaScript string units.'],
    realWorld: ['In-place reversal appears inside rotations, number formatting and the second half of many string algorithms.'],
    related: ['valid-palindrome', 'reverse-words', 'reverse-list'],
  },
  {
    id: 'count-primes',
    title: 'Count primes (sieve of Eratosthenes)',
    section: 'logic',
    group: 'Maths',
    difficulty: 'Medium',
    summary: 'Count the primes below n. Testing each number by trial division costs about n√n; crossing out multiples with a sieve costs n log log n.',
    statement: ['Given an integer n, return how many prime numbers are strictly less than n.'],
    idea: ['Trial division: k is prime if no d with 2 ≤ d ≤ √k divides it (a factor above √k pairs with one below it).', 'Sieve: mark every number as possibly prime. For each p still unmarked, p is prime: cross out p², p² + p, p² + 2p… Smaller multiples were already crossed out by smaller primes.'],
    params: ['n'],
    examples: [
      { args: [10], out: 4, explain: '2, 3, 5 and 7.' },
      { args: [30], out: 10 },
    ],
    approaches: [
      {
        name: 'Trial division',
        idea: 'Test every k with divisors up to √k.',
        time: 'O(n √n)',
        space: 'O(1)',
        src: `
function solve(n) {
  let count = 0;
  for (let k = 2; k < n; k++) {
    let prime = true;
    for (let d = 2; d * d <= k; d++) {
      t.c('divisions');
      if (k % d === 0) {
        prime = false;
        break;
      }
    }
    if (prime) count++;
    t.d(k + (prime ? ' has no divisor up to √' + k + ': prime' : ' has a divisor: not prime'), { k, count });
  }
  return count;
}`,
      },
      {
        name: 'Sieve of Eratosthenes',
        idea: 'Cross out multiples of each prime from p².',
        time: 'O(n log log n)',
        space: 'O(n)',
        src: `
function solve(n) {
  const composite = new Array(Math.max(n, 0)).fill(false);
  let count = 0;
  t.s('Every number from 2 starts as "maybe prime"', { n }, t.arr('numbers', Array.from({ length: n }, (_, k) => k), { marks: t.r(0, Math.min(1, n - 1), 'dim') }));
  for (let p = 2; p < n; p++) {
    if (composite[p]) continue;
    count++;
    for (let m = p * p; m < n; m += p) {
      composite[m] = true;
      t.c('cross-outs');
    }
    t.d(p + ' is prime: cross out ' + p + '², ' + p + '² + ' + p + ', …', { p, count }, t.arr('numbers', Array.from({ length: n }, (_, k) => k), { marks: t.m(t.r(0, 1, 'dim'), t.ks(composite.map((c, k) => (c ? k : -1)).filter((k) => k >= 0), 'dim'), t.ks(Array.from({ length: p + 1 }, (_, k) => k).filter((k) => k > 1 && !composite[k]), 'found'), { [p]: 'active' }) }));
  }
  return count;
}`,
      },
    ],
    gen: (n) => [n],
    sizes: [16, 32, 64, 128, 256],
    maxNumber: 150,
    source: lc('count-primes', 'Count Primes'),
    notes: ['Each number is crossed out once per prime factor, and Σ 1/p over primes grows like log log n: nearly linear.', 'Start crossing at p² and stop the outer work at √n for a further 2× saving.', 'For one big number, trial division (or Miller-Rabin) is right; for all primes up to n, the sieve.'],
    edge: ['n ≤ 2: zero primes.', 'Memory for n = 10⁸ is 100 MB as booleans; use bits or a segmented sieve.'],
    realWorld: ['Generating primes for hashing and cryptography tests, precomputing smallest prime factors for fast factorization.'],
    related: ['gcd-array', 'fizzbuzz'],
  },
  {
    id: 'gcd-array',
    title: 'Greatest common divisor (Euclid)',
    section: 'logic',
    group: 'Maths',
    difficulty: 'Easy',
    summary: 'The GCD of the smallest and largest numbers in an array. Counting down from the minimum tries every candidate; Euclid’s algorithm needs only a handful of remainders.',
    statement: ['Given an array of positive integers, return the greatest common divisor of its smallest and its largest number: the biggest integer that divides both.'],
    idea: ['Count down: try d = min, min − 1, … and return the first d that divides both. Up to min steps.', 'Euclid: gcd(a, b) = gcd(b, a mod b), and gcd(a, 0) = a. The numbers shrink at least by half every two steps: O(log min).'],
    params: ['nums'],
    examples: [
      { args: [[2, 5, 6, 9, 10]], out: 2, explain: 'gcd(2, 10) = 2.' },
      { args: [[7, 5, 6, 8, 3]], out: 1 },
      { args: [[48, 180, 100]], out: 12 },
    ],
    approaches: [
      {
        name: 'Count down from the minimum',
        idea: 'Try every candidate divisor.',
        time: 'O(min)',
        space: 'O(1)',
        src: `
function solve(nums) {
  const a = Math.min(...nums);
  const b = Math.max(...nums);
  for (let d = a; d >= 1; d--) {
    t.c('steps');
    t.s('Does ' + d + ' divide both ' + a + ' and ' + b + '?', { a, b, d });
    if (a % d === 0 && b % d === 0) return d;
  }
  return 1;
}`,
      },
      {
        name: 'Euclid’s algorithm',
        idea: 'Replace (a, b) with (b, a mod b) until b is 0.',
        time: 'O(log min)',
        space: 'O(1)',
        src: `
function solve(nums) {
  let a = Math.max(...nums);
  let b = Math.min(...nums);
  while (b !== 0) {
    t.c('steps');
    t.s('gcd(' + a + ', ' + b + ') = gcd(' + b + ', ' + a + ' mod ' + b + ' = ' + (a % b) + ')', { a, b });
    [a, b] = [b, a % b];
  }
  t.s('b is 0, so the answer is a = ' + a, { a, b });
  return a;
}`,
      },
    ],
    gen: (n, r) => { const g = randInt(r, 1, 5); return [[g * randInt(r, n, 9 * n), g * randInt(r, n, 9 * n), g * randInt(r, 9 * n, 20 * n)]]; },
    source: lc('find-greatest-common-divisor-of-array', 'Find Greatest Common Divisor of Array'),
    notes: ['Euclid is one of the oldest algorithms still in daily use (about 300 BC). The worst case is two consecutive Fibonacci numbers.', 'lcm(a, b) = a / gcd(a, b) × b (divide first to avoid overflow).'],
    edge: ['All numbers equal: the number itself.', 'One of them is 1: the answer is 1.'],
    realWorld: ['Reducing fractions, RSA key generation (extended Euclid finds modular inverses), aspect ratios, scheduling repeating events (lcm).'],
    related: ['count-primes'],
  },
  {
    id: 'valid-anagram',
    title: 'Valid anagram',
    section: 'logic',
    group: 'Strings',
    difficulty: 'Easy',
    summary: 'Are two words made of exactly the same letters? Sorting both is O(n log n); counting letters is O(n).',
    statement: ['Given two strings, return true if one is a rearrangement of the other: same letters, same number of times each.'],
    idea: ['Sort: sort the characters of both strings and compare. O(n log n).', 'Count: add 1 for every letter of the first string and subtract 1 for every letter of the second; all counts must end at 0. O(n), with a table of 26 counts for lowercase letters.'],
    params: ['s', 't'],
    examples: [
      { args: ['anagram', 'nagaram'], out: true },
      { args: ['rat', 'car'], out: false },
    ],
    approaches: [
      {
        name: 'Sort and compare',
        idea: 'Equal after sorting means anagrams.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(s, u) {
  if (s.length !== u.length) return false;
  const cmp = (x, y) => {
    t.c('comparisons');
    return x < y ? -1 : x > y ? 1 : 0;
  };
  const a = s.split('').sort(cmp).join('');
  const b = u.split('').sort(cmp).join('');
  t.s('Sorted: "' + a + '" and "' + b + '"', { a, b }, t.arr('sorted s', a.split(''), { marks: {} }), t.arr('sorted t', b.split(''), { marks: {} }));
  return a === b;
}`,
      },
      {
        name: 'Count letters',
        idea: 'Up for s, down for t; every count must return to 0.',
        time: 'O(n)',
        space: 'O(1) (26 counts)',
        src: `
function solve(s, u) {
  if (s.length !== u.length) return false;
  const count = new Map();
  for (let i = 0; i < s.length; i++) {
    count.set(s[i], (count.get(s[i]) ?? 0) + 1);
    count.set(u[i], (count.get(u[i]) ?? 0) - 1);
    t.c('steps');
    t.d('+1 for "' + s[i] + '", −1 for "' + u[i] + '"', { i }, t.map('count', count, s[i]));
  }
  for (const v of count.values()) {
    t.c('steps');
    if (v !== 0) return false;
  }
  return true;
}`,
      },
    ],
    gen: (n, r) => { const a = randWord(r, n, 6); const b = shuffle(a.split(''), r).join(''); return [a, r() < 0.5 ? b : b.slice(1) + 'z']; },
    source: lc('valid-anagram', 'Valid Anagram'),
    notes: ['The parameter is called u in the code because t is taken by the step recorder.', 'For Unicode input, use a Map (as here) instead of a 26-slot array.', 'Group Anagrams builds on this: the sorted word or the letter counts become a hash key.'],
    edge: ['Different lengths: false at once.', 'Empty strings: true.'],
    realWorld: ['Grouping words with the same letters (word games), detecting rearranged duplicates; the count-and-compare idea also checks that two multisets are equal.'],
    related: ['group-anagrams', 'sherlock-and-anagrams', 'ransom-note'],
  },
  {
    id: 'trailing-zeroes',
    title: 'Factorial trailing zeroes',
    section: 'logic',
    group: 'Maths',
    difficulty: 'Medium',
    summary: 'How many zeros does n! end with? Computing the factorial needs huge numbers; counting the factors of 5 needs a few divisions.',
    statement: ['Given an integer n, return the number of zeros at the end of n! (n factorial = 1 × 2 × … × n).'],
    idea: ['Every trailing zero is a factor 10 = 2 × 5. There are always more 2s than 5s, so count the 5s.', 'n/5 numbers contribute one 5, n/25 contribute a second, n/125 a third… The answer is ⌊n/5⌋ + ⌊n/25⌋ + ⌊n/125⌋ + …'],
    params: ['n'],
    examples: [
      { args: [5], out: 1, explain: '5! = 120.' },
      { args: [25], out: 6, explain: '25 contributes two 5s.' },
      { args: [3], out: 0 },
    ],
    approaches: [
      {
        name: 'Compute n! (BigInt) and count',
        idea: 'Multiply it out, then count zeros at the end.',
        time: 'O(n²) digit work',
        space: 'O(n log n) digits',
        src: `
function solve(n) {
  let f = 1n;
  for (let i = 2n; i <= BigInt(n); i++) {
    f *= i;
    t.c('multiplications');
  }
  const digits = f.toString();
  let zeros = 0;
  for (let k = digits.length - 1; k >= 0 && digits[k] === '0'; k--) {
    zeros++;
    t.c('digit checks');
  }
  t.s(n + '! has ' + digits.length + ' digits and ends with ' + zeros + ' zero(s)', { digits: digits.length > 40 ? digits.slice(0, 20) + '…' + digits.slice(-20) : digits, zeros });
  return zeros;
}`,
      },
      {
        name: 'Count factors of 5',
        idea: 'Add ⌊n/5⌋ + ⌊n/25⌋ + …',
        time: 'O(log n)',
        space: 'O(1)',
        src: `
function solve(n) {
  let count = 0;
  let k = n;
  t.s('Count how many factors of 5 appear in 1 × 2 × … × ' + n, { n });
  while (k >= 5) {
    k = Math.floor(k / 5);
    count += k;
    t.c('divisions');
    t.d(k + ' more number(s) contribute a factor of 5', { k, count });
  }
  return count;
}`,
      },
    ],
    gen: (n) => [n],
    maxNumber: 1000,
    source: lc('factorial-trailing-zeroes', 'Factorial Trailing Zeroes'),
    notes: ['The growth table counts multiplications for the first approach, but each BigInt multiplication itself gets slower as the number grows: 100! has 158 digits.', 'The trick generalizes: the power of a prime p in n! is Σ ⌊n / pᵏ⌋ (Legendre’s formula).'],
    edge: ['n < 5: zero.', 'Large n (10⁹): only the counting approach works.'],
    realWorld: ['Counting prime factors without computing huge products shows up in combinatorics code (n choose k modulo a prime).'],
    related: ['count-primes'],
  },
  {
    id: 'missing-number',
    title: 'Missing number',
    section: 'logic',
    group: 'Arrays',
    difficulty: 'Easy',
    summary: 'An array holds every number from 0 to n except one. Sorting finds it in n log n; the sum formula finds it in one pass with no extra memory.',
    statement: ['Given an array of n distinct numbers taken from 0, 1, …, n, return the one number in that range that is missing.'],
    idea: ['Sort, then the first index i where nums[i] ≠ i is the answer (or n if all match).', 'Sum: 0 + 1 + … + n = n(n + 1)/2. Subtract the array’s sum and what is left is the missing number. XOR of all indexes and values works the same way and cannot overflow.'],
    params: ['nums'],
    examples: [
      { args: [[3, 0, 1]], out: 2 },
      { args: [[9, 6, 4, 2, 3, 5, 7, 0, 1]], out: 8 },
    ],
    approaches: [
      {
        name: 'Sort and scan',
        idea: 'After sorting, value i should sit at index i.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(nums) {
  const a = nums.slice().sort((x, y) => {
    t.c('comparisons');
    return x - y;
  });
  for (let i = 0; i < a.length; i++) {
    t.c('steps');
    t.s('Is a[' + i + '] equal to ' + i + '?', { i }, t.arr('sorted', a, { marks: t.m(t.r(0, i - 1, 'done'), { [i]: a[i] === i ? 'compare' : 'bad' }), ptr: { i } }));
    if (a[i] !== i) return i;
  }
  return a.length;
}`,
      },
      {
        name: 'Sum formula',
        idea: 'Expected total minus actual total.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(nums) {
  const n = nums.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += nums[i];
    t.c('steps');
    t.d('Running sum ' + sum, { i, sum }, t.arr('nums', nums, { marks: t.r(0, i, 'done') }));
  }
  const expected = (n * (n + 1)) / 2;
  t.s('0 + 1 + … + ' + n + ' = ' + expected + '; missing = ' + expected + ' − ' + sum + ' = ' + (expected - sum), { expected, sum });
  return expected - sum;
}`,
      },
    ],
    gen: (n, r) => { const a = shuffle(Array.from({ length: n + 1 }, (_, k) => k), r); a.splice(randInt(r, 0, n), 1); return [a]; },
    source: lc('missing-number', 'Missing Number'),
    notes: ['The sum can overflow fixed-size integers for large n; XOR (i ^ nums[i] for all i, then ^ n) avoids that.', 'A hash set also works in O(n) but uses O(n) memory: the formula is strictly better here.'],
    edge: ['Missing 0 or missing n.', 'Single element.'],
    realWorld: ['Finding a lost sequence number in a packet stream or a gap in an ID range uses the same expected-minus-actual idea (checksums).'],
    related: ['single-number', 'two-sum'],
  },
  {
    id: 'power-of-two',
    title: 'Power of two',
    section: 'logic',
    group: 'Bits',
    difficulty: 'Easy',
    summary: 'Is n a power of two? Dividing by 2 repeatedly takes log n steps; one bit trick, n & (n − 1), answers it in one step.',
    statement: ['Given an integer n, return true if n equals 2ˣ for some integer x ≥ 0.'],
    idea: ['Loop: while n is even, halve it. It is a power of two if you end at 1.', 'Bits: a power of two has exactly one 1 bit. n − 1 flips that bit and turns on every bit below it, so n & (n − 1) is 0 exactly for powers of two (and n must be positive).'],
    params: ['n'],
    examples: [
      { args: [16], out: true },
      { args: [6], out: false },
      { args: [1], out: true, explain: '2⁰ = 1.' },
    ],
    approaches: [
      {
        name: 'Divide by 2',
        idea: 'Halve while even; check for 1.',
        time: 'O(log n)',
        space: 'O(1)',
        src: `
function solve(n) {
  if (n <= 0) return false;
  while (n % 2 === 0) {
    t.c('steps');
    t.s(n + ' is even: halve it', { n });
    n = n / 2;
  }
  t.s('Stopped at ' + n + (n === 1 ? ': power of two' : ': odd and not 1, so not a power of two'), { n });
  return n === 1;
}`,
      },
      {
        name: 'n & (n − 1)',
        idea: 'A power of two has a single 1 bit.',
        time: 'O(1)',
        space: 'O(1)',
        src: `
function solve(n) {
  t.c('steps');
  t.s('n = ' + n.toString(2) + ', n − 1 = ' + (n - 1).toString(2) + ', n & (n − 1) = ' + (n > 0 ? (n & (n - 1)).toString(2) : 'n/a'), { n }, t.arr('bits of n', n > 0 ? n.toString(2).split('') : [], { marks: {} }), t.arr('bits of n − 1', n > 0 ? (n - 1).toString(2).padStart(n.toString(2).length, '0').split('') : [], { marks: {} }));
  return n > 0 && (n & (n - 1)) === 0;
}`,
      },
    ],
    gen: (n, r) => [r() < 0.7 ? 2 ** Math.min(30, n) : 2 ** Math.min(30, n) + 1],
    sizes: [4, 8, 16, 24, 30],
    maxNumber: 2147483647,
    source: lc('power-of-two', 'Power of Two'),
    notes: ['In the growth table n is the exponent (the input is about 2ⁿ): the loop takes n steps, the bit trick 1.', 'JavaScript bitwise operators work on 32-bit integers, so the bit trick is correct up to 2³¹ − 1 here.', 'n & (n − 1) clears the lowest set bit: repeat it to count 1 bits (Kernighan’s trick).'],
    edge: ['0 and negative numbers: false.', '1 is 2⁰: true.'],
    realWorld: ['Hash tables and ring buffers use power-of-two sizes so i % size becomes the cheap i & (size − 1); memory allocators round sizes up to powers of two.'],
    related: ['single-number'],
  },
  {
    id: 'palindrome-number',
    title: 'Palindrome number',
    section: 'logic',
    group: 'Maths',
    difficulty: 'Easy',
    summary: 'Is an integer the same read backwards? Converting to a string is the quick answer; reversing half the digits with arithmetic avoids the string and overflow.',
    statement: ['Given an integer x, return true if its digits read the same from left to right and from right to left. Negative numbers are not palindromes.'],
    idea: ['String: compare the decimal string with its reverse.', 'Half reversal: pop digits off the end of x (x % 10) and push them onto rev until rev ≥ x. Then x === rev (even length) or x === ⌊rev / 10⌋ (odd length, the middle digit is in rev).'],
    params: ['x'],
    examples: [
      { args: [121], out: true },
      { args: [-121], out: false },
      { args: [10], out: false },
    ],
    approaches: [
      {
        name: 'Convert to a string',
        idea: 'Compare the string with its reverse.',
        time: 'O(d)',
        space: 'O(d)',
        src: `
function solve(x) {
  const s = String(x);
  const r = s.split('').reverse().join('');
  t.c('char work', 2 * s.length);
  t.s('"' + s + '" reversed is "' + r + '"', { s, r });
  return s === r;
}`,
      },
      {
        name: 'Reverse half the digits',
        idea: 'Build the reversed second half and compare it with the first half.',
        time: 'O(d)',
        space: 'O(1)',
        src: `
function solve(x) {
  t.s(x < 0 ? 'Negative: the minus sign has no match at the end' : x % 10 === 0 && x !== 0 ? 'Ends in 0 but does not start with 0: not a palindrome' : 'Reverse the last half of the digits of ' + x, { x });
  if (x < 0 || (x % 10 === 0 && x !== 0)) return false;
  let rev = 0;
  while (x > rev) {
    rev = rev * 10 + (x % 10);
    x = Math.floor(x / 10);
    t.c('char work');
    t.d('Move the last digit over: x = ' + x + ', rev = ' + rev, { x, rev });
  }
  return x === rev || x === Math.floor(rev / 10);
}`,
      },
    ],
    gen: (n, r) => {
      const half = Array.from({ length: Math.ceil(n / 2) }, (_, k) => (k === 0 ? randInt(r, 1, 9) : randInt(r, 0, 9))).join('');
      const pal = half + half.split('').reverse().join('').slice(n % 2);
      return [r() < 0.6 ? Number(pal) : Number(pal) + 1];
    },
    sizes: [3, 6, 9, 12, 15],
    source: lc('palindrome-number', 'Palindrome Number'),
    notes: ['Numbers ending in 0 (other than 0) cannot be palindromes: no number starts with 0. The early check also keeps the loop correct.', 'Reversing only half means rev never gets bigger than the original, so it cannot overflow in languages with fixed-size integers.'],
    edge: ['Negative numbers.', 'Single digit: true.', 'Trailing zero: false.'],
    realWorld: ['Digit manipulation (x % 10, x / 10) is the base of checksum algorithms like Luhn for card numbers.'],
    related: ['valid-palindrome'],
  },
  {
    id: 'single-number',
    title: 'Single number (XOR)',
    section: 'logic',
    group: 'Bits',
    difficulty: 'Easy',
    summary: 'Every value appears twice except one. A hash map of counts finds it with O(n) memory; XOR of everything finds it with none.',
    statement: ['Given a non-empty array where every element appears exactly twice except one element that appears once, return that one element.'],
    idea: ['Count: tally each value in a map and return the one with count 1.', 'XOR: a ^ a = 0 and a ^ 0 = a, and order does not matter. XOR all values together; every pair cancels and the single value remains.'],
    params: ['nums'],
    examples: [
      { args: [[2, 2, 1]], out: 1 },
      { args: [[4, 1, 2, 1, 2]], out: 4 },
    ],
    approaches: [
      {
        name: 'Hash map of counts',
        idea: 'Count every value, return the one seen once.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(nums) {
  const count = new Map();
  for (const x of nums) {
    count.set(x, (count.get(x) ?? 0) + 1);
    t.c('steps');
    t.d('Count ' + x, { x }, t.map('count', count, x));
  }
  for (const [x, c] of count) {
    t.c('steps');
    if (c === 1) return x;
  }
}`,
      },
      {
        name: 'XOR everything',
        idea: 'Pairs cancel out; the single value is left.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(nums) {
  let acc = 0;
  for (const x of nums) {
    acc ^= x;
    t.c('steps');
    t.d('acc ^= ' + x + ' → ' + acc + ' (binary ' + (acc >>> 0).toString(2) + ')', { x, acc }, t.arr('nums', nums, { marks: {} }));
  }
  return acc;
}`,
      },
    ],
    gen: (n, r) => { const vals = Array.from({ length: n }, (_, k) => k * 3 + randInt(r, 1, 2)); return [shuffle([...vals, ...vals.slice(1)], r)]; },
    source: lc('single-number', 'Single Number'),
    notes: ['Same O(n) time; the difference is memory. The XOR answer is what the follow-up "use constant extra space" is after.', 'Variants: every value appears three times except one (count bits modulo 3), or two values appear once (split by a bit where they differ).'],
    edge: ['One element.', 'Negative numbers work with XOR too.'],
    realWorld: ['XOR parity is how RAID 5 rebuilds a lost disk: XOR the remaining disks and the missing block falls out.'],
    related: ['missing-number', 'power-of-two', 'two-sum'],
  },
];
