/** Prints the README lab tables from the lab data: npx tsx scripts/readme-labs.ts */
import { CATEGORIES, labs } from '../src/labs';
import { LAB_LEVEL } from '../src/progress/levels';
const esc = (s: string) => s.replace(/\|/g, '\\|');
const out: string[] = [];
for (const cat of CATEGORIES) {
  const items = labs.filter((l) => l.category === cat);
  if (!items.length) continue;
  out.push(`### ${cat}`, '', '| # | Lab | Level | What you can do | Roadmap topics |', '| --- | --- | --- | --- | --- |');
  for (const l of items) out.push(`| ${labs.indexOf(l) + 1} | ${esc(l.title)} | ${LAB_LEVEL[l.id] ?? ''} | ${esc(l.actions.map((a) => a.label).join(' · '))} | ${esc(l.topics.join(', ') || '—')} |`);
  out.push('');
}
console.log(out.join('\n'));
