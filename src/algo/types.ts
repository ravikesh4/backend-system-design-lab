export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type Section = 'algorithms' | 'logic' | 'leetcode' | 'hackerrank' | 'hackerearth' | 'company';
/** How a parameter is passed: plain JSON, or built from arrays into a binary tree, a linked list, or an array of linked lists. */
export type ParamType = 'json' | 'tree' | 'list' | 'lists';

export interface Approach {
  name: string;
  idea: string;
  time: string;
  space: string;
  /** JavaScript defining `function solve(...)`, with `t.` recording lines (hidden when displayed). */
  src: string;
}

export interface CaseDef {
  label: string;
  why: string;
  /** Arguments of size n. */
  make: (n: number, r: () => number) => unknown[];
}

export interface Example {
  args: unknown[];
  out: unknown;
  explain?: string;
}

export interface Item {
  id: string;
  title: string;
  section: Section;
  /** Category for algorithms, pattern for problems. */
  group: string;
  difficulty: Difficulty;
  summary: string;
  /** Problem statement in our own words (problems only). */
  statement?: string[];
  /** How it works, step by step. */
  idea: string[];
  params: string[];
  types?: ParamType[];
  examples: Example[];
  approaches: Approach[];
  /** Index of the recommended approach (default: the last one). */
  best?: number;
  /** Algorithms: complexity in each case. */
  complexity?: { best: string; average: string; worst: string; space: string; stable?: boolean };
  /** Inputs that trigger the best, average and worst case. */
  cases?: CaseDef[];
  /** Input sizes used for the growth comparison. */
  sizes?: number[];
  /** Random input of size n, used to compare approaches and to cross-check them. */
  gen?: (n: number, r: () => number) => unknown[];
  /** The operation counter to compare (default: all counters). */
  metric?: string;
  /** Normalizes outputs before comparing (for answers in any order). Source code of a function. */
  norm?: string;
  /** Original problem page. */
  source?: { name: string; url: string };
  /** Why the better approach wins, follow-ups, pitfalls. */
  notes?: string[];
  edge?: string[];
  realWorld?: string[];
  related?: string[];
  /** Largest array the visualizer accepts from the user (default 40). */
  maxInput?: number;
  /** Largest number the visualizer accepts (for exponential algorithms like naive Fibonacci). */
  maxNumber?: number;
  /** Longest string the visualizer accepts (default 120). */
  maxString?: number;
}
