import type { InterviewQA } from '../../engine/types';
import type { EstimateInput } from '../estimate';

export type QCategory = 'Web & infrastructure' | 'Data & analytics' | 'Social & media' | 'Location' | 'Commerce & payments' | 'AI & productivity' | 'ML systems';

export const Q_CATEGORIES: QCategory[] = ['Web & infrastructure', 'Social & media', 'Data & analytics', 'Location', 'Commerce & payments', 'AI & productivity', 'ML systems'];

export interface DeepDive {
  topic: string;
  /** What makes this part hard, with numbers where possible. */
  problem: string;
  /** Candidate approaches with their trade-offs. */
  options: string[];
  /** What to choose and why. */
  choice: string;
}

export interface DesignQuestion {
  id: string;
  title: string;
  icon: string;
  category: QCategory;
  level: 'Easy' | 'Medium' | 'Hard';
  /** Other names the same question goes by. */
  also?: string;
  /** How the interviewer might phrase it. */
  prompt: string;
  clarify: string[];
  functional: string[];
  outOfScope: string[];
  nonFunctional: string[];
  /** Assumptions for the estimate; the numbers are computed by the calculator. */
  estimate?: EstimateInput;
  estimateNote?: string;
  entities: string[];
  api: string[];
  /** The high-level design as the request flows, one step per line. */
  design: string[];
  /** Studio example with this design. */
  template?: string;
  deepDives: DeepDive[];
  followUps: InterviewQA[];
  /** What to remember: the 4–6 lines you would write on a cheat sheet. */
  notes: string[];
  /** Labs that teach the concepts used. */
  labs: string[];
  sources?: [string, string][];
}

export const dd = (topic: string, problem: string, options: string[], choice: string): DeepDive => ({ topic, problem, options, choice });
export const fu = (q: string, a: string): InterviewQA => ({ q, a });
