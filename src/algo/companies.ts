/**
 * What companies say about their coding rounds, kept apart from what candidates report.
 * Text is rephrased from the linked sources.
 */
export interface CompanyNote {
  id: string;
  name: string;
  official: string[];
  reported: string[];
  /** Item ids to practise. */
  practice: string[];
  sources: [string, string][];
}

export const COMPANY_NOTES: CompanyNote[] = [
  {
    id: 'google',
    name: 'Google',
    official: [
      'Google published an example coding interview on its Life at Google YouTube channel. The problem: given a collection of numbers, find whether two of them add up to a target sum. The candidate starts with the sorted case, then handles unsorted input, and talks through the trade-offs out loud.',
      'The advice in that video: ask clarifying questions, explain your thinking while you code, start with a working solution and improve it, and test your code with examples.',
    ],
    reported: [
      'Candidates describe 45-minute coding rounds in a shared document or whiteboard-like editor, often without running the code.',
      'Interviewers usually change the problem part way through (new constraint, data that no longer fits in memory) to see how you adapt.',
    ],
    practice: ['google-pair-sum', 'two-sum', 'longest-substring', 'number-of-islands', 'merge-intervals', 'word-search', 'binary-search', 'dijkstra'],
    sources: [
      ['How to: Work at Google — Example Coding/Engineering Interview (Life at Google, YouTube)', 'https://www.youtube.com/watch?v=XKu_SEDAykw'],
      ['Google Careers: how we hire', 'https://www.google.com/about/careers/applications/how-we-hire/'],
      ['Google coding interview guide (prepfully, candidate reports)', 'https://prepfully.com/interview-guides/google-software-engineer-coding-interview'],
    ],
  },
  {
    id: 'meta',
    name: 'Meta',
    official: [
      'Meta’s preparation page describes the first technical screen as a 45-minute conversation with an engineer that assesses technical skills, and offers a downloadable technical screen guide.',
      'A separate page covers the full onsite loop for software engineers.',
    ],
    reported: [
      'Candidates report coding rounds built on arrays, strings, hash maps, trees and graphs, with some dynamic programming.',
      'Lists compiled from candidate reports put Minimum Remove to Make Valid Parentheses, Valid Palindrome II, Find Peak Element, Subarray Sum Equals K and Top K Frequent Elements near the top.',
    ],
    practice: ['min-remove-parens', 'valid-palindrome-ii', 'find-peak-element', 'subarray-sum-k', 'top-k-frequent', 'number-of-islands', 'merge-intervals', 'level-order'],
    sources: [
      ['Meta Careers: preparing for your technical screen', 'https://www.metacareers.com/swe-prep-techscreen/'],
      ['Meta Careers: preparing for your onsite', 'https://www.metacareers.com/swe-prep-onsite'],
      ['Meta coding interview guide (prepfully, candidate reports)', 'https://prepfully.com/interview-guides/meta-swe-coding-interview'],
      ['Top Meta LeetCode problems (hack2hire, compiled from reports)', 'https://www.hack2hire.com/blog/top-meta-leetcode-problems-2026'],
    ],
  },
  {
    id: 'amazon',
    name: 'Amazon',
    official: [
      'Amazon’s SDE III preparation page says the technical phone screen lasts 60 minutes with a senior leader: half on Leadership Principles questions, half on coding problems and system design.',
      'Amazon’s SDE II preparation page covers coding, data structures and algorithms, and design, with the Leadership Principles asked throughout.',
    ],
    reported: [
      'Candidates say Amazon often wraps a standard pattern (graph search, greedy, sliding window, dynamic programming) in a warehouse, delivery or AWS story. Find the pattern under the story first.',
      'Problems that appear often in reports and in LeetCode’s public "Top Amazon Questions" list include Rotting Oranges, K Closest Points to Origin, Merge k Sorted Lists, Number of Islands and course-order (topological sort) problems.',
    ],
    practice: ['rotting-oranges', 'k-closest-points', 'merge-k-lists', 'number-of-islands', 'course-schedule', 'two-sum', 'lru-cache', 'top-k-frequent'],
    sources: [
      ['Amazon: SDE III interview prep', 'https://amazon.jobs/content/en-gb/how-we-hire/sde-iii-interview-prep'],
      ['Amazon: SDE II interview prep', 'https://amazon.jobs/content/en-gb/how-we-hire/sde-ii-interview-prep'],
      ['Amazon software engineer interview guide (AlgoMonster, candidate reports)', 'https://algo.monster/interview-guides/amazon'],
      ['LeetCode problem list: Top Amazon Questions', 'https://leetcode.com/problem-list/7p5x763/'],
    ],
  },
  {
    id: 'microsoft',
    name: 'Microsoft',
    official: [
      'Microsoft’s careers site says technical interviews focus on problem solving and the skills the role needs, including how you approach and adapt to new problems.',
      'Its technical interviewing advice: ask clarifying questions about anything unclear and plan before you implement, and manage your time in the 45-minute round.',
    ],
    reported: [
      'Candidates report data structures and algorithms in every coding round, a slightly lower coding bar than Google or Meta, and more weight on design and behaviour at senior levels.',
      'LRU Cache, Spiral Matrix and reversing words or linked lists appear often in onsite reports and in LeetCode’s public "Top Microsoft Questions" list.',
    ],
    practice: ['lru-cache', 'spiral-matrix', 'reverse-words', 'reverse-list', 'validate-bst', 'merge-two-lists', 'two-sum', 'max-subarray'],
    sources: [
      ['Microsoft Careers: technical interviewing', 'https://careers.microsoft.com/v2/global/en/hiring-tips/technical-interviewing'],
      ['Microsoft Careers: interview tips', 'https://careers.microsoft.com/v2/global/en/hiring-tips/interview-tips.html'],
      ['Microsoft software engineer guide (codemia, candidate reports)', 'https://codemia.io/guides/microsoft-software-engineer'],
      ['LeetCode problem list: Top Microsoft Questions', 'https://leetcode.com/problem-list/05w5di45/'],
    ],
  },
];
