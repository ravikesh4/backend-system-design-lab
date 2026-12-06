import { AI_ML } from './content/ai';
import { COMPANY } from './content/company';
import { DP } from './content/dp';
import { GRAPHS } from './content/graphs';
import { HACKEREARTH } from './content/hackerearth';
import { HACKERRANK } from './content/hackerrank';
import { LEETCODE_A } from './content/leetcode-a';
import { LEETCODE_B } from './content/leetcode-b';
import { LOGIC } from './content/logic';
import { SEARCHING } from './content/searching';
import { SORTING } from './content/sorting';
import { BACKTRACKING, STRINGS } from './content/strings-backtracking';
import { TREES } from './content/trees';
import type { Item, Section } from './types';

export interface SectionInfo {
  id: Section;
  icon: string;
  name: string;
  blurb: string;
  note?: string;
}

const OWN_WORDS = 'Problem statements are written in our own words; every problem links to the original page so you can read it there and submit your solution.';

export const SECTIONS: SectionInfo[] = [
  { id: 'algorithms', icon: '⚙️', name: 'Algorithms', blurb: 'Sorting, searching, graphs, trees, dynamic programming, strings, backtracking, and the algorithms behind AI and machine learning: each one animated, with best, average and worst cases measured.' },
  { id: 'logic', icon: '🧠', name: 'Coding logic', blurb: 'The warm-up questions that test basic loops, conditions and maths: FizzBuzz, palindromes, primes, GCD and friends, each with the simple and the better way.' },
  { id: 'leetcode', icon: '🟧', name: 'LeetCode', blurb: 'The classic interview problems by pattern: hash maps, two pointers, sliding window, stacks, binary search, trees, graphs, dynamic programming. Brute force vs optimal for each.', note: OWN_WORDS },
  { id: 'hackerrank', icon: '🟩', name: 'HackerRank', blurb: 'Popular HackerRank problems from the warm-up and interview preparation kits, the kind used in online assessments.', note: OWN_WORDS },
  { id: 'hackerearth', icon: '🟦', name: 'HackerEarth', blurb: 'Problems from HackerEarth practice tracks, used by many companies for hiring tests.', note: OWN_WORDS },
  { id: 'company', icon: '🏢', name: 'Company interview questions', blurb: 'The sample problem Google published for its coding interview, and problems in the style candidates report from big tech rounds.', note: 'Companies do not publish their question lists. The official sample is marked as such; the others are standard problems that candidate reports name often, not leaked questions.' },
];

export const ITEMS: Item[] = [...SORTING, ...SEARCHING, ...GRAPHS, ...TREES, ...DP, ...STRINGS, ...BACKTRACKING, ...AI_ML, ...LOGIC, ...LEETCODE_A, ...LEETCODE_B, ...HACKERRANK, ...HACKEREARTH, ...COMPANY];
export const ITEM = new Map(ITEMS.map((x) => [x.id, x]));
export const sectionItems = (id: string) => ITEMS.filter((x) => x.section === id);
