import { randInt } from '../trace';
import type { Item } from '../types';
import { ascending, randWord } from './common';

const G = 'Trees';
/** Insertion order that builds a perfectly balanced BST: middle first, then the middles of each half. */
const balancedOrder = (n: number) => {
  const out: number[] = [];
  const go = (lo: number, hi: number) => {
    if (lo > hi) return;
    const mid = Math.floor((lo + hi) / 2);
    out.push(mid + 1);
    go(lo, mid - 1);
    go(mid + 1, hi);
  };
  go(0, n - 1);
  return out;
};

export const TREES: Item[] = [
  {
    id: 'bst',
    title: 'Binary search tree: insert and search',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Smaller values go left, bigger go right, so every lookup follows one path from the root. Fast when the tree is balanced, a slow linked list when values arrive sorted.',
    idea: [
      'Insert: start at the root; go left if the value is smaller, right otherwise, until you reach an empty spot.',
      'Search: the same walk; stop when you meet the value or fall off the tree.',
      'The cost is the height of the tree: about log₂ n when balanced, n when every insert goes the same way.',
      'In-order traversal (left, node, right) prints the values sorted.',
    ],
    params: ['values', 'target'],
    examples: [
      { args: [[8, 3, 10, 1, 6, 14, 4, 7, 13], 6], out: { inorder: [1, 3, 4, 6, 7, 8, 10, 13, 14], found: true } },
      { args: [[5, 2, 8], 7], out: { inorder: [2, 5, 8], found: false } },
    ],
    approaches: [
      {
        name: 'Unbalanced BST',
        idea: 'Walk down comparing values; insert at the empty spot.',
        time: 'O(h) per operation',
        space: 'O(n)',
        src: `
function solve(values, target) {
  let root = null;
  for (const v of values) {
    root = insert(root, v);
    t.d('Inserted ' + v, { v }, t.btree('BST', root, { marks: { [v]: 'found' } }));
  }
  let node = root;
  while (node) {
    t.c('comparisons');
    t.s('Search for ' + target + ': compare with ' + node.val, { target, at: node.val }, t.btree('BST', root, { marks: { [node.val]: 'compare' } }));
    if (target === node.val) break;
    node = target < node.val ? node.left : node.right;
  }
  t.s(node ? 'Found ' + target : target + ' is not in the tree', { found: !!node }, t.btree('BST', root, { marks: node ? { [node.val]: 'found' } : {} }));
  return { inorder: inorder(root, []), found: !!node };

  function insert(n, v) {
    if (!n) return { val: v, left: null, right: null };
    t.c('comparisons');
    if (v < n.val) n.left = insert(n.left, v);
    else n.right = insert(n.right, v);
    return n;
  }
  function inorder(n, out) {
    if (n) {
      inorder(n.left, out);
      out.push(n.val);
      inorder(n.right, out);
    }
    return out;
  }
}`,
      },
    ],
    complexity: { best: 'O(log n) per operation', average: 'O(log n)', worst: 'O(n)', space: 'O(n)' },
    cases: [
      { label: 'Best: balanced insert order', why: 'Middle values first: height ⌈log₂ n⌉, about n log n comparisons to build.', make: (n) => [balancedOrder(n), n] },
      { label: 'Average: random order', why: 'Random inserts give an expected height of about 2.99 log₂ n.', make: (n, r) => { const a = ascending(n); for (let i = n - 1; i > 0; i--) { const j = randInt(r, 0, i); [a[i], a[j]] = [a[j], a[i]]; } return [a, n]; } },
      { label: 'Worst: sorted insert order', why: 'Every value goes right: the tree is a chain of height n, n²/2 comparisons.', make: (n) => [ascending(n), n] },
    ],
    notes: [
      'Self-balancing trees (red-black, AVL) rotate nodes after inserts to keep the height O(log n) whatever the order. Java TreeMap and C++ std::map are red-black trees.',
      'Databases use B-trees instead: each node holds hundreds of keys, so the tree is 3 or 4 levels deep and each level is one disk page.',
      'Hash maps are O(1) on average but cannot answer "next bigger key" or range queries; ordered trees can.',
    ],
    edge: ['Duplicates: decide a side (here: right).', 'Empty tree.', 'Deleting a node with two children: replace it with its in-order successor.'],
    realWorld: ['Ordered maps and sets (TreeMap, std::map), database indexes (B-tree / B+tree), interval scheduling, in-memory leaderboards (with augmented counts).'],
    related: ['validate-bst', 'tree-traversals', 'binary-search'],
  },
  {
    id: 'tree-traversals',
    title: 'Tree traversals: pre-order, in-order, post-order',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Three ways to visit every node of a binary tree with one recursive walk. They differ only in when you record the node: before, between or after its children.',
    idea: [
      'Pre-order: node, left, right. Use it to copy or serialize a tree (the root comes first).',
      'In-order: left, node, right. On a binary search tree this is sorted order.',
      'Post-order: left, right, node. Use it when children must be handled first: deleting a tree, computing sizes or heights, evaluating an expression tree.',
    ],
    params: ['root'],
    types: ['tree'],
    examples: [
      { args: [[1, 2, 3, 4, 5, null, 6]], out: { preorder: [1, 2, 4, 5, 3, 6], inorder: [4, 2, 5, 1, 3, 6], postorder: [4, 5, 2, 6, 3, 1] } },
      { args: [[4, 2, 6, 1, 3, 5, 7]], out: { preorder: [4, 2, 1, 3, 6, 5, 7], inorder: [1, 2, 3, 4, 5, 6, 7], postorder: [1, 3, 2, 5, 7, 6, 4] }, explain: 'A BST: in-order comes out sorted.' },
    ],
    approaches: [
      {
        name: 'One recursive walk',
        idea: 'Record each node at the three moments of the walk.',
        time: 'O(n)',
        space: 'O(h) call stack',
        src: `
function solve(root) {
  const pre = [];
  const ino = [];
  const post = [];
  t.s('Start at the root', null, t.btree('tree', root));
  walk(root);
  return { preorder: pre, inorder: ino, postorder: post };

  function walk(node) {
    if (!node) return;
    t.push('walk(' + node.val + ')');
    pre.push(node.val);
    t.c('steps');
    t.d('Pre-order: record ' + node.val + ' before its children', { node: node.val }, t.btree('tree', root, { marks: t.m(t.ks(post, 'done'), { [node.val]: 'active' }) }), t.list('pre-order', pre), t.list('in-order', ino), t.list('post-order', post));
    walk(node.left);
    ino.push(node.val);
    t.d('In-order: left side finished, record ' + node.val, { node: node.val }, t.btree('tree', root, { marks: t.m(t.ks(post, 'done'), { [node.val]: 'compare' }) }), t.list('pre-order', pre), t.list('in-order', ino), t.list('post-order', post));
    walk(node.right);
    post.push(node.val);
    t.d('Post-order: both sides finished, record ' + node.val, { node: node.val }, t.btree('tree', root, { marks: t.m(t.ks(post, 'done'), { [node.val]: 'found' }) }), t.list('pre-order', pre), t.list('in-order', ino), t.list('post-order', post));
    t.pop();
  }
}`,
      },
    ],
    complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(h): log n balanced, n skewed' },
    notes: [
      'Iterative versions use an explicit stack; level order (breadth-first) uses a queue instead.',
      'Morris traversal does in-order in O(1) extra space by temporarily rewiring null right pointers.',
      'Pre-order plus in-order (with distinct values) is enough to rebuild the tree, a common follow-up.',
    ],
    edge: ['Empty tree.', 'Skewed tree: recursion depth n.'],
    realWorld: ['Serializing trees (pre-order), sorted output from a BST (in-order), freeing memory or computing folder sizes (post-order).', 'Compilers walk syntax trees in post-order to generate code.'],
    related: ['bst', 'level-order', 'max-depth', 'invert-tree'],
  },
  {
    id: 'trie',
    title: 'Trie (prefix tree)',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Store words character by character in a tree, so looking up a word or a prefix costs its length, however many words are stored. The structure behind autocomplete.',
    idea: [
      'Each node has one child per next character. A word is a path from the root; mark the node where a word ends.',
      'Insert: walk the characters, creating missing nodes. Lookup: walk the characters; falling off means "not there".',
      'Here each query answers "word" (a stored word), "prefix" (only the start of one) or "no". Scanning every word costs O(n · L) per query; the trie costs O(L).',
    ],
    params: ['words', 'queries'],
    examples: [
      { args: [['car', 'cart', 'cat', 'dog'], ['ca', 'cart', 'do', 'cow']], out: ['prefix', 'word', 'prefix', 'no'] },
      { args: [['app', 'apple'], ['app', 'appl', 'b']], out: ['word', 'prefix', 'no'] },
    ],
    approaches: [
      {
        name: 'Scan every word',
        idea: 'Compare the query with every stored word.',
        time: 'O(n · L) per query',
        space: 'O(1) extra',
        src: `
function solve(words, queries) {
  const out = [];
  for (const q of queries) {
    let res = 'no';
    for (const w of words) {
      t.c('char checks', q.length);
      t.s('Compare "' + q + '" with "' + w + '"', { q, w, res }, t.arr('words', words, { marks: { [words.indexOf(w)]: 'compare' } }));
      if (w === q) {
        res = 'word';
        break;
      }
      if (w.startsWith(q)) res = 'prefix';
    }
    out.push(res);
    t.d('"' + q + '" → ' + res, { q, res }, t.list('answers', out));
  }
  return out;
}`,
      },
      {
        name: 'Trie',
        idea: 'Build the prefix tree once, then walk one path per query.',
        time: 'O(L) per query',
        space: 'O(total characters)',
        src: `
function solve(words, queries) {
  const root = { next: {}, end: false };
  for (const w of words) {
    let node = root;
    for (const ch of w) {
      t.c('node steps');
      if (!node.next[ch]) node.next[ch] = { next: {}, end: false };
      node = node.next[ch];
    }
    node.end = true;
    t.d('Insert "' + w + '" (• marks the end of a word)', { w }, t.trie('trie', root, w, 'found'));
  }
  const out = [];
  for (const q of queries) {
    let node = root;
    for (let i = 0; i < q.length && node; i++) {
      t.c('node steps');
      t.s('Query "' + q + '": follow "' + q[i] + '"', { q, i }, t.trie('trie', root, q.slice(0, i + 1), 'compare'));
      node = node.next[q[i]];
    }
    out.push(!node ? 'no' : node.end ? 'word' : 'prefix');
    t.d('"' + q + '" → ' + out[out.length - 1], { q }, t.trie('trie', root, node ? q : '', node ? 'found' : 'bad'), t.list('answers', out));
  }
  return out;
}`,
      },
    ],
    gen: (n, r) => {
      const words = Array.from({ length: n }, () => randWord(r, randInt(r, 3, 5), 3));
      const queries = Array.from({ length: n }, (_, k) => (k % 3 === 0 ? words[randInt(r, 0, n - 1)] : k % 3 === 1 ? words[randInt(r, 0, n - 1)].slice(0, 2) : randWord(r, 3, 4)));
      return [words, queries];
    },
    notes: [
      'The growth table builds the trie inside the measured work too: the scan grows with n × n (every query against every word), the trie with n.',
      'A hash set answers "is this a word?" just as fast, but not "does any word start with this?". That is the trie’s job.',
      'Memory is the cost: one node per character. Compressed tries (radix trees) merge single-child chains.',
      'Store a count or the top suggestions in each node to make autocomplete instant.',
    ],
    edge: ['Empty query string: every non-empty word list makes it a prefix.', 'Duplicate words.', 'Upper vs lower case: normalize first.'],
    realWorld: ['Search box autocomplete, spell checkers, IP routing tables (longest-prefix match on bits), the Linux kernel radix tree, Ethereum’s Merkle Patricia trie.'],
    related: ['word-search', 'bst'],
  },
];
