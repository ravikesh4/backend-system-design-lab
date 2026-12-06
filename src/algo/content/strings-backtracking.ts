import { randInt } from '../trace';
import type { Item } from '../types';
import { ascending, SORT_ALL } from './common';

const S = 'Strings';
const B = 'Backtracking';
const letters = (r: () => number, n: number) => Array.from({ length: n }, () => String.fromCharCode(97 + randInt(r, 0, 25))).join('');

export const STRINGS: Item[] = [
  {
    id: 'kmp',
    title: 'String search: naive vs KMP',
    section: 'algorithms',
    group: S,
    difficulty: 'Hard',
    summary: 'Find every place a pattern occurs in a text. The naive way restarts at every position (n · m); Knuth-Morris-Pratt never moves back in the text (n + m).',
    idea: [
      'Naive: for each start i, compare the pattern character by character; on a mismatch, try i + 1.',
      'KMP first builds lps[j]: the length of the longest proper prefix of pattern[0..j] that is also a suffix of it.',
      'On a mismatch after matching j characters, those j characters are known. Jump j back to lps[j − 1] instead of restarting, and never move the text pointer back.',
    ],
    params: ['text', 'pattern'],
    examples: [
      { args: ['abxabcabcaby', 'abcaby'], out: [6] },
      { args: ['aaaaab', 'aab'], out: [3], explain: 'The naive search re-reads the a’s at every start; KMP does not.' },
    ],
    approaches: [
      {
        name: 'Naive search',
        idea: 'Try every start position and compare.',
        time: 'O(n · m)',
        space: 'O(1)',
        src: `
function solve(text, pattern) {
  const out = [];
  const n = text.length;
  const m = pattern.length;
  for (let i = 0; i + m <= n; i++) {
    let j = 0;
    while (j < m) {
      t.c('char checks');
      t.s('Start ' + i + ': compare text[' + (i + j) + '] = "' + text[i + j] + '" with pattern[' + j + '] = "' + pattern[j] + '"', { i, j }, t.arr('text', text.split(''), { marks: t.m(t.r(i, i + j - 1, 'found'), { [i + j]: 'compare' }), ptr: { i } }), t.arr('pattern', pattern.split(''), { marks: t.m(t.r(0, j - 1, 'found'), { [j]: 'compare' }) }));
      if (text[i + j] !== pattern[j]) break;
      j++;
    }
    if (j === m) out.push(i);
  }
  t.s('Done: matches at ' + JSON.stringify(out), { out }, t.arr('text', text.split(''), { marks: t.m(...out.map((s) => t.r(s, s + m - 1, 'found'))) }));
  return out;
}`,
      },
      {
        name: 'KMP',
        idea: 'Precompute fallbacks so the text pointer only moves forward.',
        time: 'O(n + m)',
        space: 'O(m)',
        src: `
function solve(text, pattern) {
  const m = pattern.length;
  const lps = new Array(m).fill(0);
  let len = 0;
  for (let i = 1; i < m; i++) {
    while (len > 0 && pattern[i] !== pattern[len]) {
      t.c('char checks');
      len = lps[len - 1];
    }
    t.c('char checks');
    if (pattern[i] === pattern[len]) len++;
    lps[i] = len;
    t.d('lps[' + i + '] = ' + len + ': longest prefix of "' + pattern.slice(0, i + 1) + '" that is also its suffix', { i, len }, t.arr('pattern', pattern.split(''), { marks: t.m(t.r(0, len - 1, 'found'), { [i]: 'active' }) }), t.arr('lps', lps, { marks: { [i]: 'active' } }));
  }
  const out = [];
  let j = 0;
  for (let i = 0; i < text.length; i++) {
    while (j > 0 && text[i] !== pattern[j]) {
      t.c('char checks');
      t.s('Mismatch after ' + j + ' matched: fall back to j = lps[' + (j - 1) + '] = ' + lps[j - 1] + ' (the text pointer stays)', { i, j }, t.arr('text', text.split(''), { marks: t.m(t.r(i - j, i - 1, 'found'), { [i]: 'bad' }), ptr: { i } }), t.arr('pattern', pattern.split(''), { marks: t.m(t.r(0, j - 1, 'found'), { [j]: 'bad' }) }), t.arr('lps', lps, { marks: { [j - 1]: 'active' } }));
      j = lps[j - 1];
    }
    t.c('char checks');
    t.s('Compare text[' + i + '] = "' + text[i] + '" with pattern[' + j + '] = "' + pattern[j] + '"', { i, j }, t.arr('text', text.split(''), { marks: t.m(t.r(i - j, i - 1, 'found'), { [i]: 'compare' }), ptr: { i } }), t.arr('pattern', pattern.split(''), { marks: t.m(t.r(0, j - 1, 'found'), { [j]: 'compare' }) }), t.arr('lps', lps, { marks: {} }));
    if (text[i] === pattern[j]) j++;
    if (j === m) {
      out.push(i - m + 1);
      t.d('Full match starting at ' + (i - m + 1), { out }, t.arr('text', text.split(''), { marks: t.r(i - m + 1, i, 'found') }));
      j = lps[j - 1];
    }
  }
  return out;
}`,
      },
    ],
    gen: (n, r) => [Array.from({ length: n }, () => (r() < 0.85 ? 'a' : 'b')).join(''), 'a'.repeat(Math.max(1, Math.floor(n / 4))) + 'b'],
    notes: [
      'The random input is mostly a’s and the pattern is n/4 a’s and a b: the naive search compares about n · m characters, KMP stays near 2n.',
      'On ordinary text with a short pattern the naive search is fast, which is why many libraries use simpler methods (Boyer-Moore-Horspool, two-way) with good average speed.',
      'The lps table is also the answer to "shortest period of a string" and "longest prefix that is also a suffix" interview questions.',
    ],
    edge: ['Empty pattern (defined as matching everywhere, handle it separately).', 'Pattern longer than the text.', 'Overlapping matches ("aa" in "aaaa" at 0, 1, 2).'],
    realWorld: ['grep and text editors (with Boyer-Moore relatives), intrusion detection matching (Aho-Corasick extends KMP to many patterns), DNA motif search.'],
    related: ['rabin-karp', 'longest-substring'],
  },
  {
    id: 'rabin-karp',
    title: 'Rabin-Karp (rolling hash)',
    section: 'algorithms',
    group: S,
    difficulty: 'Medium',
    summary: 'Compare hashes instead of strings: slide a window over the text and update its hash in O(1). Only check characters when the hashes are equal.',
    idea: [
      'Treat a window of m characters as a number in base 256, modulo a prime M. That number is the window’s hash.',
      'Sliding one step: remove the leftmost character’s contribution, multiply by the base, add the new character. O(1) per step.',
      'Equal hashes may still be different strings (a collision), so verify character by character before reporting a match.',
    ],
    params: ['text', 'pattern'],
    examples: [
      { args: ['abracadabra', 'abra'], out: [0, 7] },
      { args: ['hello world', 'xyz'], out: [] },
    ],
    approaches: [
      {
        name: 'Rolling hash',
        idea: 'Hash the window, roll it in O(1), verify on equal hashes.',
        time: 'O(n + m) average, O(n · m) worst',
        space: 'O(1)',
        src: `
function solve(text, pattern) {
  const B = 256;
  const M = 101;
  const n = text.length;
  const m = pattern.length;
  let high = 1;
  for (let k = 1; k < m; k++) high = (high * B) % M;
  let hp = 0;
  let hw = 0;
  for (let k = 0; k < m && k < n; k++) {
    hp = (hp * B + pattern.charCodeAt(k)) % M;
    hw = (hw * B + text.charCodeAt(k)) % M;
  }
  const out = [];
  t.s('Hash of the pattern is ' + hp, { hp, hw }, t.arr('text', text.split(''), { marks: t.r(0, m - 1, 'active') }));
  for (let i = 0; i + m <= n; i++) {
    t.c('hash checks');
    t.s('Window ' + i + ' has hash ' + hw + (hw === hp ? ': same as the pattern, check the characters' : ': different, skip'), { i, hw, hp }, t.arr('text', text.split(''), { marks: t.m(...out.map((s) => t.r(s, s + m - 1, 'found')), t.r(i, i + m - 1, hw === hp ? 'compare' : 'active')), ptr: { i } }));
    if (hw === hp) {
      let k = 0;
      while (k < m) {
        t.c('char checks');
        if (text[i + k] !== pattern[k]) break;
        k++;
      }
      if (k === m) out.push(i);
      t.d(k === m ? 'Characters match too: found at ' + i : 'Same hash, different text: a collision', { i, k }, t.arr('text', text.split(''), { marks: t.r(i, i + m - 1, k === m ? 'found' : 'bad') }));
    }
    if (i + m < n) {
      hw = (((hw - text.charCodeAt(i) * high) % M) + M) % M;
      hw = (hw * B + text.charCodeAt(i + m)) % M;
    }
  }
  return out;
}`,
      },
    ],
    complexity: { best: 'O(n + m)', average: 'O(n + m)', worst: 'O(n · m)', space: 'O(1)' },
    cases: [
      { label: 'Best: random text, rare matches', why: 'Hashes almost never collide: one hash check per window.', make: (n, r) => [letters(r, n), 'qzx'] },
      { label: 'Worst: every window matches', why: 'Text of a’s and a pattern of n/2 a’s: every window is verified character by character.', make: (n) => ['a'.repeat(n), 'a'.repeat(Math.max(1, Math.floor(n / 2)))] },
    ],
    notes: [
      'A small prime (101 here) makes collisions easy to see; real code uses a large prime or two hashes at once.',
      'It shines when searching for many patterns of the same length at once: put their hashes in a set and check each window against the set.',
      'The same rolling hash powers content-defined chunking (rsync, backup tools) and plagiarism detection.',
    ],
    edge: ['Pattern longer than the text: no windows.', 'Negative values in the modulo step: add M before taking % M again.'],
    realWorld: ['rsync and deduplicating backup systems (rolling checksums), plagiarism detection (fingerprints of k-grams), finding duplicate code.'],
    related: ['kmp', 'group-anagrams'],
  },
];

