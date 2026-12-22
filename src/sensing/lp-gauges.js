/**
 * Learning-progression gauges: patterns in the move log that are evidence for
 * statements in the data science Learning Progressions (draft, Winter 2027 V2,
 * Strands A–E). The statement codes each gauge gives evidence for come from
 * ./lp-codes.js, generated from the catalog of all 718 statements; the
 * statements' text is on the explainer page, not in this repository.
 *
 * A gauge is evidence that a student DID something a statement names. It is
 * not evidence that they understood it, explained it, or chose it for a good
 * reason: most statements also ask for that, and need the student's words
 * (see the catalog's commentary).
 *
 * Every gauge is computed from the move log alone, by replaying it, so it
 * works the same on a live session and a restored one. The replay keeps, per
 * graph, the attribute last put on each axis and legend, the measures and
 * models switched on, and whether cases were hidden.
 *
 * Known limits of the replay:
 *   - removing an attribute from a graph is not sensed, so a graph "has" an
 *     attribute until another replaces it in the same place;
 *   - switching a measure or model OFF is not sensed, so it stays on;
 *   - measure and model notifications are assumed to carry the same graph id
 *     as attribute notifications (not yet checked live);
 *   - measure names other than Mean are inferred from CODAP's operation names.
 */

import { GAUGE_CODES } from './lp-codes.js';

const isNumeric = (t) => t === 'numeric';
const isCategorical = (t) => t === 'categorical';
const PLACE = { 'the x axis': 'x', 'the y axis': 'y', 'the legend': 'legend' };

