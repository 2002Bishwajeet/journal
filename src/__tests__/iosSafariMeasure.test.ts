// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { measureLayout } from '../../e2e/ios/checks';

const rect = (top: number, bottom: number) => () => ({ top, bottom, left: 0, right: 100, width: 100, height: bottom - top }) as DOMRect;

/** A phone sidebar: a 300 px scroll area with Trash, its last button, ending at `trashBottom`. */
function sidebar(trashBottom: number) {
  document.body.innerHTML = '<aside aria-label="Sidebar"><div data-slot="scroll-area-viewport"><button>Trash</button></div></aside>';
  const scroller = document.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!;
  const trash = document.querySelector('button')!;
  Object.defineProperties(scroller, { clientHeight: { value: 300 }, scrollHeight: { value: Math.max(300, trashBottom) } });
  for (const [el, bottom] of [[scroller, 300], [trash, trashBottom]] as const) {
    el.getBoundingClientRect = rect(0, bottom);
    el.getClientRects = () => [rect(0, bottom)()] as unknown as DOMRectList;
  }
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('iOS Safari sidebar footer measure', () => {
  it('should measure the last button when the sidebar does not scroll', () => {
    sidebar(280);
    expect(measureLayout().sidebarFooter?.bottom).toBe(280);
  });

  it('should measure the scroll area when Trash is scrolled below the fold (#1289)', () => {
    sidebar(375);
    expect(measureLayout().sidebarFooter?.bottom).toBe(300);
  });
});
