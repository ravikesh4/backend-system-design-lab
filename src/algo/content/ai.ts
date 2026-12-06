import { randInt } from '../trace';
import type { Item } from '../types';

const G = 'AI and machine learning';
const randMatrix = (r: () => number, n: number, d: number) => Array.from({ length: n }, () => Array.from({ length: d }, () => randInt(r, -3, 3)));
/** Random game tree: branching 3, `depth` levels, leaves −9..9. */
const gameTree = (r: () => number, depth: number): unknown => (depth === 0 ? randInt(r, -9, 9) : Array.from({ length: 3 }, () => gameTree(r, depth - 1)));
const ROUND1 = '(x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v)))';

const KNN_PTS = [[1, 1], [2, 1], [1, 2], [6, 6], [7, 6], [6, 7], [2, 2.5]];
const KNN_LBL = ['A', 'A', 'A', 'B', 'B', 'B', 'A'];
const knnPlot = (sel: string) =>
  `t.scatter('points (? is the query)', [...points.map((p, j) => ({ x: p[0], y: p[1], c: labels[j] === labels[0] ? 0 : 1, label: labels[j], mark: ${sel}.some((x) => x.i === j) ? 'found' : undefined })), { x: query[0], y: query[1], mark: 'active', label: '?' }], { lines: ${sel}.map((x) => ({ x1: query[0], y1: query[1], x2: points[x.i][0], y2: points[x.i][1], dash: true })) })`;

