import { describe, expect, it } from 'vitest';
import { attributeType } from '../src/codap/attribute-type.js';

// Answers in the shapes CODAP v3.2.1 gave (2026-12-22): one attribute by name,
// and items as { id, values }.
const fakeCodap = (contexts) => ({
  async request(action, resource) {
    if (resource === 'dataContextList') {
      return { success: true, values: Object.keys(contexts).map((name) => ({ name })) };
    }
    const [, context, attribute] = resource.match(/^dataContext\[(.*?)\]\.attribute\[(.*)\]$/) ?? [];
    if (context) {
      const attr = contexts[context].attrs.find((a) => a.name === attribute);
      return attr ? { success: true, values: attr } : { success: false };
    }
    const [, itemsOf] = resource.match(/^dataContext\[(.*?)\]\.itemSearch\[\*\]$/) ?? [];
    return { success: true, values: contexts[itemsOf].items.map((values, id) => ({ id, values })) };
  },
});

describe('attributeType', () => {
  const codap = fakeCodap({
    'Roller Coasters': {
      attrs: [{ id: 11, name: 'Type', type: 'categorical' }, { id: 12, name: 'Drop', type: 'numeric' },
        { id: 13, name: 'Speed2', type: null }, { id: 14, name: 'Label', type: null }, { id: 15, name: 'Empty', type: null }],
      items: [{ Speed2: 120, Label: 'fast', Empty: '' }, { Speed2: '98', Label: 'slow', Empty: '' }],
    },
    Parks: { attrs: [{ id: 21, name: 'Type', type: 'numeric' }], items: [] },
    'Exploration Log': { attrs: [{ id: 31, name: 'family', type: 'categorical' }], items: [] },
  });

  it('uses the declared type, and the id to choose between datasets sharing a name', async () => {
    expect(await attributeType(codap, { attributeId: 21, attribute: 'Type' })).toBe('numeric');
    expect(await attributeType(codap, { attributeId: '11', attribute: 'Type' })).toBe('categorical');
    expect(await attributeType(codap, { attribute: 'Drop' })).toBe('numeric');
  });

  it('infers an untyped formula attribute from its values', async () => {
    expect(await attributeType(codap, { attribute: 'Speed2' })).toBe('numeric');
    expect(await attributeType(codap, { attribute: 'Label' })).toBe('categorical');
    expect(await attributeType(codap, { attribute: 'Empty' })).toBeNull();
  });

  it('ignores the plugin\'s own log, and answers null when unknown or CODAP fails', async () => {
    expect(await attributeType(codap, { attribute: 'family' })).toBeNull();
    expect(await attributeType(codap, { attribute: 'Nope' })).toBeNull();
    expect(await attributeType({ request: async () => { throw new Error('timed out'); } }, { attribute: 'Type' })).toBeNull();
  });
});
