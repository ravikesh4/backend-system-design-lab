import { randArray, randInt } from '../trace';
import type { Item } from '../types';
import { ascending, sortedDistinct } from './common';

const G = 'Searching';
export const SEARCHING: Item[] = [
  {
    id: 'linear-search',
    title: 'Linear search',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Check every value from left to right until you find the target. Works on any array, sorted or not.',
    idea: ['Look at nums[0], nums[1], … and stop at the first value equal to the target.', 'If the loop ends, the target is not there: return −1.', 'Best case: the target is first (1 check). Worst case: it is missing (n checks).'],
    params: ['nums', 'target'],
    examples: [
      { args: [[7, 3, 9, 4, 1], 9], out: 2 },
      { args: [[7, 3, 9, 4, 1], 5], out: -1 },
    ],
    approaches: [
      {
        name: 'Linear search',
        idea: 'Scan until found.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(nums, target) {
  for (let i = 0; i < nums.length; i++) {
    t.c('comparisons');
    t.s('Is nums[' + i + '] = ' + nums[i] + ' the target ' + target + '?', { i, target }, t.arr('nums', nums, { marks: t.m(t.r(0, i - 1, 'visited'), { [i]: 'compare' }), ptr: { i } }));
    if (nums[i] === target) {
      t.s('Found it at index ' + i, { i }, t.arr('nums', nums, { marks: t.m(t.r(0, i - 1, 'visited'), { [i]: 'found' }), ptr: { i } }));
      return i;
    }
  }
  t.s('Checked every value: ' + target + ' is not there', null, t.arr('nums', nums, { marks: t.r(0, nums.length - 1, 'visited') }));
  return -1;
}`,
      },
    ],
    complexity: { best: 'O(1)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    cases: [
      { label: 'Best: target is first', why: 'One comparison.', make: (n, r) => { const a = randArray(r, n); return [a, a[0]]; } },
      { label: 'Average: target in the middle', why: 'About n/2 comparisons.', make: (n) => { const a = ascending(n); return [a, a[Math.floor(n / 2)]]; } },
      { label: 'Worst: target missing', why: 'Every value is checked: n comparisons.', make: (n, r) => [randArray(r, n), 1000] },
    ],
    gen: (n, r) => { const a = randArray(r, n, 1, 20); return [a, randInt(r, 1, 20)]; },
    notes: ['The only option for unsorted data you search once. If you search many times, sort once (n log n) and binary search (log n), or build a hash set (O(1) per lookup).', 'Returning the first match matters when values repeat.'],
    edge: ['Empty array: −1.', 'Duplicates: the first index is returned.'],
    realWorld: ['Small arrays (a few dozen items are faster to scan than to hash).', 'Full table scans in databases when no index fits the query.'],
    related: ['binary-search', 'two-sum'],
  },
  {
    id: 'binary-search',
    title: 'Binary search',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'On a sorted array, look at the middle and throw away the half that cannot contain the target. log₂ n steps: 20 steps for a million values.',
    idea: [
      'Keep a window [lo, hi] that must contain the target if it is present.',
      'Check mid = ⌊(lo + hi) / 2⌋. If nums[mid] is smaller than the target, the target is right of mid: lo = mid + 1. If bigger: hi = mid − 1.',
      'Each step halves the window. When lo passes hi the window is empty and the target is missing.',
    ],
    params: ['nums', 'target'],
    examples: [
      { args: [[-1, 0, 3, 5, 9, 12], 9], out: 4 },
      { args: [[-1, 0, 3, 5, 9, 12], 2], out: -1 },
    ],
    approaches: [
      {
        name: 'Iterative binary search',
        idea: 'Halve the window until found or empty.',
        time: 'O(log n)',
        space: 'O(1)',
        src: `
function solve(nums, target) {
  let lo = 0;
  let hi = nums.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    t.c('comparisons');
    t.s('Look at the middle of [' + lo + '..' + hi + ']: nums[' + mid + '] = ' + nums[mid], { lo, mid, hi, target }, t.arr('nums', nums, { range: [lo, hi], marks: { [mid]: 'compare' }, ptr: { lo, mid, hi } }));
    if (nums[mid] === target) {
      t.s('Found ' + target + ' at index ' + mid, { mid }, t.arr('nums', nums, { range: [lo, hi], marks: { [mid]: 'found' }, ptr: { mid } }));
      return mid;
    }
    if (nums[mid] < target) lo = mid + 1;
    else hi = mid - 1;
    t.d(nums[mid] < target ? nums[mid] + ' < ' + target + ': the target can only be on the right' : nums[mid] + ' > ' + target + ': the target can only be on the left', { lo, hi }, t.arr('nums', nums, { range: [lo, hi], marks: {}, ptr: { lo, hi } }));
  }
  t.s('lo passed hi: the window is empty, ' + target + ' is not in the array', { lo, hi }, t.arr('nums', nums, { range: [lo, hi], marks: {} }));
  return -1;
}`,
      },
    ],
    complexity: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)', space: 'O(1)' },
    cases: [
      { label: 'Best: target in the middle', why: 'Found on the first look.', make: (n) => { const a = ascending(n); return [a, a[Math.floor((n - 1) / 2)]]; } },
      { label: 'Average: random target present', why: 'About log₂ n − 1 looks.', make: (n, r) => { const a = sortedDistinct(r, n); return [a, a[randInt(r, 0, n - 1)]]; } },
      { label: 'Worst: target missing', why: 'The window shrinks to empty: ⌊log₂ n⌋ + 1 looks.', make: (n) => [ascending(n), n + 1] },
    ],
    gen: (n, r) => { const a = sortedDistinct(r, n); return [a, r() < 0.5 ? a[randInt(r, 0, n - 1)] : 1000]; },
    notes: [
      'Doubling n adds one step. That is the whole point: the growth table barely moves.',
      'The pattern is wider than "find a value": binary search on the answer (smallest speed that finishes in time, smallest capacity that ships in D days) works whenever a yes/no test is monotonic.',
      'Off-by-one bugs are the classic mistake. Decide whether hi is inclusive (<= and mid − 1) or exclusive (< and mid) and stay consistent.',
      'In languages with fixed-size integers, lo + (hi − lo) / 2 avoids overflow.',
    ],
    edge: ['Empty array.', 'Target smaller than all or bigger than all.', 'Duplicates: this returns any match; use lower-bound search for the first one.'],
    realWorld: ['B-tree index pages in databases, git bisect, finding a version in a sorted changelog, std::lower_bound.'],
    related: ['search-rotated', 'find-peak-element', 'linear-search'],
  },
];
