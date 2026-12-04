import { aiProductivity } from './ai-productivity';
import { commerce } from './commerce';
import { dataGeo } from './data-geo';
import { ml } from './ml';
import { social } from './social';
import type { DesignQuestion } from './types';
import { web1 } from './web1';
import { web2 } from './web2';

export * from './types';

const LEVEL_ORDER = { Easy: 0, Medium: 1, Hard: 2 };

/** All system design questions, easiest first within each category. */
export const QUESTIONS: DesignQuestion[] = [...web1, ...web2, ...social, ...dataGeo, ...commerce, ...aiProductivity, ...ml].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);

export const QUESTION = new Map(QUESTIONS.map((q) => [q.id, q]));
