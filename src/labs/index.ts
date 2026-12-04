import type { Lab } from '../engine/types';
import { aiLabs } from './ai';
import { apiLabs } from './apis';
import { architectureLabs } from './architecture';
import { authLabs } from './auth';
import { cachingLabs } from './caching';
import { databaseScaleLabs } from './databases-scale';
import { databaseLabs } from './databases';
import { databaseLabs2 } from './databases2';
import { performanceLabs } from './performance';
import { operationsLabs } from './operations';
import { bloomFilter, geoIndex, lsmTree, streamProcessing } from './data-processing';
import { distributedLock, quorumKv, raft, uniqueIds } from './distributed';
import { collabEditing, multiRegion, twoPhaseCommit } from './distributed2';
import { distributedExplain } from './explain/distributed';
import { cachingAuthExplain } from './explain/caching-auth';
import { databaseExplain } from './explain/databases';
import { internetApiExplain } from './explain/internet-apis';
import { securityScalingExplain } from './explain/security-scaling';
import { systemsExplain } from './explain/systems';
import { INTERVIEW } from './interview';
import { infraLabs, observabilityLabs } from './infra';
import { internetLabs } from './internet';
import { messagingLabs } from './messaging';
import { realtimeSearchLabs } from './realtime-search';
import { scalingLabs } from './scaling';
import { securityLabs } from './security';

/** Categories in the order of the roadmap.sh backend roadmap. */
export const CATEGORIES = [
  'Internet',
  'APIs',
  'Databases',
  'Caching',
  'Authentication',
  'Web security',
  'Scaling & reliability',
  'Performance',
  'Operations',
  'Architecture',
  'Messaging',
  'Distributed systems',
  'Data processing',
  'Real-time & search',
  'Web servers & DevOps',
  'Observability',
  'AI in the backend',
];

const all: Lab[] = [...internetLabs, ...apiLabs, ...databaseLabs, ...databaseScaleLabs, ...cachingLabs, ...authLabs, ...securityLabs, ...scalingLabs, ...architectureLabs, ...messagingLabs, ...realtimeSearchLabs, ...infraLabs, ...observabilityLabs, ...aiLabs, uniqueIds, quorumKv, raft, distributedLock, twoPhaseCommit, multiRegion, collabEditing, bloomFilter, streamProcessing, geoIndex, lsmTree, ...databaseLabs2, ...performanceLabs, ...operationsLabs];

const EXPLAIN = { ...internetApiExplain, ...databaseExplain, ...cachingAuthExplain, ...securityScalingExplain, ...systemsExplain, ...distributedExplain };

export const labs: Lab[] = CATEGORIES.flatMap((c) => all.filter((l) => l.category === c)).map((l) => {
  const ex = l.explain ?? EXPLAIN[l.id];
  return { ...l, explain: ex && { ...ex, interview: ex.interview ?? INTERVIEW[l.id] } };
});

const missing = all.filter((l) => !CATEGORIES.includes(l.category));
if (missing.length) throw new Error(`Unknown category in: ${missing.map((l) => l.id).join(', ')}`);
