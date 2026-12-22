import { describe, expect, it } from 'vitest';
import { classifyMove, needsAttributeType, withAttributeType } from '../src/sensing/moves.js';
import { MoveLog } from '../src/sensing/move-log.js';
import { evaluateGauges, GAUGES } from '../src/sensing/lp-gauges.js';
import { GAUGE_CODES } from '../src/sensing/lp-codes.js';
import { sizeBand } from '../src/codap/dataset-profile.js';

const RC = 'dataContextChangeNotice[Roller Coasters]';
const TYPES = { Type: 'categorical', Design: 'categorical', Speed_Class: 'categorical',
  Top_Speed: 'numeric', Max_Height: 'numeric', Drop: 'numeric', Opened: 'date' };

// Build a log the way main.js does: classify each notification, resolve the
// attribute type, add to a MoveLog.
function session(...notifications) {
  const log = new MoveLog();
  for (const [resource, values] of notifications) {
    const sensed = classifyMove({ resource, values });
    if (!sensed) continue;
    log.add(needsAttributeType(sensed) ? withAttributeType(sensed, TYPES[sensed.detail.attribute]) : sensed);
  }
  return Object.fromEntries(evaluateGauges(log.entries).map((g) => [g.id, g]));
}
const graph = (id) => ['component', { operation: 'create', type: 'graph', id }];
const x = (id, attributeName) => ['component', { operation: 'attributeChange', id, attributeName, axisOrientation: 'horizontal' }];
const y = (id, attributeName) => ['component', { operation: 'attributeChange', id, attributeName, axisOrientation: 'vertical' }];
const legend = (id, attributeName) => ['component', { operation: 'legendAttributeChange', id, attributeName }];
const measure = (id, name) => ['component', { operation: `togglePlotted${name}`, id, isChecked: true }];
const formula = (name, f) => [RC, { operation: 'createAttributes', result: { attrs: [{ name, formula: f }] } }];

describe('learning-progression gauges', () => {
  it('lists codes for every gauge and starts with none met', () => {
    const code = /^((K-2|3-5|6-8|9-10|11-12)\.[A-E]\.\d\.\d|Adv\.[A-E]\.\d\.\d)[a-z]$/;
    expect(GAUGES.every((g) => GAUGE_CODES[g.id]?.length > 0 && GAUGE_CODES[g.id].every((c) => code.test(c)))).toBe(true);
    // Every gauge the catalog names exists, except the dataset profile (src/codap/dataset-profile.js).
    expect(Object.keys(GAUGE_CODES).filter((id) => id !== 'datasetProfile' && !GAUGES.some((g) => g.id === id))).toEqual([]);
    expect(Object.values(session()).some((g) => g.met)).toBe(false);
  });

  it('sees a scatterplot, then a line of best fit on it (6-8.C.2.3b)', () => {
    const g = session(graph(1), x(1, 'Top_Speed'), y(1, 'Max_Height'),
      ['component', { operation: 'toggle LSRL', id: 1, isChecked: true }]);
    expect(g.scatter).toMatchObject({ met: true, count: 1 });
    expect(g.lineOfBestFit.met).toBe(true);
    expect(g.multiVar.met).toBe(true);
    expect(g.singleVar.met).toBe(true); // before y was added, x was graphed alone
    expect(g.groupCompare.met).toBe(false);
  });

  it('sees groups compared with a measure, and spread across groups', () => {
    const g = session(graph(2), x(2, 'Type'), y(2, 'Top_Speed'), measure(2, 'Mean'), measure(2, 'BoxPlot'));
    expect(g.groupCompare.met).toBe(true);
    expect(g.groupMeasure.met).toBe(true);
    expect(g.groupSpread).toMatchObject({ met: true, confidence: 'inferred' }); // BoxPlot's name is inferred
    expect(g.center.met).toBe(true);
    expect(g.bothTypes.met).toBe(true);
    expect(g.categoricalGraph.met).toBe(true);
  });

  it('tells colouring by category from shading by number', () => {
    const coloured = session(graph(3), x(3, 'Drop'), y(3, 'Top_Speed'), legend(3, 'Design'));
    expect(coloured.colorScatter.met).toBe(true);
    expect(coloured.colorByCategory.met).toBe(true);
    expect(coloured.shading.met).toBe(false);
    const shaded = session(graph(4), x(4, 'Drop'), legend(4, 'Max_Height'));
    expect(shaded.shading.met).toBe(true);
    expect(shaded.colorScatter.met).toBe(false);
  });

  it('links a category made with a formula to grouping by it later (6-8.B.1.2a)', () => {
    const g = session(formula('Speed_Class', 'if(Top_Speed > 60, "fast", "slow")'), graph(5), x(5, 'Speed_Class'));
    expect(g.derivedCategory.met).toBe(true);
    expect(g.derivedThenGrouped.met).toBe(true);
    const arithmetic = session(formula('Ratio', 'Drop / Max_Height'));
    expect(arithmetic.derivedCategory.met).toBe(false);
  });

  it('sees group summaries only in a dataset made hierarchical', () => {
    const flat = session(formula('avg', 'mean(Top_Speed)'));
    expect(flat.groupSummary.met).toBe(false);
    expect(flat.center.met).toBe(true);
    const nested = session([RC, { operation: 'createCollection' }], formula('avg', 'mean(Top_Speed)'));
    expect(nested.groupSummary.met).toBe(true);
  });

  it('sees a subset compared with a measure, mean with median, and a time graph', () => {
    const g = session(graph(6), x(6, 'Top_Speed'), measure(6, 'Mean'), measure(6, 'Median'),
      ['component', { operation: 'hideUnselected', id: 6, numberHidden: 9 }], graph(7), x(7, 'Opened'));
    expect(g.subsetCompare.met).toBe(true);
    expect(g.meanMedian.met).toBe(true);
    expect(g.timeGraph.met).toBe(true);
    expect(g.multipleViews.met).toBe(true);
  });

  it('counts returns to changing the data after looking at it', () => {
    const g = session(formula('a', 'Drop*2'), graph(8), formula('b', 'Drop*3'), x(8, 'b'), formula('c', 'Drop*4'));
    expect(g.cycles).toMatchObject({ met: true, value: 2 });
    expect(session(formula('a', 'Drop*2'), graph(9), formula('b', 'Drop*3')).cycles.met).toBe(false);
  });
});

describe('dataset size bands (B.4.3a)', () => {
  it.each([
    [{ attributes: 2, cases: 25 }, 'K-2'],
    [{ attributes: 4, cases: 50 }, '3-5'],
    [{ attributes: 16, cases: 157 }, '6-8'], // the Roller Coasters sample
    [{ attributes: 30, cases: 1500 }, '9-10'],
    [{ attributes: 30, cases: 5000 }, '11-12'],
    [{ attributes: null, cases: 10 }, null],
  ])('%o is grades %s', (size, band) => expect(sizeBand(size)).toBe(band));
});
