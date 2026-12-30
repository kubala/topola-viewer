import {describe, expect, it} from 'vitest';
import {
  argsToConfig,
  configToArgs,
  DEFALUT_CONFIG,
  GenerationLimit,
  getGenerationsDown,
  getGenerationsUp,
  Occupations,
  SelectionBehavior,
  Titles,
} from './config';

describe('configToArgs', () => {
  it('removes occupations, titles, and generation limits from the URL when default', () => {
    const args = configToArgs(DEFALUT_CONFIG);
    // null removes a previous value from the URL (see getUrlForArgs).
    expect(args.o).toBeNull();
    expect(args.t).toBeNull();
    expect(args.gu).toBeNull();
    expect(args.gd).toBeNull();
  });

  it('writes occupations, titles, and generation limits to the URL when set', () => {
    const config = {
      ...DEFALUT_CONFIG,
      occupations: Occupations.SHOW,
      titles: Titles.SHOW,
      generationsUp: GenerationLimit.LIMITED,
      generationsUpCount: 4,
      generationsDown: GenerationLimit.LIMITED,
      generationsDownCount: 0,
    };
    const args = configToArgs(config);
    expect(args.o).toBe('s');
    expect(args.t).toBe('s');
    expect(args.gu).toBe('4');
    expect(args.gd).toBe('0');
    expect(getGenerationsUp(config)).toBe(4);
    expect(getGenerationsDown(config)).toBe(0);
  });

  it('returns undefined generation limits when set to ALL', () => {
    expect(getGenerationsUp(DEFALUT_CONFIG)).toBeUndefined();
    expect(getGenerationsDown(DEFALUT_CONFIG)).toBeUndefined();
  });
});

describe('selection behavior', () => {
  it('is reorder by default and not written to the URL', () => {
    expect(argsToConfig({}).selectionBehavior).toBe(SelectionBehavior.REORDER);
    expect(configToArgs(DEFALUT_CONFIG).sb).toBeNull();
  });

  it('round-trips through the URL', () => {
    for (const [behavior, arg] of [
      [SelectionBehavior.DIM, 'd'],
      [SelectionBehavior.LOCK, 'l'],
    ] as const) {
      const args = configToArgs({
        ...DEFALUT_CONFIG,
        selectionBehavior: behavior,
      });
      expect(args.sb).toBe(arg);
      expect(argsToConfig({sb: arg}).selectionBehavior).toBe(behavior);
    }
  });

  it('ignores unknown values', () => {
    expect(argsToConfig({sb: 'x'}).selectionBehavior).toBe(
      SelectionBehavior.REORDER,
    );
  });
});
