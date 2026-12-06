import { randArray, randInt } from '../trace';
import type { Item } from '../types';
import { randWord, SORT_ALL, SORT_FLAT } from './common';

export const lc = (slug: string, name: string) => ({ name: `LeetCode: ${name}`, url: `https://leetcode.com/problems/${slug}/` });
const shuffle = <T,>(a: T[], r: () => number) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(r, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const distinct = (r: () => number, n: number, hi = 10 * n) => shuffle(Array.from({ length: hi }, (_, k) => k + 1), r).slice(0, n);
const S = 'leetcode' as const;

export const LEETCODE_A: Item[] = [
  {
    id: 'two-sum',
    title: 'Two Sum',
    section: S,
    group: 'Arrays and hashing',
    difficulty: 'Easy',
    summary: 'Find the two positions whose values add up to a target. Checking every pair is n²; remembering what you have seen in a hash map makes it one pass.',
    statement: ['Given an array of integers and a target, return the indexes of the two different elements that add up to the target. Exactly one such pair exists. Return the smaller index first.'],
    idea: ['Brute force: try every pair (i, j) with i < j.', 'Hash map: walk once. For nums[i], the partner it needs is target − nums[i]. If that value was seen earlier, you are done; otherwise remember nums[i] → i.', 'Each lookup is O(1) on average, so the whole thing is O(n) time and O(n) memory.'],
    params: ['nums', 'target'],
    examples: [
      { args: [[2, 7, 11, 15], 9], out: [0, 1] },
      { args: [[3, 2, 4], 6], out: [1, 2] },
      { args: [[3, 3], 6], out: [0, 1] },
    ],
    approaches: [
      {
        name: 'Brute force: every pair',
        idea: 'Two nested loops.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(nums, target) {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      t.c('checks');
      t.s('nums[' + i + '] + nums[' + j + '] = ' + (nums[i] + nums[j]) + (nums[i] + nums[j] === target ? ', the target' : ', not ' + target), { i, j, target }, t.arr('nums', nums, { marks: { [i]: 'active', [j]: nums[i] + nums[j] === target ? 'found' : 'compare' }, ptr: { i, j } }));
      if (nums[i] + nums[j] === target) return [i, j];
    }
  }
  return [];
}`,
      },
      {
        name: 'Hash map, one pass',
        idea: 'Look up the needed partner among values already seen.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    t.c('checks');
    t.s('nums[' + i + '] = ' + nums[i] + ' needs ' + need + (seen.has(need) ? ', seen at index ' + seen.get(need) : ', not seen yet: remember ' + nums[i] + ' → ' + i), { i, need }, t.arr('nums', nums, { marks: t.m(t.r(0, i - 1, 'visited'), { [i]: 'active' }, seen.has(need) ? { [seen.get(need)]: 'found' } : {}), ptr: { i } }), t.map('seen (value → index)', seen, need));
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}`,
      },
    ],
    gen: (n, r) => {
      const v = distinct(r, n);
      for (let tries = 0; tries < 30; tries++) {
        const target = v[n - 2] + v[n - 1];
        let pairs = 0;
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (v[i] + v[j] === target) pairs++;
        if (pairs === 1) return [v, target];
        shuffle(v, r);
      }
      return [v, v[n - 2] + v[n - 1]];
    },
    source: lc('two-sum', 'Two Sum'),
    notes: [
      'The random inputs put the answer at the last two positions, the worst case for the pair loop: n(n − 1)/2 checks against n for the map.',
      'Trade-off: the map spends O(n) memory to save time. If the array is sorted, two pointers from both ends need no memory (see Google’s example in the company section).',
      'Store the index after checking, so an element cannot pair with itself ([3, 3] with target 6 still works because the second 3 finds the first).',
    ],
    edge: ['Negative numbers and zero.', 'Duplicate values.', 'The pair uses the same value twice at different indexes.'],
    realWorld: ['"Find two transactions that sum to this amount" in reconciliation; the complement-lookup idea is the base of 3Sum, 4Sum and subarray-sum problems.'],
    related: ['three-sum', 'google-pair-sum', 'subarray-sum-k'],
  },
  {
    id: 'contains-duplicate',
    title: 'Contains Duplicate',
    section: S,
    group: 'Arrays and hashing',
    difficulty: 'Easy',
    summary: 'Does any value appear twice? Compare all pairs, sort and look at neighbours, or keep a set of values seen so far.',
    statement: ['Given an integer array, return true if some value appears at least twice, and false if every value is distinct.'],
    idea: ['All pairs: O(n²).', 'Set: walk once; if the value is already in the set, there is a duplicate. O(n) time, O(n) memory.', 'Sorting first (O(n log n), O(1) extra) puts duplicates next to each other, a good middle ground when memory is tight.'],
    params: ['nums'],
    examples: [
      { args: [[1, 2, 3, 1]], out: true },
      { args: [[1, 2, 3, 4]], out: false },
    ],
    approaches: [
      {
        name: 'Compare all pairs',
        idea: 'Two nested loops.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(nums) {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      t.c('checks');
      t.s('Is nums[' + i + '] = nums[' + j + ']?', { i, j }, t.arr('nums', nums, { marks: { [i]: 'active', [j]: nums[i] === nums[j] ? 'found' : 'compare' }, ptr: { i, j } }));
      if (nums[i] === nums[j]) return true;
    }
  }
  return false;
}`,
      },
      {
        name: 'Hash set',
        idea: 'Remember every value; a repeat means true.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(nums) {
  const seen = new Set();
  for (let i = 0; i < nums.length; i++) {
    t.c('checks');
    t.s(seen.has(nums[i]) ? nums[i] + ' is already in the set: duplicate' : 'Add ' + nums[i] + ' to the set', { i }, t.arr('nums', nums, { marks: { [i]: seen.has(nums[i]) ? 'found' : 'active' }, ptr: { i } }), t.map('seen', seen, nums[i]));
    if (seen.has(nums[i])) return true;
    seen.add(nums[i]);
  }
  return false;
}`,
      },
    ],
    gen: (n, r) => [distinct(r, n)],
    source: lc('contains-duplicate', 'Contains Duplicate'),
    notes: ['The random inputs have no duplicate (the worst case for both): n²/2 checks against n.', 'In one line: new Set(nums).size !== nums.length.'],
    edge: ['Empty array: false.', 'The duplicate is the last element.'],
    realWorld: ['De-duplicating events or IDs in a stream; at scale a Bloom filter answers "seen before?" in tiny memory with rare false positives.'],
    related: ['two-sum', 'valid-anagram'],
  },
  {
    id: 'group-anagrams',
    title: 'Group Anagrams',
    section: S,
    group: 'Arrays and hashing',
    difficulty: 'Medium',
    summary: 'Group words that are rearrangements of each other. Comparing every pair is slow; giving each word a key (its sorted letters) groups them in one pass with a hash map.',
    statement: ['Given a list of words, group together the words that are anagrams of each other (same letters, same counts). Return the groups in any order.'],
    idea: ['Pairwise: for each ungrouped word, check every later word with an anagram test. O(n² · k).', 'Key: anagrams have the same sorted letters ("eat", "tea", "ate" → "aet"). Map key → list of words. O(n · k log k) for n words of length k.', 'A letter-count key ("1#0#0#…") avoids the sort: O(n · k).'],
    params: ['words'],
    examples: [
      { args: [['eat', 'tea', 'tan', 'ate', 'nat', 'bat']], out: [['bat'], ['nat', 'tan'], ['ate', 'eat', 'tea']] },
      { args: [['a']], out: [['a']] },
    ],
    approaches: [
      {
        name: 'Compare every pair',
        idea: 'Start a group, pull in every later anagram.',
        time: 'O(n² · k)',
        space: 'O(n)',
        src: `
function solve(words) {
  const used = new Array(words.length).fill(false);
  const groups = [];
  for (let i = 0; i < words.length; i++) {
    if (used[i]) continue;
    const group = [words[i]];
    used[i] = true;
    for (let j = i + 1; j < words.length; j++) {
      t.c('checks', words[i].length);
      if (!used[j] && same(words[i], words[j])) {
        group.push(words[j]);
        used[j] = true;
      }
    }
    groups.push(group);
    t.d('Group started by "' + words[i] + '": ' + JSON.stringify(group), { i }, t.arr('words', words, { marks: t.m(t.ks(used.map((u, k) => (u ? k : -1)).filter((k) => k >= 0), 'visited'), { [i]: 'active' }) }), t.list('groups', groups));
  }
  return groups;

  function same(a, b) {
    if (a.length !== b.length) return false;
    const c = {};
    for (const ch of a) c[ch] = (c[ch] ?? 0) + 1;
    for (const ch of b) c[ch] = (c[ch] ?? 0) - 1;
    return Object.values(c).every((v) => v === 0);
  }
}`,
      },
      {
        name: 'Hash map by sorted key',
        idea: 'Anagrams share the same sorted letters.',
        time: 'O(n · k log k)',
        space: 'O(n · k)',
        src: `
function solve(words) {
  const groups = new Map();
  for (const w of words) {
    const key = w.split('').sort().join('');
    t.c('checks', w.length);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
    t.d('"' + w + '" has key "' + key + '"', { w, key }, t.map('groups (key → words)', groups, key));
  }
  return [...groups.values()];
}`,
      },
    ],
    gen: (n, r) => {
      const bases = Array.from({ length: Math.max(1, Math.floor(n / 3)) }, () => randWord(r, 4, 6));
      return [Array.from({ length: n }, () => shuffle(bases[randInt(r, 0, bases.length - 1)].split(''), r).join(''))];
    },
    norm: SORT_ALL,
    source: lc('group-anagrams', 'Group Anagrams'),
    notes: ['The growth table counts characters touched; the pairwise version grows with n², the key version with n.', 'The key is the trick: any value that is equal exactly for equivalent items lets a hash map do the grouping.'],
    edge: ['Empty strings group together.', 'One word.'],
    realWorld: ['Grouping by a canonical key is how de-duplication works: normalized addresses, sorted ingredient lists, content hashes of files.'],
    related: ['valid-anagram', 'sherlock-and-anagrams', 'top-k-frequent'],
  },
  {
    id: 'top-k-frequent',
    title: 'Top K Frequent Elements',
    section: S,
    group: 'Arrays and hashing',
    difficulty: 'Medium',
    summary: 'Return the k most common values. Count with a hash map, then either sort the distinct values by count or drop them into buckets indexed by count.',
    statement: ['Given an integer array and k, return the k values that appear most often. The answer can be in any order (here: by count, then by value).'],
    idea: ['Count each value: O(n).', 'Sort the distinct values by count: O(u log u) for u distinct values.', 'Bucket sort: a value’s count is between 1 and n, so put values in bucket[count] and read the buckets from n down until you have k. O(n) total.', 'A min-heap of size k is the other common answer: O(n log k), and it works on a stream.'],
    params: ['nums', 'k'],
    examples: [
      { args: [[1, 1, 1, 2, 2, 3], 2], out: [1, 2] },
      { args: [[4, 4, 5, 5, 5, 6, 7, 7, 7, 7], 2], out: [7, 5] },
    ],
    approaches: [
      {
        name: 'Count, then sort',
        idea: 'Sort distinct values by count.',
        time: 'O(n + u log u)',
        space: 'O(u)',
        src: `
function solve(nums, k) {
  const count = new Map();
  for (const x of nums) {
    count.set(x, (count.get(x) ?? 0) + 1);
    t.c('steps');
  }
  t.s('Counted every value', null, t.map('count', count));
  const keys = [...count.keys()].sort((a, b) => {
    t.c('steps');
    return count.get(b) - count.get(a) || a - b;
  });
  t.s('Sorted by count: take the first ' + k, { keys }, t.arr('values by count', keys, { marks: t.r(0, k - 1, 'found') }));
  return keys.slice(0, k);
}`,
      },
      {
        name: 'Count, then bucket by count',
        idea: 'bucket[c] holds the values seen c times.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(nums, k) {
  const count = new Map();
  for (const x of nums) {
    count.set(x, (count.get(x) ?? 0) + 1);
    t.c('steps');
  }
  const buckets = Array.from({ length: nums.length + 1 }, () => []);
  for (const [x, c] of count) buckets[c].push(x);
  t.s('Put each value in the bucket for its count', null, t.map('count', count), t.grid('buckets (row = count)', buckets.map((b) => (b.length ? b : ['·'])), { rowLabels: buckets.map((_, c) => String(c)) }));
  const out = [];
  for (let c = nums.length; c > 0 && out.length < k; c--) {
    t.c('steps');
    buckets[c].sort((a, b) => a - b);
    for (const x of buckets[c]) {
      if (out.length < k) out.push(x);
    }
    t.d(buckets[c].length ? 'Bucket ' + c + ' has ' + JSON.stringify(buckets[c]) : 'Bucket ' + c + ' is empty', { c, out }, t.list('answer', out));
  }
  return out;
}`,
      },
    ],
    gen: (n, r) => [Array.from({ length: n }, () => randInt(r, 1, Math.max(2, n))), 3],
    norm: SORT_FLAT,
    source: lc('top-k-frequent-elements', 'Top K Frequent Elements'),
    notes: ['Bucket sort works because counts are bounded by n, a small integer range (the counting-sort idea).', 'For a stream or when n is huge and k small, a size-k min-heap is the practical answer; for approximate top-k over massive streams, Count-Min Sketch plus a heap.'],
    edge: ['k equal to the number of distinct values.', 'Ties in count (LeetCode promises a unique answer; here ties go to the smaller value).'],
    realWorld: ['Trending hashtags, most-viewed products, the "top talkers" in network monitoring, hot keys in a cache.'],
    related: ['counting-sort', 'heap-sort', 'group-anagrams'],
  },
  {
    id: 'product-except-self',
    title: 'Product of Array Except Self',
    section: S,
    group: 'Arrays and hashing',
    difficulty: 'Medium',
    summary: 'For each position, the product of every other number, without division. Multiplying everything for every i is n²; a prefix pass and a suffix pass make it 2n.',
    statement: ['Given an integer array, return an array where position i holds the product of all elements except the one at i. Do not use division.'],
    idea: ['answer[i] = (product of everything left of i) × (product of everything right of i).', 'First pass left to right: answer[i] = running product of nums[0..i − 1].', 'Second pass right to left: multiply answer[i] by the running product of nums[i + 1..]. Two passes, O(1) extra memory besides the answer.'],
    params: ['nums'],
    examples: [
      { args: [[1, 2, 3, 4]], out: [24, 12, 8, 6] },
      { args: [[-1, 1, 0, -3, 3]], out: [0, 0, 9, 0, 0] },
    ],
    approaches: [
      {
        name: 'Brute force',
        idea: 'For each i, multiply all the others.',
        time: 'O(n²)',
        space: 'O(1) extra',
        src: `
function solve(nums) {
  const out = [];
  for (let i = 0; i < nums.length; i++) {
    let p = 1;
    for (let j = 0; j < nums.length; j++) {
      t.c('multiplications');
      if (j !== i) p *= nums[j];
    }
    out.push(p + 0);
    t.d('Product of everything except nums[' + i + '] = ' + p, { i, p }, t.arr('nums', nums, { marks: t.m(t.r(0, nums.length - 1, 'compare'), { [i]: 'dim' }) }), t.arr('answer', out, { marks: { [i]: 'found' } }));
  }
  return out;
}`,
      },
      {
        name: 'Prefix and suffix products',
        idea: 'Left products, then multiply in right products.',
        time: 'O(n)',
        space: 'O(1) extra',
        src: `
function solve(nums) {
  const n = nums.length;
  const out = new Array(n).fill(1);
  let left = 1;
  for (let i = 0; i < n; i++) {
    out[i] = left;
    left *= nums[i];
    t.c('multiplications');
    t.d('Left pass: answer[' + i + '] = product of everything left of it', { i, left }, t.arr('nums', nums, { marks: t.r(0, i - 1, 'compare') }), t.arr('answer', out, { marks: { [i]: 'active' } }));
  }
  let right = 1;
  for (let i = n - 1; i >= 0; i--) {
    out[i] = out[i] * right + 0;
    right *= nums[i];
    t.c('multiplications');
    t.d('Right pass: multiply answer[' + i + '] by the product of everything right of it', { i, right }, t.arr('nums', nums, { marks: t.r(i + 1, n - 1, 'compare') }), t.arr('answer', out, { marks: { [i]: 'found' } }));
  }
  return out;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, -3, 3)],
    source: lc('product-of-array-except-self', 'Product of Array Except Self'),
    notes: ['Why no division? Zeros break it (one zero makes every other answer 0, two zeros make all 0), and the interviewer wants the prefix/suffix idea.', 'Prefix and suffix arrays are a pattern on their own: range sums, "left max / right max" in Trapping Rain Water.', 'The + 0 in the code turns −0 into 0 for clean output.'],
    edge: ['One zero, two zeros.', 'Negative numbers.', 'Two elements.'],
    realWorld: ['Prefix products and sums let systems answer range queries in O(1) after one pass (cumulative metrics, running totals).'],
    related: ['trapping-rain-water', 'max-subarray'],
  },
  {
    id: 'container-water',
    title: 'Container With Most Water',
    section: S,
    group: 'Two pointers',
    difficulty: 'Medium',
    summary: 'Pick two lines that hold the most water between them. Every pair is n²; starting at both ends and moving the shorter line inward is n.',
    statement: ['Given heights of vertical lines at positions 0..n − 1, choose two lines that, with the x-axis, form a container holding the most water. Return that amount: the distance between them times the shorter height.'],
    idea: ['Area of (i, j) = (j − i) × min(h[i], h[j]).', 'Start with the widest pair (0, n − 1). Moving the taller line inward can never help: the width shrinks and the height is still capped by the shorter line.', 'So always move the shorter line. Each step drops one line for good: O(n).'],
    params: ['height'],
    examples: [
      { args: [[1, 8, 6, 2, 5, 4, 8, 3, 7]], out: 49, explain: 'Lines at 1 and 8: width 7, height 7.' },
      { args: [[1, 1]], out: 1 },
    ],
    approaches: [
      {
        name: 'Every pair',
        idea: 'Compute the area of all pairs.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(height) {
  let best = 0;
  for (let i = 0; i < height.length; i++) {
    for (let j = i + 1; j < height.length; j++) {
      t.c('areas');
      best = Math.max(best, (j - i) * Math.min(height[i], height[j]));
      t.d('Lines ' + i + ' and ' + j + ': area ' + (j - i) * Math.min(height[i], height[j]) + ', best ' + best, { i, j, best }, t.arr('height', height, { bars: true, marks: { [i]: 'active', [j]: 'compare' }, ptr: { i, j } }));
    }
  }
  return best;
}`,
      },
      {
        name: 'Two pointers',
        idea: 'Start wide; move the shorter line inward.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(height) {
  let i = 0;
  let j = height.length - 1;
  let best = 0;
  while (i < j) {
    t.c('areas');
    const area = (j - i) * Math.min(height[i], height[j]);
    best = Math.max(best, area);
    t.d('Lines ' + i + ' and ' + j + ': area ' + area + ', best ' + best + '. Move the shorter one (' + (height[i] < height[j] ? 'left' : 'right') + ')', { i, j, area, best }, t.arr('height', height, { bars: true, marks: t.m(t.r(0, i - 1, 'dim'), t.r(j + 1, height.length - 1, 'dim'), { [i]: 'active', [j]: 'active' }), ptr: { i, j } }));
    if (height[i] < height[j]) i++;
    else j--;
  }
  return best;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, 1, 30)],
    source: lc('container-with-most-water', 'Container With Most Water'),
    notes: ['The proof is the interview: when h[i] < h[j], every pair (i, k) with k < j is narrower and no taller than (i, j), so i can be discarded.', 'Do not confuse it with Trapping Rain Water, which sums water over every position.'],
    edge: ['Two lines.', 'Equal heights: moving either is fine.'],
    realWorld: ['The "discard one end" argument is the core of many two-pointer optimizations, including Google’s sorted pair-sum example.'],
    related: ['trapping-rain-water', 'google-pair-sum', 'three-sum'],
  },
  {
    id: 'three-sum',
    title: '3Sum',
    section: S,
    group: 'Two pointers',
    difficulty: 'Medium',
    summary: 'All unique triplets that add up to zero. Three nested loops are n³; sorting and then running two pointers for each first value is n².',
    statement: ['Given an integer array, return every distinct triplet [a, b, c] of values at different positions with a + b + c = 0. The answer must not contain the same triplet twice.'],
    idea: ['Sort the array.', 'Fix the first value nums[i] (skip it if equal to the previous one). Look for two values after it summing to −nums[i] with two pointers lo and hi.', 'Sum too small: lo++. Too big: hi−−. Equal: record it, then move both past duplicates.'],
    params: ['nums'],
    examples: [
      { args: [[-1, 0, 1, 2, -1, -4]], out: [[-1, -1, 2], [-1, 0, 1]] },
      { args: [[0, 0, 0, 0]], out: [[0, 0, 0]] },
      { args: [[0, 1, 1]], out: [] },
    ],
    approaches: [
      {
        name: 'Three loops',
        idea: 'Try every triplet; de-duplicate with a set.',
        time: 'O(n³)',
        space: 'O(answer)',
        src: `
function solve(nums) {
  const seen = new Set();
  const out = [];
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      for (let k = j + 1; k < nums.length; k++) {
        t.c('checks');
        if (nums[i] + nums[j] + nums[k] !== 0) continue;
        const tri = [nums[i], nums[j], nums[k]].sort((a, b) => a - b);
        if (!seen.has(tri.join(','))) {
          seen.add(tri.join(','));
          out.push(tri);
          t.d('nums[' + i + '] + nums[' + j + '] + nums[' + k + '] = 0: new triplet ' + JSON.stringify(tri), { i, j, k }, t.arr('nums', nums, { marks: { [i]: 'found', [j]: 'found', [k]: 'found' } }), t.list('triplets', out));
        }
      }
    }
  }
  t.s('Checked every triplet: ' + out.length + ' found', null, t.list('triplets', out));
  return out;
}`,
      },
      {
        name: 'Sort + two pointers',
        idea: 'Fix one value, find the other two from both ends.',
        time: 'O(n²)',
        space: 'O(1) extra',
        src: `
