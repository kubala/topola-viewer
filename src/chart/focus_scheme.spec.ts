import {createModelGraph, ModelData} from 'topola/model';
import {describe, expect, it} from 'vitest';
import {createFocusScheme, getRelatedSets} from './focus_scheme';

// GP1+GP2 -> F (+ M, whose parents are MP1+MP2) -> C (+ CS) -> G
// F also had a second marriage to X with child H; F has a sibling U.
const data: ModelData = {
  indis: [
    {id: 'GP1', fams: ['fGP']},
    {id: 'GP2', fams: ['fGP']},
    {id: 'U', famc: 'fGP'},
    {id: 'F', famc: 'fGP', fams: ['fF', 'fF2']},
    {id: 'M', famc: 'fMP', fams: ['fF']},
    {id: 'MP1', fams: ['fMP']},
    {id: 'MP2', fams: ['fMP']},
    {id: 'X', fams: ['fF2']},
    {id: 'H', famc: 'fF2'},
    {id: 'C', famc: 'fF', fams: ['fC']},
    {id: 'CS', fams: ['fC']},
    {id: 'G', famc: 'fC'},
    {id: 'S', famc: 'fF'},
  ],
  fams: [
    {id: 'fGP', husb: 'GP1', wife: 'GP2', children: ['U', 'F']},
    {id: 'fMP', husb: 'MP1', wife: 'MP2', children: ['M']},
    {id: 'fF', husb: 'F', wife: 'M', children: ['C', 'S']},
    {id: 'fF2', husb: 'F', wife: 'X', children: ['H']},
    {id: 'fC', husb: 'C', wife: 'CS', children: ['G']},
  ],
};
const graph = createModelGraph(data);

describe('getRelatedSets', () => {
  it('includes ancestors, descendants and their partners', () => {
    const {people, families} = getRelatedSets(graph, 'C');
    expect([...people].sort()).toEqual(
      ['C', 'CS', 'F', 'G', 'GP1', 'GP2', 'M', 'MP1', 'MP2'].sort(),
    );
    expect([...families].sort()).toEqual(['fC', 'fF', 'fGP', 'fMP'].sort());
  });

  it('leaves out siblings, and other marriages of ancestors', () => {
    const {people, families} = getRelatedSets(graph, 'C');
    for (const id of ['S', 'U', 'X', 'H']) {
      expect(people.has(id)).toBe(false);
    }
    expect(families.has('fF2')).toBe(false);
  });

  it('includes all marriages of the person and their descendants', () => {
    const {people, families} = getRelatedSets(graph, 'F');
    expect(people.has('X')).toBe(true);
    expect(people.has('H')).toBe(true);
    expect(people.has('S')).toBe(true);
    expect(families.has('fF2')).toBe(true);
    expect(people.has('U')).toBe(false);
  });

  it('is empty for an unknown person', () => {
    expect(getRelatedSets(graph, 'nope').people.size).toBe(0);
  });
});

describe('createFocusScheme', () => {
  const ctx = (personId: string) =>
    ({personId, nodeId: 'n', generation: 0, viewState: {}}) as never;

  it('marks the selected person and dims unrelated ones', () => {
    const scheme = createFocusScheme({
      graph,
      getSelectedId: () => 'C',
      dim: true,
    });
    expect(scheme.classifyPerson?.(ctx('C'))).toBe('focus-selected');
    expect(scheme.classifyPerson?.(ctx('G'))).toBeUndefined();
    expect(scheme.classifyPerson?.(ctx('S'))).toBe('focus-dim');
  });

  it('does not dim when dimming is off', () => {
    const scheme = createFocusScheme({
      graph,
      getSelectedId: () => 'C',
      dim: false,
    });
    expect(scheme.classifyPerson?.(ctx('C'))).toBe('focus-selected');
    expect(scheme.classifyPerson?.(ctx('S'))).toBeUndefined();
  });

  it('follows the selection', () => {
    let selected = 'C';
    const scheme = createFocusScheme({
      graph,
      getSelectedId: () => selected,
      dim: true,
    });
    expect(scheme.classifyPerson?.(ctx('S'))).toBe('focus-dim');
    selected = 'S';
    expect(scheme.classifyPerson?.(ctx('S'))).toBe('focus-selected');
    expect(scheme.classifyPerson?.(ctx('G'))).toBe('focus-dim');
  });
});
