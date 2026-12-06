import { randArray, randInt } from '../trace';
import type { Item } from '../types';
import { randWord, SORT_ALL } from './common';
import { lc } from './leetcode-a';

const S = 'company' as const;
const GOOGLE = 'Google · official sample';
const META = 'Meta · often reported';
const AMAZON = 'Amazon · often reported';
const MICROSOFT = 'Microsoft · often reported';
const REPORTED = (company: string) => `Candidate reports and public lists of ${company} questions name this problem often. It is a standard LeetCode problem, not a leaked question.`;
const sortedDistinctish = (r: () => number, n: number) => randArray(r, n, 1, 4 * n).sort((a, b) => a - b);
/** Validity of a parentheses string, used to compare answers that may differ but are equally correct. */
const PAREN_NORM = '(s) => { let b = 0; for (const c of s) { if (c === "(") b++; else if (c === ")" && --b < 0) return "invalid"; } return b === 0 ? "valid, length " + s.length : "invalid"; }';

export const COMPANY: Item[] = [
  {
    id: 'google-pair-sum',
    title: 'Pair with a given sum (Google’s example interview)',
    section: S,
    group: GOOGLE,
    difficulty: 'Easy',
    summary: 'The problem in the example coding interview Google published: does any pair of numbers add up to a target? First for sorted input, then for unsorted input.',
    statement: [
      'Given a collection of numbers and a target sum, return true if two of the numbers (at different positions) add up to the target.',
      'Part one: the numbers are sorted. Part two (the follow-up in the video): they are not, and might not fit in memory on one machine.',
    ],
    idea: [
      'Brute force: every pair, O(n²). Say it first, then improve it.',
      'Sorted: two pointers at both ends. If the sum is too small, move the left pointer right; too big, move the right pointer left. O(n), O(1) memory.',
      'Unsorted: walk once with a set of numbers seen so far; if target − x is in the set, done. O(n) time, O(n) memory.',
      'At scale (the video’s last twist): split the data across machines, each checks its part and shares the complements it needs; or sort externally and run the pointers.',
    ],
    params: ['nums', 'target'],
    examples: [
      { args: [[1, 2, 3, 9], 8], out: false },
      { args: [[1, 2, 4, 4], 8], out: true },
    ],
    approaches: [
      {
        name: 'Every pair',
        idea: 'Check all pairs.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(nums, target) {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      t.c('checks');
      t.s(nums[i] + ' + ' + nums[j] + ' = ' + (nums[i] + nums[j]), { i, j }, t.arr('nums', nums, { marks: { [i]: 'active', [j]: nums[i] + nums[j] === target ? 'found' : 'compare' } }));
      if (nums[i] + nums[j] === target) return true;
    }
  }
  return false;
}`,
      },
      {
        name: 'Two pointers (sorted input)',
        idea: 'Move the pointer that brings the sum closer.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(nums, target) {
  let lo = 0;
  let hi = nums.length - 1;
  while (lo < hi) {
    const sum = nums[lo] + nums[hi];
    t.c('checks');
    t.s(nums[lo] + ' + ' + nums[hi] + ' = ' + sum + (sum === target ? ': found' : sum < target ? ': too small, move lo right' : ': too big, move hi left'), { lo, hi, sum }, t.arr('nums (sorted)', nums, { marks: t.m(t.r(0, lo - 1, 'dim'), t.r(hi + 1, nums.length - 1, 'dim'), { [lo]: sum === target ? 'found' : 'active', [hi]: sum === target ? 'found' : 'active' }), ptr: { lo, hi } }));
    if (sum === target) return true;
    if (sum < target) lo++;
    else hi--;
  }
  return false;
}`,
      },
      {
        name: 'Set of complements (unsorted input)',
        idea: 'Remember what you have seen; look up target − x.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(nums, target) {
  const seen = new Set();
  for (let i = 0; i < nums.length; i++) {
    t.c('checks');
    t.s('Need ' + (target - nums[i]) + ' for ' + nums[i] + (seen.has(target - nums[i]) ? ': already seen' : ': not seen yet'), { i }, t.arr('nums', nums, { marks: t.m(t.r(0, i - 1, 'visited'), { [i]: seen.has(target - nums[i]) ? 'found' : 'active' }) }), t.map('seen', seen, target - nums[i]));
    if (seen.has(target - nums[i])) return true;
    seen.add(nums[i]);
  }
  return false;
}`,
      },
    ],
    best: 1,
    gen: (n, r) => [sortedDistinctish(r, n), 1000000],
    source: { name: 'Google: example coding interview (Life at Google, YouTube)', url: 'https://www.youtube.com/watch?v=XKu_SEDAykw' },
    notes: [
      'This is the official sample Google published; the follow-ups (unsorted input, data too big for one machine) are part of the video.',
      'The random inputs have no matching pair (the worst case for all three).',
      'What the video stresses besides the code: ask about the input (sorted? duplicates? negatives?), say the brute force, improve it, and test with examples.',
    ],
    edge: ['Duplicates ([4, 4] with target 8).', 'Fewer than two numbers.', 'Negative numbers.'],
    realWorld: ['Complement lookups are the base of reconciliation and pairing problems; two pointers on sorted data is how merge joins work in databases.'],
    related: ['two-sum', 'container-water', 'three-sum'],
  },
  {
    id: 'min-remove-parens',
    title: 'Minimum Remove to Make Valid Parentheses',
    section: S,
    group: META,
    difficulty: 'Medium',
    summary: 'Delete as few parentheses as possible so the string is balanced. Trying removals breadth-first is exponential; one stack pass finds every unmatched bracket.',
    statement: ['Given a string of letters, "(" and ")", remove the minimum number of parentheses so the result is valid (every "(" closed later by a ")"). Return any valid result.', REPORTED('Meta')],
    idea: ['Brute force: try removing 1 bracket in every way, then 2, … and stop at the first level with a valid string. Exponential.', 'Stack: push the index of each "("; a ")" with an empty stack is unmatched. After the pass, indexes left in the stack are unmatched "(".', 'Build the answer skipping every unmatched index. O(n).'],
    params: ['s'],
    examples: [
      { args: ['lee(t(c)o)de)'], out: 'lee(t(c)o)de' },
      { args: ['a)b(c)d'], out: 'ab(c)d' },
      { args: ['))(('], out: '' },
    ],
    approaches: [
      {
        name: 'Breadth-first removals',
        idea: 'Remove 1, then 2, … brackets until something is valid.',
        time: 'O(2ⁿ · n)',
        space: 'O(2ⁿ)',
        src: `