const CENTER = /^(mean|median)$/i;
const SPREAD = /dev|mad|iqr|box|range|variance|percentile/i;
const COUNTING = /count|percent|proportion/i;
const PROPORTION = /percent|proportion/i;
const FORMULA_CENTER = /\b(mean|median)\s*\(/i;
const FORMULA_SPREAD = /\b(stdDev|mad|variance|iqr|percentile)\s*\(|\bmax\s*\([^)]*\)\s*-\s*min\s*\(/i;
const FORMULA_COUNT = /\bcount\s*\(/i;
// A formula that turns values into categories: an if(), or a comparison
// whose result is a quoted label.
const MAKES_CATEGORY = /\bif\s*\(|[<>]=?[^"']*["'][^"']+["']/i;

function graphOf(graphs, id) {
  if (id == null) return null;
  if (!graphs.has(id)) {
    graphs.set(id, { id, x: null, y: null, legend: null, measures: new Set(), models: new Set(),
      hidOut: false, kind: 'graph' });
  }
  return graphs.get(id);
}

const placed = (g) => [g.x, g.y, g.legend].filter(Boolean);
const axes = (g) => [g.x, g.y].filter(Boolean);
const grouped = (g) => placed(g).some((a) => isCategorical(a.type));
const scatter = (g) => isNumeric(g.x?.type) && isNumeric(g.y?.type);
const hasMeasure = (g, re) => [...g.measures].some((m) => re.test(m));

/**
 * The gauges (codes: GAUGE_CODES[id]). `holds(state, entry)` runs after each entry and returns a key
 * (e.g. a graph id) when the pattern holds, or null. Distinct keys count as
 * separate pieces of evidence.
 */
export const GAUGES = [
  // Representing data
  { id: 'singleVar', group: 'Graphs', label: 'Graphed one attribute on its own',
    holds: (s) => s.graph && placed(s.graph).length === 1 && s.graph.id },
  { id: 'multiVar', group: 'Graphs', label: 'Graphed two or more attributes together',
    holds: (s) => s.graph && placed(s.graph).length >= 2 && s.graph.id },
  { id: 'categoricalGraph', group: 'Graphs', label: 'Graphed a categorical attribute on an axis',
    holds: (s) => s.graph && axes(s.graph).some((a) => isCategorical(a.type)) && s.graph.id },
  { id: 'bothTypes', group: 'Graphs', label: 'Used both categorical and numeric attributes',
    holds: (s) => s.typesUsed.has('categorical') && s.typesUsed.has('numeric') && 'session' },
  { id: 'scatter', group: 'Graphs', label: 'Made a scatterplot of two numeric attributes',
    holds: (s) => s.graph && scatter(s.graph) && s.graph.id },
  { id: 'timeGraph', group: 'Graphs', label: 'Graphed an attribute over time (a date on an axis)',
    holds: (s) => s.graph && axes(s.graph).some((a) => a.type === 'date') && s.graph.id },
  { id: 'map', group: 'Graphs', label: 'Made a map',
    holds: (s, e) => e.move === 'representing' && e.kind === 'map' && e.id },
  { id: 'multipleViews', group: 'Graphs', label: 'Looked at the data in two or more graphs',
    holds: (s) => s.graphs.size >= 2 && 'session' },

  // Colour
  { id: 'colorByCategory', group: 'Colour', label: 'Coloured a graph by a categorical attribute',
    holds: (s) => s.graph && isCategorical(s.graph.legend?.type) && s.graph.id },
  { id: 'shading', group: 'Colour', label: 'Shaded a graph by a numeric attribute',
    holds: (s) => s.graph && isNumeric(s.graph.legend?.type) && s.graph.id },
  { id: 'colorScatter', group: 'Colour', label: 'Coloured a scatterplot by category',
    holds: (s) => s.graph && scatter(s.graph) && isCategorical(s.graph.legend?.type) && s.graph.id },

  // Comparing groups and subsets
  { id: 'groupCompare', group: 'Comparing groups', label: 'Split a numeric attribute by a categorical one',
    holds: (s) => s.graph && grouped(s.graph) && axes(s.graph).some((a) => isNumeric(a.type)) && s.graph.id },
  { id: 'groupMeasure', group: 'Comparing groups', label: 'Added a measure to a grouped graph',
    holds: (s) => s.graph && grouped(s.graph) && s.graph.measures.size > 0 && s.graph.id },
  { id: 'groupSpread', group: 'Comparing groups', label: 'Compared spread across groups (spread measure or box plot on a grouped graph)',
    holds: (s) => s.graph && grouped(s.graph) && hasMeasure(s.graph, SPREAD) && s.graph.id },
  { id: 'subsetCompare', group: 'Comparing groups', label: 'Hid cases in a graph that shows a measure',
    holds: (s) => s.graph && s.graph.hidOut && s.graph.measures.size > 0 && s.graph.id },

  // Summaries
  { id: 'center', group: 'Summaries', label: 'Used a measure of center (mean or median)',
    holds: (s, e) => ((s.graph && hasMeasure(s.graph, CENTER))
      || (e.move === 'summarizing' && FORMULA_CENTER.test(e.detail?.formula ?? ''))) && (s.graph?.id ?? e.id) },
  { id: 'spread', group: 'Summaries', label: 'Used a measure of spread',
    holds: (s, e) => ((s.graph && hasMeasure(s.graph, SPREAD))
      || (e.move === 'summarizing' && FORMULA_SPREAD.test(e.detail?.formula ?? ''))) && (s.graph?.id ?? e.id) },
  { id: 'boxPlot', group: 'Summaries', label: 'Added a box plot',
    holds: (s) => s.graph && hasMeasure(s.graph, /box/i) && s.graph.id },
  { id: 'meanMedian', group: 'Summaries', label: 'Showed mean and median on the same graph',
    holds: (s) => s.graph && hasMeasure(s.graph, /^mean$/i) && hasMeasure(s.graph, /^median$/i) && s.graph.id },
  { id: 'frequencyTable', group: 'Summaries', label: 'Counted cases in categories',
    holds: (s, e) => ((s.graph && grouped(s.graph) && hasMeasure(s.graph, COUNTING))
      || (e.move === 'summarizing' && FORMULA_COUNT.test(e.detail?.formula ?? ''))) && (s.graph?.id ?? e.id) },
  { id: 'proportions', group: 'Summaries', label: 'Summarized with percents or proportions',
    holds: (s, e) => ((s.graph && hasMeasure(s.graph, PROPORTION))
      || (e.move === 'summarizing' && FORMULA_COUNT.test(e.detail?.formula ?? '') && /\//.test(e.detail.formula)))
      && (s.graph?.id ?? e.id) },
  { id: 'groupSummary', group: 'Summaries', label: 'Summarized groups in a hierarchical dataset',
    holds: (s, e) => e.move === 'summarizing' && s.hierarchical.has(e.detail?.context) && e.detail.context },

  // Models
  { id: 'lineOfBestFit', group: 'Models', label: 'Added a line or curve to a scatterplot',
    holds: (s) => s.graph && scatter(s.graph) && s.graph.models.size > 0 && s.graph.id },
  { id: 'groupFits', group: 'Models', label: 'Added a line to a scatterplot coloured by category',
    holds: (s) => s.graph && scatter(s.graph) && isCategorical(s.graph.legend?.type)
      && s.graph.models.size > 0 && s.graph.id },

  // Making new variables
  { id: 'derivedCategory', group: 'New variables', label: 'Made categories from values with a formula',
    holds: (s, e) => /calculating|summarizing/.test(e.move) && MAKES_CATEGORY.test(e.detail?.formula ?? '')
      && (e.detail.attribute ?? e.id) },
  { id: 'derivedThenGrouped', group: 'New variables', label: 'Grouped by an attribute they made with a formula',
    holds: (s, e) => e.move === 'grouping' && s.madeByFormula.has(e.detail?.attribute) && e.detail.attribute },

  // Process
  { id: 'cycles', group: 'Process', label: 'Went back to change the data after graphing it (twice or more)',
    holds: (s) => s.returns >= 2 && 'session' },
];

/** Replay the log and evaluate every gauge. */
export function evaluateGauges(entries = []) {
  const state = { graphs: new Map(), typesUsed: new Set(), madeByFormula: new Set(),
    hierarchical: new Set(), returns: 0, phase: null, graph: null };
  const hits = Object.fromEntries(GAUGES.map((g) => [g.id, { keys: new Set(), entries: [], inferred: false }]));

  for (const e of entries) {
    const d = e.detail ?? {};
    state.graph = null;
    if (e.move === 'representing') {
      const g = graphOf(state.graphs, d.componentId ?? `made-${e.id}`);
      g.kind = e.kind;
      state.graph = g;
    } else if ((e.move === 'axis' || e.move === 'grouping') && d.attribute) {
      const g = graphOf(state.graphs, d.componentId);
      const where = PLACE[d.place];
      if (g && where) g[where] = { attribute: d.attribute, type: d.attributeType ?? null };
      if (d.attributeType) state.typesUsed.add(d.attributeType);
      state.graph = g;
    } else if (e.move === 'measure') {
      state.graph = graphOf(state.graphs, d.componentId);
      state.graph?.measures.add(d.measure ?? e.kind);
    } else if (e.move === 'modeling') {
      state.graph = graphOf(state.graphs, d.componentId);
      state.graph?.models.add(e.kind);
    } else if (e.move === 'filtering' && e.kind === 'out') {
      state.graph = graphOf(state.graphs, d.componentId);
      if (state.graph) state.graph.hidOut = true;
    } else if (e.move === 'hierarchy') {
      if (d.context) state.hierarchical.add(d.context);
    }
    if ((e.move === 'calculating' || e.move === 'summarizing') && d.attribute) {
      state.madeByFormula.add(d.attribute);
    }
    // A "return": a data move after a related activity that followed a data move.
    const phase = e.family === 'related' ? 'look' : 'change';
    if (e.move !== 'selecting' && e.move !== 'closing') {
      if (phase === 'change' && state.phase === 'look' && state.sawChange) state.returns += 1;
      if (phase === 'change') state.sawChange = true;
      state.phase = phase;
    }

    for (const gauge of GAUGES) {
      const key = gauge.holds(state, e);
      if (key == null || key === false) continue;
      const hit = hits[gauge.id];
      if (hit.keys.has(key)) continue;
      hit.keys.add(key);
      hit.entries.push(e.id);
      if (e.confidence === 'inferred') hit.inferred = true;
    }
  }

  return GAUGES.map((g) => {
    const hit = hits[g.id];
    return { id: g.id, group: g.group, label: g.label, codes: GAUGE_CODES[g.id] ?? [],
      met: hit.keys.size > 0, count: hit.keys.size, entryIds: hit.entries,
      confidence: hit.keys.size === 0 ? null : hit.inferred ? 'inferred' : 'verified',
      ...(g.id === 'cycles' ? { value: state.returns } : {}) };
  });
}