export const AI_ML: Item[] = [
  {
    id: 'k-means',
    title: 'k-means clustering',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Split points into k groups without labels: assign each point to its nearest centre, move each centre to the mean of its points, repeat until nothing changes.',
    idea: [
      'Start with k centres (here: the first k points; k-means++ picks spread-out starting points in practice).',
      'Assignment step: each point joins the cluster of its nearest centre.',
      'Update step: each centre moves to the average of its points.',
      'Repeat. Each round can only lower the total squared distance, so it stops, but possibly at a local best that depends on the start.',
    ],
    params: ['points', 'k', 'iterations'],
    examples: [
      { args: [[[1, 1], [1.5, 2], [3, 4], [5, 7], [3.5, 5], [4.5, 5], [3.5, 4.5]], 2, 10], out: [0, 0, 1, 1, 1, 1, 1] },
      { args: [[[0, 0], [0, 1], [10, 10], [10, 11]], 2, 10], out: [0, 0, 1, 1] },
    ],
    approaches: [
      {
        name: 'Lloyd’s algorithm',
        idea: 'Alternate assignment and update steps until stable.',
        time: 'O(n · k · iterations)',
        space: 'O(n + k)',
        src: `
function solve(points, k, iterations) {
  const cent = points.slice(0, k).map((p) => p.slice());
  const assign = new Array(points.length).fill(-1);
  t.s('Start with the first ' + k + ' points as the centres', { k }, t.scatter('points and centres', [...points.map((p) => ({ x: p[0], y: p[1] })), ...cent.map((c, j) => ({ x: c[0], y: c[1], mark: 'pivot', label: 'C' + j }))]));
  for (let it = 1; it <= iterations; it++) {
    let changed = false;
    for (let i = 0; i < points.length; i++) {
      let best = 0;
      for (let c = 1; c < k; c++) {
        t.c('distance checks');
        if (dist(points[i], cent[c]) < dist(points[i], cent[best])) best = c;
      }
      if (assign[i] !== best) {
        assign[i] = best;
        changed = true;
      }
    }
    t.s('Round ' + it + ': every point joins its nearest centre' + (changed ? '' : '. Nothing changed, so stop'), { it, changed, assign }, t.scatter('points and centres', [...points.map((p, i) => ({ x: p[0], y: p[1], c: assign[i] })), ...cent.map((c, j) => ({ x: c[0], y: c[1], mark: 'pivot', label: 'C' + j }))], { lines: points.map((p, i) => ({ x1: p[0], y1: p[1], x2: cent[assign[i]][0], y2: cent[assign[i]][1], c: assign[i], dash: true })) }));
    if (!changed) break;
    for (let c = 0; c < k; c++) {
      const members = points.filter((_, i) => assign[i] === c);
      if (members.length) cent[c] = [mean(members.map((p) => p[0])), mean(members.map((p) => p[1]))];
      t.d('Centre C' + c + ' moves to the mean of its ' + members.length + ' points: (' + cent[c][0].toFixed(2) + ', ' + cent[c][1].toFixed(2) + ')', { c }, t.scatter('points and centres', [...points.map((p, i) => ({ x: p[0], y: p[1], c: assign[i] })), ...cent.map((q, j) => ({ x: q[0], y: q[1], mark: j === c ? 'active' : 'pivot', label: 'C' + j }))]));
    }
  }
  return assign;

  function dist(a, b) {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  }
  function mean(xs) {
    return xs.reduce((s, x) => s + x, 0) / xs.length;
  }
}`,
      },
    ],
    complexity: { best: 'O(n · k) (stable after one round)', average: 'O(n · k · i)', worst: 'exponential rounds in contrived cases', space: 'O(n + k)' },
    maxInput: 30,
    notes: [
      'You choose k. The elbow method (plot total distance against k) or silhouette scores help pick it.',
      'Different starting centres can give different clusters; run several times or use k-means++ starts.',
      'It assumes round clusters of similar size. DBSCAN finds odd shapes and noise; Gaussian mixtures give soft assignments.',
      'Scale the features first: a feature measured in thousands drowns one measured in single digits.',
    ],
    edge: ['A centre that loses all its points (here it stays where it was).', 'k larger than the number of distinct points.', 'Ties in distance.'],
    realWorld: ['Customer segmentation, colour quantization (reduce an image to k colours), grouping similar documents, and vector-database indexes (IVF splits the vectors into k-means clusters and searches only the nearest ones).'],
    related: ['knn', 'cosine-top-k', 'mst'],
  },
  {
    id: 'knn',
    title: 'k-nearest neighbours (classification)',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Label a new point by asking its k closest labelled points to vote. No training at all; all the work happens at query time.',
    idea: [
      'Compute the distance from the query to every labelled point.',
      'Take the k smallest distances. Sorting everything costs O(n log n); keeping only the best k as you go costs O(n · k), better when k is small.',
      'The most common label among those k wins (ties: the label that sorts first).',
    ],
    params: ['points', 'labels', 'query', 'k'],
    examples: [
      { args: [KNN_PTS, KNN_LBL, [3, 3], 3], out: 'A' },
      { args: [KNN_PTS, KNN_LBL, [5, 5], 3], out: 'B' },
    ],
    approaches: [
      {
        name: 'Sort all distances',
        idea: 'Compute every distance, sort, take the first k.',
        time: 'O(n log n)',
        space: 'O(n)',
        src: `
function solve(points, labels, query, k) {
  const scored = points.map((p, i) => {
    t.c('distances');
    return { i, d: Math.hypot(p[0] - query[0], p[1] - query[1]) };
  });
  scored.sort((a, b) => {
    t.c('comparisons');
    return a.d - b.d || a.i - b.i;
  });
  const nearest = scored.slice(0, k);
  t.s('The ' + k + ' nearest points after sorting all ' + points.length, { nearest: nearest.map((x) => x.i) }, ${knnPlot('nearest')});
  const votes = {};
  for (const { i } of nearest) votes[labels[i]] = (votes[labels[i]] ?? 0) + 1;
  let best = null;
  for (const label of Object.keys(votes).sort()) {
    if (best === null || votes[label] > votes[best]) best = label;
  }
  t.s('Votes ' + JSON.stringify(votes) + ': the answer is ' + best, { best }, t.map('votes', votes, best));
  return best;
}`,
      },
      {
        name: 'Keep the best k',
        idea: 'Insert each point into a short sorted list of the best k so far.',
        time: 'O(n · k)',
        space: 'O(k)',
        src: `
function solve(points, labels, query, k) {
  const best = [];
  for (let i = 0; i < points.length; i++) {
    t.c('distances');
    const d = Math.hypot(points[i][0] - query[0], points[i][1] - query[1]);
    let pos = best.length;
    while (pos > 0) {
      t.c('comparisons');
      const prev = best[pos - 1];
      if (prev.d < d || (prev.d === d && prev.i < i)) break;
      pos--;
    }
    if (pos < k) {
      best.splice(pos, 0, { i, d });
      if (best.length > k) best.pop();
    }
    t.s('Point ' + i + ' at distance ' + d.toFixed(2) + (pos < k ? ' enters the best ' + k : ' is not among the best ' + k), { i, d, kept: best.map((x) => x.i) }, ${knnPlot('best')});
  }
  const votes = {};
  for (const { i } of best) votes[labels[i]] = (votes[labels[i]] ?? 0) + 1;
  let winner = null;
  for (const label of Object.keys(votes).sort()) {
    if (winner === null || votes[label] > votes[winner]) winner = label;
  }
  t.s('Votes ' + JSON.stringify(votes) + ': the answer is ' + winner, { winner }, t.map('votes', votes, winner));
  return winner;
}`,
      },
    ],
    gen: (n, r) => [Array.from({ length: n }, () => [randInt(r, 0, 20), randInt(r, 0, 20)]), Array.from({ length: n }, () => (r() < 0.5 ? 'A' : 'B')), [randInt(r, 0, 20), randInt(r, 0, 20)], 3],
    metric: 'comparisons',
    notes: [
      'The growth table counts comparisons with k = 3: sorting grows like n log n, the best-k list like 3n.',
      'Real systems with millions of points use approximate nearest neighbour indexes (HNSW graphs, IVF clusters, k-d trees in low dimensions) instead of scanning everything.',
      'Odd k avoids ties between two classes. Weighting votes by 1/distance helps when neighbours are at very different distances.',
      'Scale features, or one feature dominates the distance.',
    ],
    edge: ['k larger than the number of points.', 'Equal distances (broken by index here).', 'Ties in the vote.'],
    realWorld: ['Recommendation ("people like you bought…"), retrieval in RAG systems (nearest document vectors), anomaly detection, image search.'],
    related: ['cosine-top-k', 'k-means', 'k-closest-points'],
  },
  {
    id: 'linear-regression',
    title: 'Linear regression: gradient descent vs closed form',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Fit the line y = w·x + b that minimizes the mean squared error. Gradient descent takes small downhill steps (how neural networks learn); least squares solves it directly.',
    idea: [
      'Loss = average of (w·xᵢ + b − yᵢ)². It is a bowl-shaped function of w and b.',
      'Gradient descent: compute the slope of the loss (the gradient) and step against it: w ← w − lr · ∂loss/∂w, b ← b − lr · ∂loss/∂b. Repeat for some epochs.',
      'Closed form: for one input feature, w = Σ(x − x̄)(y − ȳ) / Σ(x − x̄)² and b = ȳ − w·x̄. One pass, exact.',
      'Too large a learning rate overshoots and diverges; too small crawls.',
    ],
    params: ['xs', 'ys', 'lr', 'epochs'],
    examples: [
      { args: [[1, 2, 3, 4, 5], [3, 5, 7, 9, 11], 0.05, 500], out: [2, 1], explain: 'The data is exactly y = 2x + 1.' },
      { args: [[0, 1, 2, 3], [1, 3, 2, 5], 0.1, 300], out: [1.1, 1.1] },
    ],
    approaches: [
      {
        name: 'Gradient descent',
        idea: 'Step downhill on the loss for a number of epochs.',
        time: 'O(n · epochs)',
        space: 'O(1)',
        src: `
function solve(xs, ys, lr, epochs) {
  const n = xs.length;
  let w = 0;
  let b = 0;
  for (let e = 1; e <= epochs; e++) {
    let gw = 0;
    let gb = 0;
    for (let i = 0; i < n; i++) {
      const err = w * xs[i] + b - ys[i];
      gw += (2 / n) * err * xs[i];
      gb += (2 / n) * err;
      t.c('gradient terms');
    }
    w -= lr * gw;
    b -= lr * gb;
    t.d('Epoch ' + e + ': w = ' + w.toFixed(3) + ', b = ' + b.toFixed(3) + ', loss = ' + (xs.reduce((s, x, i) => s + (w * x + b - ys[i]) ** 2, 0) / n).toFixed(4), { e, w, b, gw, gb }, t.scatter('data and the current line', xs.map((x, i) => ({ x, y: ys[i] })), { eq: [{ a: w, b: -1, c: b }] }));
  }
  return [Math.round(w * 100) / 100, Math.round(b * 100) / 100];
}`,
      },
      {
        name: 'Closed form (least squares)',
        idea: 'Solve for w and b directly from the means.',
        time: 'O(n)',
        space: 'O(1)',
        src: `
function solve(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    t.c('terms');
    t.d('Add point ' + i + ': Σ(x − x̄)(y − ȳ) = ' + sxy.toFixed(3) + ', Σ(x − x̄)² = ' + sxx.toFixed(3), { i, mx, my, sxy, sxx }, t.scatter('data', xs.map((x, k) => ({ x, y: ys[k], mark: k === i ? 'active' : undefined }))));
  }
  const w = sxy / sxx;
  const b = my - w * mx;
  t.s('w = ' + w.toFixed(3) + ', b = ' + b.toFixed(3), { w, b }, t.scatter('data and the fitted line', xs.map((x, k) => ({ x, y: ys[k] })), { eq: [{ a: w, b: -1, c: b }] }));
  return [Math.round(w * 100) / 100, Math.round(b * 100) / 100];
}`,
      },
    ],
    best: 1,
    norm: ROUND1,
    maxInput: 30,
    maxNumber: 2000,
    notes: [
      'Why learn gradient descent if a formula exists? The formula needs a matrix inverse that costs O(d³) for d features and does not exist for neural networks. Gradient descent works for any differentiable model, one small step at a time.',
      'Stochastic and mini-batch gradient descent use a few examples per step instead of all n: noisier, far cheaper per step, and the way every large model is trained.',
      'Try lr = 0.2 on the first example: the steps overshoot and w and b blow up. That is divergence.',
    ],
    edge: ['All x equal: the slope is undefined (division by zero in the closed form).', 'Unscaled features make gradient descent slow.'],
    realWorld: ['Forecasting and trend lines, the last layer of many neural networks, and the training loop of every deep learning framework (the same update rule with automatic gradients).'],
    related: ['perceptron', 'attention'],
  },
  {
    id: 'perceptron',
    title: 'Perceptron (a single neuron)',
    section: 'algorithms',
    group: G,
    difficulty: 'Easy',
    summary: 'Learn a straight line that separates two classes: predict with the sign of w·x + b, and when a prediction is wrong, nudge the line toward the right side of that point.',
    idea: [
      'Prediction: +1 if w₁x + w₂y + b ≥ 0, else −1.',
      'For each training point that is misclassified: w ← w + label · point, b ← b + label. Correct points change nothing.',
      'If the classes can be separated by a line, this stops after a finite number of mistakes (the perceptron convergence theorem).',
    ],
    params: ['points', 'labels', 'epochs'],
    examples: [
      { args: [[[4, 5], [5, 4], [6, 6], [3, 5], [1, 1], [2, 1], [1, 3], [2, 2]], [1, 1, 1, 1, -1, -1, -1, -1], 20], out: [1, 1, 1, 1, -1, -1, -1, -1] },
      { args: [[[0, 0], [0, 1], [3, 3], [4, 3]], [-1, -1, 1, 1], 20], out: [-1, -1, 1, 1] },
    ],
    approaches: [
      {
        name: 'Perceptron learning rule',
        idea: 'Update the weights only on mistakes.',
        time: 'O(n · epochs)',
        space: 'O(1)',
        src: `
function solve(points, labels, epochs) {
  let w1 = 0;
  let w2 = 0;
  let b = 0;
  for (let e = 1; e <= epochs; e++) {
    let mistakes = 0;
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i];
      t.c('predictions');
      const guess = w1 * x + w2 * y + b >= 0 ? 1 : -1;
      t.s('Point (' + x + ', ' + y + ') is ' + labels[i] + '; the line predicts ' + guess, { e, i, w1, w2, b }, t.scatter('points and the decision line', points.map((p, k) => ({ x: p[0], y: p[1], c: labels[k] > 0 ? 0 : 1, mark: k === i ? (guess === labels[i] ? 'found' : 'bad') : undefined })), { eq: [{ a: w1, b: w2, c: b }] }));
      if (guess !== labels[i]) {
        w1 += labels[i] * x;
        w2 += labels[i] * y;
        b += labels[i];
        mistakes++;
        t.d('Wrong: move the line toward the correct side of this point', { w1, w2, b }, t.scatter('points and the decision line', points.map((p, k) => ({ x: p[0], y: p[1], c: labels[k] > 0 ? 0 : 1, mark: k === i ? 'active' : undefined })), { eq: [{ a: w1, b: w2, c: b }] }));
      }
    }
    t.s('Epoch ' + e + ': ' + mistakes + ' mistake(s)' + (mistakes ? '' : ', every point is on the right side'), { e, mistakes });
    if (mistakes === 0) break;
  }
  return points.map(([x, y]) => (w1 * x + w2 * y + b >= 0 ? 1 : -1));
}`,
      },
    ],
    complexity: { best: 'O(n) (already separated)', average: 'O(n · epochs)', worst: 'never stops without the epoch limit if the classes overlap', space: 'O(1)' },
    maxInput: 30,
    notes: [
      'A neural network is many of these stacked, with a smooth activation (sigmoid, ReLU) instead of the hard sign so gradients can flow.',
      'Logistic regression is the smooth version: it outputs a probability and is trained with gradient descent on log loss.',
      'A single perceptron cannot learn XOR: no straight line separates (0,0),(1,1) from (0,1),(1,0). That limit led to multi-layer networks.',
    ],
    edge: ['Classes that overlap: it keeps changing until the epoch limit.', 'Points exactly on the line count as +1 here.'],
    realWorld: ['The building block of neural networks; linear classifiers for spam filtering and click prediction.'],
    related: ['linear-regression', 'knn'],
  },
  {
    id: 'cosine-top-k',
    title: 'Vector search: top-k by cosine similarity',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Find the k documents whose embedding vectors point most in the same direction as the query vector. The retrieval step behind semantic search and RAG.',
    idea: [
      'cosine(a, b) = (a · b) / (|a| · |b|): 1 means the same direction, 0 unrelated, −1 opposite. Length does not matter.',
      'Score every document against the query (n · d multiplications).',
      'Selecting the top k: sorting all scores costs O(n log n); keeping a small sorted list of the best k costs O(n · k), which wins for small k.',
    ],
    params: ['query', 'docs', 'k'],
    examples: [
      { args: [[1, 1], [[1, 0], [0, 1], [2, 2], [-1, -1], [3, 1]], 2], out: [2, 4], explain: '[2, 2] points exactly like the query; [3, 1] is next.' },
      { args: [[1, 0, 0], [[0, 1, 0], [1, 1, 0], [5, 0, 0]], 1], out: [2] },
    ],
    approaches: [
      {
        name: 'Score all, sort',
        idea: 'Sort every document by score.',
        time: 'O(n · d + n log n)',
        space: 'O(n)',
        src: `
function solve(query, docs, k) {
  const scores = docs.map((doc) => cosine(query, doc));
  const order = docs.map((_, i) => i);
  order.sort((a, b) => {
    t.c('comparisons');
    return scores[b] - scores[a] || a - b;
  });
  const top = order.slice(0, k);
  t.s('Sorted all ' + docs.length + ' scores; the top ' + k + ' are ' + JSON.stringify(top), { top }, t.arr('scores', scores.map((s) => Math.round(s * 1000) / 1000), { marks: t.ks(top, 'found') }), t.scatter('vectors (first two dimensions)', [{ x: 0, y: 0, label: '0' }, { x: query[0], y: query[1], mark: 'active', label: 'q' }, ...docs.map((d, i) => ({ x: d[0], y: d[1], label: String(i), mark: top.includes(i) ? 'found' : undefined }))], { lines: docs.map((d, i) => ({ x1: 0, y1: 0, x2: d[0], y2: d[1], c: top.includes(i) ? 2 : 7, dash: !top.includes(i) })) }));
  return top;

  function cosine(a, b) {
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    t.c('multiplications', 3 * a.length);
    return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
  }
}`,
      },
      {
        name: 'Score all, keep the best k',
        idea: 'Insert each score into a sorted list of at most k.',
        time: 'O(n · d + n · k)',
        space: 'O(k)',
        src: `
function solve(query, docs, k) {
  const best = [];
  for (let i = 0; i < docs.length; i++) {
    const s = cosine(query, docs[i]);
    let pos = best.length;
    while (pos > 0) {
      t.c('comparisons');
      if (best[pos - 1].s >= s) break;
      pos--;
    }
    if (pos < k) {
      best.splice(pos, 0, { i, s });
      if (best.length > k) best.pop();
    }
    t.s('Document ' + i + ' scores ' + s.toFixed(3) + (pos < k ? ': it enters the top ' + k : ': not in the top ' + k), { i, s, top: best.map((x) => x.i) }, t.list('top ' + k + ' so far [doc, score]', best.map((x) => [x.i, Math.round(x.s * 1000) / 1000])), t.scatter('vectors (first two dimensions)', [{ x: 0, y: 0, label: '0' }, { x: query[0], y: query[1], mark: 'active', label: 'q' }, ...docs.map((d, j) => ({ x: d[0], y: d[1], label: String(j), mark: j === i ? 'compare' : best.some((x) => x.i === j) ? 'found' : undefined }))], { lines: [{ x1: 0, y1: 0, x2: query[0], y2: query[1], c: 1 }, { x1: 0, y1: 0, x2: docs[i][0], y2: docs[i][1], c: 3, dash: true }] }));
  }
  return best.map((x) => x.i);

  function cosine(a, b) {
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    t.c('multiplications', 3 * a.length);
    return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
  }
}`,
      },
    ],
    gen: (n, r) => [[randInt(r, 1, 5), randInt(r, 1, 5), randInt(r, -2, 2), randInt(r, -2, 2)], Array.from({ length: n }, () => [randInt(r, -5, 5), randInt(r, -5, 5), randInt(r, -5, 5), randInt(r, -5, 5)]), 3],
    metric: 'comparisons',
    notes: [
      'The growth table counts only the selection work (comparisons) with k = 3; scoring costs the same n · d in both.',
      'Normalize every vector to length 1 once, and cosine becomes a plain dot product.',
      'At millions of vectors, exact scanning is too slow; vector databases use approximate indexes (HNSW graphs, IVF clusters, product quantization) that check a small fraction of the vectors and accept missing a few true neighbours.',
      'Ties are broken by document index here, so both approaches return the same order.',
    ],
    edge: ['A zero vector (its cosine is undefined; treated as 0 here).', 'k larger than the number of documents.', 'Vectors of different lengths (dimensions) are a bug.'],
    realWorld: ['Semantic search and RAG retrieval, "more like this" recommendations, duplicate detection with embeddings, face and image search.'],
    related: ['knn', 'k-means', 'top-k-frequent', 'attention'],
  },
  {
    id: 'pagerank',
    title: 'PageRank',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Rank pages by how likely a random surfer is to be on them: a page is important if important pages link to it. Computed by repeating one simple update.',
    idea: [
      'Every page starts with rank 1/n.',
      'Each round, every page shares its rank equally among the pages it links to. A page with no outgoing links shares with everyone.',
      'Damping d = 0.85: with probability 0.15 the surfer jumps to a random page, so every page gets (1 − d)/n.',
      'After enough rounds the ranks stop changing (they converge to the stationary distribution of the random walk).',
    ],
    params: ['n', 'edges', 'iterations'],
    examples: [
      { args: [4, [[0, 1], [0, 2], [1, 2], [2, 0], [3, 2]], 40], out: [0.373, 0.196, 0.394, 0.038], explain: 'Page 2 has three incoming links and ranks first; page 0 gets all of page 2’s share.' },
      { args: [3, [[0, 1], [1, 2], [2, 0]], 30], out: [0.333, 0.333, 0.333], explain: 'A cycle: everyone is equal.' },
    ],
    approaches: [
      {
        name: 'Power iteration',
        idea: 'Repeat the share-your-rank update.',
        time: 'O((V + E) · iterations)',
        space: 'O(V)',
        src: `
function solve(n, edges, iterations) {
  const out = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  const d = 0.85;
  let rank = new Array(n).fill(1 / n);
  t.s('Every page starts with rank 1/' + n, { d }, t.cg('links', n, edges, { directed: true, notes: { ...rank.map((x) => x.toFixed(3)) } }));
  for (let it = 1; it <= iterations; it++) {
    const next = new Array(n).fill((1 - d) / n);
    for (let u = 0; u < n; u++) {
      if (out[u].length === 0) {
        for (let v = 0; v < n; v++) next[v] += (d * rank[u]) / n;
        t.c('updates', n);
      } else {
        for (const v of out[u]) next[v] += (d * rank[u]) / out[u].length;
        t.c('updates', out[u].length);
      }
    }
    rank = next;
    t.d('Round ' + it + ': each page shared its rank along its links', { it }, t.cg('links', n, edges, { directed: true, marks: { [rank.indexOf(Math.max(...rank))]: 'found' }, notes: { ...rank.map((x) => x.toFixed(3)) } }), t.arr('rank', rank.map((x) => Math.round(x * 1000) / 1000), { bars: true, marks: { [rank.indexOf(Math.max(...rank))]: 'found' } }));
  }
  return rank.map((x) => Math.round(x * 1000) / 1000);
}`,
      },
    ],
    complexity: { best: 'O(V + E) per round', average: 'about 50 rounds for the web graph', worst: 'slow convergence when d is close to 1', space: 'O(V)' },
    notes: [
      'Page 2 in the first example has the most incoming links and gets the highest rank; page 3 has none and gets only the random-jump share.',
      'The ranks always add up to 1: it is a probability distribution.',
      'The same idea ranks people in social graphs, papers by citations, and important functions in a call graph.',
    ],
    edge: ['Pages with no outgoing links (dangling nodes) would leak rank; here they share it with every page.', 'Disconnected groups of pages.'],
    realWorld: ['Google’s original ranking signal, Twitter’s "who to follow" (personalized PageRank), fraud detection on transaction graphs, keyword extraction (TextRank).'],
    related: ['bfs', 'topological-sort'],
  },
  {
    id: 'minimax',
    title: 'Minimax with alpha-beta pruning',
    section: 'algorithms',
    group: G,
    difficulty: 'Hard',
    summary: 'Choose the best move in a two-player game by assuming the opponent also plays their best. Alpha-beta skips branches that cannot change the decision.',
    idea: [
      'The tree alternates levels: the max player picks the child with the highest value, the min player the lowest. Leaves are scored positions.',
      'Plain minimax evaluates every leaf: bᵈ for branching b and depth d.',
      'Alpha = the best value max can already guarantee, beta = the best min can guarantee. When alpha ≥ beta at a node, the remaining children cannot matter: prune them.',
      'With good move ordering, alpha-beta looks at about b^(d/2) leaves, so it can search twice as deep in the same time.',
    ],
    params: ['tree'],
    examples: [
      { args: [[[3, 5], [6, 9], [1, 2], [0, -1]]], out: 6, explain: 'The min player picks 3, 6, 1, −1 in the four branches; max takes 6.' },
      { args: [[[[3, 12], [8, 2]], [[4, 6], [14, 5]]]], out: 8 },
    ],
    approaches: [
      {
        name: 'Plain minimax',
        idea: 'Evaluate every leaf.',
        time: 'O(bᵈ)',
        space: 'O(d)',
        src: `
function solve(tree) {
  const value = minimax(tree, true, 'r');
  t.s('The max player can guarantee ' + value, { value }, t.nested('game tree (max, min, max…)', tree, { labels: t.get('value'), marks: t.m(t.get('mark'), { r: 'found' }) }));
  return value;

  function minimax(node, isMax, path) {
    if (!Array.isArray(node)) {
      t.c('leaves evaluated');
      t.set('mark', path, 'visited');
      return node;
    }
    let best = isMax ? -Infinity : Infinity;
    for (let i = 0; i < node.length; i++) {
      const v = minimax(node[i], !isMax, path + '.' + i);
      best = isMax ? Math.max(best, v) : Math.min(best, v);
      t.set('value', path, best);
      t.d((isMax ? 'Max' : 'Min') + ' node: child ' + i + ' is worth ' + v + ', best so far ' + best, { isMax, i, v, best }, t.nested('game tree (max, min, max…)', tree, { labels: t.get('value'), marks: t.m(t.get('mark'), { [path]: 'active', [path + '.' + i]: 'compare' }) }));
    }
    t.set('mark', path, 'done');
    return best;
  }
}`,
      },
      {
        name: 'Alpha-beta pruning',
        idea: 'Skip children once alpha ≥ beta.',
        time: 'O(b^(d/2)) best, O(bᵈ) worst',
        space: 'O(d)',
        src: `
function solve(tree) {
  const value = ab(tree, true, -Infinity, Infinity, 'r');
  t.s('The max player can guarantee ' + value + ' (greyed branches were never looked at)', { value }, t.nested('game tree (max, min, max…)', tree, { labels: t.get('value'), marks: t.m(t.get('mark'), { r: 'found' }) }));
  return value;

  function ab(node, isMax, alpha, beta, path) {
    if (!Array.isArray(node)) {
      t.c('leaves evaluated');
      t.set('mark', path, 'visited');
      return node;
    }
    let best = isMax ? -Infinity : Infinity;
    for (let i = 0; i < node.length; i++) {
      const v = ab(node[i], !isMax, alpha, beta, path + '.' + i);
      if (isMax) {
        best = Math.max(best, v);
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, v);
        beta = Math.min(beta, best);
      }
      t.set('value', path, best);
      t.s((isMax ? 'Max' : 'Min') + ' node: child ' + i + ' is worth ' + v + '; alpha = ' + alpha + ', beta = ' + beta, { isMax, i, v, alpha, beta }, t.nested('game tree (max, min, max…)', tree, { labels: t.get('value'), marks: t.m(t.get('mark'), { [path]: 'active', [path + '.' + i]: 'compare' }) }));
      if (alpha >= beta) {
        t.setMany('mark', node.slice(i + 1).map((_, k) => path + '.' + (i + 1 + k)), 'dim');
        t.s('alpha ≥ beta: the other player would never allow this branch, prune the remaining ' + (node.length - i - 1) + ' child(ren)', { alpha, beta }, t.nested('game tree (max, min, max…)', tree, { labels: t.get('value'), marks: t.m(t.get('mark'), { [path]: 'bad' }) }));
        break;
      }
    }
    t.set('mark', path, 'done');
    return best;
  }
}`,
      },
    ],
    gen: (n, r) => [gameTree(r, n)],
    sizes: [2, 3, 4, 5, 6],
    metric: 'leaves evaluated',
    maxInput: 9,
    notes: [
      'The growth table uses random trees with 3 children per node and depth 2 to 6. Pruning saves more as the tree gets deeper, and far more with good move ordering (best moves first).',
      'Chess and checkers engines combine alpha-beta with iterative deepening, transposition tables (memoization) and move ordering heuristics.',
      'AlphaGo and AlphaZero replaced exhaustive search with Monte Carlo tree search guided by neural networks, because Go’s branching factor (about 250) is too large.',
    ],
    edge: ['A single leaf.', 'Equal values: pruning still gives the same answer.'],
    realWorld: ['Game AI for chess, checkers, tic-tac-toe and Connect Four; adversarial planning.'],
    related: ['n-queens', 'a-star'],
  },
  {
    id: 'a-star',
    title: 'A* path finding vs Dijkstra',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'Shortest path on a grid. Dijkstra expands outward in every direction; A* adds a guess of the remaining distance so it heads toward the goal and expands far fewer cells.',
    idea: [
      'g(cell) = steps from the start so far. h(cell) = a guess of the steps left; on a grid with 4 moves, the Manhattan distance |Δrow| + |Δcol|.',
      'Always expand the open cell with the smallest f = g + h. Dijkstra is the same with h = 0.',
      'If h never overestimates (it is admissible), A* still finds the shortest path.',
    ],
    params: ['grid', 'start', 'goal'],
    examples: [
      { args: [['.....', '.###.', '...#.', '.#...', '.....'], [0, 0], [4, 4]], out: 8 },
      { args: [['.#.', '.#.', '.#.'], [0, 0], [0, 2]], out: -1, explain: 'A wall splits the grid: the goal cannot be reached.' },
    ],
    approaches: [
      {
        name: 'Dijkstra (h = 0)',
        idea: 'Expand by distance from the start only.',
        time: 'O(V log V) with a heap',
        space: 'O(V)',
        src: `
function solve(grid, start, goal) {
  const R = grid.length;
  const C = grid[0].length;
  const key = (r, c) => r * C + c;
  const h = () => 0;
  const g = new Map([[key(start[0], start[1]), 0]]);
  const open = [[start[0], start[1]]];
  const closed = new Set();
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      const [r, c] = open[i];
      const [br, bc] = open[bi];
      const f = g.get(key(r, c)) + h(r, c);
      const bf = g.get(key(br, bc)) + h(br, bc);
      if (f < bf || (f === bf && h(r, c) < h(br, bc))) bi = i;
    }
    const [r, c] = open.splice(bi, 1)[0];
    if (closed.has(key(r, c))) continue;
    closed.add(key(r, c));
    t.c('expanded');
    t.d('Expand (' + r + ', ' + c + ') with g = ' + g.get(key(r, c)), { r, c, g: g.get(key(r, c)), open: open.length }, t.grid('grid (# = wall)', grid.map((row) => row.split('')), { marks: t.m(t.ks(open.map(([a, b]) => a + ',' + b), 'frontier'), t.ks([...closed].map((k) => Math.floor(k / C) + ',' + (k % C))), { [goal[0] + ',' + goal[1]]: 'found', [r + ',' + c]: 'active' }) }));
    if (r === goal[0] && c === goal[1]) return g.get(key(r, c));
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= R || nc >= C || grid[nr][nc] === '#') continue;
      const ng = g.get(key(r, c)) + 1;
      if (ng < (g.get(key(nr, nc)) ?? Infinity)) {
        g.set(key(nr, nc), ng);
        open.push([nr, nc]);
      }
    }
  }
  t.s('Nothing left to expand: the goal cannot be reached', null, t.grid('grid (# = wall)', grid.map((row) => row.split('')), { marks: t.m(t.ks([...closed].map((k) => Math.floor(k / C) + ',' + (k % C))), { [goal[0] + ',' + goal[1]]: 'bad' }) }));
  return -1;
}`,
      },
      {
        name: 'A* (Manhattan heuristic)',
        idea: 'Expand by g + estimated distance to the goal.',
        time: 'O(V log V) worst, usually far less',
        space: 'O(V)',
        src: `
function solve(grid, start, goal) {
  const R = grid.length;
  const C = grid[0].length;
  const key = (r, c) => r * C + c;
  const h = (r, c) => Math.abs(r - goal[0]) + Math.abs(c - goal[1]);
  const g = new Map([[key(start[0], start[1]), 0]]);
  const open = [[start[0], start[1]]];
  const closed = new Set();
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      const [r, c] = open[i];
      const [br, bc] = open[bi];
      const f = g.get(key(r, c)) + h(r, c);
      const bf = g.get(key(br, bc)) + h(br, bc);
      if (f < bf || (f === bf && h(r, c) < h(br, bc))) bi = i;
    }
    const [r, c] = open.splice(bi, 1)[0];
    if (closed.has(key(r, c))) continue;
    closed.add(key(r, c));
    t.c('expanded');
    t.d('Expand (' + r + ', ' + c + '): g = ' + g.get(key(r, c)) + ', h = ' + h(r, c) + ', f = ' + (g.get(key(r, c)) + h(r, c)), { r, c, g: g.get(key(r, c)), h: h(r, c), open: open.length }, t.grid('grid (# = wall)', grid.map((row) => row.split('')), { marks: t.m(t.ks(open.map(([a, b]) => a + ',' + b), 'frontier'), t.ks([...closed].map((k) => Math.floor(k / C) + ',' + (k % C))), { [goal[0] + ',' + goal[1]]: 'found', [r + ',' + c]: 'active' }) }));
    if (r === goal[0] && c === goal[1]) return g.get(key(r, c));
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= R || nc >= C || grid[nr][nc] === '#') continue;
      const ng = g.get(key(r, c)) + 1;
      if (ng < (g.get(key(nr, nc)) ?? Infinity)) {
        g.set(key(nr, nc), ng);
        open.push([nr, nc]);
      }
    }
  }
  t.s('Nothing left to expand: the goal cannot be reached', null, t.grid('grid (# = wall)', grid.map((row) => row.split('')), { marks: t.m(t.ks([...closed].map((k) => Math.floor(k / C) + ',' + (k % C))), { [goal[0] + ',' + goal[1]]: 'bad' }) }));
  return -1;
}`,
      },
    ],
    gen: (n, r) => {
      const rows = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => ((i === 0 && j === 0) || (i === n - 1 && j === n - 1) ? '.' : r() < 0.22 ? '#' : '.')).join(''));
      return [rows, [0, 0], [n - 1, n - 1]];
    },
    sizes: [8, 12, 16, 24, 32],
    metric: 'expanded',
    maxInput: 20,
    notes: [
      'The two codes differ in one line (h). The growth table counts expanded cells on random grids with about 22% walls: A* expands a narrow band toward the goal, Dijkstra a growing diamond.',
      'The open list here is scanned for the minimum to keep the code short; real implementations use a binary heap.',
      'A heuristic that overestimates is faster but can return a longer path (weighted A*). h = 0 is Dijkstra; a perfect h walks straight to the goal.',
    ],
    edge: ['Start equals goal: 0.', 'Goal walled off: −1.', 'Diagonal moves need a different heuristic (octile or Chebyshev distance).'],
    realWorld: ['Game characters moving around maps, robot and drone navigation, route planning (with landmarks or contraction hierarchies), puzzle solvers like the 15-puzzle.'],
    related: ['dijkstra', 'bfs', 'minimax'],
  },
  {
    id: 'attention',
    title: 'Scaled dot-product attention (transformers)',
    section: 'algorithms',
    group: G,
    difficulty: 'Hard',
    summary: 'The core step of every transformer model: each token’s output is a weighted average of all value vectors, weighted by how well its query matches each key.',
    idea: [
      'Each token has a query q, a key k and a value v (learned projections of its embedding).',
      'score[i][j] = qᵢ · kⱼ / √d: how relevant token j is to token i. Dividing by √d keeps the numbers in a range where softmax still has useful gradients.',
      'softmax turns each row of scores into weights that are positive and add up to 1.',
      'output[i] = Σⱼ weight[i][j] · vⱼ. Every token looks at every token: n² work, which is why long context windows are expensive.',
    ],
    params: ['Q', 'K', 'V'],
    examples: [
      { args: [[[1, 0], [0, 1]], [[1, 0], [0, 1]], [[1, 2], [3, 4]]], out: [[1.66, 2.66], [2.34, 3.34]], explain: 'Token 0 matches key 0 best, so its output leans toward value row 0 (weights 0.67 and 0.33).' },
      { args: [[[1, 1]], [[1, 1], [0, 0]], [[10, 0], [0, 10]]], out: [[8.04, 1.96]], explain: 'Scores 1.41 and 0 become weights 0.80 and 0.20.' },
    ],
    approaches: [
      {
        name: 'softmax(Q·Kᵀ / √d) · V',
        idea: 'Scores, softmax per row, weighted sum of values.',
        time: 'O(n² · d)',
        space: 'O(n²)',
        src: `
function solve(Q, K, V) {
  const n = Q.length;
  const d = K[0].length;
  const scores = [];
  for (let i = 0; i < n; i++) {
    scores.push([]);
    for (let j = 0; j < K.length; j++) {
      let dot = 0;
      for (let x = 0; x < d; x++) dot += Q[i][x] * K[j][x];
      t.c('multiplications', d);
      scores[i].push(dot / Math.sqrt(d));
      t.d('score[' + i + '][' + j + '] = q' + i + ' · k' + j + ' / √' + d + ' = ' + scores[i][j].toFixed(3), { i, j, dot }, t.grid('Q', Q, { marks: t.ks(Q[i].map((_, x) => i + ',' + x), 'active') }), t.grid('K', K, { marks: t.ks(K[j].map((_, x) => j + ',' + x), 'compare') }), t.grid('scores = Q·Kᵀ / √d', scores, { marks: { [i + ',' + j]: 'active' } }));
    }
  }
  const weights = scores.map((row) => {
    const m = Math.max(...row);
    const e = row.map((s) => Math.exp(s - m));
    const sum = e.reduce((a, b) => a + b, 0);
    return e.map((x) => x / sum);
  });
  t.d('Softmax each row: the weights in every row are positive and add up to 1', null, t.grid('scores', scores), t.grid('weights = softmax(scores)', weights));
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(new Array(V[0].length).fill(0));
    for (let j = 0; j < V.length; j++) {
      for (let x = 0; x < V[0].length; x++) out[i][x] += weights[i][j] * V[j][x];
      t.c('multiplications', V[0].length);
    }
    t.d('Output row ' + i + ' = weighted average of the V rows with weights row ' + i, { i }, t.grid('weights', weights, { marks: t.ks(weights[i].map((_, j) => i + ',' + j), 'active') }), t.grid('V', V), t.grid('output', out, { marks: t.ks(out[i].map((_, x) => i + ',' + x), 'found') }));
  }
  return out.map((row) => row.map((x) => Math.round(x * 100) / 100));
}`,
      },
    ],
    complexity: { best: 'O(n² · d)', average: 'O(n² · d)', worst: 'O(n² · d)', space: 'O(n²) for the weights' },
    cases: [{ label: 'n tokens, d = 4', why: 'Doubling the sequence length quadruples the work: every token attends to every token.', make: (n, r) => [randMatrix(r, n, 4), randMatrix(r, n, 4), randMatrix(r, n, 4)] }],
    sizes: [4, 8, 16, 32, 64],
    maxInput: 12,
    notes: [
      'Subtracting the row maximum before exp() does not change softmax but avoids overflow: a standard numerical trick.',
      'Multi-head attention runs this several times in parallel with different projections and concatenates the results.',
      'Decoder models add a causal mask (scores for future tokens set to −∞) so a token cannot look ahead.',
      'FlashAttention computes the same result in blocks without storing the n × n matrix; sparse and linear attention variants change the n² itself.',
      'At inference, the K and V rows of past tokens are kept (the KV cache), so each new token costs O(n · d) instead of recomputing everything.',
    ],
    edge: ['One token: it attends only to itself (weight 1).', 'Very large scores without the max trick overflow exp().'],
    realWorld: ['Every transformer: GPT, Claude, Llama, BERT, vision transformers, Whisper; also retrieval models that use cross-attention.'],
    related: ['cosine-top-k', 'linear-regression', 'bpe'],
  },
  {
    id: 'bpe',
    title: 'Byte pair encoding (tokenizer training)',
    section: 'algorithms',
    group: G,
    difficulty: 'Medium',
    summary: 'How language models build their vocabulary: start from single characters and repeatedly merge the most frequent neighbouring pair into a new token.',
    idea: [
      'Split the text into words and each word into characters.',
      'Count every pair of neighbouring tokens across all words.',
      'Merge the most frequent pair everywhere (ties: the pair that sorts first) and remember the merge. Repeat for the number of merges you want.',
      'Common words end up as one token; rare words split into known pieces, so there is never an unknown word.',
    ],
    params: ['text', 'merges'],
    examples: [
      { args: ['low lower lowest', 3], out: { merges: ['lo', 'low', 'lowe'], tokens: ['low', 'lowe', 'r', 'lowe', 's', 't'] }, explain: '"l o" and "o w" both appear 3 times; the tie goes to the pair that sorts first.' },
      { args: ['aaabdaaabac', 3], out: { merges: ['aa', 'ab', 'aaab'], tokens: ['aaab', 'd', 'aaab', 'a', 'c'] } },
    ],
    approaches: [
      {
        name: 'Greedy pair merging',
        idea: 'Count pairs, merge the most frequent, repeat.',
        time: 'O(merges · N)',
        space: 'O(N)',
        src: `
function solve(text, merges) {
  const words = text.split(' ').filter(Boolean).map((w) => w.split(''));
  const learned = [];
  t.s('Start from single characters', null, t.text('words (| separates tokens)', words.map((w) => w.join(' | ')).join('\\n')));
  for (let m = 0; m < merges; m++) {
    const counts = new Map();
    for (const w of words) {
      for (let i = 0; i + 1 < w.length; i++) {
        const pair = w[i] + ' ' + w[i + 1];
        counts.set(pair, (counts.get(pair) ?? 0) + 1);
        t.c('pair counts');
      }
    }
    let best = null;
    for (const [pair, c] of counts) {
      if (best === null || c > counts.get(best) || (c === counts.get(best) && pair < best)) best = pair;
    }
    if (best === null) break;
    t.s('Most frequent pair: "' + best + '" (' + counts.get(best) + ' times)', { m, best }, t.map('pair counts', counts, best), t.text('words (| separates tokens)', words.map((w) => w.join(' | ')).join('\\n')));
    const [a, b] = best.split(' ');
    for (const w of words) {
      for (let i = 0; i + 1 < w.length; i++) {
        if (w[i] === a && w[i + 1] === b) w.splice(i, 2, a + b);
      }
    }
    learned.push(a + b);
    t.d('Merge it everywhere: new token "' + a + b + '"', { learned }, t.text('words (| separates tokens)', words.map((w) => w.join(' | ')).join('\\n')), t.list('vocabulary added', learned));
  }
  return { merges: learned, tokens: words.flat() };
}`,
      },
    ],
    complexity: { best: 'O(merges · N)', average: 'O(merges · N)', worst: 'O(merges · N)', space: 'O(N)' },
    maxString: 200,
    notes: [
      'GPT models use a byte-level version (start from the 256 byte values, so any text, emoji or code can be encoded); vocabularies have 50,000 to 200,000 tokens.',
      'To tokenize new text, apply the learned merges in the order they were learned.',
      'Token counts drive model cost and context limits, which is why the same sentence costs more tokens in languages the tokenizer saw less of.',
      'WordPiece (BERT) and Unigram (SentencePiece) are close relatives that pick merges by likelihood instead of raw counts.',
    ],
    edge: ['merges larger than possible: stop when no pair is left.', 'Repeated letters ("aaa"): merges do not overlap.'],
    realWorld: ['Tokenizers of GPT, Llama, Claude and most language models (tiktoken, SentencePiece, Hugging Face tokenizers).'],
    related: ['attention', 'trie'],
  },
];
