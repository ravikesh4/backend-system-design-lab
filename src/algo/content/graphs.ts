import { randInt } from '../trace';
import type { CaseDef, Item } from '../types';

const G = 'Graphs';

/** Connected random graph: a random tree plus `extra` random edges, optionally weighted 1..9. */
export function randGraph(n: number, r: () => number, extra = n, weighted = false): number[][] {
  const edges: number[][] = [];
  const seen = new Set<string>();
  const add = (u: number, v: number) => {
    const key = u < v ? `${u},${v}` : `${v},${u}`;
    if (u === v || seen.has(key)) return;
    seen.add(key);
    edges.push(weighted ? [u, v, randInt(r, 1, 9)] : [u, v]);
  };
  for (let k = 1; k < n; k++) add(randInt(r, 0, k - 1), k);
  for (let k = 0; k < extra; k++) add(randInt(r, 0, n - 1), randInt(r, 0, n - 1));
  return edges;
}
const path = (n: number) => Array.from({ length: Math.max(0, n - 1) }, (_, k) => [k, k + 1]);
const complete = (n: number) => {
  const e: number[][] = [];
  for (let u = 0; u < n; u++) for (let v = u + 1; v < n; v++) e.push([u, v]);
  return e;
};
const densityCases: CaseDef[] = [
  { label: 'Sparse: a path (E = n − 1)', why: 'Each node has at most two neighbours: about 2n steps.', make: (n) => [n, path(n), 0] },
  { label: 'Random: E ≈ 2n', why: 'A typical sparse graph.', make: (n, r) => [n, randGraph(n, r, n), 0] },
  { label: 'Dense: complete graph', why: 'Every pair is connected, E = n(n − 1)/2: the edge checks dominate, so O(V + E) becomes O(n²).', make: (n) => [n, complete(n), 0] },
];

