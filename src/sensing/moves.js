/**
 * Move sensor: one CODAP notification in, at most one sensed move out.
 *
 * The categories follow Erickson, Wilkerson, Finzer & Reichsman (2019),
 * "Data Moves", Technology Innovations in Statistics Education 12(1),
 * https://doi.org/10.5070/T5121038001. Section numbers below are theirs.
 *
 *   data     — the six core data moves (§3). A data move is "an action that
 *              alters a dataset's contents, structure, or values" (§2).
 *   beyond   — actions that alter a dataset but are not one of the six:
 *              sorting, which the paper names as a likely addition (§3.7.1,
 *              §4.1), and hiding or deleting an attribute (removing columns
 *              alters contents, §2).
 *   related  — activities the paper deliberately sets apart from data moves:
 *              graphs, models and other data products (§2.1, §3.7), plus
 *              selecting cases, adding a dataset and closing a tile, which
 *              change no data at all.
 *
 * Consequences of that definition, each a change from the plugin's first
 * version (whose data-move rules came from codap-spirit-animal):
 *   - Grouping needs a categorical attribute: grouping "divides a dataset into
 *     multiple subsets" so that cases in a group share the grouping value
 *     (§3.2). A numeric legend colours points but makes no groups. Putting a
 *     categorical attribute on a graph axis also groups. Both need the
 *     attribute's type, which the notification does not carry, so the caller
 *     resolves it (`needsAttributeType`, `withAttributeType`).
 *   - A measure plotted on a graph (Mean, Median …) is not summarizing:
 *     summarizing is "producing and recording a summary or aggregate value"
 *     (§3.3), and a plotted measure records nothing in the data. A formula
 *     with an aggregate function is summarizing; a formula without one is
 *     calculating, of which summarizing is "a special case" (§3.4).
 *   - Merging is combining datasets (§3.5). A new dataset appearing is not a
 *     merge, so it is "adding a dataset", a related activity. Joining, which
 *     "adds more information—new attributes—about existing cases from a
 *     separate dataset", is sensed from CODAP's lookup formulas.
 *
 * Each rule is pure op-matching on the notification. Confidence is recorded
 * per rule ("verified" = seen live in CODAP v3; "inferred" = op name assumed,
 * not yet observed). docs/moves.md has the full table. Unknown ops are left
 * unsensed: a missed move is invisible, a wrong one is noise in a research
 * record.
 */

export const FAMILIES = {
  data: 'Data moves',
  beyond: 'Beyond the core six',
  related: 'Related activities',
};

// The order is the display order of the counts table.
export const MOVES = [
  { move: 'filtering', family: 'data', label: 'Filtering' },
  { move: 'grouping', family: 'data', label: 'Grouping' },
  { move: 'summarizing', family: 'data', label: 'Summarizing' },
  { move: 'calculating', family: 'data', label: 'Calculating' },
  { move: 'merging', family: 'data', label: 'Merging / joining' },
  { move: 'hierarchy', family: 'data', label: 'Making hierarchy' },
  { move: 'sorting', family: 'beyond', label: 'Sorting' },
  { move: 'removingAttribute', family: 'beyond', label: 'Hiding or deleting an attribute' },
  { move: 'representing', family: 'related', label: 'Making a graph or map' },
  { move: 'axis', family: 'related', label: 'Putting an attribute on a graph' },
  { move: 'measure', family: 'related', label: 'Adding a measure to a graph' },
  { move: 'modeling', family: 'related', label: 'Adding a model' },
  { move: 'selecting', family: 'related', label: 'Selecting cases' },
  { move: 'addingData', family: 'related', label: 'Adding a dataset' },
  { move: 'closing', family: 'related', label: 'Closing a tile' },
];

const MOVE_INFO = Object.fromEntries(MOVES.map((m) => [m.move, m]));

const AGGREGATE_FN = new RegExp(
  '\\b(mean|median|count|sum|min|max|stdDev|stdErr|mad|variance|percentile|'
  + 'uniqueValues|correlation|rollingMean|first|last)\\s*\\(', 'i');
