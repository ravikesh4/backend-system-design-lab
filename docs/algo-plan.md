# Algorithms and coding interviews: plan and design

## Request

Add an algorithms section, in this order: all algorithms (including the ones used in AI and machine
learning), coding-logic questions, LeetCode problems, HackerRank problems, HackerEarth problems, and
the coding questions companies ask. Each item needs the answer under the problem, a step-by-step
view of how the code executes (code line, variables, data structures, sample input and output), and
best vs worst case and brute force vs optimal comparisons with the reason one is better.

Constraints kept from earlier work: everything runs in the browser, no AI model or API is called,
and problem statements are written in our own words with a link to the original.

## What was built

| Section | Items | Groups |
| --- | --- | --- |
| Algorithms | 39 | Sorting (8), searching (2), graphs (7), trees (3), dynamic programming (4), strings (2), backtracking (3), AI and machine learning (10) |
| Coding logic | 11 | Loops and conditions, strings, maths, arrays, bits |
| LeetCode | 27 | Arrays and hashing, two pointers, sliding window, stack, binary search, linked lists, trees, graphs, backtracking, dynamic programming, intervals |
| HackerRank | 18 | Warm-up, interview kit (arrays, hash maps), strings, stacks |
| HackerEarth | 6 | Basic programming, hashing, heaps, number theory |
| Company | 11 | Google official sample; problems often reported for Meta, Amazon and Microsoft |

179 approaches in total. Problems usually have a brute-force and an optimal approach; algorithms
have best, average and worst-case inputs.

AI and machine learning: k-means, k-nearest neighbours, linear regression (gradient descent vs
closed form), perceptron, cosine-similarity top-k (vector search), PageRank, minimax with
alpha-beta, A* vs Dijkstra, scaled dot-product attention, byte pair encoding.

## How it works

- **One source per approach.** Each approach is JavaScript defining `function solve(...)`.
  Recording calls start with `t.` and sit on their own lines (`src/algo/trace.ts`).
  `prepare()` removes them for display and tags each with the displayed line it belongs to:
  `t.s(...)` highlights the line that runs next, `t.d(...)` the line that just ran.
- **Tracer.** `t.c(key, n)` counts operations (always, even when not drawing). `t.s`/`t.d` record
  a frame with a note, variables and views. View builders: arrays and bar charts, hash maps and
  sets, stacks and queues, grids, graphs (laid out on a circle or placed by hand), binary trees,
  heaps, tries, nested game trees, linked lists, scatter plots and text. `t.set`/`t.get` keep
  values only the drawing needs, so the shown code stays clean. Recording stops after 1,500
  frames; counting continues.
- **Player** (`src/algo/Page.tsx`): input fields, presets (examples, best/worst cases, random),
  step controls and speed, highlighted code, variables, counters, and the output checked against
  the expected answer.
- **Compare** (`src/algo/run.ts` `growth`): runs the code without drawing on inputs of growing
  size. Algorithms use their best/average/worst case generators with the recommended approach;
  problems run every approach on the same random input. Exponential approaches use small sizes.
- **Write it yourself**: the examples become tests run by the existing exercise harness in a Web
  Worker (`src/algo/tests.ts`). Trees and lists are built from arrays as on LeetCode.

### Decisions

- Recording lines inside the real code, rather than separate hand-written step scripts, so the
  animation cannot drift from the code. The smoke test runs the displayed code (with the recording
  lines removed) on every example.
- Visualizer runs in the page, not in a worker: inputs are capped (arrays at 40 items by default,
  strings at 120 characters, per-item limits for exponential approaches), so a run takes
  milliseconds. The user's own code runs in a worker with a time limit.
- Operation counts, not wall-clock time, for comparisons: they are deterministic and match the
  Big-O reasoning on the page.
- Answers that may come in any order (3Sum, group anagrams, top k, k closest points) are
  normalized before comparing. Answers with several valid forms (Minimum Remove to Make Valid
  Parentheses) are compared by validity and length.

## Company questions

Companies do not publish their question lists, so the section separates the two kinds of
information:

- **Official:** Google’s example coding interview on the Life at Google YouTube channel (pair with
  a given sum, sorted and unsorted). Meta’s tech screen and onsite preparation pages, Amazon’s SDE
  II and SDE III preparation pages and Microsoft’s technical interviewing tips describe the rounds,
  not the questions.
- **Candidate reports:** prepfully, codemia, AlgoMonster, hack2hire and LeetCode’s public "Top
  Amazon/Microsoft Questions" lists. The problems in the company section are standard LeetCode
  problems those sources name often; each page says so and links the original.

Sources are listed on the page `#/algo/companies`. Content from these sources was rephrased for
compliance with licensing restrictions.

## Checks

- `scripts/smoke-algo.ts` (part of `npm run smoke`): unique ids; every related and practice id
  exists; https source links; problems have statements; for every approach, the displayed code
  returns the expected answer for every example and the recorded run returns the same; every run
  records at least one step and highlights only real lines; approaches agree on random inputs;
  every comparison runs, the worst case costs at least the best case and the recommended
  approach does no more work than the brute force at the largest size; and the reference code
  passes the "write it yourself" tests.
- Browser test (puppeteer): every page, every approach tab and preset, the comparison and the
  "write it yourself" editor with the shown code; no page errors and no requests outside the app.

## Limits

- A curated set of well-known problems, not every problem on LeetCode, HackerRank or HackerEarth.
- Problem statements are paraphrased; read and submit on the original sites.
- The company section is not a list of real interview questions; it is official material plus
  problems that public candidate reports mention often.

## Add an item

Add an `Item` (see `src/algo/types.ts`) to a file in `src/algo/content/`, then run
`npx tsx scripts/smoke-algo.ts <id>`. Keep recording calls on single lines inside braces, and do not
use the name `t` for anything else in the shown code.