const BFS_EX = [6, [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5]], 0];
export const GRAPHS: Item[] = [
  {
    id: 'bfs',
    title: 'Breadth-first search (BFS)',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Visit a graph level by level with a queue: first the start, then its neighbours, then theirs. Gives the shortest path in steps when edges have no weights.',
    idea: [
      'Put the start node in a queue and mark it seen.',
      'Repeatedly take the node at the front, record it, and add every neighbour not seen yet to the back of the queue.',
      'Nodes come out in order of distance from the start, so dist[v] is the fewest edges from the start to v.',
    ],
    params: ['n', 'edges', 'start'],
    examples: [
      { args: BFS_EX, out: [0, 1, 2, 3, 4, 5], explain: 'Level 0: 0. Level 1: 1, 2. Level 2: 3, 4. Level 3: 5.' },
      { args: [5, [[0, 1], [1, 2], [3, 4]], 0], out: [0, 1, 2], explain: '3 and 4 cannot be reached from 0.' },
    ],
    approaches: [
      {
        name: 'BFS with a queue',
        idea: 'First in, first out: nearest nodes first.',
        time: 'O(V + E)',
        space: 'O(V)',
        src: `
function solve(n, edges, start) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  for (const list of adj) list.sort((a, b) => a - b);
  const seen = new Array(n).fill(false);
  const dist = new Array(n).fill(-1);
  const order = [];
  const queue = [start];
  seen[start] = true;
  dist[start] = 0;
  t.s('Start at ' + start + ': mark it seen and put it in the queue', { start }, t.cg('graph', n, edges, { marks: { [start]: 'frontier' }, notes: { [start]: 'd=0' } }), t.list('queue', queue, 'queue'));
  while (queue.length) {
    const u = queue.shift();
    order.push(u);
    t.c('visits');
    t.d('Take ' + u + ' from the front of the queue (distance ' + dist[u] + ')', { u, order }, t.cg('graph', n, edges, { marks: t.m(t.ks(order), t.ks(queue, 'frontier'), { [u]: 'active' }), notes: t.m(...dist.map((d, k) => (d < 0 ? {} : { [k]: 'd=' + d }))) }), t.list('queue', queue, 'queue'));
    for (const v of adj[u]) {
      t.c('edge checks');
      if (!seen[v]) {
        seen[v] = true;
        dist[v] = dist[u] + 1;
        queue.push(v);
        t.d('Neighbour ' + v + ' is new: distance ' + dist[v] + ', add it to the back of the queue', { u, v }, t.cg('graph', n, edges, { marks: t.m(t.ks(order), t.ks(queue, 'frontier'), { [u]: 'active' }), edgeMarks: { [u + '-' + v]: 'path' }, notes: t.m(...dist.map((d, k) => (d < 0 ? {} : { [k]: 'd=' + d }))) }), t.list('queue', queue, 'queue'));
      }
    }
  }
  t.s('Queue empty: visited ' + order.length + ' of ' + n + ' nodes', { order }, t.cg('graph', n, edges, { marks: t.ks(order, 'done'), notes: t.m(...dist.map((d, k) => (d < 0 ? {} : { [k]: 'd=' + d }))) }));
  return order;
}`,
      },
    ],
    complexity: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)', space: 'O(V)' },
    cases: densityCases,
    notes: [
      'BFS finds shortest paths only when every edge costs the same. With weights use Dijkstra; with weights 0 or 1, a deque (0-1 BFS).',
      'Mark a node seen when you add it to the queue, not when you take it out, or the same node enters the queue many times.',
      'queue.shift() is O(n) in theory in JavaScript; for big graphs keep a head index instead.',
      'Interview patterns: shortest path in a grid, word ladder, rotting oranges (multi-source BFS: start with every source in the queue).',
    ],
    edge: ['Disconnected graph: unreachable nodes are never visited (dist stays −1).', 'Self-loops and duplicate edges are harmless thanks to the seen check.'],
    realWorld: ['Friend-of-friend suggestions (people within 2 hops).', 'Web crawlers by depth, peer discovery, garbage collector mark phase (some collectors).', 'Shortest route in an unweighted network (fewest hops).'],
    related: ['dfs', 'dijkstra', 'number-of-islands', 'rotting-oranges', 'level-order'],
  },
  {
    id: 'dfs',
    title: 'Depth-first search (DFS)',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Go as deep as possible along one path, then back up and try the next branch. The base of cycle detection, topological sort and connected components.',
    idea: [
      'visit(u): mark u seen, record it, then call visit(v) for every neighbour v not seen yet.',
      'The call stack remembers where to come back to; an explicit stack does the same without recursion.',
      'Every node is visited once and every edge looked at once or twice: O(V + E).',
    ],
    params: ['n', 'edges', 'start'],
    examples: [
      { args: BFS_EX, out: [0, 1, 3, 5, 4, 2], explain: '0 → 1 → 3 → 5 → 4 → 2: deep first, then back up.' },
      { args: [5, [[0, 1], [1, 2], [3, 4]], 0], out: [0, 1, 2] },
    ],
    approaches: [
      {
        name: 'Recursive DFS',
        idea: 'Recurse into each unseen neighbour.',
        time: 'O(V + E)',
        space: 'O(V) call stack',
        src: `
function solve(n, edges, start) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  for (const list of adj) list.sort((a, b) => a - b);
  const seen = new Array(n).fill(false);
  const order = [];
  visit(start);
  t.s('Back at the top: visited ' + order.length + ' of ' + n + ' nodes', { order }, t.cg('graph', n, edges, { marks: t.ks(order, 'done') }));
  return order;

  function visit(u) {
    seen[u] = true;
    order.push(u);
    t.push('visit(' + u + ')');
    t.c('visits');
    t.d('Visit ' + u + ', then go deeper before trying siblings', { u, order }, t.cg('graph', n, edges, { marks: t.m(t.ks(order), { [u]: 'active' }) }));
    for (const v of adj[u]) {
      t.c('edge checks');
      t.s(seen[v] ? 'Neighbour ' + v + ' was already visited: skip' : 'Neighbour ' + v + ' is new: go into it', { u, v }, t.cg('graph', n, edges, { marks: t.m(t.ks(order), { [u]: 'active', [v]: seen[v] ? 'visited' : 'frontier' }), edgeMarks: { [u + '-' + v]: 'compare' } }));
      if (!seen[v]) visit(v);
    }
    t.pop();
  }
}`,
      },
    ],
    complexity: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)', space: 'O(V)' },
    cases: densityCases,
    notes: [
      'BFS vs DFS: BFS gives shortest paths in steps and needs memory for a whole level; DFS needs memory for one path and is the natural fit for "explore everything", cycles and ordering.',
      'Very deep graphs (a path of 100,000 nodes) overflow the call stack; use an explicit stack.',
      'With three colours (unseen, on the current path, finished) DFS detects cycles in directed graphs: meeting a node that is on the current path means a cycle.',
    ],
    edge: ['Disconnected graph: start DFS from every unseen node to cover all components.', 'Deep recursion limits.'],
    realWorld: ['Dependency resolution and build ordering, maze solving, finding strongly connected components, garbage collector marking.'],
    related: ['bfs', 'topological-sort', 'number-of-islands', 'word-search', 'course-schedule'],
  },
  {
    id: 'dijkstra',
    title: 'Dijkstra’s shortest paths',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Shortest distances from one source when edge weights are not negative: always settle the closest unsettled node next. The heap version is what maps and routers use.',
    idea: [
      'dist[source] = 0, every other distance ∞.',
      'Pick the unsettled node u with the smallest distance. Its distance is final: any other route would go through a node that is already farther away.',
      'Relax every edge u → v: if dist[u] + w < dist[v], a shorter route to v was found.',
      'Finding the closest node by scanning costs O(V) each time (O(V²) total); a min-heap makes it O(log V) (O((V + E) log V) total).',
    ],
    params: ['n', 'edges', 'source'],
    examples: [
      { args: [5, [[0, 1, 4], [0, 2, 1], [2, 1, 2], [1, 3, 1], [2, 3, 5], [3, 4, 3]], 0], out: [0, 3, 1, 4, 7], explain: '0 → 2 → 1 (1 + 2 = 3) beats the direct edge 0 → 1 (4).' },
      { args: [3, [[0, 1, 5]], 0], out: [0, 5, -1], explain: 'Node 2 cannot be reached: −1.' },
    ],
    approaches: [
      {
        name: 'Array scan',
        idea: 'Scan all nodes to find the closest unsettled one.',
        time: 'O(V²)',
        space: 'O(V)',
        src: `
function solve(n, edges, source) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v, w] of edges) {
    adj[u].push([v, w]);
    adj[v].push([u, w]);
  }
  const dist = new Array(n).fill(Infinity);
  const done = new Array(n).fill(false);
  dist[source] = 0;
  for (let round = 0; round < n; round++) {
    let u = -1;
    for (let k = 0; k < n; k++) {
      t.c('scans');
      if (!done[k] && (u === -1 || dist[k] < dist[u])) u = k;
    }
    if (dist[u] === Infinity) break;
    done[u] = true;
    t.d('Closest unsettled node is ' + u + ' at distance ' + dist[u] + ': settle it', { round, u }, t.cg('graph', n, edges, { marks: t.m(t.ks(dist.map((d, k) => (done[k] ? k : -1)).filter((k) => k >= 0), 'done'), { [u]: 'active' }), notes: { ...dist } }));
    for (const [v, w] of adj[u]) {
      t.c('relaxations');
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        t.d('Shorter route to ' + v + ' through ' + u + ': ' + dist[v], { u, v, w }, t.cg('graph', n, edges, { marks: t.m(t.ks(dist.map((d, k) => (done[k] ? k : -1)).filter((k) => k >= 0), 'done'), { [u]: 'active', [v]: 'frontier' }), edgeMarks: { [u + '-' + v]: 'path' }, notes: { ...dist } }));
      }
    }
  }
  return dist.map((d) => (d === Infinity ? -1 : d));
}`,
      },
      {
        name: 'Min-heap',
        idea: 'Keep candidates in a min-heap keyed by distance; skip stale entries.',
        time: 'O((V + E) log V)',
        space: 'O(V + E)',
        src: `
function solve(n, edges, source) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v, w] of edges) {
    adj[u].push([v, w]);
    adj[v].push([u, w]);
  }
  const dist = new Array(n).fill(Infinity);
  dist[source] = 0;
  const heap = [[0, source]];
  while (heap.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    t.d('Pop the closest candidate: node ' + u + ' at distance ' + d, { u, d }, t.cg('graph', n, edges, { marks: { [u]: 'active' }, notes: { ...dist } }), t.list('heap [dist, node]', heap.slice().sort((a, b) => a[0] - b[0]), 'list'));
    for (const [v, w] of adj[u]) {
      t.c('relaxations');
      if (d + w < dist[v]) {
        dist[v] = d + w;
        push([dist[v], v]);
        t.d('Shorter route to ' + v + ': ' + dist[v] + ', push it on the heap', { u, v, w }, t.cg('graph', n, edges, { marks: { [u]: 'active', [v]: 'frontier' }, edgeMarks: { [u + '-' + v]: 'path' }, notes: { ...dist } }), t.list('heap [dist, node]', heap.slice().sort((a, b) => a[0] - b[0]), 'list'));
      }
    }
  }
  return dist.map((x) => (x === Infinity ? -1 : x));

  function push(x) {
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      t.c('heap steps');
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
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
        t.c('heap steps');
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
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
    gen: (n, r) => [n, randGraph(n, r, n, true), 0],
    notes: [
      'The growth table compares the two on sparse graphs (E ≈ 2V): the scan does V² work, the heap about E log V. On dense graphs (E ≈ V²) the simple scan can win.',
      'Negative edges break it: a node settled early could later get a cheaper route. Use Bellman-Ford then.',
      'The "skip stale entries" line replaces decrease-key, which JavaScript has no built-in heap for.',
      'A* is Dijkstra plus a heuristic that pulls the search toward the goal.',
    ],
    edge: ['Unreachable nodes stay ∞ (−1 here).', 'Zero-weight edges are fine; negative ones are not.', 'Several equal shortest paths.'],
    realWorld: ['Routing on maps (with A* and pre-computed shortcuts).', 'OSPF and IS-IS link-state routing protocols in networks.', 'Cheapest-fare search and network latency planning.'],
    related: ['bellman-ford', 'a-star', 'bfs', 'heap-sort'],
  },
  {
    id: 'bellman-ford',
    title: 'Bellman-Ford',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Shortest paths that allow negative edge weights: relax every edge, V − 1 times. One more round that still improves something means a negative cycle.',
    idea: [
      'A shortest path uses at most V − 1 edges. After round k, every shortest path with at most k edges is correct.',
      'So V − 1 rounds of "relax every edge" are enough. Stop early when a round changes nothing.',
      'If a further round can still shorten a distance, some cycle has negative total weight and "shortest" is undefined.',
    ],
    params: ['n', 'edges', 'source'],
    examples: [
      { args: [5, [[0, 1, 6], [0, 2, 7], [1, 2, 8], [1, 3, 5], [1, 4, -4], [2, 3, -3], [2, 4, 9], [3, 1, -2], [4, 3, 7]], 0], out: [0, 2, 7, 4, -2], explain: 'Best route to 1 is 0 → 2 → 3 → 1 = 7 − 3 − 2 = 2.' },
      { args: [3, [[0, 1, 1], [1, 2, -1], [2, 1, -1]], 0], out: 'negative cycle' },
    ],
    approaches: [
      {
        name: 'Bellman-Ford with early exit',
        idea: 'Relax all edges up to V − 1 times; one extra check finds negative cycles.',
        time: 'O(V · E)',
        space: 'O(V)',
        src: `
function solve(n, edges, source) {
  const dist = new Array(n).fill(Infinity);
  dist[source] = 0;
  for (let round = 1; round < n; round++) {
    let changed = false;
    for (const [u, v, w] of edges) {
      t.c('relaxations');
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        changed = true;
        t.d('Round ' + round + ': edge ' + u + ' → ' + v + ' (' + w + ') improves dist[' + v + '] to ' + dist[v], { round, u, v, w }, t.cg('graph', n, edges, { directed: true, marks: { [u]: 'active', [v]: 'frontier' }, edgeMarks: { [u + '-' + v]: 'path' }, notes: { ...dist } }));
      }
    }
    t.s('Round ' + round + ' done' + (changed ? '' : ': nothing changed, so every distance is final'), { round, changed }, t.cg('graph', n, edges, { directed: true, notes: { ...dist } }));
    if (!changed) break;
  }
  for (const [u, v, w] of edges) {
    t.c('relaxations');
    if (dist[u] + w < dist[v]) {
      t.s('Edge ' + u + ' → ' + v + ' can still improve after V − 1 rounds: negative cycle', { u, v }, t.cg('graph', n, edges, { directed: true, marks: { [u]: 'bad', [v]: 'bad' }, edgeMarks: { [u + '-' + v]: 'bad' }, notes: { ...dist } }));
      return 'negative cycle';
    }
  }
  return dist.map((d) => (d === Infinity ? null : d));
}`,
      },
    ],
    complexity: { best: 'O(E)', average: 'O(V · E)', worst: 'O(V · E)', space: 'O(V)' },
    cases: [
      { label: 'Best: edges in path order', why: 'One round settles everything, the second confirms it: about 3E relaxations.', make: (n) => [n, path(n).map(([u, v]) => [u, v, 1]), 0] },
      { label: 'Worst: edges in reverse path order', why: 'Each round fixes only one more node: (V − 1) · E relaxations.', make: (n) => [n, path(n).map(([u, v]) => [u, v, 1]).reverse(), 0] },
    ],
    sizes: [8, 16, 32, 64],
    notes: [
      'Slower than Dijkstra (V · E vs E log V), so use it only when weights can be negative or when you need to detect negative cycles.',
      'The order of edges changes the number of rounds, as the two cases show; the worst-case bound stays V · E.',
      'Distributed routing (RIP, distance-vector protocols) is Bellman-Ford run by every router with its neighbours.',
      'Currency arbitrage: with weights −log(rate), a negative cycle is a loop of trades that makes money.',
    ],
    edge: ['Unreachable nodes stay null.', 'A negative cycle not reachable from the source does not affect the answer.'],
    realWorld: ['Distance-vector routing (RIP).', 'Arbitrage detection in exchange rates.', 'Constraint systems (difference constraints) in schedulers and compilers.'],
    related: ['dijkstra', 'bfs'],
  },
  {
    id: 'topological-sort',
    title: 'Topological sort (Kahn’s algorithm)',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Order the tasks of a dependency graph so every task comes after the tasks it depends on. If no order exists, the graph has a cycle.',
    idea: [
      'Edge u → v means "u before v". indegree[v] counts how many tasks must finish before v.',
      'Start with every task whose indegree is 0. Take one, output it, and lower the indegree of each task that waited on it; any that drop to 0 are ready.',
      'If fewer than n tasks come out, the rest wait on each other in a cycle.',
    ],
    params: ['n', 'edges'],
    examples: [
      { args: [6, [[5, 2], [5, 0], [4, 0], [4, 1], [2, 3], [3, 1]]], out: [4, 5, 2, 0, 3, 1] },
      { args: [3, [[0, 1], [1, 2], [2, 0]]], out: [], explain: 'A cycle: no valid order.' },
    ],
    approaches: [
      {
        name: 'Kahn’s algorithm (BFS on indegrees)',
        idea: 'Repeatedly output a task with no remaining prerequisites.',
        time: 'O(V + E)',
        space: 'O(V + E)',
        src: `
function solve(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  const indeg = new Array(n).fill(0);
  for (const [u, v] of edges) {
    adj[u].push(v);
    indeg[v]++;
  }
  const queue = [];
  for (let v = 0; v < n; v++) {
    if (indeg[v] === 0) queue.push(v);
  }
  const order = [];
  t.s('Tasks with no prerequisites can start: ' + JSON.stringify(queue), { queue }, t.cg('tasks', n, edges, { directed: true, marks: t.ks(queue, 'frontier'), notes: t.m(...indeg.map((d, k) => ({ [k]: 'in=' + d }))) }), t.arr('indegree', indeg, { marks: {} }));
  while (queue.length) {
    const u = queue.shift();
    order.push(u);
    t.c('steps');
    t.d('Do task ' + u + ' and free the tasks that waited on it', { u, order }, t.cg('tasks', n, edges, { directed: true, marks: t.m(t.ks(order, 'done'), t.ks(queue, 'frontier'), { [u]: 'active' }), notes: t.m(...indeg.map((d, k) => ({ [k]: 'in=' + d }))) }), t.list('ready queue', queue, 'queue'));
    for (const v of adj[u]) {
      indeg[v]--;
      t.c('steps');
      if (indeg[v] === 0) queue.push(v);
    }
  }
  t.s(order.length === n ? 'All ' + n + ' tasks are ordered' : 'Only ' + order.length + ' of ' + n + ' tasks came out: the rest form a cycle', { order }, t.cg('tasks', n, edges, { directed: true, marks: t.m(t.ks(indeg.map((d, k) => (d > 0 ? k : -1)).filter((k) => k >= 0), 'bad'), t.ks(order, 'done')) }));
  return order.length === n ? order : [];
}`,
      },
    ],
    complexity: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)', space: 'O(V + E)' },
    cases: [
      { label: 'Sparse: one chain', why: 'E = V − 1.', make: (n) => [n, path(n)] },
      { label: 'Dense: every i → j for i < j', why: 'E = V(V − 1)/2: the edge work dominates.', make: (n) => [n, complete(n)] },
    ],
    notes: [
      'There are usually many valid orders; a priority queue instead of a plain queue gives the smallest one in dictionary order.',
      'The DFS version outputs nodes in reverse finishing order; Kahn’s version also tells you directly whether there is a cycle.',
      'This is LeetCode Course Schedule (can you finish all courses?) and Course Schedule II (give an order).',
    ],
    edge: ['Cycle: return an empty order.', 'Isolated tasks with no edges: they can go anywhere.'],
    realWorld: ['Build systems (make, Bazel), package managers (npm, apt) installing dependencies first.', 'Spreadsheet recalculation order, Airflow and other DAG schedulers, database migration order.'],
    related: ['course-schedule', 'dfs', 'bfs'],
  },
  {
    id: 'union-find',
    title: 'Union-find (disjoint set union)',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Keep track of which items are in the same group while you merge groups. With union by rank and path compression each operation is almost O(1).',
    idea: [
      'Every item points to a parent; the root of a chain names the group. find(x) follows parents to the root.',
      'union(a, b): find both roots; if they differ, hang one root under the other. The number of groups drops by one.',
      'Naive linking can build a long chain, so find becomes O(n). Union by rank (hang the shorter tree under the taller) and path compression (point every visited node straight at the root) keep trees almost flat.',
    ],
    params: ['n', 'edges'],
    examples: [
      { args: [5, [[0, 1], [1, 2], [3, 4]]], out: 2, explain: 'Groups {0, 1, 2} and {3, 4}.' },
      { args: [4, []], out: 4 },
    ],
    approaches: [
      {
        name: 'Naive union-find',
        idea: 'Link root to root with no balancing.',
        time: 'O(n) per find',
        space: 'O(n)',
        src: `
function solve(n, edges) {
  const parent = Array.from({ length: n }, (_, k) => k);
  let groups = n;
  for (const [a, b] of edges) {
    const ra = find(a);
    const rb = find(b);
    t.s('union(' + a + ', ' + b + '): roots are ' + ra + ' and ' + rb, { a, b, ra, rb, groups }, t.cg('parent links', n, parent.map((p, k) => [k, p]).filter(([k, p]) => k !== p), { directed: true, marks: { [ra]: 'active', [rb]: 'active' } }), t.arr('parent', parent, { marks: { [a]: 'compare', [b]: 'compare' } }));
    if (ra !== rb) {
      parent[ra] = rb;
      groups--;
      t.d('Different groups: hang root ' + ra + ' under ' + rb, { groups }, t.cg('parent links', n, parent.map((p, k) => [k, p]).filter(([k, p]) => k !== p), { directed: true, marks: { [rb]: 'found' }, edgeMarks: { [ra + '-' + rb]: 'path' } }), t.arr('parent', parent, { marks: { [ra]: 'swap' } }));
    }
  }
  t.s('All edges processed: ' + groups + ' group(s)', { groups }, t.cg('parent links', n, parent.map((p, k) => [k, p]).filter(([k, p]) => k !== p), { directed: true, marks: t.ks(parent.map((p, k) => (p === k ? k : -1)).filter((k) => k >= 0), 'found') }), t.arr('parent', parent, { marks: {} }));
  return groups;

  function find(x) {
    while (parent[x] !== x) {
      t.c('find steps');
      x = parent[x];
    }
    return x;
  }
}`,
      },
      {
        name: 'Union by rank + path compression',
        idea: 'Balance the trees and flatten them on every find.',
        time: 'O(α(n)) per operation',
        space: 'O(n)',
        src: `
function solve(n, edges) {
  const parent = Array.from({ length: n }, (_, k) => k);
  const rank = new Array(n).fill(0);
  let groups = n;
  for (const [a, b] of edges) {
    const ra = find(a);
    const rb = find(b);
    t.s('union(' + a + ', ' + b + '): roots are ' + ra + ' and ' + rb, { a, b, ra, rb, groups }, t.cg('parent links', n, parent.map((p, k) => [k, p]).filter(([k, p]) => k !== p), { directed: true, marks: { [ra]: 'active', [rb]: 'active' } }), t.arr('parent', parent, { marks: { [a]: 'compare', [b]: 'compare' } }), t.arr('rank', rank, { marks: {} }));
    if (ra === rb) continue;
    if (rank[ra] < rank[rb]) parent[ra] = rb;
    else if (rank[ra] > rank[rb]) parent[rb] = ra;
    else {
      parent[rb] = ra;
      rank[ra]++;
    }
    groups--;
    t.d('Merged: the shorter tree goes under the taller one', { groups }, t.cg('parent links', n, parent.map((p, k) => [k, p]).filter(([k, p]) => k !== p), { directed: true }), t.arr('parent', parent, { marks: {} }), t.arr('rank', rank, { marks: {} }));
  }
  t.s('All edges processed: ' + groups + ' group(s)', { groups }, t.cg('parent links', n, parent.map((p, k) => [k, p]).filter(([k, p]) => k !== p), { directed: true, marks: t.ks(parent.map((p, k) => (p === k ? k : -1)).filter((k) => k >= 0), 'found') }), t.arr('parent', parent, { marks: {} }));
  return groups;

  function find(x) {
    if (parent[x] !== x) {
      t.c('find steps');
      parent[x] = find(parent[x]);
    }
    return parent[x];
  }
}`,
      },
    ],
    gen: (n, r) => {
      const edges = Array.from({ length: n - 1 }, (_, k) => [0, k + 1]);
      for (let k = 0; k < n / 2; k++) edges.push([randInt(r, 0, n - 1), randInt(r, 0, n - 1)]);
      return [n, edges];
    },
    notes: [
      'The random input in the growth table starts with union(0, 1), union(0, 2), union(0, 3)…: the naive version builds one long chain and every find walks it (about n²/2 steps). The balanced version stays near n.',
      'α(n) is the inverse Ackermann function: below 5 for any input that fits in the universe.',
      'Union-find answers "are these connected?" while edges are only added. If edges are also removed, you need something else.',
    ],
    edge: ['union of two items already in one group does nothing.', 'Self-edge (a, a).'],
    realWorld: ['Kruskal’s minimum spanning tree.', 'Grouping duplicate accounts or records that share an email or phone number.', 'Image segmentation (connected pixel regions), network connectivity checks.'],
    related: ['mst', 'number-of-islands', 'dfs'],
  },
  {
    id: 'mst',
    title: 'Minimum spanning tree (Kruskal and Prim)',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Connect every node with the cheapest set of edges and no cycles. Kruskal adds the cheapest edges that join two groups; Prim grows one tree from a start node.',
    idea: [
      'Cut property: for any split of the nodes into two sides, the cheapest edge crossing the split belongs to some minimum spanning tree. Both algorithms only ever add such an edge.',
      'Kruskal: sort edges by weight; add an edge if its ends are in different groups (union-find), skip it if it would close a cycle.',
      'Prim: start at node 0; repeatedly add the cheapest edge from the tree to a node outside it.',
    ],
    params: ['n', 'edges'],
    examples: [
      { args: [4, [[0, 1, 10], [0, 2, 6], [0, 3, 5], [1, 3, 15], [2, 3, 4]]], out: 19, explain: 'Edges 2–3 (4), 0–3 (5), 0–1 (10).' },
      { args: [3, [[0, 1, 1], [1, 2, 2], [0, 2, 3]]], out: 3 },
    ],
    approaches: [
      {
        name: 'Kruskal (sort + union-find)',
        idea: 'Take edges from cheapest; skip any that would form a cycle.',
        time: 'O(E log E)',
        space: 'O(V + E)',
        src: `
function solve(n, edges) {
  const sorted = edges.slice().sort((a, b) => {
    t.c('comparisons');
    return a[2] - b[2];
  });
  const parent = Array.from({ length: n }, (_, k) => k);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  let total = 0;
  let used = 0;
  const tree = [];
  for (const [u, v, w] of sorted) {
    t.c('edge checks');
    t.s('Cheapest edge left: ' + u + '–' + v + ' with weight ' + w, { u, v, w, total }, t.cg('graph', n, edges, { edgeMarks: t.m(t.ks(tree, 'path'), { [u + '-' + v]: 'compare' }) }));
    const ru = find(u);
    const rv = find(v);
    if (ru === rv) continue;
    parent[ru] = rv;
    total += w;
    used++;
    tree.push(u + '-' + v);
    t.d('Its ends are in different groups: add it (total ' + total + ')', { total, used }, t.cg('graph', n, edges, { edgeMarks: t.ks(tree, 'path') }));
    if (used === n - 1) break;
  }
  return used === n - 1 ? total : -1;
}`,
      },
      {
        name: 'Prim (array scan)',
        idea: 'Grow one tree, always adding the cheapest edge out of it.',
        time: 'O(V²)',
        space: 'O(V²)',
        src: `
function solve(n, edges) {
  const w = Array.from({ length: n }, () => new Array(n).fill(Infinity));
  for (const [u, v, c] of edges) {
    w[u][v] = Math.min(w[u][v], c);
    w[v][u] = Math.min(w[v][u], c);
  }
  const inTree = new Array(n).fill(false);
  const best = new Array(n).fill(Infinity);
  const from = new Array(n).fill(-1);
  best[0] = 0;
  let total = 0;
  for (let round = 0; round < n; round++) {
    let u = -1;
    for (let k = 0; k < n; k++) {
      t.c('comparisons');
      if (!inTree[k] && (u === -1 || best[k] < best[u])) u = k;
    }
    if (best[u] === Infinity) return -1;
    inTree[u] = true;
    total += best[u];
    t.d(from[u] < 0 ? 'Start the tree at node ' + u : 'Cheapest edge out of the tree: ' + from[u] + '–' + u + ' (' + best[u] + '), total ' + total, { u, total }, t.cg('graph', n, edges, { marks: t.m(t.ks(inTree.map((x, k) => (x ? k : -1)).filter((k) => k >= 0), 'done'), { [u]: 'active' }), edgeMarks: t.ks(from.map((f, k) => (f >= 0 && inTree[k] ? f + '-' + k : '')), 'path'), notes: { ...best } }));
    for (let v = 0; v < n; v++) {
      t.c('comparisons');
      if (!inTree[v] && w[u][v] < best[v]) {
        best[v] = w[u][v];
        from[v] = u;
      }
    }
  }
  return total;
}`,
      },
    ],
    best: 0,
    gen: (n, r) => [n, randGraph(n, r, n, true)],
    notes: [
      'On sparse graphs (the growth table uses E ≈ 2V) Kruskal’s E log E beats this Prim’s V². On dense graphs (E close to V²) the array-scan Prim is the better one; Prim with a heap is O(E log V) for both.',
      'Ties in weight can give different trees with the same total.',
      'The tree is not a shortest-path tree: it minimizes the total cable, not the distance between two particular nodes.',
    ],
    edge: ['Disconnected graph: no spanning tree (−1 here).', 'Parallel edges between the same pair: the cheapest one counts.'],
    realWorld: ['Laying the least cable, pipe or road to connect sites.', 'Clustering (stop Kruskal early: the groups left are clusters).', 'Approximation step for the travelling salesman problem.'],
    related: ['union-find', 'dijkstra', 'k-means'],
  },
];