function solve(s) {
  let level = new Set([s]);
  for (let removed = 0; ; removed++) {
    const valid = [...level].filter(ok);
    t.c('strings tried', level.size);
    t.s('Strings with ' + removed + ' bracket(s) removed: ' + level.size + ', valid: ' + valid.length, { removed }, t.list('this level (first 40)', [...level].map((x) => JSON.stringify(x))));
    if (valid.length) return valid.sort()[0];
    const next = new Set();
    for (const x of level) {
      for (let i = 0; i < x.length; i++) {
        if (x[i] === '(' || x[i] === ')') next.add(x.slice(0, i) + x.slice(i + 1));
      }
    }
    level = next;
  }

  function ok(x) {
    let bal = 0;
    for (const c of x) {
      if (c === '(') bal++;
      if (c === ')' && --bal < 0) return false;
    }
    return bal === 0;
  }
}`,
      },
      {
        name: 'Stack of open indexes',
        idea: 'Find unmatched brackets in one pass, then skip them.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(s) {
  const stack = [];
  const drop = new Set();
  for (let i = 0; i < s.length; i++) {
    t.c('strings tried');
    t.s('"' + s[i] + '"' + (s[i] === '(' ? ': open, push its index' : s[i] === ')' ? (stack.length ? ': closes the open "(" at ' + stack[stack.length - 1] : ': nothing open to match, drop it') : ': a letter, keep it'), { i }, t.arr('s', s.split(''), { marks: t.m(t.ks(drop, 'bad'), t.ks(stack, 'frontier'), { [i]: 'active' }) }), t.list('open indexes', [...stack].reverse(), 'stack'));
    if (s[i] === '(') stack.push(i);
    else if (s[i] === ')') {
      if (stack.length) stack.pop();
      else drop.add(i);
    }
  }
  for (const i of stack) drop.add(i);
  t.s('Unmatched: ' + JSON.stringify([...drop].sort((a, b) => a - b)) + '. Build the string without them', null, t.arr('s', s.split(''), { marks: t.ks(drop, 'bad') }));
  return [...s].filter((_, i) => !drop.has(i)).join('');
}`,
      },
    ],
    gen: (n, r) => [Array.from({ length: n }, () => '(()a'[randInt(r, 0, 3)]).join('')],
    sizes: [4, 6, 8, 10, 12],
    maxString: 14,
    norm: PAREN_NORM,
    source: lc('minimum-remove-to-make-valid-parentheses', 'Minimum Remove to Make Valid Parentheses'),
    notes: ['Several answers can be valid (the problem accepts any); answers are compared by "valid, and how long", since the minimum removal fixes the length.', 'Every unmatched bracket must go, and removing only those is enough: that is why one pass gives the minimum.', 'Follow-up at Meta: do it with O(1) extra space (two passes with a counter, one left to right and one right to left).'],
    edge: ['No brackets.', 'Only closers: empty result.', 'Already valid.'],
    realWorld: ['Repairing user input and markup, auto-closing brackets in editors.'],
    related: ['valid-parentheses', 'balanced-brackets'],
  },
  {
    id: 'valid-palindrome-ii',
    title: 'Valid Palindrome II',
    section: S,
    group: META,
    difficulty: 'Easy',
    summary: 'Can a string become a palindrome by deleting at most one character? Trying every deletion is n²; two pointers that branch once at the first mismatch are n.',
    statement: ['Given a string, return true if it is a palindrome or can become one by removing at most one character.', REPORTED('Meta')],
    idea: ['Walk i and j inward while s[i] = s[j].', 'At the first mismatch, the deleted character is s[i] or s[j]. Check whether s[i + 1..j] or s[i..j − 1] is a palindrome.', 'Each check is linear, so the total is O(n).'],
    params: ['s'],
    examples: [
      { args: ['aba'], out: true },
      { args: ['abca'], out: true, explain: 'Delete b or c.' },
      { args: ['abc'], out: false },
    ],
    approaches: [
      {
        name: 'Try every deletion',
        idea: 'Remove each character in turn and test.',
        time: 'O(n²)',
        space: 'O(n)',
        src: `
function solve(s) {
  t.s('Is "' + s + '" already a palindrome?', null, t.arr('s', s.split(''), { marks: {} }));
  if (pal(s)) return true;
  for (let k = 0; k < s.length; k++) {
    const x = s.slice(0, k) + s.slice(k + 1);
    t.s('Without s[' + k + '] = "' + s[k] + '": "' + x + '"', { k }, t.arr('s', s.split(''), { marks: { [k]: 'bad' } }));
    if (pal(x)) return true;
  }
  return false;

  function pal(x) {
    for (let i = 0, j = x.length - 1; i < j; i++, j--) {
      t.c('char checks');
      if (x[i] !== x[j]) return false;
    }
    return true;
  }
}`,
      },
      {
        name: 'Two pointers, one skip',
        idea: 'On the first mismatch, try skipping either side once.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(s) {
  let i = 0;
  let j = s.length - 1;
  while (i < j) {
    t.c('char checks');
    t.s('Compare s[' + i + '] = "' + s[i] + '" and s[' + j + '] = "' + s[j] + '"' + (s[i] !== s[j] ? ': mismatch, try skipping one of them' : ''), { i, j }, t.arr('s', s.split(''), { marks: t.m(t.r(0, i - 1, 'done'), t.r(j + 1, s.length - 1, 'done'), { [i]: s[i] === s[j] ? 'compare' : 'bad', [j]: s[i] === s[j] ? 'compare' : 'bad' }), ptr: { i, j } }));
    if (s[i] !== s[j]) return pal(i + 1, j) || pal(i, j - 1);
    i++;
    j--;
  }
  return true;

  function pal(a, b) {
    while (a < b) {
      t.c('char checks');
      if (s[a] !== s[b]) return false;
      a++;
      b--;
    }
    return true;
  }
}`,
      },
    ],
    gen: (n, r) => {
      const half = randWord(r, Math.ceil(n / 2), 3);
      const p = half + half.split('').reverse().join('').slice(n % 2);
      const k = randInt(r, 0, p.length);
      return [r() < 0.5 ? p.slice(0, k) + 'z' + p.slice(k) : p.slice(0, k) + 'zy' + p.slice(k)];
    },
    source: lc('valid-palindrome-ii', 'Valid Palindrome II'),
    notes: ['Only the first mismatch matters: before it, the outer characters already match.', 'Meta’s reported follow-up: allow k deletions. That becomes a DP (or the longest palindromic subsequence: n − LPS ≤ k).'],
    edge: ['Already a palindrome.', 'Two characters: always true.', 'Mismatch where only one of the two skips works ("ebcbbececabbacecbbcbe").'],
    realWorld: ['Tolerant matching (one typo allowed) in search and data entry checks.'],
    related: ['valid-palindrome', 'edit-distance'],
  },
  {
    id: 'find-peak-element',
    title: 'Find Peak Element',
    section: S,
    group: META,
    difficulty: 'Medium',
    summary: 'Find an index whose value is bigger than both neighbours. A scan is O(n); binary search works even though the array is not sorted: always walk uphill.',
    statement: ['Given an array where neighbours are never equal, return the index of a peak (strictly greater than its neighbours; outside the array counts as −∞). If there are several peaks, any one is accepted. Do it in O(log n).', REPORTED('Meta')],
    idea: ['Look at mid. If nums[mid] < nums[mid + 1], the slope goes up to the right, so a peak exists in (mid, hi]: walking uphill must eventually stop at a peak or hit the edge (which counts as a peak).', 'Otherwise a peak is in [lo, mid]. Halve until lo = hi.'],
    params: ['nums'],
    examples: [
      { args: [[1, 2, 3, 1]], out: 2 },
      { args: [[1, 3, 5, 6, 4]], out: 3 },
    ],
    approaches: [
      {
        name: 'Linear scan',
        idea: 'Return the first i with nums[i] > nums[i + 1].',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(nums) {
  for (let i = 0; i + 1 < nums.length; i++) {
    t.c('checks');
    t.s('Is nums[' + i + '] = ' + nums[i] + ' bigger than the next one, ' + nums[i + 1] + '?', { i }, t.arr('nums', nums, { bars: true, marks: { [i]: nums[i] > nums[i + 1] ? 'found' : 'compare' } }));
    if (nums[i] > nums[i + 1]) return i;
  }
  return nums.length - 1;
}`,
      },
      {
        name: 'Binary search uphill',
        idea: 'Move toward the higher neighbour of mid.',
        time: 'O(log n)',
        space: 'O(1)',
        src: `
function solve(nums) {
  let lo = 0;
  let hi = nums.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    t.c('checks');
    t.s('nums[' + mid + '] = ' + nums[mid] + (nums[mid] < nums[mid + 1] ? ' < ' + nums[mid + 1] + ': uphill to the right' : ' > ' + nums[mid + 1] + ': a peak is at mid or to its left'), { lo, mid, hi }, t.arr('nums', nums, { bars: true, range: [lo, hi], marks: { [mid]: 'compare', [mid + 1]: 'compare' }, ptr: { lo, mid, hi } }));
    if (nums[mid] < nums[mid + 1]) lo = mid + 1;
    else hi = mid;
  }
  t.s('lo = hi = ' + lo + ': a peak', { lo }, t.arr('nums', nums, { bars: true, marks: { [lo]: 'found' } }));
  return lo;
}`,
      },
    ],
    gen: (n, r) => {
      const peak = randInt(r, Math.floor(n / 2), n - 1);
      return [Array.from({ length: n }, (_, k) => (k <= peak ? k * 3 : peak * 3 - (k - peak) * 2))];
    },
    source: lc('find-peak-element', 'Find Peak Element'),
    notes: ['The random inputs have one peak in the second half, so the two approaches agree; with several peaks they may return different (equally correct) peaks.', 'This is binary search on a property ("is the slope going up here?") rather than on sorted values, a pattern interviewers like.'],
    edge: ['One element: index 0.', 'Strictly increasing: the last index.', 'Strictly decreasing: index 0.'],
    realWorld: ['Finding a local maximum in a unimodal function (ternary or binary search on the slope), tuning a parameter where performance rises then falls.'],
    related: ['binary-search', 'search-rotated'],
  },
  {
    id: 'subarray-sum-k',
    title: 'Subarray Sum Equals K',
    section: S,
    group: META,
    difficulty: 'Medium',
    summary: 'Count the contiguous subarrays that add up to k. All start/end pairs is n²; prefix sums in a hash map count them in one pass, even with negative numbers.',
    statement: ['Given an integer array (values may be negative) and an integer k, return how many contiguous subarrays have a sum equal to k.', REPORTED('Meta')],
    idea: ['prefix[j] = sum of nums[0..j]. The subarray (i, j] sums to k exactly when prefix[j] − prefix[i] = k, that is prefix[i] = prefix[j] − k.', 'Walk once, keep a map prefix value → how many times it has occurred (starting with 0 → 1). At each j, add count[prefix − k] to the answer.', 'A sliding window does not work here: negative numbers break the "grow/shrink" logic.'],
    params: ['nums', 'k'],
    examples: [
      { args: [[1, 1, 1], 2], out: 2 },
      { args: [[1, 2, 3], 3], out: 2, explain: '[1, 2] and [3].' },
      { args: [[3, 4, 7, -2, 2, 1, 4, 2], 7], out: 6 },
    ],
    approaches: [
      {
        name: 'Every start, running sum',
        idea: 'Extend each start and count sums equal to k.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(nums, k) {
  let count = 0;
  for (let i = 0; i < nums.length; i++) {
    let sum = 0;
    for (let j = i; j < nums.length; j++) {
      sum += nums[j];
      t.c('steps');
      if (sum === k) count++;
    }
    t.d('All subarrays starting at ' + i + ' checked: ' + count + ' so far', { i, count }, t.arr('nums', nums, { marks: t.r(i, nums.length - 1, 'compare') }));
  }
  return count;
}`,
      },
      {
        name: 'Prefix sums + hash map',
        idea: 'Count earlier prefixes equal to prefix − k.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(nums, k) {
  const seen = new Map([[0, 1]]);
  let prefix = 0;
  let count = 0;
  for (let j = 0; j < nums.length; j++) {
    prefix += nums[j];
    count += seen.get(prefix - k) ?? 0;
    t.c('steps');
    t.d('prefix = ' + prefix + '; earlier prefixes equal to ' + (prefix - k) + ': ' + (seen.get(prefix - k) ?? 0) + ' → count ' + count, { j, prefix, count }, t.arr('nums', nums, { marks: t.m(t.r(0, j - 1, 'visited'), { [j]: 'active' }) }), t.map('prefix sum → times seen', seen, prefix - k));
    seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
  }
  return count;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, -3, 4), 3],
    source: lc('subarray-sum-equals-k', 'Subarray Sum Equals K'),
    notes: ['Seeding the map with 0 → 1 counts subarrays that start at index 0.', 'Update the map after counting, so a subarray of length 0 is never counted.', 'Same trick: longest subarray with sum k (store the first index of each prefix), subarrays divisible by k (store prefix mod k).'],
    edge: ['Negative numbers and zeros.', 'k = 0.'],
    realWorld: ['Prefix sums answer "total between time a and b" in O(1) for metrics and billing, and find periods with an exact total.'],
    related: ['two-sum', 'max-subarray', 'product-except-self'],
  },
  {
    id: 'rotting-oranges',
    title: 'Rotting Oranges',
    section: S,
    group: AMAZON,
    difficulty: 'Medium',
    summary: 'Every minute, rotten oranges rot their fresh neighbours. How many minutes until none are fresh? Re-scanning the grid every minute is slow; a BFS that starts from all rotten oranges at once is linear.',
    statement: ['A grid holds 0 (empty), 1 (fresh orange) or 2 (rotten orange). Each minute, every fresh orange next to a rotten one (up, down, left, right) becomes rotten. Return the minutes until no fresh orange is left, or −1 if that never happens.', REPORTED('Amazon')],
    idea: ['Simulation: each minute scan the whole grid and rot the neighbours of rotten oranges. O((m · n)²) in the worst case.', 'Multi-source BFS: put every rotten orange in the queue at minute 0. Process the queue level by level; each level is one minute.', 'At the end, any fresh orange left was unreachable: −1.'],
    params: ['grid'],
    examples: [
      { args: [[[2, 1, 1], [1, 1, 0], [0, 1, 1]]], out: 4 },
      { args: [[[2, 1, 1], [0, 1, 1], [1, 0, 1]]], out: -1, explain: 'The bottom-left orange can never be reached.' },
      { args: [[[0, 2]]], out: 0 },
    ],
    approaches: [
      {
        name: 'Simulate minute by minute',
        idea: 'Scan the whole grid every minute.',
        time: 'O((m · n)²)',
        space: 'O(m · n)',
        src: `
function solve(grid) {
  let g = grid.map((row) => row.slice());
  let minutes = 0;
  while (true) {
    const next = g.map((row) => row.slice());
    let changed = false;
    for (let r = 0; r < g.length; r++) {
      for (let c = 0; c < g[0].length; c++) {
        t.c('cell checks');
        if (g[r][c] !== 1) continue;
        const near = [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]].some(([a, b]) => g[a]?.[b] === 2);
        if (near) {
          next[r][c] = 2;
          changed = true;
        }
      }
    }
    if (!changed) break;
    g = next;
    minutes++;
    t.d('Minute ' + minutes + ': scanned every cell again', { minutes }, t.grid('grid (2 rotten, 1 fresh)', g, { marks: t.ks(g.flatMap((row, i) => row.map((x, j) => (x === 2 ? i + ',' + j : ''))).filter(Boolean), 'bad') }));
  }
  t.s(g.some((row) => row.includes(1)) ? 'Nothing changes any more, but fresh oranges remain: −1' : 'No fresh oranges left after ' + minutes + ' minute(s)', { minutes }, t.grid('grid (2 rotten, 1 fresh)', g, { marks: t.ks(g.flatMap((row, i) => row.map((x, j) => (x === 1 ? i + ',' + j : ''))).filter(Boolean), 'frontier') }));
  return g.some((row) => row.includes(1)) ? -1 : minutes;
}`,
      },
      {
        name: 'Multi-source BFS',
        idea: 'All rotten oranges start in the queue; one BFS level per minute.',
        time: 'O(m · n)',
        space: 'O(m · n)',
        src: `
function solve(grid) {
  const g = grid.map((row) => row.slice());
  let queue = [];
  let fresh = 0;
  for (let r = 0; r < g.length; r++) {
    for (let c = 0; c < g[0].length; c++) {
      t.c('cell checks');
      if (g[r][c] === 2) queue.push([r, c]);
      if (g[r][c] === 1) fresh++;
    }
  }
  let minutes = 0;
  t.s('Start: ' + queue.length + ' rotten orange(s) in the queue, ' + fresh + ' fresh', { fresh }, t.grid('grid (2 rotten, 1 fresh)', g, { marks: t.ks(queue.map(([a, b]) => a + ',' + b), 'bad') }));
  while (queue.length && fresh > 0) {
    const next = [];
    for (const [r, c] of queue) {
      for (const [a, b] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
        t.c('cell checks');
        if (g[a]?.[b] !== 1) continue;
        g[a][b] = 2;
        fresh--;
        next.push([a, b]);
      }
    }
    queue = next;
    minutes++;
    t.d('Minute ' + minutes + ': ' + next.length + ' orange(s) rot; ' + fresh + ' fresh left', { minutes, fresh }, t.grid('grid (2 rotten, 1 fresh)', g, { marks: t.ks(next.map(([a, b]) => a + ',' + b), 'bad') }));
  }
  return fresh > 0 ? -1 : minutes;
}`,
      },
    ],
    gen: (n, r) => {
      const g: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => (r() < 0.85 ? 1 : 0)));
      g[0][0] = 2;
      return [g];
    },
    sizes: [4, 8, 12, 16, 24],
    maxInput: 15,
    source: lc('rotting-oranges', 'Rotting Oranges'),
    notes: ['The random grids start with one rotten orange in a corner, so the rot needs about 2n minutes and the simulation rescans n² cells each minute.', 'Multi-source BFS is the key idea: distances from the nearest of many sources, in one pass. Same trick: walls and gates, 01 matrix, nearest hospital.', 'Amazon often tells this as a story (infected servers, spreading delivery delays): look for "spreads to neighbours each step".'],
    edge: ['No fresh oranges: 0.', 'Fresh oranges but no rotten ones: −1.', 'Isolated fresh orange: −1.'],
    realWorld: ['Infection or failure spread models, propagation delay through a network, flood fill timing in games.'],
    related: ['bfs', 'number-of-islands'],
  },
  {
    id: 'k-closest-points',
    title: 'K Closest Points to Origin',
    section: S,
    group: AMAZON,
    difficulty: 'Medium',
    summary: 'Return the k points nearest to (0, 0). Sorting everything is n log n; a max-heap holding the best k so far is n log k.',
    statement: ['Given points [x, y] and an integer k, return the k points closest to the origin (Euclidean distance). Any order is accepted.', REPORTED('Amazon')],
    idea: ['Compare squared distances x² + y²: no square root needed.', 'Sort all points by distance and take k: O(n log n).', 'Max-heap of size k: the root is the farthest of the k kept so far. A closer point replaces it. O(n log k), and it works on a stream.'],
    params: ['points', 'k'],
    examples: [
      { args: [[[1, 3], [-2, 2]], 1], out: [[-2, 2]] },
      { args: [[[3, 3], [5, -1], [-2, 4]], 2], out: [[3, 3], [-2, 4]] },
    ],
    approaches: [
      {
        name: 'Sort by distance',
        idea: 'Sort all points, take the first k.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(points, k) {
  const d = (p) => p[0] * p[0] + p[1] * p[1];
  const order = points.map((_, i) => i).sort((a, b) => {
    t.c('comparisons');
    return d(points[a]) - d(points[b]) || a - b;
  });
  const keep = order.slice(0, k);
  t.s('Sorted all ' + points.length + ' points by distance; keep the first ' + k, { keep }, t.scatter('points (o = origin)', [{ x: 0, y: 0, label: 'o' }, ...points.map((p, i) => ({ x: p[0], y: p[1], mark: keep.includes(i) ? 'found' : undefined }))]));
  return keep.map((i) => points[i]);
}`,
      },
      {
        name: 'Max-heap of size k',
        idea: 'Keep the k closest; evict the farthest when a closer one comes.',
        time: 'O(n log k)',
        space: 'O(k)',
        src: `
function solve(points, k) {
  const d = (i) => points[i][0] * points[i][0] + points[i][1] * points[i][1];
  const farther = (a, b) => d(a) > d(b) || (d(a) === d(b) && a > b);
  const heap = [];
  for (let i = 0; i < points.length; i++) {
    t.s('Point ' + JSON.stringify(points[i]) + ' (d² = ' + d(i) + '): ' + (heap.length < k ? 'fewer than ' + k + ' kept, keep it' : farther(heap[0], i) ? 'closer than the farthest kept (d² = ' + d(heap[0]) + '): replace it' : 'not closer than any of the ' + k + ' kept'), { i }, t.scatter('points (o = origin)', [{ x: 0, y: 0, label: 'o' }, ...points.map((p, j) => ({ x: p[0], y: p[1], mark: j === i ? 'active' : heap.includes(j) ? 'found' : undefined }))]), t.heap('max-heap (point index:d²)', heap.map((j) => j + ':' + d(j))));
    if (heap.length < k) push(i);
    else if (farther(heap[0], i)) {
      heap[0] = i;
      down(0);
    }
  }
  return heap.sort((a, b) => d(a) - d(b) || a - b).map((i) => points[i]);

  function push(x) {
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0 && farther(heap[i], heap[(i - 1) >> 1])) {
      t.c('comparisons');
      [heap[i], heap[(i - 1) >> 1]] = [heap[(i - 1) >> 1], heap[i]];
      i = (i - 1) >> 1;
    }
    t.c('comparisons');
  }
  function down(i) {
    while (true) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < heap.length && farther(heap[l], heap[m])) m = l;
      if (r < heap.length && farther(heap[r], heap[m])) m = r;
      t.c('comparisons', 2);
      if (m === i) return;
      [heap[m], heap[i]] = [heap[i], heap[m]];
      i = m;
    }
  }
}`,
      },
    ],
    gen: (n, r) => [Array.from({ length: n }, () => [randInt(r, -20, 20), randInt(r, -20, 20)]), 3],
    norm: SORT_ALL,
    source: lc('k-closest-points-to-origin', 'K Closest Points to Origin'),
    notes: ['A max-heap (not a min-heap) for the k smallest: the root must be the one to throw out.', 'Quickselect finds the k closest in O(n) on average and is a strong follow-up answer.', 'Ties in distance are broken by position here, so both approaches return the same points.'],
    edge: ['k = n.', 'Equal distances.', 'Points on the origin.'],
    realWorld: ['Nearest drivers or warehouses to a customer (with a spatial index such as a geohash or k-d tree at scale), nearest-neighbour search.'],
    related: ['knn', 'top-k-frequent', 'heap-sort'],
  },
  {
    id: 'merge-k-lists',
    title: 'Merge k Sorted Lists',
    section: S,
    group: AMAZON,
    difficulty: 'Hard',
    summary: 'Merge k sorted linked lists into one. Collecting and sorting is N log N; merging one list at a time is k · N; a min-heap of the k current heads is N log k.',
    statement: ['Given an array of k sorted linked lists, merge them into one sorted linked list and return it.', REPORTED('Amazon')],
    idea: ['The next node of the result is always the smallest among the k current heads.', 'A min-heap holds those heads: pop the smallest (log k), append it, push its successor.', 'Merging the lists pairwise like merge sort (k/2, then k/4 merges…) is also O(N log k).'],
    params: ['lists'],
    types: ['lists'],
    examples: [
      { args: [[[1, 4, 5], [1, 3, 4], [2, 6]]], out: [1, 1, 2, 3, 4, 4, 5, 6] },
      { args: [[[], [0]]], out: [0] },
    ],
    approaches: [
      {
        name: 'Merge one list at a time',
        idea: 'result = merge(result, next list), k times.',
        time: 'O(k · N)',
        space: 'O(1)',
        src: `
function solve(lists) {
  let result = null;
  for (let i = 0; i < lists.length; i++) {
    result = merge(result, lists[i]);
    t.d('Merged list ' + i + ' into the result', { i }, t.ll('result', result, {}));
  }
  return result;

  function merge(a, b) {
    const dummy = { val: 0, next: null };
    let tail = dummy;
    while (a && b) {
      t.c('comparisons');
      if (a.val <= b.val) {
        tail.next = a;
        a = a.next;
      } else {
        tail.next = b;
        b = b.next;
      }
      tail = tail.next;
    }
    tail.next = a ?? b;
    return dummy.next;
  }
}`,
      },
      {
        name: 'Min-heap of heads',
        idea: 'Always take the smallest current head.',
        time: 'O(N log k)',
        space: 'O(k)',
        src: `
function solve(lists) {
  const heap = [];
  for (const node of lists) {
    if (node) push(node);
  }
  const dummy = { val: 0, next: null };
  let tail = dummy;
  while (heap.length) {
    const node = pop();
    tail.next = node;
    tail = node;
    if (node.next) push(node.next);
    t.d('Take the smallest head, ' + node.val + (node.next ? ', and push its successor ' + node.next.val : ''), { val: node.val }, t.heap('min-heap of heads', heap.map((n) => n.val)), t.ll('merged so far', dummy.next, { tail }, { tail: 'active' }));
  }
  return dummy.next;

  function push(x) {
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0 && heap[(i - 1) >> 1].val > heap[i].val) {
      t.c('comparisons');
      [heap[(i - 1) >> 1], heap[i]] = [heap[i], heap[(i - 1) >> 1]];
      i = (i - 1) >> 1;
    }
    t.c('comparisons');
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
        if (l < heap.length && heap[l].val < heap[m].val) m = l;
        if (r < heap.length && heap[r].val < heap[m].val) m = r;
        t.c('comparisons', 2);
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  }
}`,
      },
    ],
    gen: (n, r) => [Array.from({ length: n }, () => randArray(r, 4, 1, 99).sort((a, b) => a - b))],
    sizes: [4, 8, 16, 32, 64],
    source: lc('merge-k-sorted-lists', 'Merge k Sorted Lists'),
    notes: ['In the growth table n is the number of lists (4 nodes each): one-at-a-time grows with k², the heap with k log k.', 'N log k is optimal for comparison-based merging: each of the N outputs needs a choice among k candidates.', 'This is the merge step of external sorting, where k sorted files on disk are merged.'],
    edge: ['No lists, or all empty.', 'One list.'],
    realWorld: ['External merge sort in databases, merging sorted SSTables in LSM-tree stores (Cassandra, RocksDB), combining sorted log streams by timestamp.'],
    related: ['merge-two-lists', 'merge-sort', 'heap-sort'],
  },
  {
    id: 'lru-cache',
    title: 'LRU Cache',
    section: S,
    group: MICROSOFT,
    difficulty: 'Medium',
    summary: 'Design a cache with a fixed capacity that evicts the least recently used key. A hash map plus a doubly linked list makes get and put O(1).',
    statement: ['Implement a cache with get(key) (return the value or −1) and put(key, value), both O(1). When the cache is full, put evicts the least recently used key. Both get and put count as a use.', 'Input here is the operation list and arguments in LeetCode’s format; the output is the result of each operation (null for the constructor and put).', REPORTED('Microsoft')],
    idea: ['A hash map gives O(1) lookup by key but has no notion of order.', 'A doubly linked list keeps the order of use: most recent at the front. Moving a node or removing the tail is O(1) when you already have the node.', 'The map stores key → node, so both operations are O(1). Sentinel head and tail nodes remove the empty-list special cases.'],
    params: ['ops', 'args'],
    examples: [
      { args: [['LRUCache', 'put', 'put', 'get', 'put', 'get', 'put', 'get', 'get', 'get'], [[2], [1, 1], [2, 2], [1], [3, 3], [2], [4, 4], [1], [3], [4]]], out: [null, null, null, 1, null, -1, null, -1, 3, 4] },
      { args: [['LRUCache', 'put', 'get', 'put', 'get', 'get'], [[1], [2, 1], [2], [3, 2], [2], [3]]], out: [null, null, 1, null, -1, 2] },
    ],
    approaches: [
      {
        name: 'Array ordered by use',
        idea: 'Keep [key, value] pairs, most recent last; search on every call.',
        time: 'O(capacity) per operation',
        space: 'O(capacity)',
        src: `
function solve(ops, args) {
  let cap = 0;
  let items = [];
  const out = [];
  for (let i = 0; i < ops.length; i++) {
    const [key, value] = args[i];
    if (ops[i] === 'LRUCache') {
      cap = key;
      out.push(null);
      continue;
    }
    const at = items.findIndex((p) => p[0] === key);
    t.c('steps', items.length);
    if (ops[i] === 'get') {
      if (at < 0) out.push(-1);
      else {
        const [p] = items.splice(at, 1);
        items.push(p);
        out.push(p[1]);
      }
    } else {
      if (at >= 0) items.splice(at, 1);
      items.push([key, value]);
      if (items.length > cap) items.shift();
      out.push(null);
    }
    t.d(ops[i] + '(' + args[i].join(', ') + ') → ' + out[out.length - 1], { i }, t.list('items (least recent first)', items.map((p) => p[0] + ':' + p[1]), 'queue'));
  }
  return out;
}`,
      },
      {
        name: 'Hash map + doubly linked list',
        idea: 'Map for lookup, list for recency; both O(1).',
        time: 'O(1) per operation',
        space: 'O(capacity)',
        src: `
function solve(ops, args) {
  let cap = 0;
  const map = new Map();
  const head = { key: 'head', prev: null, next: null };
  const tail = { key: 'tail', prev: head, next: null };
  head.next = tail;
  const out = [];
  for (let i = 0; i < ops.length; i++) {
    const [key, value] = args[i];
    t.c('steps');
    if (ops[i] === 'LRUCache') {
      cap = key;
      out.push(null);
    } else if (ops[i] === 'get') {
      const node = map.get(key);
      if (!node) out.push(-1);
      else {
        unlink(node);
        addFront(node);
        out.push(node.value);
      }
    } else {
      if (map.has(key)) unlink(map.get(key));
      const node = { key, value, prev: null, next: null };
      addFront(node);
      map.set(key, node);
      if (map.size > cap) {
        const lru = tail.prev;
        unlink(lru);
        map.delete(lru.key);
      }
      out.push(null);
    }
    t.d(ops[i] + '(' + args[i].join(', ') + ') → ' + out[out.length - 1], { i, size: map.size }, t.list('list (most recent first)', order().map((n) => n.key + ':' + n.value)), t.map('map (key → node)', new Map([...map].map(([k, n]) => [k, 'node ' + n.key + ':' + n.value])), key));
  }
  return out;

  function unlink(node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
  }
  function addFront(node) {
    node.next = head.next;
    node.prev = head;
    head.next.prev = node;
    head.next = node;
  }
  function order() {
    const list = [];
    for (let n = head.next; n !== tail; n = n.next) list.push(n);
    return list;
  }
}`,
      },
    ],
    gen: (n, r) => {
      const ops = ['LRUCache'];
      const args: number[][] = [[Math.max(2, Math.floor(n / 2))]];
      for (let k = 0; k < n * 2; k++) {
        if (r() < 0.5) {
          ops.push('put');
          args.push([randInt(r, 1, n), randInt(r, 1, 99)]);
        } else {
          ops.push('get');
          args.push([randInt(r, 1, n)]);
        }
      }
      return [ops, args];
    },
    maxInput: 60,
    source: lc('lru-cache', 'LRU Cache'),
    notes: ['The growth table uses capacity n/2 and 2n operations: the array version searches about n/2 entries per call, the linked version does constant work.', 'In JavaScript a Map keeps insertion order, so delete-then-set moves a key to the end; interviewers usually still want the linked list, which shows you understand why it is O(1).', 'The order() helper only feeds the drawing; the cache itself never walks the list.'],
    edge: ['Capacity 1.', 'put on an existing key updates the value and the recency.', 'get of a missing key: −1, and nothing changes.'],
    realWorld: ['Memcached and Redis eviction (Redis approximates LRU by sampling), CPU and browser caches, database buffer pools (often with LRU variants such as LRU-K or CLOCK).'],
    related: ['reverse-list', 'two-sum'],
  },
  {
    id: 'spiral-matrix',
    title: 'Spiral Matrix',
    section: S,
    group: MICROSOFT,
    difficulty: 'Medium',
    summary: 'Read a matrix in clockwise spiral order. Keep four boundaries and shrink them after each side; checking the boundaries before the last two sides handles single rows and columns.',
    statement: ['Given an m × n matrix, return its elements in spiral order: along the top row left to right, down the right column, along the bottom row right to left, up the left column, then the next ring inside.', REPORTED('Microsoft')],
    idea: ['Boundaries top, bottom, left, right.', 'Top row (left → right), then top++. Right column (top → bottom), then right−−.', 'If rows remain: bottom row (right → left), bottom−−. If columns remain: left column (bottom → top), left++. Repeat while top ≤ bottom and left ≤ right.'],
    params: ['matrix'],
    examples: [
      { args: [[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], out: [1, 2, 3, 6, 9, 8, 7, 4, 5] },
      { args: [[[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]], out: [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7] },
    ],
    approaches: [
      {
        name: 'Shrinking boundaries',
        idea: 'Walk one side, move that boundary inward.',
        time: 'O(m · n)',
        space: 'O(1) extra',
        src: `
function solve(matrix) {
  const out = [];
  const seen = [];
  let top = 0;
  let bottom = matrix.length - 1;
  let left = 0;
  let right = matrix[0].length - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) take(top, c);
    top++;
    for (let r = top; r <= bottom; r++) take(r, right);
    right--;
    if (top <= bottom) {
      for (let c = right; c >= left; c--) take(bottom, c);
      bottom--;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r--) take(r, left);
      left++;
    }
  }
  return out;

  function take(r, c) {
    out.push(matrix[r][c]);
    seen.push(r + ',' + c);
    t.c('cells');
    t.d('Take ' + matrix[r][c] + ' at (' + r + ', ' + c + ')', { top, bottom, left, right }, t.grid('matrix', matrix, { marks: t.m(t.ks(seen, 'visited'), { [r + ',' + c]: 'active' }) }), t.list('spiral', out));
  }
}`,
      },
    ],
    complexity: { best: 'O(m · n)', average: 'O(m · n)', worst: 'O(m · n)', space: 'O(1) extra' },
    maxInput: 12,
    source: lc('spiral-matrix', 'Spiral Matrix'),
    notes: ['The two if checks are the whole difficulty: without them a single remaining row or column is read twice.', 'The seen list exists only for the drawing.', 'Variants: Spiral Matrix II (fill 1..n² in spiral order), rotate an image 90° in place (layer by layer).'],
    edge: ['One row or one column.', 'Non-square matrix.'],
    realWorld: ['Index-walking over grids: image rotation and traversal, printing boards, tiling patterns.'],
    related: ['diagonal-difference', 'hourglass-sum'],
  },
  {
    id: 'reverse-words',
    title: 'Reverse Words in a String',
    section: S,
    group: MICROSOFT,
    difficulty: 'Medium',
    summary: 'Reverse the order of words, collapsing extra spaces. A manual scan from the end shows what split, filter and reverse do under the hood.',
    statement: ['Given a sentence that may have leading, trailing or repeated spaces, return the words in reverse order joined by single spaces.', REPORTED('Microsoft')],
    idea: ['Scan from the end. Skip spaces; when a word ends, find its start and append the word.', 'Built-ins in one line: s.trim().split(/\\s+/).reverse().join(" ").', 'In languages with mutable strings, the O(1)-extra-space answer is: reverse the whole string, then reverse each word.'],
    params: ['s'],
    examples: [
      { args: ['the sky is blue'], out: 'blue is sky the' },
      { args: ['  hello world  '], out: 'world hello' },
      { args: ['a good   example'], out: 'example good a' },
    ],
    approaches: [
      {
        name: 'Scan from the end',
        idea: 'Collect words right to left, skipping spaces.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(s) {
  const words = [];
  let i = s.length - 1;
  while (i >= 0) {
    while (i >= 0 && s[i] === ' ') i--;
    if (i < 0) break;
    const end = i;
    while (i >= 0 && s[i] !== ' ') i--;
    words.push(s.slice(i + 1, end + 1));
    t.c('steps', end - i);
    t.d('Found the word "' + words[words.length - 1] + '"', { i, end }, t.arr('s', s.split(''), { marks: t.r(i + 1, end, 'found'), ptr: { i } }), t.list('words, last first', words));
  }
  return words.join(' ');
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(n)' },
    source: lc('reverse-words-in-a-string', 'Reverse Words in a String'),
    notes: ['Interviewers often accept the one-liner, then ask for the manual version or the in-place reverse-twice version to see the reasoning.', 'Clarify what counts as a word separator (tabs? punctuation?).'],
    edge: ['Only spaces: empty string.', 'One word.', 'Multiple spaces between words.'],
    realWorld: ['Tokenizing text, reformatting names ("Last, First"), right-to-left text handling.'],
    related: ['reverse-string', 'valid-palindrome'],
  },
];
