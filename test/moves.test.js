import { describe, expect, it } from 'vitest';
import {
  classifyMove, FAMILIES, MOVES, needsAttributeType, needsDatasetCountCheck, withAttributeType,
} from '../src/sensing/moves.js';

const n = (resource, values) => ({ resource, values });
const RC = 'dataContextChangeNotice[Roller Coasters]';

// Categories follow Erickson et al. (2019), "Data Moves". Section numbers in
// test names are the paper's.
describe('the six core data moves (§3)', () => {
  it.each([
    ['filtering out (§3.1)', n('component', { operation: 'hideUnselected', id: 4, numberHidden: 12 }), 'filtering', 'Hid cases (12 hidden)'],
    ['filtering in', n('component', { operation: 'showAllCases', id: 4 }), 'filtering', 'Showed all cases again'],
    ['calculating: a new attribute (§3.4)', n(RC, { operation: 'createAttributes' }), 'calculating', 'Added a new attribute'],
    ['calculating: a formula', n(RC, { operation: 'updateAttributes', result: { attrs: [{ formula: 'Drop / Max_Height' }] } }), 'calculating', 'Calculated with a formula: Drop / Max_Height'],
    ['summarizing: an aggregate formula (§3.3)', n(RC, { operation: 'updateAttributes', result: { attrs: [{ formula: 'mean(Top_Speed)' }] } }), 'summarizing', 'Summarized with a formula: mean(Top_Speed)'],
    ['summarizing: an aggregate formula on a new attribute', n(RC, { operation: 'createAttributes', result: { attrs: [{ name: 'n', formula: 'count()' }] } }), 'summarizing', 'Summarized with a formula: count()'],
    ['making hierarchy (§3.6)', n(RC, { operation: 'createCollection' }), 'hierarchy', 'Made a new collection in Roller Coasters'],
  ])('%s', (_name, notification, move, description) => {
    expect(classifyMove(notification)).toMatchObject({ move, family: 'data', description, confidence: 'verified' });
  });

  it('treats deleting cases as filtering, inferred', () => {
    expect(classifyMove(n(RC, { operation: 'deleteCases', result: { cases: [{}] } })))
      .toMatchObject({ move: 'filtering', family: 'data', kind: 'delete', confidence: 'inferred', description: 'Deleted 1 case' });
  });

  it('treats a lookup formula as joining (§3.5), inferred', () => {
    expect(classifyMove(n(RC, { operation: 'updateAttributes', result: { attrs: [{ formula: 'lookupByKey("Parks", "State", "Park", Park)' }] } })))
      .toMatchObject({ move: 'merging', family: 'data', kind: 'join', confidence: 'inferred' });
  });

  it('does not count a rename (updateAttributes without a formula)', () => {
    expect(classifyMove(n(RC, { operation: 'updateAttributes', result: { attrs: [{ name: 'speed' }] } }))).toBeNull();
  });
});

describe('grouping needs a categorical attribute (§3.2)', () => {
  // Live CODAP v3.1.1 payload (2026-10-13).
  const axis = n('component', { attributeId: 241786301008015, attributeName: 'Top_Speed', plotType: 'dotPlot', primaryAxis: 'x', axisOrientation: 'horizontal', operation: 'attributeChange', id: 46435896018581, type: 'DG.GraphView', diType: 'graph' });

  it('asks for the attribute type before recording a graph attribute', () => {
    const sensed = classifyMove(axis);
    expect(needsAttributeType(sensed)).toBe(true);
    expect(sensed.detail).toMatchObject({ attribute: 'Top_Speed', attributeId: 241786301008015, place: 'the x axis' });
  });

  it('a numeric attribute on an axis is a related activity, not grouping', () => {
    expect(withAttributeType(classifyMove(axis), 'numeric'))
      .toMatchObject({ move: 'axis', family: 'related', description: 'Put Top_Speed on the x axis', confidence: 'verified' });
  });

  it('a categorical attribute on an axis is grouping', () => {
    const sensed = withAttributeType(classifyMove(n('component', { ...axis.values, attributeName: 'Type' })), 'categorical');
    expect(sensed).toMatchObject({ move: 'grouping', family: 'data', confidence: 'inferred', description: 'Grouped a graph by Type (the x axis)' });
    expect(needsAttributeType(sensed)).toBe(false);
  });

  it('a categorical legend is grouping; a numeric legend only colours the graph', () => {
    const legend = (attributeName) => classifyMove(n('component', { operation: 'legendAttributeChange', attributeName }));
    expect(withAttributeType(legend('Type'), 'categorical')).toMatchObject({ move: 'grouping', description: 'Grouped a graph by Type (the legend)' });
    expect(withAttributeType(legend('Drop'), 'numeric')).toMatchObject({ move: 'axis', description: 'Coloured a graph by Drop' });
  });

  it('an unknown type is not counted as grouping', () => {
    expect(withAttributeType(classifyMove(axis), null)).toMatchObject({ move: 'axis', detail: { attributeType: null } });
  });

  it('removing an attribute from a graph is not a move', () => {
    expect(classifyMove(n('component', { operation: 'attributeChange', attributeName: '', axisOrientation: 'horizontal' }))).toBeNull();
  });
});

