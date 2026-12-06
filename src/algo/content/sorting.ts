import type { Item } from '../types';
import { equalCase, randomArr, randomCase, reversedCase, sortedCase } from './common';

const G = 'Sorting';
export const SORTING: Item[] = [
  {
    id: 'bubble-sort',
    title: 'Bubble sort',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Walk the array, swap neighbours that are out of order, repeat. The largest value "bubbles" to the end on each pass.',
    idea: [
      'Compare a[j] with a[j + 1] for every j and swap them when the left one is bigger.',
      'After pass i the largest i + 1 values sit at the end in their final places, so each pass can stop one cell earlier.',
      'If a whole pass makes no swap, the array is sorted and we stop early. That is what makes the best case O(n).',
    ],
    params: ['nums'],
    examples: [
      { args: [[5, 1, 4, 2, 8]], out: [1, 2, 4, 5, 8] },
      { args: [[3, 3, 1, 2]], out: [1, 2, 3, 3], explain: 'Equal values keep their order (bubble sort is stable).' },
    ],
    approaches: [
      {
        name: 'Bubble sort with early exit',
        idea: 'Swap adjacent pairs; stop when a pass makes no swap.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(nums) {
  const a = nums.slice();
  const n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let swapped = false;
    for (let j = 0; j < n - 1 - i; j++) {
      t.c('comparisons');
      t.s('Compare a[' + j + '] = ' + a[j] + ' with a[' + (j + 1) + '] = ' + a[j + 1], { i, j, swapped }, t.arr('a', a, { bars: true, marks: t.m(t.r(n - i, n - 1), { [j]: 'compare', [j + 1]: 'compare' }), ptr: { j } }));
      if (a[j] > a[j + 1]) {
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
        t.c('swaps');
        t.d('Out of order: swap them, the larger value moves right', { i, j }, t.arr('a', a, { bars: true, marks: t.m(t.r(n - i, n - 1), { [j]: 'swap', [j + 1]: 'swap' }), ptr: { j } }));
        swapped = true;
      }
    }
    t.s('Pass ' + (i + 1) + ' done: index ' + (n - 1 - i) + ' holds its final value' + (swapped ? '' : ', and nothing moved, so stop'), { i, swapped }, t.arr('a', a, { bars: true, marks: swapped ? t.r(n - 1 - i, n - 1) : t.r(0, n - 1) }));
    if (!swapped) break;
  }
  t.s('Sorted', null, t.arr('a', a, { bars: true, marks: t.r(0, n - 1) }));
  return a;
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)', space: 'O(1)', stable: true },
    cases: [
      sortedCase('Best: already sorted', 'One pass with no swap, then the early exit stops it: n − 1 comparisons.'),
      randomCase(),
      reversedCase('Worst: reversed', 'Every comparison swaps and every pass is needed: n(n − 1)/2 comparisons and swaps.'),
    ],
    gen: randomArr(),
    notes: [
      'Useful to explain sorting and stability; almost never the right choice in real code.',
      'Without the swapped flag the best case is also O(n²). Interviewers like asking what the flag buys you.',
      'Each swap fixes exactly one inversion (a pair out of order), so the number of swaps equals the number of inversions.',
    ],
    edge: ['Empty array or one item: nothing to do.', 'Equal values never swap, so their order is kept.'],
    realWorld: ['Teaching; tiny arrays on hardware with almost no code space.'],
    related: ['insertion-sort', 'selection-sort', 'merge-sort'],
  },
  {
    id: 'selection-sort',
    title: 'Selection sort',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Find the smallest value in the unsorted part and swap it to the front. Always n²/2 comparisons, but at most n − 1 swaps.',
    idea: [
      'Keep a sorted prefix a[0..i − 1].',
      'Scan the rest to find the index of the smallest value, then swap it into position i.',
      'The scan always covers the whole unsorted part, so the input order does not change the number of comparisons.',
    ],
    params: ['nums'],
    examples: [
      { args: [[64, 25, 12, 22, 11]], out: [11, 12, 22, 25, 64] },
      { args: [[2, 1]], out: [1, 2] },
    ],
    approaches: [
      {
        name: 'Selection sort',
        idea: 'Select the minimum of the unsorted part and swap it into place.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(nums) {
  const a = nums.slice();
  const n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let min = i;
    for (let j = i + 1; j < n; j++) {
      t.c('comparisons');
      t.s('Is a[' + j + '] = ' + a[j] + ' smaller than the smallest so far, ' + a[min] + '?', { i, j, min }, t.arr('a', a, { bars: true, marks: t.m(t.r(0, i - 1), { [min]: 'min', [j]: 'compare' }), ptr: { i, j } }));
      if (a[j] < a[min]) min = j;
    }
    t.s('Smallest of the unsorted part is ' + a[min] + ' at index ' + min, { i, min }, t.arr('a', a, { bars: true, marks: t.m(t.r(0, i - 1), { [min]: 'min' }), ptr: { i, min } }));
    if (min !== i) {
      [a[i], a[min]] = [a[min], a[i]];
      t.c('swaps');
      t.d('Swap it into index ' + i, { i, min }, t.arr('a', a, { bars: true, marks: t.m(t.r(0, i - 1), { [i]: 'swap', [min]: 'swap' }) }));
    }
  }
  t.s('Sorted', null, t.arr('a', a, { bars: true, marks: t.r(0, n - 1) }));
  return a;
}`,
      },
    ],
    complexity: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)', space: 'O(1)', stable: false },
    cases: [
      sortedCase('Best: already sorted', 'Still n(n − 1)/2 comparisons, but zero swaps.'),
      randomCase(),
      reversedCase('Worst: reversed', 'Same comparisons; about n/2 swaps.'),
    ],
    gen: randomArr(),
    notes: [
      'The growth table shows almost the same numbers for every case: the scan does not care about order. Only the swap count changes.',
      'Few writes make it a fit when writing is expensive (for example flash memory with limited write cycles).',
      'Not stable: the long-distance swap can jump an equal value over another, e.g. [2a, 2b, 1] becomes [1, 2b, 2a].',
    ],
    edge: ['Empty or one item.', 'All equal values: no swaps.'],
    realWorld: ['When writes cost far more than reads; teaching.'],
    related: ['bubble-sort', 'heap-sort'],
  },
  {
    id: 'insertion-sort',
    title: 'Insertion sort',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Take the next value and slide it left into the sorted part, like sorting playing cards in your hand. Fast on nearly sorted data.',
    idea: [
      'The left part a[0..i − 1] is always sorted.',
      'Take key = a[i]. Shift every bigger value in the sorted part one place right, then drop the key into the gap.',
      'On sorted input each key stops after one comparison: O(n). On reversed input each key travels all the way: O(n²).',
    ],
    params: ['nums'],
    examples: [
      { args: [[12, 11, 13, 5, 6]], out: [5, 6, 11, 12, 13] },
      { args: [[1, 2, 4, 3]], out: [1, 2, 3, 4], explain: 'Nearly sorted: only one shift.' },
    ],
    approaches: [
      {
        name: 'Insertion sort',
        idea: 'Insert each value into the sorted prefix by shifting bigger values right.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(nums) {
  const a = nums.slice();
  for (let i = 1; i < a.length; i++) {
    const key = a[i];
    let j = i - 1;
    t.s('Take key = ' + key + ' and insert it into the sorted part a[0..' + (i - 1) + ']', { i, key, j }, t.arr('a', a, { bars: true, marks: t.m(t.r(0, i - 1), { [i]: 'active' }), ptr: { i, j } }));
    while (j >= 0) {
      t.c('comparisons');
      t.s('Is a[' + j + '] = ' + a[j] + ' bigger than the key ' + key + '?', { i, key, j }, t.arr('a', a, { bars: true, marks: t.m(t.r(0, i), { [j]: 'compare' }), ptr: { j } }));
      if (a[j] <= key) break;
      a[j + 1] = a[j];
      t.c('shifts');
      t.d('Yes: shift ' + a[j] + ' one place right', { i, key, j }, t.arr('a', a, { bars: true, marks: t.m(t.r(0, i), { [j]: 'swap', [j + 1]: 'swap' }), ptr: { j } }));
      j--;
    }
    a[j + 1] = key;
    t.d('Drop the key ' + key + ' into index ' + (j + 1), { i, key, j }, t.arr('a', a, { bars: true, marks: t.m(t.r(0, i), { [j + 1]: 'found' }) }));
  }
  t.s('Sorted', null, t.arr('a', a, { bars: true, marks: t.r(0, a.length - 1) }));
  return a;
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)', space: 'O(1)', stable: true },
    cases: [
      sortedCase('Best: already sorted', 'Each key compares once with its left neighbour and stays: n − 1 comparisons.'),
      randomCase(),
      reversedCase('Worst: reversed', 'Each key shifts past every value before it: about n²/2 shifts.'),
    ],
    gen: randomArr(),
    notes: [
      'The work is n plus the number of inversions, so it is excellent for nearly sorted data.',
      'Real sort functions use it for small pieces: TimSort (Python, Java objects, V8) and introsort switch to insertion sort for runs of roughly 16 to 64 items.',
      'Online: it can sort data as it arrives, one value at a time.',
    ],
    edge: ['Empty or one item.', 'Already sorted: linear.', 'Equal values stop the scan (<=), which keeps it stable.'],
    realWorld: ['Small-run step inside TimSort and introsort.', 'Keeping a short list sorted as items arrive.'],
    related: ['bubble-sort', 'merge-sort'],
  },
  {
    id: 'merge-sort',
    title: 'Merge sort',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Split the array in half, sort each half, merge the two sorted halves. Always O(n log n), stable, needs O(n) extra memory.',
    idea: [
      'Divide: split [lo..hi] at mid until the pieces have one item (one item is sorted).',
      'Conquer: merge two sorted halves by repeatedly taking the smaller front value.',
      'There are log₂ n levels of splitting, and each level merges n values in total: n log n work whatever the input order.',
    ],
    params: ['nums'],
    examples: [
      { args: [[38, 27, 43, 3, 9, 82, 10]], out: [3, 9, 10, 27, 38, 43, 82] },
      { args: [[2, 1, 2, 1]], out: [1, 1, 2, 2] },
    ],
    approaches: [
      {
        name: 'Top-down merge sort',
        idea: 'Recursively sort both halves, then merge them.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(nums) {
  const a = nums.slice();
  sort(0, a.length - 1);
  t.s('Sorted', null, t.arr('a', a, { bars: true, marks: t.r(0, a.length - 1) }));
  return a;

  function sort(lo, hi) {
    if (lo >= hi) return;
    t.push('sort(' + lo + ', ' + hi + ')');
    const mid = Math.floor((lo + hi) / 2);
    t.d('Split [' + lo + '..' + hi + '] into [' + lo + '..' + mid + '] and [' + (mid + 1) + '..' + hi + ']', { lo, mid, hi }, t.arr('a', a, { bars: true, range: [lo, hi], marks: t.r(lo, mid, 'active') }));
    sort(lo, mid);
    sort(mid + 1, hi);
    merge(lo, mid, hi);
    t.d('Merged: [' + lo + '..' + hi + '] is sorted', { lo, hi }, t.arr('a', a, { bars: true, range: [lo, hi], marks: t.r(lo, hi, 'done') }));
    t.pop();
  }

  function merge(lo, mid, hi) {
    const left = a.slice(lo, mid + 1);
    const right = a.slice(mid + 1, hi + 1);
    let i = 0;
    let j = 0;
    let k = lo;
    while (i < left.length && j < right.length) {
      t.c('comparisons');
      t.s('Take the smaller of ' + left[i] + ' (left) and ' + right[j] + ' (right)', { lo, hi, i, j, k }, t.arr('a', a, { bars: true, range: [lo, hi], marks: t.r(lo, k - 1, 'done'), ptr: { k } }), t.list('left half', left, 'list', i), t.list('right half', right, 'list', j));
      if (left[i] <= right[j]) a[k++] = left[i++];
      else a[k++] = right[j++];
      t.c('writes');
    }
    while (i < left.length) {
      a[k++] = left[i++];
      t.c('writes');
    }
    while (j < right.length) {
      a[k++] = right[j++];
      t.c('writes');
    }
  }
}`,
      },
    ],
    complexity: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)', space: 'O(n)', stable: true },
    cases: [
      sortedCase('Best: already sorted', 'Each merge stops comparing as soon as the left half runs out: about half the comparisons.'),
      randomCase(),
      reversedCase('Reversed', 'Also n log n: merge sort does not care much about order.'),
    ],
    gen: randomArr(),
    notes: [
      'Guaranteed O(n log n) and stable, which is why it is the base of TimSort and of sorting objects in Java.',
      'The cost is O(n) extra memory for the halves. Quick sort sorts in place instead.',
      'It is the natural choice for linked lists (no random access needed) and for sorting data bigger than memory (external merge sort: sort chunks, then merge files).',
      'Counting inversions is a classic follow-up: count, during the merge, how many left values are bigger than the right value you take.',
    ],
    edge: ['Empty or one item.', '<= in the merge keeps equal values in order (stability).'],
    realWorld: ['TimSort (Python, Java, V8 Array.prototype.sort) merges sorted runs.', 'External sorting in databases (ORDER BY on data larger than memory).', 'Merging sorted SSTables in LSM-tree storage engines.'],
    related: ['quick-sort', 'insertion-sort', 'merge-intervals'],
  },
  {
    id: 'quick-sort',
    title: 'Quick sort',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Pick a pivot, move smaller values left and bigger right, then sort both sides. O(n log n) on average, O(n²) when the pivot is always the smallest or largest.',
    idea: [
      'Partition (Lomuto): take the last value as the pivot. Walk j from lo to hi − 1; when a[j] < pivot, swap it into the "smaller" zone a[lo..i − 1].',
      'Swap the pivot into index i. It is now in its final place: everything left is smaller, everything right is not.',
      'Recurse on both sides. Good pivots split in half (log n levels); a bad pivot peels off one value per level (n levels).',
    ],
    params: ['nums'],
    examples: [
      { args: [[10, 80, 30, 90, 40, 50, 70]], out: [10, 30, 40, 50, 70, 80, 90] },
      { args: [[3, 1, 2]], out: [1, 2, 3] },
    ],
    approaches: [
      {
        name: 'Quick sort (Lomuto, last pivot)',
        idea: 'Partition around the last value, recurse on both sides.',
        time: 'O(n log n) avg',
        space: 'O(log n) stack',
        src: `
function solve(nums) {
  const a = nums.slice();
  quick(0, a.length - 1);
  t.s('Sorted', null, t.arr('a', a, { bars: true, marks: t.r(0, a.length - 1) }));
  return a;

  function quick(lo, hi) {
    if (lo >= hi) return;
    t.push('quick(' + lo + ', ' + hi + ')');
    const p = partition(lo, hi);
    t.d('Pivot ' + a[p] + ' is in its final place at index ' + p + '; sort the two sides', { lo, hi, p }, t.arr('a', a, { bars: true, range: [lo, hi], marks: t.m(t.r(lo, p - 1, 'active'), { [p]: 'done' }) }));
    quick(lo, p - 1);
    quick(p + 1, hi);
    t.pop();
  }

  function partition(lo, hi) {
    const pivot = a[hi];
    let i = lo;
    for (let j = lo; j < hi; j++) {
      t.c('comparisons');
      t.s('Is ' + a[j] + ' smaller than the pivot ' + pivot + '?', { lo, hi, i, j, pivot }, t.arr('a', a, { bars: true, range: [lo, hi], marks: t.m(t.r(lo, i - 1, 'min'), { [hi]: 'pivot', [j]: 'compare' }), ptr: { i, j } }));
      if (a[j] < pivot) {
        [a[i], a[j]] = [a[j], a[i]];
        t.c('swaps');
        t.d('Yes: swap it into the smaller zone (index ' + i + ')', { i, j, pivot }, t.arr('a', a, { bars: true, range: [lo, hi], marks: t.m(t.r(lo, i, 'min'), { [hi]: 'pivot', [i]: 'swap', [j]: 'swap' }), ptr: { i, j } }));
        i++;
      }
    }
    [a[i], a[hi]] = [a[hi], a[i]];
    t.c('swaps');
    return i;
  }
}`,
      },
    ],
    complexity: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n²)', space: 'O(log n) avg, O(n) worst', stable: false },
    cases: [
      randomCase('Average: random order', 'Random pivots split roughly in half: about 1.39 n log₂ n comparisons.'),
      sortedCase('Worst: already sorted', 'The last value is always the largest, so each partition removes one value: n²/2 comparisons.'),
      equalCase('Worst: all values equal', 'With a strict < every value lands on one side: also n²/2. Three-way partitioning fixes this.'),
    ],
    gen: randomArr(),
    notes: [
      'Why use it when merge sort is always n log n? It sorts in place, its inner loop is tiny and cache friendly, so it is usually the fastest in practice.',
      'Fix the worst case with a random pivot or median-of-three, and with three-way partitioning for many duplicates.',
      'Introsort (C++ std::sort) runs quick sort but switches to heap sort if the recursion gets too deep, guaranteeing O(n log n).',
      'Quickselect uses the same partition but recurses into one side only: k-th smallest in O(n) on average.',
    ],
    edge: ['Sorted or reversed input with a fixed pivot: quadratic and deep recursion.', 'Many duplicates.', 'Not stable.'],
    realWorld: ['C++ std::sort (introsort), Go sort for primitives (pattern-defeating quicksort), Java Arrays.sort for primitives (dual-pivot quick sort).'],
    related: ['merge-sort', 'heap-sort', 'top-k-frequent'],
  },
  {
    id: 'heap-sort',
    title: 'Heap sort',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Build a max-heap in the array, then repeatedly swap the root (the maximum) to the end and repair the heap. O(n log n) always, in place.',
    idea: [
      'A max-heap is a complete binary tree stored in an array: children of i are 2i + 1 and 2i + 2, and every parent is ≥ its children.',
      'Build it bottom-up: sift down every parent from the last one to the root. This takes O(n).',
      'Swap a[0] (the max) with the last heap cell, shrink the heap by one, sift the new root down (O(log n)). Repeat n times.',
    ],
    params: ['nums'],
    examples: [
      { args: [[4, 10, 3, 5, 1]], out: [1, 3, 4, 5, 10] },
      { args: [[9, 7, 8, 2]], out: [2, 7, 8, 9] },
    ],
    approaches: [
      {
        name: 'Heap sort',
        idea: 'Heapify, then extract the max n times.',
        time: 'O(n log n)',
        space: 'O(1)',
        src: `
function solve(nums) {
  const a = nums.slice();
  const n = a.length;
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
    t.s('Build the heap: sift down parent index ' + i, { i }, t.heap('heap', a, n, { [i]: 'active' }), t.arr('a', a, { marks: { [i]: 'active' } }));
    sift(i, n);
  }
  t.s('Max-heap built: the largest value ' + a[0] + ' is at the root', null, t.heap('heap', a, n, { 0: 'pivot' }), t.arr('a', a, { marks: { 0: 'pivot' } }));
  for (let end = n - 1; end > 0; end--) {
    [a[0], a[end]] = [a[end], a[0]];
    t.c('swaps');
    t.d('Move the max ' + a[end] + ' to index ' + end + ' and shrink the heap', { end }, t.heap('heap', a, end, { 0: 'swap' }), t.arr('a', a, { marks: t.m(t.r(end, n - 1), { 0: 'swap' }) }));
    sift(0, end);
  }
  t.s('Sorted', null, t.arr('a', a, { bars: true, marks: t.r(0, n - 1) }));
  return a;

  function sift(i, size) {
    while (true) {
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      let big = i;
      if (l < size) {
        t.c('comparisons');
        if (a[l] > a[big]) big = l;
      }
      if (r < size) {
        t.c('comparisons');
        if (a[r] > a[big]) big = r;
      }
      if (big === i) return;
      [a[i], a[big]] = [a[big], a[i]];
      t.c('swaps');
      t.d('Child ' + a[i] + ' is bigger than its parent: swap and keep sifting down', { i, big, size }, t.heap('heap', a, size, { [i]: 'swap', [big]: 'swap' }), t.arr('a', a, { marks: t.m(t.r(size, a.length - 1), { [i]: 'swap', [big]: 'swap' }) }));
      i = big;
    }
  }
}`,
      },
    ],
    complexity: { best: 'O(n) (all equal)', average: 'O(n log n)', worst: 'O(n log n)', space: 'O(1)', stable: false },
    cases: [
      equalCase('Best: all values equal', 'Every sift stops at once: linear.'),
      randomCase(),
      sortedCase('Sorted ascending', 'Building the heap moves almost everything; still n log n.'),
    ],
    gen: randomArr(),
    notes: [
      'Guaranteed n log n with O(1) extra memory: the safety net inside introsort.',
      'Slower than quick sort in practice: it jumps around the array (poor cache use) and is not stable.',
      'Building a heap bottom-up is O(n), not O(n log n): most nodes are near the bottom and sift only a little.',
      'The same heap gives a priority queue: top-k, Dijkstra, scheduling, merging k sorted lists.',
    ],
    edge: ['Empty or one item.', 'Duplicates.'],
    realWorld: ['Fallback in introsort (C++ std::sort).', 'Priority queues: timers in event loops, job schedulers, top-k queries.'],
    related: ['quick-sort', 'top-k-frequent', 'dijkstra'],
  },
  {
    id: 'counting-sort',
    title: 'Counting sort',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Count how many times each value appears, then write the values out in order. O(n + k) where k is the value range: beats n log n when k is small.',
    idea: [
      'Works for small non-negative integers (or anything you can map to them).',
      'count[v] = how many times v appears. One pass over the input.',
      'Walk v from 0 to max and write v out count[v] times. No comparisons at all, so the n log n lower bound for comparison sorts does not apply.',
    ],
    params: ['nums'],
    examples: [
      { args: [[4, 2, 2, 8, 3, 3, 1]], out: [1, 2, 2, 3, 3, 4, 8] },
      { args: [[0, 5, 0, 1]], out: [0, 0, 1, 5] },
    ],
    approaches: [
      {
        name: 'Counting sort',
        idea: 'Count each value, then emit values in order.',
        time: 'O(n + k)',
        space: 'O(k)',
        src: `
function solve(nums) {
  const max = Math.max(0, ...nums);
  const count = new Array(max + 1).fill(0);
  for (const x of nums) {
    count[x]++;
    t.c('steps');
    t.d('Count ' + x + ': count[' + x + '] = ' + count[x], { x }, t.arr('nums', nums, { marks: {} }), t.arr('count (index = value)', count.slice(0, 60), { marks: { [x]: 'active' } }));
  }
  const out = [];
  for (let v = 0; v <= max; v++) {
    t.c('steps');
    for (let c = 0; c < count[v]; c++) {
      out.push(v);
    }
    t.d(count[v] ? 'Write ' + v + ' × ' + count[v] : 'No ' + v + 's', { v }, t.arr('count (index = value)', count.slice(0, 60), { marks: { [v]: count[v] ? 'found' : 'dim' } }), t.arr('out', out, { marks: {} }));
  }
  return out;
}`,
      },
    ],
    complexity: { best: 'O(n + k)', average: 'O(n + k)', worst: 'O(n + k)', space: 'O(n + k)', stable: true },
    cases: [
      { label: 'Small range (k = 10)', why: 'Values 0..9: the count array is tiny, work is about n.', make: (n, r) => [Array.from({ length: n }, () => Math.floor(r() * 10))] },
      { label: 'Range equal to n', why: 'Values 0..n: work about 2n.', make: (n, r) => [Array.from({ length: n }, () => Math.floor(r() * (n + 1)))] },
      { label: 'Large range (k = 20n)', why: 'Values up to 20n: the walk over empty counts dominates.', make: (n, r) => [Array.from({ length: n }, () => Math.floor(r() * 20 * n))] },
    ],
    gen: (n, r) => [Array.from({ length: n }, () => Math.floor(r() * 20))],
    notes: [
      'The k in O(n + k) matters: sorting 10 ages (k = 120) is great, sorting 10 phone numbers (k = 10¹⁰) is not.',
      'The stable version (prefix sums, then place from the right) is what radix sort uses for each digit.',
      'Comparison sorts cannot beat n log n; counting sort avoids comparisons, which is why it can.',
    ],
    edge: ['Negative values: shift by the minimum first.', 'Empty input.', 'Huge maximum value: memory blows up.'],
    realWorld: ['Sorting by small keys: ages, grades, HTTP status codes, byte values.', 'Histogram steps in image processing.'],
    related: ['radix-sort', 'top-k-frequent'],
  },
  {
    id: 'radix-sort',
    title: 'Radix sort',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Sort numbers digit by digit, from the last digit to the first, using a stable bucket pass for each digit. O(d · n) for d-digit numbers.',
    idea: [
      'Least significant digit first: put every number into bucket 0..9 by its ones digit, read the buckets back in order.',
      'Repeat for the tens digit, the hundreds digit, and so on. Each pass is stable, so the order from earlier digits is kept for ties.',
      'After the most significant digit the array is sorted. Work is n per digit.',
    ],
    params: ['nums'],
    examples: [
      { args: [[170, 45, 75, 90, 802, 24, 2, 66]], out: [2, 24, 45, 66, 75, 90, 170, 802] },
      { args: [[3, 1, 2]], out: [1, 2, 3] },
    ],
    approaches: [
      {
        name: 'LSD radix sort (base 10)',
        idea: 'Stable bucket pass for each digit, least significant first.',
        time: 'O(d · n)',
        space: 'O(n + 10)',
        src: `
function solve(nums) {
  let a = nums.slice();
  const max = Math.max(0, ...a);
  for (let exp = 1; Math.floor(max / exp) > 0; exp *= 10) {
    const buckets = Array.from({ length: 10 }, () => []);
    for (const x of a) {
      const d = Math.floor(x / exp) % 10;
      buckets[d].push(x);
      t.c('steps');
      t.d('Digit for place ' + exp + ' of ' + x + ' is ' + d + ': into bucket ' + d, { exp, x, d }, t.arr('a', a, { marks: { [a.indexOf(x)]: 'active' } }), t.grid('buckets', buckets, { rowLabels: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], marks: { [d + ',' + (buckets[d].length - 1)]: 'active' } }));
    }
    a = buckets.flat();
    t.d('Read the buckets 0 to 9 back in order: sorted by the last ' + String(exp).length + ' digit(s)', { exp }, t.arr('a', a, { marks: {} }));
  }
  t.s('Sorted', null, t.arr('a', a, { bars: true, marks: t.r(0, a.length - 1) }));
  return a;
}`,
      },
    ],
    complexity: { best: 'O(d · n)', average: 'O(d · n)', worst: 'O(d · n)', space: 'O(n + base)', stable: true },
    cases: [
      { label: '1-digit numbers', why: 'One pass: n steps.', make: (n, r) => [Array.from({ length: n }, () => Math.floor(r() * 10))] },
      { label: '3-digit numbers', why: 'Three passes: 3n steps.', make: (n, r) => [Array.from({ length: n }, () => 100 + Math.floor(r() * 900))] },
      { label: '6-digit numbers', why: 'Six passes: 6n steps.', make: (n, r) => [Array.from({ length: n }, () => 100000 + Math.floor(r() * 900000))] },
    ],
    gen: (n, r) => [Array.from({ length: n }, () => Math.floor(r() * 1000))],
    notes: [
      'Linear in n for a fixed number of digits; the constant is the digit count d. For 32-bit keys with base 256 it is 4 passes.',
      'Each pass must be stable, or the work of earlier digits is lost.',
      'Strings of equal length sort the same way, character by character from the right.',
    ],
    edge: ['Negative numbers need separate handling (sort by sign first).', 'All zeros: no digit pass at all.'],
    realWorld: ['Sorting integer keys on GPUs, suffix-array construction, sorting fixed-length IDs.'],
    related: ['counting-sort', 'merge-sort'],
  },
];
