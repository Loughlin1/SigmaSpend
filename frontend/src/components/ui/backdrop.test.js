import { describe, expect, it } from 'vitest';
import { isBackdropPress } from './backdrop';

const backdrop = { clientWidth: 985, clientHeight: 600, scrollHeight: 900 };
const press = (over) => ({ target: backdrop, currentTarget: backdrop, clientX: 20, ...over });

describe('isBackdropPress', () => {
  it('is true on the dimmed page', () => {
    expect(isBackdropPress(press())).toBe(true);
  });

  it('is false inside the dialog', () => {
    expect(isBackdropPress(press({ target: {} }))).toBe(false);
  });

  it('is false on the scrollbar of a tall dialog', () => {
    expect(isBackdropPress(press({ clientX: 990 }))).toBe(false);
  });
});