describe('beyond the core six: alters the data, not one of the six', () => {
  it('senses sorting (§3.7.1, §4.1) and removing attributes, inferred', () => {
    expect(classifyMove(n(RC, { operation: 'moveCases' }))).toMatchObject({ move: 'sorting', family: 'beyond', confidence: 'inferred' });
    expect(classifyMove(n(RC, { operation: 'hideAttributes' }))).toMatchObject({ move: 'removingAttribute', family: 'beyond', description: 'Hid an attribute' });
    expect(classifyMove(n(RC, { operation: 'deleteAttributes' }))).toMatchObject({ move: 'removingAttribute', description: 'Deleted an attribute' });
  });
});

describe('related activities, which the paper sets apart from data moves (§2.1, §3.7)', () => {
  it('a measure plotted on a graph is not summarizing: it records nothing in the data', () => {
    expect(classifyMove(n('component', { operation: 'togglePlottedMean', isChecked: true })))
      .toMatchObject({ move: 'measure', family: 'related', description: 'Added a Mean to a graph', confidence: 'verified' });
    expect(classifyMove(n('component', { operation: 'togglePlottedMean', isChecked: false }))).toBeNull();
  });

  it('senses making a graph, and ignores other new components', () => {
    expect(classifyMove(n('component', { operation: 'create', type: 'graph', id: 9 })))
      .toMatchObject({ move: 'representing', family: 'related', description: 'Made a graph' });
    expect(classifyMove(n('component', { operation: 'create', type: 'caseTable' }))).toBeNull();
  });

  // Live CODAP v3.1.1 payload (2026-10-13).
  it('senses a least-squares line being turned on, not off', () => {
    expect(classifyMove(n('component', { isChecked: true, operation: 'toggle LSRL', id: 46435896018581, type: 'DG.GraphView', diType: 'graph' })))
      .toMatchObject({ move: 'modeling', family: 'related', confidence: 'verified', description: 'Added a least-squares line to a graph' });
    expect(classifyMove(n('component', { isChecked: false, operation: 'toggle LSRL' }))).toBeNull();
    expect(classifyMove(n('component', { operation: 'toggle movable line' }))).toMatchObject({ move: 'modeling', confidence: 'inferred' });
  });

  it('senses selections but not clearing one', () => {
    expect(classifyMove(n('dataContextChangeNotice[C]', { operation: 'selectCases', result: { cases: [{}, {}] } })))
      .toMatchObject({ move: 'selecting', family: 'related', description: 'Selected 2 cases' });
    expect(classifyMove(n('dataContextChangeNotice[C]', { operation: 'selectCases', result: { cases: [] } }))).toBeNull();
  });

  it('a new dataset is "adding a dataset", not merging, and needs a count check', () => {
    const sensed = classifyMove(n('documentChangeNotice', { operation: 'dataContextCountChanged' }));
    expect(sensed).toMatchObject({ move: 'addingData', family: 'related', confidence: 'inferred' });
    expect(needsDatasetCountCheck(sensed)).toBe(true);
    expect(needsDatasetCountCheck(classifyMove(n('component', { operation: 'create', type: 'graph' })))).toBe(false);
  });

  it('closing a tile changes no data', () => {
    expect(classifyMove(n('component', { operation: 'delete', type: 'graph' })))
      .toMatchObject({ move: 'closing', family: 'related', description: 'Closed a graph' });
  });
});

describe('not sensed', () => {
  it('ignores layout, titles and unknown notifications', () => {
    expect(classifyMove(n('component', { operation: 'move' }))).toBeNull();
    expect(classifyMove(n('component', { operation: 'resize' }))).toBeNull();
    expect(classifyMove(n('component[46435896018581]', { from: 'A', to: 'B', operation: 'titleChange' }))).toBeNull();
    expect(classifyMove(n('somethingNew', { operation: 'whatever' }))).toBeNull();
    expect(classifyMove({})).toBeNull();
  });
});

describe('the MOVES table', () => {
  it('has unique moves, each in a known family, with exactly six core data moves', () => {
    expect(new Set(MOVES.map((m) => m.move)).size).toBe(MOVES.length);
    expect(MOVES.every((m) => m.family in FAMILIES)).toBe(true);
    expect(MOVES.filter((m) => m.family === 'data').map((m) => m.move))
      .toEqual(['filtering', 'grouping', 'summarizing', 'calculating', 'merging', 'hierarchy']);
  });
});
