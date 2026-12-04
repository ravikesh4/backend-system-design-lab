/**
 * Checks for the build-it exercises: every reference solution passes all of its tests, every
 * starter fails them (so the exercise is not already solved), and every link points at a lab.
 */
import { EXERCISES } from '../src/exercises/data';
import { runHere } from '../src/exercises/harness';
import { labs } from '../src/labs';
export interface ExerciseReport {
  failures: string[];
  exercises: number;
  tests: number;
}
export async function checkExercises(): Promise<ExerciseReport> {
  const f: string[] = [];
  const labIds = new Set(labs.map((l) => l.id));
  const ids = new Set<string>();
  let tests = 0;
  for (const x of EXERCISES) {
    const where = `exercise ${x.id}`;
    if (ids.has(x.id)) f.push(`${where}: duplicate id`);
    ids.add(x.id);
    if (x.hints.length < 2 || x.notes.length < 2 || x.followUps.length < 2 || !x.task.length) f.push(`${where}: needs task, 2+ hints, 2+ notes and 2+ follow-ups`);
    for (const l of x.labs) if (!labIds.has(l)) f.push(`${where}: unknown lab "${l}"`);
    const good = await runHere(x.solution, x.tests);
    if (good.error) f.push(`${where}: reference solution: ${good.error}`);
    if (good.results.length < 5) f.push(`${where}: only ${good.results.length} tests`);
    tests += good.results.length;
    for (const r of good.results) if (!r.pass) f.push(`${where}: reference solution fails "${r.name}": ${r.message}`);
    const names = good.results.map((r) => r.name);
    if (new Set(names).size !== names.length) f.push(`${where}: two tests have the same name`);
    const start = await runHere(x.starter, x.tests);
    if (start.error) f.push(`${where}: starter code does not load: ${start.error}`);
    const passing = start.results.filter((r) => r.pass).map((r) => r.name);
    if (passing.length) f.push(`${where}: the starter already passes ${passing.map((n) => `"${n}"`).join(', ')}`);
  }
  return { failures: f, exercises: EXERCISES.length, tests };
}
if (process.argv[1]?.endsWith('smoke-exercises.ts')) {
  const r = await checkExercises();
  for (const x of r.failures) console.log('✖', x);
  console.log(`exercises: ${r.exercises}, ${r.tests} tests, ${r.failures.length} failures`);
}
