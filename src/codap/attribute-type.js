/**
 * The type of an attribute a student put on a graph, so the sensor can tell
 * grouping (a categorical attribute, Erickson et al. 2019 §3.2) from putting
 * a numeric attribute on an axis. CODAP's graph notifications name the
 * attribute (and, for axes, its id) but not its type.
 *
 * Measured on codap3.concord.org v3.2.1 (2026-12-22):
 *   - `get dataContext[X].attribute[name]` answers with the attribute's id and
 *     type, without naming its collection;
 *   - `get dataContext[X]` answered with empty attribute lists, and
 *     `attribute[<id>]` with "Attribute not found", so neither is used;
 *   - an attribute created with a formula and no type has `type: null`, even
 *     when its values are words, so the type is then inferred from the values
 *     the way CODAP displays them: numeric only if every non-empty value is a
 *     number (values from `itemSearch[*]`, which answers `{ id, values }`).
 *
 * Resolves to 'categorical', 'numeric', another CODAP type, or null when the
 * attribute cannot be found or CODAP does not answer.
 */
import { LOG_CONTEXT } from './log-table.js';

const isNumber = (v) => typeof v === 'number'
  || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)));

async function typeFromValues(codap, context, attribute) {
  const items = await codap.request('get', `dataContext[${context}].itemSearch[*]`);
  const values = (items?.values ?? []).map((item) => item?.values?.[attribute])
    .filter((v) => v != null && v !== '');
  if (!values.length) return null;
  return values.every(isNumber) ? 'numeric' : 'categorical';
}

export async function attributeType(codap, { attributeId, attribute }) {
  if (!attribute) return null;
  try {
    const list = await codap.request('get', 'dataContextList');
    for (const { name } of list?.values ?? []) {
      if (name === LOG_CONTEXT) continue;
      const found = await codap.request('get', `dataContext[${name}].attribute[${attribute}]`);
      const attr = found?.success ? found.values : null;
      // Two datasets can share an attribute name; the axis notification's id decides.
      if (!attr || (attributeId != null && String(attr.id) !== String(attributeId))) continue;
      return attr.type || await typeFromValues(codap, name, attribute);
    }
  } catch {
    // unknown: the caller records the move without claiming grouping
  }
  return null;
}
