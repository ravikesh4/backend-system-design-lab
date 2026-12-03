import { buildService } from './catalog';
import { compute } from './data/compute';
import { FLOWS } from './data/flows';
import { integrationAnalytics } from './data/integration-analytics';
import { mlMgmtDev } from './data/ml-mgmt-dev';
import { more } from './data/more';
import { netSec } from './data/net-sec';
import { otherClouds } from './data/other-clouds';
import { storageDb } from './data/storage-db';
import { DEEP_LABS } from './deep';
import type { CloudService, ServiceDef } from './types';

const defs: ServiceDef[] = [...compute, ...storageDb, ...netSec, ...integrationAnalytics, ...mlMgmtDev, ...more, ...otherClouds];

const seen = new Set<string>();
for (const d of defs) {
  if (seen.has(d.id)) throw new Error(`duplicate cloud service id ${d.id}`);
  seen.add(d.id);
}

/** Every cloud service, with hands-on labs attached where they exist. */
for (const id of Object.keys(FLOWS)) {
  const d = defs.find((x) => x.id === id);
  if (!d) throw new Error(`flows.ts has a flow for unknown service ${id}`);
  if (d.flow) throw new Error(`${id} defines a flow twice`);
}

export const SERVICES: CloudService[] = defs.map((d) => buildService({ ...d, flow: d.flow ?? FLOWS[d.id], deep: DEEP_LABS[d.id] }));