const JOIN_FN = /\blookupBy(Key|Index)\s*\(/i;
const FILTER_OUT_OPS = new Set(['hideUnselected', 'hideSelected', 'displayOnlySelected']);
const MODEL_OP = /lsrl|least.?squares|movable.?line|movable.?value|plotted.?function|plotted.?value|residual|connecting.?lines/i;
// Seen live in CODAP v3.1.1 (2026-10-13). Other model ops match MODEL_OP
// but stay "inferred" until their exact names are observed.
const MODEL_NAMES = { 'toggle LSRL': 'a least-squares line' };
const AXIS_NAMES = { horizontal: 'the x axis', vertical: 'the y axis' };
const COMPONENT_NAMES = {
  graph: 'graph', map: 'map', caseTable: 'case table', caseCard: 'case card',
  slider: 'slider', text: 'text', calculator: 'calculator', webView: 'web view',
};

const contextOf = (resource) => resource.match(/\[(.*)\]/)?.[1];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const isComponent = (resource) => resource === 'component' || resource.startsWith('component[');

/** A formula's move: joining, summarizing (aggregate) or calculating. */
function formulaMove(formula, context, attribute) {
  const detail = { context, formula, attribute };
  if (JOIN_FN.test(formula)) {
    return { move: 'merging', kind: 'join', confidence: 'inferred', detail,
      description: `Joined data from another dataset: ${formula}` };
  }
  return AGGREGATE_FN.test(formula)
    ? { move: 'summarizing', kind: 'formula', confidence: 'verified', detail,
      description: `Summarized with a formula: ${formula}` }
    : { move: 'calculating', kind: 'formula', confidence: 'verified', detail,
      description: `Calculated with a formula: ${formula}` };
}

function senseComponent(op, values) {
  const type = values?.type ?? '';
  const name = COMPONENT_NAMES[type] ?? COMPONENT_NAMES[values?.diType] ?? (type || 'component');

  if (FILTER_OUT_OPS.has(op)) {
    // §3.1's own example: "showing only the data from May 19" in a graph.
    const hidden = values?.numberHidden;
    return { move: 'filtering', kind: 'out', confidence: 'verified',
      detail: { componentId: values?.id, numberHidden: hidden },
      description: `Hid cases${hidden != null ? ` (${hidden} hidden)` : ''}` };
  }
  if (op === 'showAllCases') {
    return { move: 'filtering', kind: 'in', confidence: 'verified',
      detail: { componentId: values?.id }, description: 'Showed all cases again' };
  }
  if (op === 'legendAttributeChange' || op === 'attributeChange') {
    const attribute = values?.attributeName;
    if (!attribute) return null; // removing an attribute from a graph
    const legend = op === 'legendAttributeChange';
    const place = legend ? 'the legend' : AXIS_NAMES[values?.axisOrientation] ?? 'a graph axis';
    return { move: 'axis', kind: legend ? 'legend' : 'axis',
      confidence: legend ? 'inferred' : 'verified', needsAttributeType: true,
      detail: { componentId: values?.id, attribute, attributeId: values?.attributeId, place,
        axisOrientation: values?.axisOrientation, plotType: values?.plotType },
      description: legend ? `Coloured a graph by ${attribute}` : `Put ${attribute} on ${place}` };
  }
  if (/^togglePlotted/i.test(op)) {
    if (values?.isChecked !== true) return null; // only switching a measure on
    const measure = op.replace(/^togglePlotted/i, '') || 'measure';
    return { move: 'measure', kind: measure, confidence: measure === 'Mean' ? 'verified' : 'inferred',
      detail: { componentId: values?.id, measure }, description: `Added a ${measure} to a graph` };
  }
  if (op === 'create' && (type === 'graph' || type === 'map')) {
    return { move: 'representing', kind: type, confidence: type === 'graph' ? 'verified' : 'inferred',
      detail: { componentId: values?.id }, description: `Made a ${name}` };
  }
  if (op === 'delete') {
    return { move: 'closing', kind: type || 'component', confidence: 'inferred',
      detail: { componentId: values?.id, type }, description: `Closed a ${name}` };
  }
  if (MODEL_OP.test(op)) {
    if (values?.isChecked === false) return null; // only switching a model on
    const known = MODEL_NAMES[op];
    return { move: 'modeling', kind: op, confidence: known ? 'verified' : 'inferred',
      detail: { componentId: values?.id },
      description: known ? `Added ${known} to a graph` : `Added a model to a graph (${op})` };
  }
  return null;
}

function senseDataset(op, values, context) {
  if (op === 'createAttributes' || op === 'updateAttributes') {
    const withFormula = values?.result?.attrs?.find?.((a) => a?.formula);
    if (withFormula) return formulaMove(withFormula.formula, context, withFormula.name);
    if (op === 'updateAttributes') return null; // a rename or type change
    // §3.4: calculating is creating a new attribute, usually from a formula.
    return { move: 'calculating', kind: 'newColumn', confidence: 'verified',
      detail: { context }, description: 'Added a new attribute' };
  }
  if (op === 'createCollection') {
    return { move: 'hierarchy', kind: 'collection', confidence: 'verified',
      detail: { context }, description: `Made a new collection${context ? ` in ${context}` : ''}` };
  }
  if (op === 'deleteCases') {
    // §3.1: "filtering removes the irrelevant ones".
    const count = values?.result?.cases?.length ?? values?.result?.caseIDs?.length;
    return { move: 'filtering', kind: 'delete', confidence: 'inferred', detail: { context, count },
      description: count ? `Deleted ${plural(count, 'case')}` : 'Deleted cases' };
  }
  if (op === 'hideAttributes' || op === 'deleteAttributes') {
    const hide = op === 'hideAttributes';
    return { move: 'removingAttribute', kind: hide ? 'hide' : 'delete', confidence: 'inferred',
      detail: { context }, description: hide ? 'Hid an attribute' : 'Deleted an attribute' };
  }
  // r-sidebar's open spike question: sorting may arrive as `moveCases`.
  if (/sort/i.test(op) || op === 'moveCases') {
    return { move: 'sorting', kind: op, confidence: 'inferred',
      detail: { context }, description: 'Sorted a table' };
  }
  if (op === 'selectCases') {
    const count = values?.result?.cases?.length ?? 0;
    if (!count) return null; // clearing a selection
    return { move: 'selecting', kind: 'select', confidence: 'verified',
      detail: { context, count }, description: `Selected ${plural(count, 'case')}` };
  }
  return null;
}

function sense(notification) {
  const { resource = '', values = {} } = notification ?? {};
  const op = values?.operation;
  if (!op) return null;
  if (isComponent(resource)) return senseComponent(op, values);
  if (resource.startsWith('dataContextChangeNotice')) return senseDataset(op, values, contextOf(resource));
  if (resource === 'documentChangeNotice' && op === 'dataContextCountChanged') {
    // CODAP v3.1.1 also sends this when a graph is made (seen 2026-10-13), so
    // the caller confirms the dataset count rose (`needsDatasetCountCheck`).
    return { move: 'addingData', kind: 'newDataset', confidence: 'inferred', detail: {},
      description: 'Added a dataset to the document' };
  }
  return null;
}

const finish = (sensed) => {
  const info = MOVE_INFO[sensed.move];
  return { ...sensed, family: info.family, label: info.label };
};

/** True for a sensed move that only counts if the number of datasets rose. */
export const needsDatasetCountCheck = (sensed) => sensed?.move === 'addingData';

/**
 * True for a graph-attribute move whose category depends on the attribute's
 * type. Resolve the type, then pass it to `withAttributeType`.
 */
export const needsAttributeType = (sensed) => sensed?.needsAttributeType === true;

/**
 * Categorical attributes group (§3.2): on a legend or an axis they divide the
 * cases into subsets that share a value. Anything else stays a related move.
 */
export function withAttributeType(sensed, attributeType) {
  const { needsAttributeType: _, ...rest } = sensed;
  const detail = { ...rest.detail, attributeType: attributeType ?? null };
  if (attributeType === 'categorical') {
    // Inferred until a categorical attributeChange is seen live (docs/moves.md).
    return finish({ ...rest, move: 'grouping', confidence: 'inferred', detail,
      description: `Grouped a graph by ${detail.attribute} (${detail.place})` });
  }
  return finish({ ...rest, detail });
}

/**
 * Classify one notification. Returns `{ move, family, kind, label,
 * description, confidence, detail }` or null. A result with
 * `needsAttributeType` must go through `withAttributeType` before recording.
 */
export function classifyMove(notification) {
  const sensed = sense(notification);
  return sensed ? finish(sensed) : null;
}
