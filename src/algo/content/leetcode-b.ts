import { randArray, randInt } from '../trace';
import type { Item } from '../types';
import { lc } from './leetcode-a';

const S = 'leetcode' as const;
const sortedRand = (r: () => number, n: number) => randArray(r, n, 1, 60).sort((a, b) => a - b);
const LAND = "t.ks(g.flatMap((row, i) => row.map((x, j) => (x !== '0' && x !== '1' ? i + ',' + j : ''))).filter(Boolean), 'found')";

export const LEETCODE_B: Item[] = [
  {
    id: 'reverse-list',
    title: 'Reverse Linked List',
    section: S,
    group: 'Linked lists',
    difficulty: 'Easy',
    summary: 'Reverse a singly linked list. Copying the values out and rebuilding works but uses O(n) memory; turning each next pointer around uses three pointers and O(1).',
    statement: ['Given the head of a singly linked list, reverse the list and return the new head.'],
    idea: ['Keep prev (the reversed part, starting empty) and cur (the rest).', 'Save next = cur.next, point cur.next back to prev, then move prev and cur one step forward.', 'When cur is null, prev is the new head.'],
    params: ['head'],
    types: ['list'],
    examples: [
      { args: [[1, 2, 3, 4, 5]], out: [5, 4, 3, 2, 1] },
      { args: [[1, 2]], out: [2, 1] },
    ],
    approaches: [
      {
        name: 'Copy values, rebuild',
        idea: 'Read the values, then prepend them into a new list.',
        time: 'O(n)',
        space: 'O(n)',
        src: `
function solve(head) {
  const vals = [];
  for (let n = head; n; n = n.next) {
    vals.push(n.val);
    t.c('steps');
  }
  let out = null;
  for (const v of vals) {
    out = { val: v, next: out };
    t.c('steps');
    t.d('Prepend ' + v + ' to the new list', { v }, t.ll('original', head, {}), t.ll('new list', out, { head: out }, { head: 'found' }));
  }
  return out;
}`,
      },
      {
        name: 'Reverse the pointers in place',
        idea: 'prev, cur, next: flip one arrow per step.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(head) {
  let prev = null;
  let cur = head;
  while (cur) {
    const next = cur.next;
    t.s('Point ' + cur.val + ' back at ' + (prev ? prev.val : 'null'), { cur: cur.val, next: next ? next.val : null, prev: prev ? prev.val : null }, t.ll('reversed part (from prev)', prev, { prev }, { prev: 'found' }), t.ll('rest (from cur)', cur, { cur, next }, { cur: 'active' }));
    cur.next = prev;
    prev = cur;
    cur = next;
    t.c('steps');
  }
  t.s('cur is null: prev is the new head', null, t.ll('reversed', prev, { head: prev }, { head: 'found' }));
  return prev;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n)],
    source: lc('reverse-linked-list', 'Reverse Linked List'),
    notes: ['Both are O(n) time, so the growth lines look alike; the in-place version needs no extra memory, which is the point of the question.', 'The recursive version (reverse the rest, then hook the head on the end) is elegant but uses O(n) stack.', 'Saving next before overwriting cur.next is the step everyone forgets once.'],
    edge: ['Empty list.', 'One node.'],
    realWorld: ['Pointer rewiring like this is how undo stacks, LRU lists and memory allocators manipulate linked structures without copying.'],
    related: ['merge-two-lists', 'reverse-string', 'lru-cache'],
  },
  {
    id: 'merge-two-lists',
    title: 'Merge Two Sorted Lists',
    section: S,
    group: 'Linked lists',
    difficulty: 'Easy',
    summary: 'Splice two sorted linked lists into one sorted list. Collecting and sorting everything is n log n; walking both lists and always taking the smaller head is n.',
    statement: ['Given the heads of two sorted linked lists, merge them into one sorted list made from their nodes and return its head.'],
    idea: ['A dummy node makes the first append the same as every other.', 'While both lists have nodes, attach the smaller head to the tail and advance that list.', 'Attach whatever is left of the other list. This is the merge step of merge sort.'],
    params: ['list1', 'list2'],
    types: ['list', 'list'],
    examples: [
      { args: [[1, 2, 4], [1, 3, 4]], out: [1, 1, 2, 3, 4, 4] },
      { args: [[], [0]], out: [0] },
    ],
    approaches: [
      {
        name: 'Collect, sort, rebuild',
        idea: 'Ignore that the inputs are sorted.',
        time: 'O((n + m) log(n + m))',
        space: 'O(n + m)',
        src: `
function solve(list1, list2) {
  const vals = [];
  for (let n = list1; n; n = n.next) vals.push(n.val);
  for (let n = list2; n; n = n.next) vals.push(n.val);
  vals.sort((a, b) => {
    t.c('comparisons');
    return a - b;
  });
  let out = null;
  for (let i = vals.length - 1; i >= 0; i--) out = { val: vals[i], next: out };
  t.s('Collected ' + vals.length + ' values, sorted them and rebuilt a list', { vals }, t.ll('merged', out, {}));
  return out;
}`,
      },
      {
        name: 'Merge with a dummy head',
        idea: 'Take the smaller head each time.',
        time: 'O(n + m)',
        space: 'O(1)',
        src: `
function solve(list1, list2) {
  const dummy = { val: 0, next: null };
  let tail = dummy;
  let a = list1;
  let b = list2;
  while (a && b) {
    t.c('comparisons');
    t.s('Compare ' + a.val + ' and ' + b.val + ': take ' + Math.min(a.val, b.val), { a: a.val, b: b.val }, t.ll('list 1', a, { a }, { a: a.val <= b.val ? 'found' : 'compare' }), t.ll('list 2', b, { b }, { b: a.val <= b.val ? 'compare' : 'found' }), t.ll('merged so far', dummy.next, { tail }, { tail: 'active' }));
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
  t.d('One list is empty: attach the rest of the other', null, t.ll('merged', dummy.next, {}));
  return dummy.next;
}`,
      },
    ],
    gen: (n, r) => [sortedRand(r, n), sortedRand(r, n)],
    source: lc('merge-two-sorted-lists', 'Merge Two Sorted Lists'),
    notes: ['Using the sortedness is the whole question: n + m comparisons at most, no extra memory.', 'Merge k Sorted Lists (company section) does the same with a min-heap of the k heads.'],
    edge: ['One or both lists empty.', 'Equal values (<= keeps it stable).'],
    realWorld: ['Merging sorted runs in external sort, merging posting lists in search engines, compaction in LSM-tree databases.'],
    related: ['merge-sort', 'merge-k-lists', 'reverse-list'],
  },
  {
    id: 'max-depth',
    title: 'Maximum Depth of Binary Tree',
    section: S,
    group: 'Trees',
    difficulty: 'Easy',
    summary: 'The number of nodes on the longest path from the root down to a leaf. One line of recursion: 1 + the deeper of the two subtrees.',
    statement: ['Given the root of a binary tree, return its maximum depth: the number of nodes along the longest path from the root to a leaf.'],
    idea: ['An empty tree has depth 0.', 'Otherwise depth = 1 + max(depth(left), depth(right)).', 'Every node is visited once: O(n) time, O(h) stack for height h. Counting levels with a BFS queue gives the same answer.'],
    params: ['root'],
    types: ['tree'],
    examples: [
      { args: [[3, 9, 20, null, null, 15, 7]], out: 3 },
      { args: [[1, null, 2]], out: 2 },
    ],
    approaches: [
      {
        name: 'Recursive DFS',
        idea: 'Depth is one more than the deeper child.',
        time: 'O(n)',
        space: 'O(h)',
        src: `
function solve(root) {
  return depth(root);

  function depth(node) {
    if (!node) return 0;
    t.push('depth(' + node.val + ')');
    t.c('nodes');
    t.s('Visit ' + node.val + ': ask both children for their depth', { node: node.val }, t.btree('tree', root, { marks: { [node.val]: 'active' }, notes: t.get('d') }));
    const d = 1 + Math.max(depth(node.left), depth(node.right));
    t.set('d', String(node.val), 'd=' + d);
    t.d('depth(' + node.val + ') = 1 + max(left, right) = ' + d, { node: node.val, d }, t.btree('tree', root, { marks: { [node.val]: 'found' }, notes: t.get('d') }));
    t.pop();
    return d;
  }
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(log n) balanced, O(n) skewed' },
    source: lc('maximum-depth-of-binary-tree', 'Maximum Depth of Binary Tree'),
    notes: ['This is the simplest example of "solve both subtrees, combine": the same shape computes size, sum, diameter and balance checks.', 'Minimum depth is not min(left, right) + 1 when one child is missing: a node with one child is not a leaf.'],
    edge: ['Empty tree: 0.', 'A skewed tree (a chain): depth n, recursion depth n.'],
    realWorld: ['Checking tree height keeps balanced trees honest (AVL rotations), and limits recursion in parsers.'],
    related: ['tree-traversals', 'level-order', 'invert-tree'],
  },
  {
    id: 'invert-tree',
    title: 'Invert Binary Tree',
    section: S,
    group: 'Trees',
    difficulty: 'Easy',
    summary: 'Mirror a binary tree: swap the left and right child of every node.',
    statement: ['Given the root of a binary tree, mirror it (every left child becomes a right child and the other way round) and return the root.'],
    idea: ['Swap the two children of the current node, then invert each subtree.', 'Pre-order, post-order or a BFS queue all work: every node needs its children swapped exactly once.'],
    params: ['root'],
    types: ['tree'],
    examples: [
      { args: [[4, 2, 7, 1, 3, 6, 9]], out: [4, 7, 2, 9, 6, 3, 1] },
      { args: [[2, 1, 3]], out: [2, 3, 1] },
    ],
    approaches: [
      {
        name: 'Recursive swap',
        idea: 'Swap the children, recurse into both.',
        time: 'O(n)',
        space: 'O(h)',
        src: `
function solve(root) {
  invert(root);
  t.s('Every node has its children swapped', null, t.btree('mirrored tree', root));
  return root;

  function invert(node) {
    if (!node) return;
    t.c('nodes');
    [node.left, node.right] = [node.right, node.left];
    t.d('Swap the children of ' + node.val, { node: node.val }, t.btree('tree', root, { marks: t.m(node.left ? { [node.left.val]: 'swap' } : {}, node.right ? { [node.right.val]: 'swap' } : {}, { [node.val]: 'active' }) }));
    invert(node.left);
    invert(node.right);
  }
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(h)' },
    source: lc('invert-binary-tree', 'Invert Binary Tree'),
    notes: ['Famous because of a 2015 tweet by the author of Homebrew who was rejected after failing it. Interviewers use it as a warm-up for recursion on trees.', 'Swapping first and then recursing (pre-order) is the cleanest; in-order would swap one subtree twice.'],
    edge: ['Empty tree.', 'One node.'],
    realWorld: ['Mirroring layouts (right-to-left languages), symmetric tree checks.'],
    related: ['max-depth', 'tree-traversals'],
  },
  {
    id: 'level-order',
    title: 'Binary Tree Level Order Traversal',
    section: S,
    group: 'Trees',
    difficulty: 'Medium',
    summary: 'List the values level by level, left to right. A queue processes the tree breadth-first; the queue size at the start of each round is the size of that level.',
    statement: ['Given the root of a binary tree, return its values level by level: a list of lists, top level first, each level from left to right.'],
    idea: ['Start with the root in a queue.', 'Each round: the queue holds exactly one level. Take that many nodes out, record their values, and push their children (the next level).'],
    params: ['root'],
    types: ['tree'],
    examples: [
      { args: [[3, 9, 20, null, null, 15, 7]], out: [[3], [9, 20], [15, 7]] },
      { args: [[1]], out: [[1]] },
    ],
    approaches: [
      {
        name: 'BFS with a queue',
        idea: 'Process the queue one level at a time.',
        time: 'O(n)',
        space: 'O(width)',
        src: `
function solve(root) {
  const out = [];
  const queue = root ? [root] : [];
  while (queue.length) {
    const size = queue.length;
    const level = [];
    for (let i = 0; i < size; i++) {
      const node = queue.shift();
      level.push(node.val);
      t.c('nodes');
      if (node.left) queue.push(node.left);
      if (node.right) queue.push(node.right);
      t.d('Level ' + out.length + ': take ' + node.val + ', queue its children', { level: out.length, node: node.val }, t.btree('tree', root, { marks: t.m(t.ks(out.flat(), 'visited'), t.ks(level, 'found'), t.ks(queue.map((q) => q.val), 'frontier'), { [node.val]: 'active' }) }), t.list('queue', queue.map((q) => q.val), 'queue'), t.list('levels', [...out, level]));
    }
    out.push(level);
  }
  return out;
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(n) (the widest level)' },
    source: lc('binary-tree-level-order-traversal', 'Binary Tree Level Order Traversal'),
    notes: ['Variants on the same loop: zigzag order (reverse every other level), right side view (last value of each level), level averages, minimum depth (stop at the first leaf).', 'A DFS that passes the depth and appends to out[depth] also works.'],
    edge: ['Empty tree: [].', 'Skewed tree: one node per level.'],
    realWorld: ['Rendering org charts or file trees level by level, finding the nearest match first (BFS).'],
    related: ['bfs', 'max-depth', 'tree-traversals'],
  },
  {
    id: 'validate-bst',
    title: 'Validate Binary Search Tree',
    section: S,
    group: 'Trees',
    difficulty: 'Medium',
    summary: 'Is every node bigger than everything in its left subtree and smaller than everything in its right? Checking only parent and child is the classic mistake; pass down the allowed range.',
    statement: ['Given the root of a binary tree, return true if it is a valid binary search tree: for every node, all values in its left subtree are strictly smaller and all values in its right subtree strictly larger.'],
    idea: ['Each node must lie in an open range (lo, hi). The root’s range is (−∞, ∞).', 'Going left narrows the upper bound to the node’s value; going right narrows the lower bound.', 'Equivalent check: an in-order traversal must be strictly increasing.'],
    params: ['root'],
    types: ['tree'],
    examples: [
      { args: [[2, 1, 3]], out: true },
      { args: [[5, 1, 4, null, null, 3, 6]], out: false, explain: '4 is in the right subtree of 5 but smaller than 5.' },
      { args: [[5, 4, 6, null, null, 3, 7]], out: false, explain: '3 is a valid child of 6 but is in the right subtree of 5: a parent-only check misses this.' },
    ],
    approaches: [
      {
        name: 'Recursion with bounds',
        idea: 'Pass the allowed (lo, hi) range down.',
        time: 'O(n)',
        space: 'O(h)',
        src: `
function solve(root) {
  return check(root, -Infinity, Infinity);

  function check(node, lo, hi) {
    if (!node) return true;
    t.push('check(' + node.val + ')');
    t.c('nodes');
    t.s('Is ' + node.val + ' strictly between ' + lo + ' and ' + hi + '?', { node: node.val, lo, hi }, t.btree('tree', root, { marks: { [node.val]: node.val > lo && node.val < hi ? 'found' : 'bad' } }));
    if (node.val <= lo || node.val >= hi) {
      t.pop();
      return false;
    }
    const ok = check(node.left, lo, node.val) && check(node.right, node.val, hi);
    t.pop();
    return ok;
  }
}`,
      },
    ],
    complexity: { best: 'O(1) (root fails)', average: 'O(n)', worst: 'O(n)', space: 'O(h)' },
    source: lc('validate-binary-search-tree', 'Validate Binary Search Tree'),
    notes: ['The third example is the trap: comparing each node only with its parent says true.', 'Use −∞/∞ (or null) as initial bounds, not the smallest integer, or a tree containing that integer fails.'],
    edge: ['Duplicates are invalid here (strict).', 'Empty tree: valid.', 'Values at the integer limits.'],
    realWorld: ['Invariant checks in data structure code and property-based tests for ordered indexes.'],
    related: ['bst', 'tree-traversals'],
  },
  {
    id: 'number-of-islands',
    title: 'Number of Islands',
    section: S,
    group: 'Graphs',
    difficulty: 'Medium',
    summary: 'Count groups of connected land cells in a grid. Scan the grid; every time you find unvisited land, count an island and flood-fill it so it is not counted again.',
    statement: ['Given a grid of "1" (land) and "0" (water), count the islands. An island is land connected up, down, left or right; the grid is surrounded by water.'],
    idea: ['Scan every cell.', 'On unvisited land: island count + 1, then DFS (or BFS) from it, marking every connected land cell as visited (here: relabelled with the island’s letter).', 'Each cell is looked at a constant number of times: O(rows × cols).'],
    params: ['grid'],
    examples: [
      { args: [['11110', '11010', '11000', '00000']], out: 1 },
      { args: [['11000', '11000', '00100', '00011']], out: 3 },
    ],
    approaches: [
      {
        name: 'Scan + DFS flood fill',
        idea: 'Count a new island, then sink all of it.',
        time: 'O(m · n)',
        space: 'O(m · n) recursion worst case',
        src: `
function solve(grid) {
  const g = grid.map((row) => row.split(''));
  let count = 0;
  for (let r = 0; r < g.length; r++) {
    for (let c = 0; c < g[0].length; c++) {
      t.c('cells');
      if (g[r][c] !== '1') continue;
      count++;
      t.s('Unvisited land at (' + r + ', ' + c + '): island ' + count + ', flood it', { r, c, count }, t.grid('grid', g, { marks: t.m(${LAND}, { [r + ',' + c]: 'active' }) }));
      flood(r, c, String.fromCharCode(64 + count));
    }
  }
  t.s('Scanned every cell: ' + count + ' island(s)', { count }, t.grid('grid', g, { marks: ${LAND} }));
  return count;

  function flood(r, c, label) {
    if (r < 0 || c < 0 || r >= g.length || c >= g[0].length || g[r][c] !== '1') return;
    g[r][c] = label;
    t.c('cells');
    t.d('Mark (' + r + ', ' + c + ') as part of island ' + label, { r, c }, t.grid('grid', g, { marks: t.m(${LAND}, { [r + ',' + c]: 'active' }) }));
    flood(r + 1, c, label);
    flood(r - 1, c, label);
    flood(r, c + 1, label);
    flood(r, c - 1, label);
  }
}`,
      },
    ],
    complexity: { best: 'O(m · n)', average: 'O(m · n)', worst: 'O(m · n)', space: 'O(m · n)' },
    maxInput: 20,
    source: lc('number-of-islands', 'Number of Islands'),
    notes: ['A grid is a graph: cells are nodes, neighbours are edges. Most grid problems are BFS or DFS underneath.', 'A grid that is all land makes the recursion m × n deep; use BFS or an explicit stack for big grids.', 'Union-find also works and handles land being added over time (Number of Islands II).'],
    edge: ['All water: 0.', 'All land: 1.', 'Diagonal cells do not connect.'],
    realWorld: ['Connected-component labelling in image processing (blobs, OCR), flood fill in paint programs, finding regions on maps.'],
    related: ['dfs', 'bfs', 'rotting-oranges', 'union-find', 'word-search'],
  },
  {
    id: 'course-schedule',
    title: 'Course Schedule',
    section: S,
    group: 'Graphs',
    difficulty: 'Medium',
    summary: 'Can you finish every course when some courses require others first? Only if the prerequisite graph has no cycle, which a topological sort detects.',
    statement: ['There are n courses numbered 0 to n − 1. A pair [a, b] means you must take b before a. Return true if it is possible to finish all courses.'],
    idea: ['Build edges b → a and count each course’s prerequisites (indegree).', 'Take every course with no remaining prerequisites; taking it lowers the count of the courses that need it.', 'If every course gets taken, there is no cycle: true. Courses stuck waiting on each other mean a cycle: false.'],
    params: ['numCourses', 'prerequisites'],
    examples: [
      { args: [2, [[1, 0]]], out: true },
      { args: [2, [[1, 0], [0, 1]]], out: false, explain: '0 needs 1 and 1 needs 0.' },
      { args: [4, [[1, 0], [2, 0], [3, 1], [3, 2]]], out: true },
    ],
    approaches: [
      {
        name: 'Kahn’s topological sort',
        idea: 'Repeatedly take a course with no remaining prerequisites.',
        time: 'O(V + E)',
        space: 'O(V + E)',
        src: `
function solve(numCourses, prerequisites) {
  const adj = Array.from({ length: numCourses }, () => []);
  const indeg = new Array(numCourses).fill(0);
  for (const [a, b] of prerequisites) {
    adj[b].push(a);
    indeg[a]++;
  }
  const queue = [];
  for (let c = 0; c < numCourses; c++) {
    if (indeg[c] === 0) queue.push(c);
  }
  let taken = 0;
  t.s('Courses with no prerequisites: ' + JSON.stringify(queue), { queue }, t.cg('courses', numCourses, prerequisites.map(([a, b]) => [b, a]), { directed: true, marks: t.ks(queue, 'frontier'), notes: { ...indeg.map((d) => 'needs ' + d) } }));
  while (queue.length) {
    const c = queue.shift();
    taken++;
    t.c('steps');
    for (const next of adj[c]) {
      indeg[next]--;
      if (indeg[next] === 0) queue.push(next);
    }
    t.d('Take course ' + c + '; courses waiting on it need one less', { c, taken }, t.cg('courses', numCourses, prerequisites.map(([a, b]) => [b, a]), { directed: true, marks: t.m(t.ks(queue, 'frontier'), { [c]: 'done' }), notes: { ...indeg.map((d) => 'needs ' + d) } }));
  }
  t.s(taken === numCourses ? 'All ' + numCourses + ' courses can be taken' : 'Only ' + taken + ' of ' + numCourses + ': the rest wait on each other in a cycle', { taken }, t.cg('courses', numCourses, prerequisites.map(([a, b]) => [b, a]), { directed: true, marks: t.ks(indeg.map((d, k) => (d > 0 ? k : -1)).filter((k) => k >= 0), 'bad') }));
  return taken === numCourses;
}`,
      },
    ],
    complexity: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)', space: 'O(V + E)' },
    source: lc('course-schedule', 'Course Schedule'),
    notes: ['Course Schedule II asks for the order itself: return the order in which the courses were taken.', 'DFS with three colours (unvisited, in progress, done) is the other standard answer: meeting an in-progress node means a cycle.'],
    edge: ['No prerequisites: true.', 'A course that requires itself: false.', 'Disconnected groups of courses.'],
    realWorld: ['Build and deploy pipelines (detect circular dependencies), package managers, spreadsheet formulas that reference each other.'],
    related: ['topological-sort', 'dfs'],
  },
  {
    id: 'word-search',
    title: 'Word Search',
    section: S,
    group: 'Backtracking',
    difficulty: 'Medium',
    summary: 'Can a word be traced through neighbouring letters of a grid without reusing a cell? Try each starting cell and backtrack whenever the next letter does not match.',
    statement: ['Given a grid of letters and a word, return true if the word can be built from letters of sequentially adjacent cells (up, down, left, right). A cell may be used only once per word.'],
    idea: ['dfs(r, c, k): does the word from letter k start at (r, c)?', 'Fail fast when the cell is outside the grid, already used, or not word[k].', 'Mark the cell as used (#), try the four neighbours for letter k + 1, then restore the letter (backtrack).'],
    params: ['board', 'word'],
    examples: [
      { args: [['ABCE', 'SFCS', 'ADEE'], 'ABCCED'], out: true },
      { args: [['ABCE', 'SFCS', 'ADEE'], 'SEE'], out: true },
      { args: [['ABCE', 'SFCS', 'ADEE'], 'ABCB'], out: false, explain: 'The B cannot be used twice.' },
    ],
    approaches: [
      {
        name: 'DFS with backtracking',
        idea: 'Match letter by letter, undo on dead ends.',
        time: 'O(m · n · 3^L)',
        space: 'O(L)',
        src: `
function solve(board, word) {
  const g = board.map((row) => row.split(''));
  for (let r = 0; r < g.length; r++) {
    for (let c = 0; c < g[0].length; c++) {
      if (dfs(r, c, 0)) return true;
    }
  }
  t.s('No starting cell spells "' + word + '"', null, t.grid('board (# = on the current path)', g));
  return false;

  function dfs(r, c, k) {
    if (k === word.length) return true;
    if (r < 0 || c < 0 || r >= g.length || c >= g[0].length || g[r][c] !== word[k]) return false;
    t.c('cells tried');
    const keep = g[r][c];
    g[r][c] = '#';
    t.d('"' + word[k] + '" matches at (' + r + ', ' + c + '); look for "' + (word[k + 1] ?? '') + '" next to it', { r, c, k }, t.grid('board (# = on the current path)', g, { marks: t.m(t.ks(g.flatMap((row, i) => row.map((x, j) => (x === '#' ? i + ',' + j : ''))).filter(Boolean), 'path'), { [r + ',' + c]: 'active' }) }));
    const found = dfs(r + 1, c, k + 1) || dfs(r - 1, c, k + 1) || dfs(r, c + 1, k + 1) || dfs(r, c - 1, k + 1);
    g[r][c] = keep;
    t.d(found ? 'The rest of the word was found from here' : 'Dead end after "' + word.slice(0, k + 1) + '": give (' + r + ', ' + c + ') back', { r, c, found }, t.grid('board (# = on the current path)', g, { marks: t.m(t.ks(g.flatMap((row, i) => row.map((x, j) => (x === '#' ? i + ',' + j : ''))).filter(Boolean), 'path'), { [r + ',' + c]: found ? 'found' : 'bad' }) }));
    return found;
  }
}`,
      },
    ],
    complexity: { best: 'O(1) (first letters match a short word)', average: 'O(m · n · 3^L)', worst: 'O(m · n · 3^L)', space: 'O(L) recursion' },
    maxInput: 10,
    source: lc('word-search', 'Word Search'),
    notes: ['3^L, not 4^L: after the first letter you never step back to the cell you came from.', 'Pruning: if the board does not contain enough of each letter of the word, return false before searching.', 'Word Search II (many words) builds a trie of the words and searches all of them in one DFS.'],
    edge: ['Word longer than the number of cells.', 'One-cell board.', 'Repeated letters that tempt you to reuse a cell.'],
    realWorld: ['Boggle and crossword solvers; the mark-try-unmark pattern is how constraint solvers explore choices.'],
    related: ['n-queens', 'trie', 'number-of-islands'],
  },
  {
    id: 'climbing-stairs',
    title: 'Climbing Stairs',
    section: S,
    group: 'Dynamic programming',
    difficulty: 'Easy',
    summary: 'Count the ways to climb n steps taking 1 or 2 at a time. The answer for n is ways(n − 1) + ways(n − 2): Fibonacci again.',
    statement: ['You climb a staircase of n steps, taking either 1 or 2 steps at a time. Return how many different ways there are to reach the top.'],
    idea: ['The last move is either a 1-step (from n − 1) or a 2-step (from n − 2), so ways(n) = ways(n − 1) + ways(n − 2), with ways(1) = 1 and ways(2) = 2.', 'Plain recursion recomputes the same values exponentially often. Building up from the bottom computes each once.'],
    params: ['n'],
    examples: [
      { args: [2], out: 2 },
      { args: [3], out: 3, explain: '1+1+1, 1+2, 2+1.' },
      { args: [5], out: 8 },
    ],
    approaches: [
      {
        name: 'Plain recursion',
        idea: 'Recurse on n − 1 and n − 2.',
        time: 'O(1.62ⁿ)',
        space: 'O(n)',
        src: `
function solve(n) {
  return ways(n);

  function ways(k) {
    t.c('calls');
    t.push('ways(' + k + ')');
    t.s('ways(' + k + ')' + (k <= 2 ? ' = ' + k + ' (base case)' : ' = ways(' + (k - 1) + ') + ways(' + (k - 2) + ')'), { k });
    if (k <= 2) {
      t.pop();
      return k;
    }
    const w = ways(k - 1) + ways(k - 2);
    t.pop();
    return w;
  }
}`,
      },
      {
        name: 'Bottom-up',
        idea: 'Keep the last two answers.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(n) {
  let a = 1;
  let b = 2;
  t.s('ways(1) = 1, ways(2) = 2', { a, b });
  if (n <= 2) return n;
  for (let k = 3; k <= n; k++) {
    [a, b] = [b, a + b];
    t.c('calls');
    t.d('ways(' + k + ') = ' + a + ' + ' + (b - a) + ' = ' + b, { k, a, b }, t.arr('last two', [a, b], { marks: { 1: 'found' } }));
  }
  return b;
}`,
      },
    ],
    gen: (n) => [n],
    sizes: [5, 10, 15, 20, 25],
    maxNumber: 25,
    source: lc('climbing-stairs', 'Climbing Stairs'),
    notes: ['Recognizing "this is Fibonacci" is the interview: write the recurrence from the last move, then remove the repeated work.', 'Allowing steps from a set S gives ways(n) = Σ ways(n − s), the same pattern as Coin Change (counting version).'],
    edge: ['n = 1.', 'Large n overflows 32-bit integers after n = 45.'],
    realWorld: ['Counting paths and combinations with a recurrence is the core of DP in billing (ways to split), scheduling and parsing.'],
    related: ['fibonacci', 'coin-change'],
  },
  {
    id: 'coin-change',
    title: 'Coin Change',
    section: S,
    group: 'Dynamic programming',
    difficulty: 'Medium',
    summary: 'The fewest coins that add up to an amount. Greedy (largest coin first) can fail; trying every combination is exponential; a table over amounts 0..A solves it in A × coins.',
    statement: ['Given coin values (unlimited supply of each) and an amount, return the fewest coins needed to make that amount, or −1 if it cannot be made.'],
    idea: ['fewest(a) = 1 + min over coins c ≤ a of fewest(a − c), with fewest(0) = 0.', 'Recursion explores every sequence of coins and repeats the same amounts over and over.', 'dp[a] for a = 1..amount, each from smaller amounts already computed: O(amount × coins).', 'Greedy fails for coins [1, 3, 4] and amount 6: greedy takes 4 + 1 + 1 (3 coins), the best is 3 + 3 (2 coins).'],
    params: ['coins', 'amount'],
    examples: [
      { args: [[1, 2, 5], 11], out: 3, explain: '5 + 5 + 1.' },
      { args: [[2], 3], out: -1 },
      { args: [[1, 3, 4], 6], out: 2, explain: '3 + 3; greedy would say 3 coins.' },
    ],
    approaches: [
      {
        name: 'Try every combination (recursion)',
        idea: 'Branch on every coin at every step.',
        time: 'O(coins^amount)',
        space: 'O(amount)',
        src: `
function solve(coins, amount) {
  const best = go(amount);
  return best === Infinity ? -1 : best;

  function go(a) {
    t.c('subproblems');
    if (a === 0) return 0;
    if (a < 0) return Infinity;
    t.push('go(' + a + ')');
    let res = Infinity;
    for (const c of coins) res = Math.min(res, go(a - c) + 1);
    t.d('Fewest coins for ' + a + ' = ' + (res === Infinity ? '∞ (impossible)' : res), { a, res });
    t.pop();
    return res;
  }
}`,
      },
      {
        name: 'Bottom-up DP',
        idea: 'dp[a] from dp[a − c] for every coin.',
        time: 'O(amount · coins)',
        space: 'O(amount)',
        src: `
function solve(coins, amount) {
  const dp = new Array(amount + 1).fill(Infinity);
  dp[0] = 0;
  for (let a = 1; a <= amount; a++) {
    for (const c of coins) {
      t.c('subproblems');
      if (c <= a && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;
    }
    t.d('dp[' + a + '] = ' + (dp[a] === Infinity ? '∞' : dp[a]) + ' coin(s)', { a }, t.arr('dp (fewest coins for each amount)', dp.map((x) => (x === Infinity ? '∞' : x)), { marks: t.m(t.ks(coins.filter((c) => c <= a).map((c) => a - c), 'compare'), { [a]: 'active' }) }));
  }
  return dp[amount] === Infinity ? -1 : dp[amount];
}`,
      },
    ],
    gen: (n) => [[1, 2, 5], n],
    sizes: [5, 10, 15, 20],
    maxNumber: 20,
    source: lc('coin-change', 'Coin Change'),
    notes: ['The recursion with a memo map is top-down DP with the same O(amount × coins) cost; the table version avoids deep recursion.', 'Coin Change II (count the ways) loops coins on the outside so each combination is counted once.', 'Greedy works only for "canonical" coin systems like 1, 2, 5, 10, 20…, which is why the examples include [1, 3, 4].'],
    edge: ['amount = 0: 0 coins.', 'Impossible amounts: −1.', 'A coin bigger than the amount.'],
    realWorld: ['Making change in vending machines and cash registers, minimum number of packages to fill an order, resource allocation with fixed sizes.'],
    related: ['knapsack', 'climbing-stairs'],
  },
  {
    id: 'max-subarray',
    title: 'Maximum Subarray (Kadane)',
    section: S,
    group: 'Dynamic programming',
    difficulty: 'Medium',
    summary: 'The contiguous stretch with the largest sum. Checking every start and end is n²; Kadane’s algorithm decides at each element whether to extend the current run or start fresh.',
    statement: ['Given an integer array, find the contiguous subarray (at least one element) with the largest sum and return that sum.'],
    idea: ['cur = best sum of a subarray ending at i. Either extend the previous one or start again at nums[i]: cur = max(nums[i], cur + nums[i]).', 'A negative running sum only hurts what follows, so dropping it is always right.', 'best = the largest cur seen. One pass, O(1) memory.'],
    params: ['nums'],
    examples: [
      { args: [[-2, 1, -3, 4, -1, 2, 1, -5, 4]], out: 6, explain: '[4, −1, 2, 1].' },
      { args: [[5, 4, -1, 7, 8]], out: 23 },
      { args: [[-3, -1, -2]], out: -1 },
    ],
    approaches: [
      {
        name: 'Every start and end',
        idea: 'For each start, extend and keep a running sum.',
        time: 'O(n²)',
        space: 'O(1)',
        src: `
function solve(nums) {
  let best = -Infinity;
  for (let i = 0; i < nums.length; i++) {
    let sum = 0;
    for (let j = i; j < nums.length; j++) {
      sum += nums[j];
      t.c('steps');
      best = Math.max(best, sum);
    }
    t.d('All subarrays starting at ' + i + ' checked; best so far ' + best, { i, best }, t.arr('nums', nums, { bars: true, marks: t.r(i, nums.length - 1, 'compare') }));
  }
  return best;
}`,
      },
      {
        name: 'Kadane’s algorithm',
        idea: 'Extend the run or restart, whichever is bigger.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(nums) {
  let cur = nums[0];
  let best = nums[0];
  let start = 0;
  t.s('Start with the first element', { cur, best }, t.arr('nums', nums, { marks: { 0: 'active' } }));
  for (let i = 1; i < nums.length; i++) {
    t.c('steps');
    if (cur + nums[i] < nums[i]) start = i;
    cur = Math.max(nums[i], cur + nums[i]);
    best = Math.max(best, cur);
    t.d((start === i ? 'Restart at ' + i + ' (the run so far was negative)' : 'Extend the run') + ': cur = ' + cur + ', best = ' + best, { i, cur, best }, t.arr('nums', nums, { marks: t.m(t.r(start, i, 'frontier'), { [i]: 'active' }) }));
  }
  return best;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, -9, 9)],
    source: lc('maximum-subarray', 'Maximum Subarray'),
    notes: ['Kadane is a DP where the table collapses to one variable: dp[i] = max(nums[i], dp[i − 1] + nums[i]).', 'To return the subarray itself, remember where the current run started (the start variable here) and where best was set.', 'Divide and conquer gives O(n log n), a common follow-up that is slower but shows another technique.'],
    edge: ['All negative: the largest single element.', 'One element.'],
    realWorld: ['Best period for a metric (largest gain over consecutive days), signal processing, the 2-D version finds the brightest rectangle in an image.'],
    related: ['best-time-stock', 'subarray-sum-k', 'product-except-self'],
  },
  {
    id: 'lis',
    title: 'Longest Increasing Subsequence',
    section: S,
    group: 'Dynamic programming',
    difficulty: 'Medium',
    summary: 'The length of the longest strictly increasing subsequence. The DP over all earlier elements is n²; keeping the smallest possible tail for each length and binary searching it is n log n.',
    statement: ['Given an integer array, return the length of the longest strictly increasing subsequence (elements in order, not necessarily next to each other).'],
    idea: ['O(n²): dp[i] = 1 + max(dp[j]) over j < i with nums[j] < nums[i].', 'O(n log n): tails[k] = the smallest tail value of any increasing subsequence of length k + 1. tails stays sorted.', 'For each x, binary search the first tail ≥ x and replace it with x (a smaller tail is never worse); if none, append x. The answer is tails.length.'],
    params: ['nums'],
    examples: [
      { args: [[10, 9, 2, 5, 3, 7, 101, 18]], out: 4, explain: 'For example 2, 3, 7, 18.' },
      { args: [[0, 1, 0, 3, 2, 3]], out: 4 },
      { args: [[7, 7, 7, 7]], out: 1 },
    ],
    approaches: [
      {
        name: 'DP over earlier elements',
        idea: 'Extend the best subsequence ending at any smaller earlier value.',
        time: 'O(n²)',
        space: 'O(n)',
        src: `
function solve(nums) {
  const dp = new Array(nums.length).fill(1);
  for (let i = 0; i < nums.length; i++) {
    for (let j = 0; j < i; j++) {
      t.c('steps');
      if (nums[j] < nums[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
    }
    t.d('Longest increasing subsequence ending at ' + nums[i] + ' has length ' + dp[i], { i }, t.arr('nums', nums, { marks: t.m(t.ks(nums.slice(0, i).map((v, j) => (v < nums[i] ? j : -1)).filter((j) => j >= 0), 'compare'), { [i]: 'active' }) }), t.arr('dp', dp, { marks: { [i]: 'found' } }));
  }
  return nums.length ? Math.max(...dp) : 0;
}`,
      },
      {
        name: 'Patience sorting (tails + binary search)',
        idea: 'Keep the smallest tail for every length.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(nums) {
  const tails = [];
  for (const x of nums) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      t.c('steps');
      if (tails[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    t.c('steps');
    t.s(lo === tails.length ? x + ' is bigger than every tail: append it, the longest length grows to ' + (lo + 1) : x + ' is a smaller tail for length ' + (lo + 1) + ': replace ' + tails[lo], { x, lo }, t.arr('tails (smallest tail for each length)', tails, { marks: { [lo]: 'compare' } }));
    tails[lo] = x;
    t.d('tails is now ' + JSON.stringify(tails), { length: tails.length }, t.arr('tails (smallest tail for each length)', tails, { marks: { [lo]: 'active' } }));
  }
  return tails.length;
}`,
      },
    ],
    gen: (n, r) => [randArray(r, n, 1, 100)],
    source: lc('longest-increasing-subsequence', 'Longest Increasing Subsequence'),
    notes: ['tails is not an actual subsequence, only the best tails per length; its length is the answer.', 'Use lower bound (first ≥ x) for strictly increasing and upper bound (first > x) for non-decreasing.', 'Box stacking, Russian doll envelopes and longest chain problems reduce to LIS.'],
    edge: ['Empty array: 0.', 'All equal: 1.', 'Strictly decreasing: 1.'],
    realWorld: ['diff algorithms (patience diff in git), ranking consistency checks, scheduling with ordering constraints.'],
    related: ['binary-search', 'lcs', 'max-subarray'],
  },
  {
    id: 'merge-intervals',
    title: 'Merge Intervals',
    section: S,
    group: 'Intervals',
    difficulty: 'Medium',
    summary: 'Combine every overlapping interval. Sort by start; then each interval either extends the last merged one or starts a new one.',
    statement: ['Given a list of intervals [start, end], merge all intervals that overlap and return the non-overlapping result, sorted by start.'],
    idea: ['After sorting by start, an interval can only overlap the last merged interval.', 'If start ≤ last end, extend: last end = max(last end, end). Otherwise start a new merged interval.', 'The sort dominates: O(n log n).'],
    params: ['intervals'],
    examples: [
      { args: [[[1, 3], [2, 6], [8, 10], [15, 18]]], out: [[1, 6], [8, 10], [15, 18]] },
      { args: [[[1, 4], [4, 5]]], out: [[1, 5]], explain: 'Touching intervals merge.' },
    ],
    approaches: [
      {
        name: 'Sort, then sweep',
        idea: 'Extend the last merged interval or start a new one.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(intervals) {
  const a = intervals.map((x) => x.slice()).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (let k = 0; k < a.length; k++) {
    const [s, e] = a[k];
    t.c('steps');
    t.s(out.length && s <= out[out.length - 1][1] ? '[' + s + ', ' + e + '] overlaps the last merged interval: extend it' : '[' + s + ', ' + e + '] starts after the last merged one: new interval', { s, e }, t.scatter('intervals (sorted, bottom) and merged (top, pink)', [...a.flatMap(([x, y], i) => [{ x, y: -i, mark: i === k ? 'active' : undefined }, { x: y, y: -i, mark: i === k ? 'active' : undefined }]), ...out.flatMap(([x, y]) => [{ x, y: 1.5, mark: 'path' }, { x: y, y: 1.5, mark: 'path' }])], { lines: [...a.map(([x, y], i) => ({ x1: x, y1: -i, x2: y, y2: -i, c: i === k ? 0 : 7 })), ...out.map(([x, y]) => ({ x1: x, y1: 1.5, x2: y, y2: 1.5, c: 1 }))] }), t.list('merged', out));
    if (out.length && s <= out[out.length - 1][1]) {
      out[out.length - 1][1] = Math.max(out[out.length - 1][1], e);
    } else {
      out.push([s, e]);
    }
  }
  t.s('Done: ' + out.length + ' merged interval(s)', null, t.list('merged', out));
  return out;
}`,
      },
    ],
    complexity: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)', space: 'O(n)' },
    source: lc('merge-intervals', 'Merge Intervals'),
    notes: ['Clarify whether touching intervals ([1, 4] and [4, 5]) count as overlapping; here they do.', 'Related: Insert Interval (one pass, already sorted), Meeting Rooms (do any overlap?), Meeting Rooms II (how many rooms: sort starts and ends, or a min-heap of end times).'],
    edge: ['One interval.', 'An interval fully inside another.', 'Unsorted input.'],
    realWorld: ['Merging calendar busy times, coalescing IP ranges or memory regions, combining time windows in monitoring dashboards.'],
    related: ['merge-sort', 'merge-two-lists'],
  },
];