function solve(nums) {
  const a = nums.slice().sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < a.length - 2; i++) {
    if (i > 0 && a[i] === a[i - 1]) continue;
    let lo = i + 1;
    let hi = a.length - 1;
    while (lo < hi) {
      t.c('checks');
      const sum = a[i] + a[lo] + a[hi];
      t.s(a[i] + ' + ' + a[lo] + ' + ' + a[hi] + ' = ' + sum + (sum < 0 ? ': too small, move lo right' : sum > 0 ? ': too big, move hi left' : ': zero, record it'), { i, lo, hi, sum }, t.arr('sorted', a, { marks: { [i]: 'pivot', [lo]: sum === 0 ? 'found' : 'compare', [hi]: sum === 0 ? 'found' : 'compare' }, ptr: { i, lo, hi } }), t.list('triplets', out));
      if (sum < 0) lo++;
      else if (sum > 0) hi--;
      else {
        out.push([a[i], a[lo], a[hi]]);
        while (lo < hi && a[lo] === a[lo + 1]) lo++;
        while (lo < hi && a[hi] === a[hi - 1]) hi--;
        lo++;
        hi--;
      }
    }
  }
  return out;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, -8, 8)],
    sizes: [8, 16, 32, 64],
    norm: SORT_ALL,
    source: lc('3sum', '3Sum'),
    notes: ['Sorting costs n log n, which is dwarfed by the n² pointer phase.', 'Skipping equal neighbours (for i, lo and hi) is what removes duplicate triplets without a set.', 'kSum generalizes: fix values recursively until two remain, then two pointers: O(n^(k − 1)).'],
    edge: ['All zeros.', 'Fewer than three elements.', 'Many duplicates.'],
    realWorld: ['Finding combinations that balance to zero (debits and credits), the same sort-then-sweep idea in geometry problems.'],
    related: ['two-sum', 'container-water'],
  },
  {
    id: 'trapping-rain-water',
    title: 'Trapping Rain Water',
    section: S,
    group: 'Two pointers',
    difficulty: 'Hard',
    summary: 'How much rain collects between bars? Water above each bar is min(tallest on the left, tallest on the right) − its height. Scanning both sides for every bar is n²; two pointers do it in one pass.',
    statement: ['Given bar heights (each bar has width 1), compute how many units of water are trapped between them after rain.'],
    idea: ['water[i] = min(maxLeft(i), maxRight(i)) − h[i], never negative.', 'Brute force: for each i, scan left and right for the maxima: O(n²).', 'Two pointers: keep leftMax and rightMax. If leftMax < rightMax, the left side decides the water at lo (the right side is at least as tall), so add leftMax − h[lo] and move lo. Otherwise do the same on the right.'],
    params: ['height'],
    examples: [
      { args: [[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]], out: 6 },
      { args: [[4, 2, 0, 3, 2, 5]], out: 9 },
    ],
    approaches: [
      {
        name: 'For each bar, scan both sides',
        idea: 'Find the tallest bar on each side of every bar.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(height) {
  let total = 0;
  const water = new Array(height.length).fill(0);
  for (let i = 0; i < height.length; i++) {
    let leftMax = 0;
    let rightMax = 0;
    for (let k = 0; k <= i; k++) {
      leftMax = Math.max(leftMax, height[k]);
      t.c('steps');
    }
    for (let k = i; k < height.length; k++) {
      rightMax = Math.max(rightMax, height[k]);
      t.c('steps');
    }
    water[i] = Math.min(leftMax, rightMax) - height[i];
    total += water[i];
    t.d('Bar ' + i + ': min(' + leftMax + ', ' + rightMax + ') − ' + height[i] + ' = ' + water[i], { i, leftMax, rightMax, total }, t.arr('height', height, { bars: true, marks: { [i]: 'active' } }), t.arr('water', water, { marks: { [i]: 'frontier' } }));
  }
  return total;
}`,
      },
      {
        name: 'Two pointers',
        idea: 'The lower side’s maximum decides the water there.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(height) {
  let lo = 0;
  let hi = height.length - 1;
  let leftMax = 0;
  let rightMax = 0;
  let total = 0;
  const water = new Array(height.length).fill(0);
  while (lo < hi) {
    t.c('steps');
    if (height[lo] < height[hi]) {
      leftMax = Math.max(leftMax, height[lo]);
      water[lo] = leftMax - height[lo];
      total += water[lo];
      t.d('Left side is lower: water at ' + lo + ' = ' + leftMax + ' − ' + height[lo] + ' = ' + water[lo], { lo, hi, leftMax, rightMax, total }, t.arr('height', height, { bars: true, marks: { [lo]: 'active', [hi]: 'compare' }, ptr: { lo, hi } }), t.arr('water', water, { marks: { [lo]: 'frontier' } }));
      lo++;
    } else {
      rightMax = Math.max(rightMax, height[hi]);
      water[hi] = rightMax - height[hi];
      total += water[hi];
      t.d('Right side is lower: water at ' + hi + ' = ' + rightMax + ' − ' + height[hi] + ' = ' + water[hi], { lo, hi, leftMax, rightMax, total }, t.arr('height', height, { bars: true, marks: { [hi]: 'active', [lo]: 'compare' }, ptr: { lo, hi } }), t.arr('water', water, { marks: { [hi]: 'frontier' } }));
      hi--;
    }
  }
  return total;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, 0, 9)],
    source: lc('trapping-rain-water', 'Trapping Rain Water'),
    notes: ['A middle step many people give first: precompute leftMax[] and rightMax[] arrays (O(n) time, O(n) memory). Two pointers remove the arrays.', 'A monotonic stack solution computes the water layer by layer and is another valid O(n) answer.'],
    edge: ['Fewer than 3 bars: 0.', 'Strictly increasing or decreasing: 0.', 'Flat plateaus.'],
    realWorld: ['Terrain and flood modelling (the 2-D version uses a priority queue from the border inward).'],
    related: ['container-water', 'product-except-self', 'daily-temperatures'],
  },
  {
    id: 'best-time-stock',
    title: 'Best Time to Buy and Sell Stock',
    section: S,
    group: 'Sliding window',
    difficulty: 'Easy',
    summary: 'One buy, one later sell: what is the biggest profit? Trying every pair is n²; tracking the cheapest price so far makes it one pass.',
    statement: ['Given daily prices, choose one day to buy and a later day to sell. Return the largest possible profit, or 0 if no profit is possible.'],
    idea: ['For each sell day, the best buy day is the cheapest day before it.', 'Walk once, keeping minPrice so far and best = max(best, price − minPrice).'],
    params: ['prices'],
    examples: [
      { args: [[7, 1, 5, 3, 6, 4]], out: 5, explain: 'Buy at 1, sell at 6.' },
      { args: [[7, 6, 4, 3, 1]], out: 0 },
    ],
    approaches: [
      {
        name: 'Every pair',
        idea: 'Try every buy day with every later sell day.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(prices) {
  let best = 0;
  for (let i = 0; i < prices.length; i++) {
    for (let j = i + 1; j < prices.length; j++) {
      t.c('checks');
      best = Math.max(best, prices[j] - prices[i]);
      t.d('Buy day ' + i + ' (' + prices[i] + '), sell day ' + j + ' (' + prices[j] + '): ' + (prices[j] - prices[i]) + ', best ' + best, { i, j, best }, t.arr('prices', prices, { bars: true, marks: { [i]: 'active', [j]: 'compare' } }));
    }
  }
  return best;
}`,
      },
      {
        name: 'One pass, cheapest so far',
        idea: 'Sell today against the lowest earlier price.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(prices) {
  let minPrice = Infinity;
  let best = 0;
  for (let i = 0; i < prices.length; i++) {
    t.c('checks');
    minPrice = Math.min(minPrice, prices[i]);
    best = Math.max(best, prices[i] - minPrice);
    t.d('Day ' + i + ': cheapest so far ' + minPrice + ', selling today makes ' + (prices[i] - minPrice) + ', best ' + best, { i, minPrice, best }, t.arr('prices', prices, { bars: true, marks: t.m({ [prices.indexOf(minPrice)]: 'min' }, { [i]: 'active' }) }));
  }
  return best;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, 1, 50)],
    source: lc('best-time-to-buy-and-sell-stock', 'Best Time to Buy and Sell Stock'),
    notes: ['This is Kadane’s maximum subarray in disguise: the profit is the best sum of consecutive daily changes.', 'Variants: unlimited trades (add every positive day-to-day change), at most k trades or a cooldown (dynamic programming).'],
    edge: ['Falling prices: 0.', 'One day: 0.'],
    realWorld: ['Running minimum and maximum is how monitoring computes "drop from the peak" (drawdown) and best-window metrics in one pass.'],
    related: ['max-subarray', 'longest-substring'],
  },
  {
    id: 'longest-substring',
    title: 'Longest Substring Without Repeating Characters',
    section: S,
    group: 'Sliding window',
    difficulty: 'Medium',
    summary: 'The longest stretch of a string with no repeated character. Restarting from every position is n²; a sliding window that jumps its left edge past the last repeat is n.',
    statement: ['Given a string, return the length of the longest substring (contiguous) in which no character appears twice.'],
    idea: ['Window [left, right] always has distinct characters.', 'Move right one step at a time. If s[right] was last seen at or after left, jump left to just past that position.', 'last.get(ch) remembers where each character was last seen. Each index enters and leaves the window once: O(n).'],
    params: ['s'],
    examples: [
      { args: ['abcabcbb'], out: 3, explain: '"abc".' },
      { args: ['bbbbb'], out: 1 },
      { args: ['pwwkew'], out: 3, explain: '"wke".' },
    ],
    approaches: [
      {
        name: 'Restart from every position',
        idea: 'From each start, extend until a repeat.',
        time: 'O(n · k)',
        space: 'O(k)',
        src: `
function solve(s) {
  let best = 0;
  for (let i = 0; i < s.length; i++) {
    const seen = new Set();
    let j = i;
    while (j < s.length && !seen.has(s[j])) {
      seen.add(s[j]);
      j++;
      t.c('steps');
    }
    best = Math.max(best, j - i);
    t.d('From ' + i + ' the longest run without a repeat is "' + s.slice(i, j) + '" (' + (j - i) + ')', { i, j, best }, t.arr('s', s.split(''), { marks: t.r(i, j - 1, 'found'), ptr: { i, j } }));
  }
  return best;
}`,
      },
      {
        name: 'Sliding window with last-seen map',
        idea: 'Jump the left edge past the previous copy.',
        time: 'O(n)',
        space: 'O(k)',
        src: `
function solve(s) {
  const last = new Map();
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    t.c('steps');
    if (last.has(s[right]) && last.get(s[right]) >= left) {
      left = last.get(s[right]) + 1;
    }
    last.set(s[right], right);
    best = Math.max(best, right - left + 1);
    t.d('Window "' + s.slice(left, right + 1) + '" (' + (right - left + 1) + '), best ' + best, { left, right, best }, t.arr('s', s.split(''), { marks: t.m(t.r(left, right, 'frontier'), { [right]: 'active' }), ptr: { left, right } }), t.map('last seen at', last, s[right]));
  }
  return best;
}`,
      },
    ],
    gen: (n, r) => [randWord(r, n, 10)],
    source: lc('longest-substring-without-repeating-characters', 'Longest Substring Without Repeating Characters'),
    notes: ['The brute force here is already the better brute force (O(n · k) for alphabet size k); checking every substring for repeats would be O(n³).', 'The check last.get(ch) >= left matters: a character seen before the window started is not a repeat.', 'The sliding window template (grow right, shrink left while invalid) also solves minimum window substring and longest substring with at most k distinct characters.'],
    edge: ['Empty string: 0.', 'All the same character: 1.', 'Spaces and symbols count as characters.'],
    realWorld: ['Sliding windows power rate limiters, moving averages and "last N minutes" metrics.'],
    related: ['best-time-stock', 'kmp'],
  },
  {
    id: 'valid-parentheses',
    title: 'Valid Parentheses',
    section: S,
    group: 'Stack',
    difficulty: 'Easy',
    summary: 'Are the brackets correctly matched and nested? Repeatedly deleting "()" pairs works but is n²; a stack checks it in one pass.',
    statement: ['Given a string made of ( ) [ ] { }, return true if every opening bracket is closed by the same type of bracket in the correct order.'],
    idea: ['Push every opening bracket.', 'For a closing bracket, the top of the stack must be its matching opener; pop it. Otherwise the string is invalid.', 'At the end the stack must be empty (nothing left open).'],
    params: ['s'],
    examples: [
      { args: ['()[]{}'], out: true },
      { args: ['([)]'], out: false },
      { args: ['{[]}'], out: true },
    ],
    approaches: [
      {
        name: 'Delete matched pairs until none left',
        idea: 'Remove "()", "[]", "{}" repeatedly.',
        time: 'O(n²)',
        space: 'O(n)',
        src: `
function solve(s) {
  let cur = s;
  while (true) {
    t.c('char work', cur.length);
    const next = cur.replace('()', '').replace('[]', '').replace('{}', '');
    t.s('Remove one adjacent matched pair of each kind: "' + cur + '" → "' + next + '"', { cur, next });
    if (next === cur) break;
    cur = next;
  }
  return cur.length === 0;
}`,
      },
      {
        name: 'Stack',
        idea: 'Push openers; each closer must match the top.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(s) {
  const pair = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    t.c('char work');
    t.s(pair[ch] ? 'Closer "' + ch + '": the top must be "' + pair[ch] + '"' : 'Opener "' + ch + '": push it', { i, ch }, t.arr('s', s.split(''), { marks: t.m(t.r(0, i - 1, 'visited'), { [i]: 'active' }), ptr: { i } }), t.list('stack', [...stack].reverse(), 'stack', 0));
    if (!pair[ch]) stack.push(ch);
    else if (stack.pop() !== pair[ch]) return false;
  }
  t.s(stack.length ? 'Unclosed brackets remain: invalid' : 'Stack is empty: valid', null, t.list('stack', [...stack].reverse(), 'stack'));
  return stack.length === 0;
}`,
      },
    ],
    gen: (n, r) => {
      const open = '([{';
      const close = ')]}';
      let s = '';
      const st: number[] = [];
      while (s.length < n) {
        if (st.length && (r() < 0.5 || s.length + st.length >= n)) s += close[st.pop()!];
        else {
          const k = randInt(r, 0, 2);
          st.push(k);
          s += open[k];
        }
      }
      return [r() < 0.7 ? s : s.slice(0, -1) + ')'];
    },
    source: lc('valid-parentheses', 'Valid Parentheses'),
    notes: ['The deletion trick can take n/2 rounds of n work each (for "((((…))))"), which the growth table shows.', 'A counter is enough for one bracket type; several types need the stack to remember the order.', 'The same stack idea parses expressions, HTML/XML nesting and JSON.'],
    edge: ['Empty string: valid.', 'Starts with a closer.', 'Odd length: always invalid.'],
    realWorld: ['Every parser and code editor bracket matcher; compilers use a stack for nested scopes.'],
    related: ['min-remove-parens', 'balanced-brackets', 'daily-temperatures'],
  },
  {
    id: 'daily-temperatures',
    title: 'Daily Temperatures',
    section: S,
    group: 'Stack',
    difficulty: 'Medium',
    summary: 'For each day, how many days until a warmer one? Scanning forward from every day is n²; a stack of days still waiting for a warmer day makes it n.',
    statement: ['Given daily temperatures, return for each day the number of days you have to wait for a strictly warmer temperature, or 0 if it never comes.'],
    idea: ['Keep a stack of day indexes whose answer is unknown; their temperatures decrease from bottom to top (a monotonic stack).', 'For each new day, pop every day on top that is colder: today is its answer (today − that day).', 'Push today. Each day is pushed and popped once: O(n).'],
    params: ['temps'],
    examples: [
      { args: [[73, 74, 75, 71, 69, 72, 76, 73]], out: [1, 1, 4, 2, 1, 1, 0, 0] },
      { args: [[30, 40, 50, 60]], out: [1, 1, 1, 0] },
    ],
    approaches: [
      {
        name: 'Scan forward from every day',
        idea: 'Look ahead until a warmer day.',
        time: 'O(n²)',
        space: 'O(1) extra',
        src: `
function solve(temps) {
  const out = new Array(temps.length).fill(0);
  for (let i = 0; i < temps.length; i++) {
    for (let j = i + 1; j < temps.length; j++) {
      t.c('checks');
      if (temps[j] > temps[i]) {
        out[i] = j - i;
        break;
      }
    }
    t.d('Day ' + i + ' (' + temps[i] + '°): ' + (out[i] ? 'warmer after ' + out[i] + ' day(s)' : 'no warmer day'), { i }, t.arr('temps', temps, { bars: true, marks: t.m({ [i]: 'active' }, out[i] ? { [i + out[i]]: 'found' } : {}) }), t.arr('answer', out, { marks: { [i]: 'found' } }));
  }
  return out;
}`,
      },
      {
        name: 'Monotonic stack',
        idea: 'Days waiting for a warmer day, coldest on top.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(temps) {
  const out = new Array(temps.length).fill(0);
  const stack = [];
  for (let i = 0; i < temps.length; i++) {
    while (stack.length && temps[stack[stack.length - 1]] < temps[i]) {
      const d = stack.pop();
      out[d] = i - d;
      t.c('checks');
      t.d('Day ' + i + ' (' + temps[i] + '°) is warmer than day ' + d + ' (' + temps[d] + '°): its answer is ' + (i - d), { i, d }, t.arr('temps', temps, { bars: true, marks: t.m(t.ks(stack, 'frontier'), { [i]: 'active', [d]: 'found' }) }), t.list('stack (days waiting)', [...stack].reverse(), 'stack'), t.arr('answer', out, { marks: { [d]: 'found' } }));
    }
    stack.push(i);
    t.c('checks');
    t.d('Push day ' + i + ': it waits for a warmer day', { i }, t.arr('temps', temps, { bars: true, marks: t.m(t.ks(stack, 'frontier'), { [i]: 'active' }) }), t.list('stack (days waiting)', [...stack].reverse(), 'stack', 0));
  }
  return out;
}`,
      },
    ],
    gen: (n, r) => [Array.from({ length: n }, (_, k) => 90 - k + randInt(r, 0, 2))],
    source: lc('daily-temperatures', 'Daily Temperatures'),
    notes: ['The random inputs mostly cool down day after day, the worst case for the forward scan (it looks to the end for every day).', '"Next greater element" problems all use this stack: stock span, largest rectangle in a histogram, remove k digits.'],
    edge: ['Equal temperatures are not warmer.', 'Strictly decreasing: all zeros.'],
    realWorld: ['Monotonic stacks and queues compute sliding-window maximums in streaming systems and "next higher price" signals.'],
    related: ['valid-parentheses', 'trapping-rain-water'],
  },
  {
    id: 'search-rotated',
    title: 'Search in Rotated Sorted Array',
    section: S,
    group: 'Binary search',
    difficulty: 'Medium',
    summary: 'A sorted array was rotated at an unknown point. Find a target in O(log n): at every step one half is still sorted, so you can tell which half to keep.',
    statement: ['A sorted array of distinct integers was rotated (for example [0,1,2,4,5,6,7] became [4,5,6,7,0,1,2]). Return the index of the target, or −1 if it is not there, in O(log n) time.'],
    idea: ['Look at mid. Either nums[lo..mid] or nums[mid..hi] is sorted (the rotation point is in at most one of them).', 'If the left half is sorted and the target lies within its range, search left; otherwise right. Same reasoning when the right half is the sorted one.'],
    params: ['nums', 'target'],
    examples: [
      { args: [[4, 5, 6, 7, 0, 1, 2], 0], out: 4 },
      { args: [[4, 5, 6, 7, 0, 1, 2], 3], out: -1 },
      { args: [[1], 0], out: -1 },
    ],
    approaches: [
      {
        name: 'Linear scan',
        idea: 'Ignore the order and check every value.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(nums, target) {
  for (let i = 0; i < nums.length; i++) {
    t.c('checks');
    t.s('Is nums[' + i + '] = ' + nums[i] + ' the target?', { i }, t.arr('nums', nums, { marks: { [i]: nums[i] === target ? 'found' : 'compare' }, ptr: { i } }));
    if (nums[i] === target) return i;
  }
  return -1;
}`,
      },
      {
        name: 'Modified binary search',
        idea: 'Find the sorted half; keep the half that can hold the target.',
        time: 'O(log n)',
        space: 'O(1)',
        src: `
function solve(nums, target) {
  let lo = 0;
  let hi = nums.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    t.c('checks');
    t.s('mid = ' + mid + ' (' + nums[mid] + '). ' + (nums[lo] <= nums[mid] ? 'Left half ' + nums[lo] + '..' + nums[mid] + ' is sorted' : 'Right half ' + nums[mid] + '..' + nums[hi] + ' is sorted'), { lo, mid, hi }, t.arr('nums', nums, { range: [lo, hi], marks: t.m(nums[lo] <= nums[mid] ? t.r(lo, mid, 'frontier') : t.r(mid, hi, 'frontier'), { [mid]: nums[mid] === target ? 'found' : 'compare' }), ptr: { lo, mid, hi } }));
    if (nums[mid] === target) return mid;
    if (nums[lo] <= nums[mid]) {
      if (nums[lo] <= target && target < nums[mid]) hi = mid - 1;
      else lo = mid + 1;
    } else {
      if (nums[mid] < target && target <= nums[hi]) lo = mid + 1;
      else hi = mid - 1;
    }
  }
  return -1;
}`,
      },
    ],
    gen: (n, r) => {
      const a = Array.from({ length: n }, (_, k) => 2 * k + 1);
      const k = randInt(r, 0, n - 1);
      return [[...a.slice(k), ...a.slice(0, k)], r() < 0.5 ? a[randInt(r, 0, n - 1)] : 0];
    },
    source: lc('search-in-rotated-sorted-array', 'Search in Rotated Sorted Array'),
    notes: ['The <= in nums[lo] <= nums[mid] handles the window of size 1 or 2, where lo equals mid.', 'With duplicates (Search in Rotated Sorted Array II) you cannot always tell which half is sorted, and the worst case becomes O(n).', 'Related: find the rotation point (the minimum) with the same idea.'],
    edge: ['Not rotated at all.', 'One element.', 'Target at the rotation point.'],
    realWorld: ['Circular buffers and log files that wrapped around are "rotated sorted" data; binary search still applies.'],
    related: ['binary-search', 'find-peak-element'],
  },
];
