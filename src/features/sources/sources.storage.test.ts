import { fakeBrowser } from 'wxt/testing/fake-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { sourceStatesItem, updateSourceStates } from './sources.storage';

const state = (count: number) => ({ items: [], count });

describe('updateSourceStates', () => {
  beforeEach(() => fakeBrowser.reset());

  it('applies changes made at the same time one after another, so none is lost', async () => {
    await Promise.all([
      updateSourceStates((states) => ({ ...states, a: state(1) })),
      updateSourceStates((states) => ({ ...states, b: state(2) })),
      updateSourceStates((states) => ({ ...states, c: state(3) })),
    ]);
    expect(Object.keys(await sourceStatesItem.getValue()).sort()).toEqual(['a', 'b', 'c']);
  });

  it('keeps going after a change that fails', async () => {
    const failed = updateSourceStates(() => {
      throw new Error('broken');
    });
    await expect(failed).rejects.toThrow('broken');
    await updateSourceStates((states) => ({ ...states, a: state(1) }));
    expect(await sourceStatesItem.getValue()).toEqual({ a: state(1) });
  });
});