const board = 'Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, k) => (QUEENS[r] === k ? "♛" : "")))';
export const BACKTRACKING: Item[] = [
  {
    id: 'n-queens',
    title: 'N-Queens',
    section: 'algorithms',
    group: B,
    difficulty: 'Hard',
    summary: 'Place n queens on an n × n board so that none attacks another; count the ways. Backtracking abandons a partial board as soon as two queens clash.',
    idea: [
      'One queen per row. Choose a column for row 0, then row 1, and so on.',
      'Brute force fills every row (nⁿ boards) and only then checks. Backtracking checks each square when it is tried: a square is free if no queen uses its column or either diagonal.',
      'Diagonals are easy to track: row − col is the same along one diagonal, row + col along the other. Three sets make each check O(1).',
      'If no column in a row is free, undo the last choice (backtrack) and try the next column there.',
    ],
    params: ['n'],
    examples: [
      { args: [4], out: 2 },
      { args: [5], out: 10 },
    ],
    approaches: [
      {
        name: 'Brute force: every board',
        idea: 'Fill every row in every way, then check all pairs.',
        time: 'O(nⁿ · n²)',
        space: 'O(n)',
        src: `
function solve(n) {
  const cols = new Array(n).fill(0);
  let count = 0;
  place(0);
  return count;

  function place(row) {
    if (row === n) {
      t.c('boards checked');
      const ok = valid();
      if (ok) count++;
      t.d(ok ? 'Valid board: solution ' + count : 'A full board, but two queens attack each other', { count }, t.grid('board', ${board.replace(/QUEENS/g, 'cols')}, { marks: t.ks(cols.map((c, r) => r + ',' + c), ok ? 'found' : 'bad') }));
      return;
    }
    for (let c = 0; c < n; c++) {
      cols[row] = c;
      place(row + 1);
    }
  }
  function valid() {
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        t.c('pair checks');
        if (cols[a] === cols[b] || Math.abs(cols[a] - cols[b]) === b - a) return false;
      }
    }
    return true;
  }
}`,
      },
      {
        name: 'Backtracking with sets',
        idea: 'Check each square as it is tried; undo and try the next.',
        time: 'O(n!) or better',
        space: 'O(n)',
        src: `
function solve(n) {
  const cols = new Set();
  const diag1 = new Set();
  const diag2 = new Set();
  const queens = [];
  let count = 0;
  place(0);
  t.s('Every option explored: ' + count + ' solution(s)', { count });
  return count;

  function place(row) {
    if (row === n) {
      count++;
      t.s('All ' + n + ' queens placed: solution ' + count, { count }, t.grid('board', ${board.replace(/QUEENS/g, 'queens')}, { marks: t.ks(queens.map((q, r) => r + ',' + q), 'found') }));
      return;
    }
    t.push('place(row ' + row + ')');
    for (let c = 0; c < n; c++) {
      t.c('squares tried');
      if (cols.has(c) || diag1.has(row - c) || diag2.has(row + c)) {
        t.s('Row ' + row + ', column ' + c + ' is attacked: skip it', { row, c }, t.grid('board', ${board.replace(/QUEENS/g, 'queens')}, { marks: t.m(t.ks(queens.map((q, r) => r + ',' + q), 'done'), { [row + ',' + c]: 'bad' }) }));
        continue;
      }
      queens.push(c);
      cols.add(c);
      diag1.add(row - c);
      diag2.add(row + c);
      t.d('Place a queen at row ' + row + ', column ' + c, { row, c }, t.grid('board', ${board.replace(/QUEENS/g, 'queens')}, { marks: t.m(t.ks(queens.map((q, r) => r + ',' + q), 'done'), { [row + ',' + c]: 'active' }) }));
      place(row + 1);
      queens.pop();
      cols.delete(c);
      diag1.delete(row - c);
      diag2.delete(row + c);
      t.d('Backtrack: take the queen off row ' + row + ', column ' + c, { row, c }, t.grid('board', ${board.replace(/QUEENS/g, 'queens')}, { marks: t.m(t.ks(queens.map((q, r) => r + ',' + q), 'done'), { [row + ',' + c]: 'dim' }) }));
    }
    t.pop();
  }
}`,
      },
    ],
    gen: (n) => [n],
    sizes: [4, 5, 6, 7],
    maxNumber: 7,
    notes: [
      'Pruning is the whole win: at n = 7 brute force checks 823,543 full boards, backtracking tries about 3,500 squares.',
      'Backtracking is still exponential; it just cuts dead branches early. The same template solves Sudoku, permutations, combination sum and word search.',
      'Template: choose, recurse, un-choose. Forgetting to undo the choice is the most common bug.',
    ],
    edge: ['n = 1: one solution.', 'n = 2 and n = 3: no solution.'],
    realWorld: ['Constraint solvers (scheduling, timetables, Sudoku), register allocation in compilers, and SAT solvers build on this search with smarter pruning.'],
    related: ['permutations', 'subsets', 'word-search'],
  },
  {
    id: 'permutations',
    title: 'Permutations',
    section: 'algorithms',
    group: B,
    difficulty: 'Medium',
    summary: 'All orderings of n distinct values: n! of them. Backtracking builds each one by choosing an unused value for the next slot.',
    idea: [
      'Keep the current path and a used[] flag per value.',
      'If the path has n values, record a copy. Otherwise try every unused value: mark it, recurse, then unmark it (backtrack).',
      'There are n! results and each costs n to copy: O(n · n!) whatever you do, because that is the size of the output.',
    ],
    params: ['nums'],
    examples: [
      { args: [[1, 2, 3]], out: [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]] },
      { args: [[0, 1]], out: [[0, 1], [1, 0]] },
    ],
    approaches: [
      {
        name: 'Backtracking with used[]',
        idea: 'Choose an unused value, recurse, un-choose.',
        time: 'O(n · n!)',
        space: 'O(n) plus the output',
        src: `
function solve(nums) {
  const out = [];
  const path = [];
  const used = new Array(nums.length).fill(false);
  go();
  return out;

  function go() {
    if (path.length === nums.length) {
      out.push(path.slice());
      t.c('results');
      t.d('Complete: record ' + JSON.stringify(path), { path }, t.list('results so far', out));
      return;
    }
    t.push('go(' + JSON.stringify(path) + ')');
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      t.c('choices');
      used[i] = true;
      path.push(nums[i]);
      t.d('Choose ' + nums[i] + ' for slot ' + (path.length - 1), { path }, t.arr('nums', nums, { marks: t.m(t.ks(used.map((u, k) => (u ? k : -1)).filter((k) => k >= 0), 'done'), { [i]: 'active' }) }), t.arr('path', path, { marks: { [path.length - 1]: 'active' } }));
      go();
      path.pop();
      used[i] = false;
    }
    t.pop();
  }
}`,
      },
    ],
    complexity: { best: 'O(n · n!)', average: 'O(n · n!)', worst: 'O(n · n!)', space: 'O(n) recursion + output' },
    cases: [{ label: 'n distinct values', why: 'Always n! permutations: going from n to n + 1 multiplies the work by about n + 1.', make: (n) => [ascending(n)] }],
    sizes: [3, 4, 5, 6, 7],
    maxInput: 6,
    norm: SORT_ALL,
    notes: [
      'Factorial growth: 10 values already give 3,628,800 orderings. Any problem that needs to look at every ordering only works for tiny n.',
      'With duplicate values, sort first and skip a value equal to the previous one when the previous one is unused, to avoid repeated permutations.',
      'Next permutation (find the next ordering in place) is a separate O(n) trick and a common follow-up.',
    ],
    edge: ['Empty input: one empty permutation.', 'Duplicates.'],
    realWorld: ['Brute-force search over orderings (small travelling salesman instances, test case generation), anagram generation.'],
    related: ['subsets', 'n-queens'],
  },
  {
    id: 'subsets',
    title: 'Subsets (power set)',
    section: 'algorithms',
    group: B,
    difficulty: 'Medium',
    summary: 'All 2ⁿ subsets of n values, built two ways: backtracking (include each later value or not) and bitmasks (bit i of a number says whether value i is in).',
    idea: [
      'Backtracking: every node of the recursion is a subset. Record the path, then extend it with each value after the last one used.',
      'Bitmask: count from 0 to 2ⁿ − 1. For each number, value i is in the subset when bit i is 1.',
      'Both produce 2ⁿ subsets of average size n/2: O(n · 2ⁿ), the size of the output.',
    ],
    params: ['nums'],
    examples: [
      { args: [[1, 2, 3]], out: [[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]] },
      { args: [[0]], out: [[], [0]] },
    ],
    approaches: [
      {
        name: 'Backtracking',
        idea: 'Record the path at every node, extend it with later values.',
        time: 'O(n · 2ⁿ)',
        space: 'O(n) plus the output',
        src: `
function solve(nums) {
  const out = [];
  const path = [];
  go(0);
  return out;

  function go(start) {
    out.push(path.slice());
    t.c('copies', path.length + 1);
    t.push('go(start ' + start + ')');
    t.d('Record subset ' + JSON.stringify(path), { start, path }, t.arr('nums', nums, { marks: t.m(t.r(0, start - 1, 'dim'), t.ks(path.map((v) => nums.indexOf(v)), 'active')) }), t.list('subsets so far', out));
    for (let i = start; i < nums.length; i++) {
      path.push(nums[i]);
      go(i + 1);
      path.pop();
    }
    t.pop();
  }
}`,
      },
      {
        name: 'Bitmask',
        idea: 'Each number from 0 to 2ⁿ − 1 is one subset.',
        time: 'O(n · 2ⁿ)',
        space: 'O(1) plus the output',
        src: `
function solve(nums) {
  const n = nums.length;
  const out = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const subset = [];
    for (let i = 0; i < n; i++) {
      t.c('bit checks');
      if (mask & (1 << i)) subset.push(nums[i]);
    }
    out.push(subset);
    t.d('mask ' + mask.toString(2).padStart(n, '0') + ' → ' + JSON.stringify(subset), { mask }, t.arr('bits (value i is in when bit i is 1)', nums.map((_, i) => (mask >> i) & 1), { marks: t.ks(nums.map((_, i) => ((mask >> i) & 1 ? i : -1)).filter((i) => i >= 0), 'active') }), t.list('subsets so far', out));
  }
  return out;
}`,
      },
    ],
    best: 0,
    gen: (n) => [ascending(n)],
    sizes: [4, 6, 8, 10],
    maxInput: 8,
    norm: SORT_ALL,
    notes: [
      'Both are O(n · 2ⁿ); the growth table counts copied values for backtracking and bit checks for the bitmask, and each step of n multiplies the work by about 4 (2² for 2 more values).',
      'Bitmasks only work for n up to 30 or so in 32-bit integers, and are handy for DP over subsets (travelling salesman in O(2ⁿ · n²)).',
      'With duplicates: sort and skip equal values at the same depth.',
    ],
    edge: ['Empty input: just the empty subset.', 'Duplicates.'],
    realWorld: ['Feature combinations in tests, brute-force optimization over small sets, DP over subsets.'],
    related: ['permutations', 'knapsack', 'n-queens'],
  },
];
