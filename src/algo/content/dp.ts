import { randInt } from '../trace';
import type { Item } from '../types';
import { randWord } from './common';

const G = 'Dynamic programming';
export const DP: Item[] = [
  {
    id: 'fibonacci',
    title: 'Fibonacci: recursion vs memoization vs bottom-up',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'The classic first example of dynamic programming. Plain recursion recomputes the same values again and again (about 1.6ⁿ calls); remembering them makes it linear.',
    idea: [
      'fib(0) = 0, fib(1) = 1, fib(k) = fib(k − 1) + fib(k − 2).',
      'Plain recursion calls fib(k − 2) twice, fib(k − 3) three times, fib(k − 4) five times… the counts are themselves Fibonacci numbers.',
      'Memoization (top-down): keep a map of answers; compute each fib(k) once.',
      'Bottom-up: go from 2 to n keeping only the last two values: O(n) time, O(1) memory.',
    ],
    params: ['n'],
    examples: [
      { args: [10], out: 55 },
      { args: [6], out: 8 },
    ],
    approaches: [
      {
        name: 'Plain recursion',
        idea: 'Recurse on both smaller values; recomputes the same calls.',
        time: 'O(φⁿ) ≈ O(1.62ⁿ)',
        space: 'O(n) call stack',
        src: `
function solve(n) {
  return fib(n);

  function fib(k) {
    t.push('fib(' + k + ')');
    t.c('fib(' + k + ') calls');
    t.s('fib(' + k + ')' + (k < 2 ? ' is a base case' : ' needs fib(' + (k - 1) + ') and fib(' + (k - 2) + ')'), { k }, t.map('how many times each fib(k) was called', Object.fromEntries(Object.entries(t.ops).filter(([x]) => x.endsWith(' calls')))));
    if (k < 2) {
      t.pop();
      return k;
    }
    const r = fib(k - 1) + fib(k - 2);
    t.d('fib(' + k + ') = ' + r, { k, r });
    t.pop();
    return r;
  }
}`,
      },
      {
        name: 'Memoization (top-down)',
        idea: 'Same recursion, but store each answer the first time.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(n) {
  const memo = new Map();
  return fib(n);

  function fib(k) {
    if (k < 2) return k;
    if (memo.has(k)) {
      t.c('memo hits');
      t.s('fib(' + k + ') is already in the memo: ' + memo.get(k) + ', no recursion', { k }, t.map('memo', memo, k));
      return memo.get(k);
    }
    t.push('fib(' + k + ')');
    t.c('fib(' + k + ') calls');
    t.s('fib(' + k + ') is new: compute it once', { k }, t.map('memo', memo));
    const r = fib(k - 1) + fib(k - 2);
    memo.set(k, r);
    t.d('Store fib(' + k + ') = ' + r + ' in the memo', { k, r }, t.map('memo', memo, k));
    t.pop();
    return r;
  }
}`,
      },
      {
        name: 'Bottom-up, two variables',
        idea: 'Build from the base cases upward, keep only the last two.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(n) {
  let prev = 0;
  let cur = 1;
  t.s('Start from the base cases fib(0) = 0 and fib(1) = 1', { prev, cur }, t.arr('last two values', [prev, cur], { marks: {} }));
  if (n < 2) return n;
  for (let i = 2; i <= n; i++) {
    [prev, cur] = [cur, prev + cur];
    t.c('steps');
    t.d('fib(' + i + ') = ' + prev + ' + ' + (cur - prev) + ' = ' + cur, { i, prev, cur }, t.arr('last two values', [prev, cur], { marks: { 1: 'found' } }));
  }
  return cur;
}`,
      },
    ],
    gen: (n) => [n],
    sizes: [5, 10, 15, 20, 25],
    maxNumber: 25,
    notes: [
      'This is the whole idea of dynamic programming: overlapping subproblems (the same fib(k) is needed many times) plus optimal substructure (the answer is built from smaller answers).',
      'In the growth table, n goes from 5 to 25: the plain recursion goes from 15 calls to about 240,000; the other two from a handful to 25.',
      'Top-down is easier to write from the recurrence; bottom-up avoids deep recursion and can often drop the table to a few variables.',
      'Fibonacci also has an O(log n) method by squaring a 2 × 2 matrix, a follow-up interviewers sometimes ask.',
    ],
    edge: ['n = 0 and n = 1.', 'Large n overflows 64-bit integers after fib(92); JavaScript numbers lose precision after fib(78).'],
    realWorld: ['The memoization pattern itself: caching pure function results (React useMemo, functools.lru_cache), and every DP below.'],
    related: ['climbing-stairs', 'knapsack', 'coin-change'],
  },
  {
    id: 'knapsack',
    title: '0/1 knapsack',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Pick items (each once) to get the most value without going over a weight limit. Trying every subset is 2ⁿ; a table over (items, capacity) makes it n × W.',
    idea: [
      'For each item there are two choices: skip it, or take it if it fits.',
      'best(i, cap) = max(best(i + 1, cap), value[i] + best(i + 1, cap − weight[i])). Plain recursion explores 2ⁿ choices.',
      'Many calls repeat with the same (i, cap). The table dp[i][c] = best value using the first i items with capacity c fills each pair once.',
    ],
    params: ['weights', 'values', 'capacity'],
    examples: [
      { args: [[1, 3, 4, 5], [1, 4, 5, 7], 7], out: 9, explain: 'Take the items of weight 3 and 4 (values 4 + 5).' },
      { args: [[2, 3, 4], [3, 4, 6], 5], out: 7 },
    ],
    approaches: [
      {
        name: 'Try every subset (recursion)',
        idea: 'Branch on take / skip for every item.',
        time: 'O(2ⁿ)',
        space: 'O(n)',
        src: `
function solve(weights, values, capacity) {
  return best(0, capacity);

  function best(i, cap) {
    t.c('subproblems');
    if (i === weights.length) return 0;
    t.push('best(item ' + i + ', cap ' + cap + ')');
    t.s('Item ' + i + ' (weight ' + weights[i] + ', value ' + values[i] + ') with capacity ' + cap + ': try skipping it and taking it', { i, cap }, t.arr('weights', weights, { marks: { [i]: 'active' } }), t.arr('values', values, { marks: { [i]: 'active' } }));
    let res = best(i + 1, cap);
    if (weights[i] <= cap) res = Math.max(res, values[i] + best(i + 1, cap - weights[i]));
    t.d('Best from item ' + i + ' with capacity ' + cap + ' is ' + res, { i, cap, res });
    t.pop();
    return res;
  }
}`,
      },
      {
        name: 'DP table',
        idea: 'Fill dp[i][c] row by row from the row above.',
        time: 'O(n · W)',
        space: 'O(n · W)',
        src: `
function solve(weights, values, capacity) {
  const n = weights.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(capacity + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let c = 0; c <= capacity; c++) {
      t.c('cells');
      dp[i][c] = dp[i - 1][c];
      if (weights[i - 1] <= c) dp[i][c] = Math.max(dp[i][c], values[i - 1] + dp[i - 1][c - weights[i - 1]]);
      t.d('dp[' + i + '][' + c + '] = ' + dp[i][c] + (weights[i - 1] <= c ? ': max(skip ' + dp[i - 1][c] + ', take ' + values[i - 1] + ' + ' + dp[i - 1][c - weights[i - 1]] + ')' : ': item ' + i + ' does not fit, copy the row above'), { i, c }, t.grid('dp (rows: items used, columns: capacity)', dp, { marks: t.m({ [i - 1 + ',' + c]: 'compare' }, weights[i - 1] <= c ? { [i - 1 + ',' + (c - weights[i - 1])]: 'compare' } : {}, { [i + ',' + c]: 'active' }), rowLabels: ['none', ...weights.map((w, k) => 'w' + w + ' v' + values[k])], colLabels: dp[0].map((_, k) => String(k)) }));
    }
  }
  return dp[n][capacity];
}`,
      },
    ],
    gen: (n, r) => {
      const w = Array.from({ length: n }, () => randInt(r, 1, 8));
      return [w, Array.from({ length: n }, () => randInt(r, 1, 20)), Math.floor(w.reduce((s, x) => s + x, 0) / 2)];
    },
    sizes: [4, 8, 12, 16],
    maxInput: 14,
    notes: [
      'The table is "pseudo-polynomial": n × W is fast when W is small, but W can be huge (capacity 10⁹). Knapsack is NP-hard in general.',
      'Only the previous row is needed, so memory drops to O(W) if you loop c from high to low.',
      'Greedy by value per weight is optimal only for the fractional version, where you can take part of an item.',
    ],
    edge: ['Capacity 0.', 'An item heavier than the capacity.', 'No items.'],
    realWorld: ['Budget allocation (pick projects under a budget), packing cargo or VM placement, choosing which ads fit a time slot.'],
    related: ['coin-change', 'fibonacci', 'subsets'],
  },
  {
    id: 'lcs',
    title: 'Longest common subsequence',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'The longest sequence of characters that appears in both strings in the same order (not necessarily side by side). The base of diff tools.',
    idea: [
      'Compare the first characters. If they match, they are part of an LCS: 1 + lcs(rest of a, rest of b).',
      'If not, drop one of them: max(lcs(a without its first char, b), lcs(a, b without its first char)).',
      'Plain recursion branches twice on every mismatch. A table dp[i][j] = LCS length of a[0..i) and b[0..j) fills each of the (m + 1)(n + 1) cells once.',
    ],
    params: ['a', 'b'],
    examples: [
      { args: ['abcde', 'ace'], out: 3, explain: '"ace".' },
      { args: ['AGGTAB', 'GXTXAYB'], out: 4, explain: '"GTAB".' },
    ],
    approaches: [
      {
        name: 'Plain recursion',
        idea: 'Match or drop a character; recomputes the same suffix pairs.',
        time: 'O(2^(m + n))',
        space: 'O(m + n)',
        src: `
function solve(a, b) {
  return lcs(0, 0);

  function lcs(i, j) {
    t.c('subproblems');
    if (i === a.length || j === b.length) return 0;
    t.push('lcs(' + i + ', ' + j + ')');
    t.s('Compare a[' + i + '] = "' + a[i] + '" with b[' + j + '] = "' + b[j] + '"', { i, j }, t.arr('a', a.split(''), { marks: { [i]: 'compare' }, range: [i, a.length - 1] }), t.arr('b', b.split(''), { marks: { [j]: 'compare' }, range: [j, b.length - 1] }));
    let r;
    if (a[i] === b[j]) r = 1 + lcs(i + 1, j + 1);
    else r = Math.max(lcs(i + 1, j), lcs(i, j + 1));
    t.pop();
    return r;
  }
}`,
      },
      {
        name: 'DP table',
        idea: 'dp[i][j] from the cell diagonally up-left (match) or the best of up and left.',
        time: 'O(m · n)',
        space: 'O(m · n)',
        src: `
function solve(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      t.c('cells');
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1] + 1;
      else dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      t.d(a[i - 1] === b[j - 1] ? '"' + a[i - 1] + '" matches: 1 + the diagonal cell' : '"' + a[i - 1] + '" ≠ "' + b[j - 1] + '": the best of the cell above and the cell to the left', { i, j, value: dp[i][j] }, t.grid('dp', dp, { marks: t.m(a[i - 1] === b[j - 1] ? { [i - 1 + ',' + (j - 1)]: 'compare' } : { [i - 1 + ',' + j]: 'compare', [i + ',' + (j - 1)]: 'compare' }, { [i + ',' + j]: 'active' }), rowLabels: ['', ...a.split('')], colLabels: ['', ...b.split('')] }));
    }
  }
  return dp[a.length][b.length];
}`,
      },
    ],
    gen: (n, r) => [randWord(r, n, 3), randWord(r, n, 3)],
    sizes: [4, 6, 8, 10],
    maxString: 10,
    notes: [
      'To recover the subsequence itself, walk back from dp[m][n]: diagonal on a match, otherwise toward the bigger neighbour.',
      'Memory can drop to two rows, O(min(m, n)), when only the length is needed.',
      'diff and git use related algorithms (Myers’ diff finds the shortest edit script, which is an LCS problem).',
    ],
    edge: ['An empty string: 0.', 'Identical strings: the full length.'],
    realWorld: ['diff, git merge, comparing DNA sequences, plagiarism detection.'],
    related: ['edit-distance', 'knapsack'],
  },
  {
    id: 'edit-distance',
    title: 'Edit distance (Levenshtein)',
    section: 'algorithms',
    group: G,
    difficulty: 'Hard',
    summary: 'The fewest single-character inserts, deletes and replacements that turn one string into another. Used by spell checkers and fuzzy search.',
    idea: [
      'dp[i][j] = edits to turn the first i characters of a into the first j characters of b. Row 0 and column 0 are i and j (insert or delete everything).',
      'If a[i − 1] equals b[j − 1], no edit is needed: dp[i][j] = dp[i − 1][j − 1].',
      'Otherwise 1 + the cheapest of replace (diagonal), delete (above) and insert (left).',
    ],
    params: ['a', 'b'],
    examples: [
      { args: ['horse', 'ros'], out: 3, explain: 'horse → rorse (replace h) → rose (delete r) → ros (delete e).' },
      { args: ['intention', 'execution'], out: 5 },
    ],
    approaches: [
      {
        name: 'DP table',
        idea: 'Each cell from its three neighbours up-left, up and left.',
        time: 'O(m · n)',
        space: 'O(m · n)',
        src: `
function solve(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      t.c('cells');
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1];
      else dp[i][j] = 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
      t.d(a[i - 1] === b[j - 1] ? '"' + a[i - 1] + '" matches: no edit, copy the diagonal' : '1 + min(replace ' + dp[i - 1][j - 1] + ', delete ' + dp[i - 1][j] + ', insert ' + dp[i][j - 1] + ') = ' + dp[i][j], { i, j }, t.grid('dp', dp, { marks: t.m(a[i - 1] === b[j - 1] ? { [i - 1 + ',' + (j - 1)]: 'compare' } : { [i - 1 + ',' + (j - 1)]: 'compare', [i - 1 + ',' + j]: 'compare', [i + ',' + (j - 1)]: 'compare' }, { [i + ',' + j]: 'active' }), rowLabels: ['', ...a.split('')], colLabels: ['', ...b.split('')] }));
    }
  }
  t.s('The answer is the bottom-right cell: ' + dp[m][n], null, t.grid('dp', dp, { marks: { [m + ',' + n]: 'found' }, rowLabels: ['', ...a.split('')], colLabels: ['', ...b.split('')] }));
  return dp[m][n];
}`,
      },
    ],
    complexity: { best: 'O(m · n)', average: 'O(m · n)', worst: 'O(m · n)', space: 'O(m · n), or O(n) with two rows' },
    maxString: 20,
    notes: [
      'The table always has (m + 1)(n + 1) cells, so best and worst case are the same. If you only care whether the distance is at most k, fill only a band of width 2k + 1 around the diagonal: O(k · n).',
      'Damerau-Levenshtein also counts swapping two neighbouring characters as one edit (common typos).',
    ],
    edge: ['One empty string: the other’s length.', 'Equal strings: 0.'],
    realWorld: ['Spell check suggestions, "did you mean", fuzzy search in Elasticsearch (fuzziness: AUTO), DNA alignment, record de-duplication.'],
    related: ['lcs', 'knapsack'],
  },
];
