import type { InterviewQA } from '../../engine/types';
import { cachingAuthQA } from './caching-auth';
import { databaseQA } from './databases';
import { distributedQA } from './distributed';
import { internetApiQA } from './internet-apis';
import { securityScalingQA } from './security-scaling';
import { systemsQA } from './systems';

/** Interview questions per lab id. */
export const INTERVIEW: Record<string, InterviewQA[]> = { ...internetApiQA, ...databaseQA, ...cachingAuthQA, ...securityScalingQA, ...systemsQA, ...distributedQA };
