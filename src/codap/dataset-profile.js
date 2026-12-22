/**
 * The size and completeness of the datasets a student is working with.
 *
 * Several learning-progression statements are about the data rather than the
 * student's actions: the B.4.3a statements give a dataset size for each grade
 * band (numbers of variables and observations), and B.4.1 is about how clean
 * the data is. These describe the task, so the
 * panel reports them as context, not as something the student achieved.
 *
 * Checked live on codap3.concord.org v3.2.1 (2026-12-22): `collectionList`,
 * `attributeList` and `itemSearch[*]` answered, and the Roller Coasters sample
 * profiled as 157 cases, 16 attributes, 2% of cells blank (grades 6-8).
 */
import { LOG_CONTEXT } from './log-table.js';

// [band, most attributes, most cases]: this project's reading of B.4.3a, each
// band's sizes taken as maxima, smallest first. Anything larger is 11-12.
const SIZE_BANDS = [
  ['K-2', 2, 30],
  ['3-5', 4, 50],
  ['6-8', 20, 1000],
  ['9-10', Infinity, 2999],
];

/** The lowest B.4.3a band whose limits a dataset fits within. */
export function sizeBand({ attributes, cases }) {
  if (attributes == null || cases == null) return null;
  return SIZE_BANDS.find(([, a, c]) => attributes <= a && cases <= c)?.[0] ?? '11-12';
}

const blank = (v) => v == null || v === '';

export async function profileDatasets(codap) {
  const list = await codap.request('get', 'dataContextList');
  const out = [];
  for (const { name } of list?.values ?? []) {
    if (name === LOG_CONTEXT) continue;
    try {
      const collections = await codap.request('get', `dataContext[${name}].collectionList`);
      const attrNames = [];
      for (const c of collections?.values ?? []) {
        const attrs = await codap.request('get', `dataContext[${name}].collection[${c.name}].attributeList`);
        for (const a of attrs?.values ?? []) attrNames.push(a.name);
      }
      const items = await codap.request('get', `dataContext[${name}].itemSearch[*]`);
      const rows = (items?.values ?? []).map((i) => i.values ?? {});
      const cells = rows.length * attrNames.length;
      const missing = rows.reduce((n, r) => n + attrNames.filter((a) => blank(r[a])).length, 0);
      const profile = { name, cases: rows.length, attributes: attrNames.length || null,
        missingShare: cells ? missing / cells : null };
      out.push({ ...profile, band: sizeBand(profile) });
    } catch {
      out.push({ name, cases: null, attributes: null, missingShare: null, band: null });
    }
  }
  return out;
}
