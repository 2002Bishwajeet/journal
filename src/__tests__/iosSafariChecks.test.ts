import { describe, expect, it } from 'vitest';
import { appTabBarProblem, appToolbarProblem, bootProblem, gestureProblems, layoutProblems, newNoteProblems, safeAreaProblem, zoomProblems, type GestureProbe, type Layout } from '../../e2e/ios/checks';

// A clean iPhone 15 portrait layout in Safari, keyboard down.
const ok: Layout = {
  origin: 'http://127.0.0.1:4173',
  scrollWidth: 393,
  innerWidth: 393,
  innerHeight: 659,
  viewport: { top: 0, height: 659 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
  focused: null,
  caret: null,
  toolbar: null,
  dialogFooter: null,
  searchSheet: null,
  sheet: null,
  sidebarFooter: { top: 610, bottom: 642, left: 8, right: 385 },
  largeTitle: { top: 48, bottom: 96, left: 0, right: 393 },
  tabBar: { top: 610, bottom: 659, left: 0, right: 98 },
  foreignRequests: [],
};

// Keyboard up: the visual viewport shrinks to the 323px above it.
const keyboard: Layout = {
  ...ok,
  viewport: { top: 0, height: 323 },
  focused: { name: 'editor', fontSize: 16 },
  caret: { top: 200, bottom: 220, left: 20, right: 20 },
  toolbar: { top: 275, bottom: 323, left: 0, right: 393 },
  sidebarFooter: null,
  tabBar: null,
};

describe('New note keyboard check (#1730)', () => {
  it('should fail when the keyboard is not shown or the title is not focused after New note', () => {
    expect(newNoteProblems('textarea[Untitled]', true)).toEqual([]);
    expect(newNoteProblems('textarea[Untitled]', false)).toEqual(['the keyboard did not open after a tap on New note']);
    expect(newNoteProblems('textarea[]', true)).toEqual(['after New note the focus is on textarea[], not on the title']);
    expect(newNoteProblems(undefined, false)).toHaveLength(2);
  });
});

describe('iOS Safari layout checks', () => {
  it('should pass a clean layout, with and without the keyboard', () => {
    expect(layoutProblems(ok, false)).toEqual([]);
    expect(layoutProblems(keyboard, true)).toEqual([]);
  });

  it('should flag a large title under the status bar (#830)', () => {
    const insets = { top: 59, right: 0, bottom: 34, left: 0 };
    expect(layoutProblems({ ...ok, insets, sidebarFooter: null, tabBar: null, largeTitle: { top: 103, bottom: 144, left: 0, right: 393 } }, false)).toEqual([]);
    expect(layoutProblems({ ...ok, insets, sidebarFooter: null, tabBar: null, largeTitle: { top: 20, bottom: 61, left: 0, right: 393 } }, false)).toEqual([
      'the large title starts at 20, under the status bar (safe area top 59)',
    ]);
  });

  it('should flag sideways scrolling', () => {
    expect(layoutProblems({ ...ok, scrollWidth: 420 }, false)).toEqual([
      'the page scrolls sideways: scrollWidth 420 > innerWidth 393',
    ]);
  });

  it('should flag a focused field under 16px, which iOS zooms into', () => {
    const problems = layoutProblems({ ...ok, focused: { name: 'input[Folder Name]', fontSize: 14 } }, false);
    expect(problems).toEqual(['the focused input[Folder Name] is 14px; iOS zooms into fields under 16px']);
  });

  it('should flag a shell sized with 100vh whose footer ends under Safari’s toolbar', () => {
    // 100vh is the viewport with Safari's toolbar hidden, taller than innerHeight.
    const problems = layoutProblems({ ...ok, sidebarFooter: { top: 700, bottom: 732, left: 8, right: 385 } }, false);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/sidebar footer ends at 732, below the usable bottom 659/);
  });

  it('should keep the sidebar footer clear of the bottom safe area', () => {
    const problems = layoutProblems({ ...ok, insets: { ...ok.insets, bottom: 34 } }, false);
    expect(problems[0]).toMatch(/below the usable bottom 625/);
  });

  it('should keep the tab bar buttons above the home indicator', () => {
    const insets = { ...ok.insets, bottom: 34 };
    expect(layoutProblems({ ...ok, insets, sidebarFooter: null, tabBar: { top: 576, bottom: 625, left: 0, right: 98 } }, false)).toEqual([]);
    const problems = layoutProblems({ ...ok, insets, sidebarFooter: null }, false);
    expect(problems).toEqual(['the tab bar ends at 659, below the usable bottom 625 (viewport minus the safe area)']);
  });

  it('should not flag the sidebar footer under the keyboard while a dialog field is focused', () => {
    const dialogField = { ...ok, viewport: { top: 0, height: 436 }, focused: { name: 'input[Folder Name]', fontSize: 16 }, sidebarFooter: { top: 619, bottom: 651, left: 8, right: 385 } };
    expect(layoutProblems(dialogField, false)).toEqual([]);
  });

  it('should flag dialog buttons under the keyboard while a dialog field is focused', () => {
    const field = { ...ok, viewport: { top: 0, height: 436 }, focused: { name: 'input[Folder Name]', fontSize: 16 }, sidebarFooter: null };
    expect(layoutProblems({ ...field, dialogFooter: { top: 380, bottom: 424, left: 24, right: 369 } }, false)).toEqual([]);
    expect(layoutProblems({ ...field, dialogFooter: { top: 410, bottom: 506, left: 24, right: 369 } }, false)).toEqual([
      'the dialog buttons (410–506) are outside the visual viewport (0–436)',
    ]);
  });

  it('should flag a search sheet that runs under the keyboard while its field is focused', () => {
    const field = { ...ok, viewport: { top: 0, height: 420 }, focused: { name: 'input[Search notes...]', fontSize: 18 }, sidebarFooter: null };
    expect(layoutProblems({ ...field, searchSheet: { top: 0, bottom: 420, left: 0, right: 393 } }, false)).toEqual([]);
    expect(layoutProblems({ ...field, searchSheet: { top: 0, bottom: 659, left: 0, right: 393 } }, false)).toEqual([
      'the search sheet (0–659) is outside the visual viewport (0–420)',
    ]);
  });

  it('should flag a sheet that stays under the keyboard while its field is focused', () => {
    const field = { ...ok, viewport: { top: 0, height: 336 }, focused: { name: 'input[Sheet field]', fontSize: 16 }, sidebarFooter: null };
    expect(layoutProblems({ ...field, sheet: { top: 40, bottom: 336, left: 0, right: 393 } }, false)).toEqual([]);
    expect(layoutProblems({ ...field, sheet: { top: 40, bottom: 659, left: 0, right: 393 } }, false)).toEqual([
      'the sheet (40–659) is outside the visual viewport (0–336)',
    ]);
  });

  it('should measure from 0 when Safari shrinks innerHeight to the visual viewport', () => {
    // Real iOS Safari numbers after it scrolled to the sheet's field (#823).
    const field = { ...ok, innerHeight: 436, viewport: { top: 223, height: 436 }, focused: { name: 'input[Sheet field]', fontSize: 16 }, sidebarFooter: null };
    expect(layoutProblems({ ...field, sheet: { top: 32, bottom: 436, left: 0, right: 393 } }, false)).toEqual([]);
    expect(layoutProblems({ ...field, sheet: { top: -191, bottom: 436, left: 0, right: 393 } }, false)).toEqual([
      'the sheet (-191–436) is outside the visual viewport (0–436)',
    ]);
  });

  it('should flag a caret or toolbar hidden behind the keyboard', () => {
    const problems = layoutProblems(
      { ...keyboard, caret: { top: 400, bottom: 420, left: 20, right: 20 }, toolbar: { top: 611, bottom: 659, left: 0, right: 393 } },
      true,
    );
    expect(problems).toEqual([
      'the caret (400–420) is outside the visual viewport (0–323)',
      'the mobile toolbar (611–659) is outside the visual viewport (0–323)',
    ]);
  });

  it('should use the visual viewport offset when Safari scrolls the page up for the keyboard', () => {
    // On screen: 300–623 of the layout viewport.
    const scrolled = { ...keyboard, viewport: { top: 300, height: 323 }, caret: { top: 400, bottom: 420, left: 20, right: 20 } };
    expect(layoutProblems({ ...scrolled, toolbar: { top: 575, bottom: 623, left: 0, right: 393 } }, true)).toEqual([]);
    expect(layoutProblems(scrolled, true)).toEqual(['the mobile toolbar (275–323) is outside the visual viewport (300–623)']);
  });

  it('should flag a missing caret or toolbar only while the keyboard is up', () => {
    const bare = { ...keyboard, caret: null, toolbar: null };
    expect(layoutProblems(bare, false)).toEqual([]);
    expect(layoutProblems(bare, true)).toEqual([
      'the keyboard is up but there is no caret',
      'the keyboard is up but the mobile toolbar is not shown',
    ]);
  });

  it('should flag requests that left the test origin', () => {
    const problems = layoutProblems({ ...ok, foreignRequests: ['https://fonts.example.com/a.woff2'] }, false);
    expect(problems).toEqual(['requests left the test origin: https://fonts.example.com/a.woff2']);
  });

  it('should require a non-zero safe area in some orientation', () => {
    const none = { top: 0, right: 0, bottom: 0, left: 0 };
    expect(safeAreaProblem([none, none])).toMatch(/viewport-fit=cover/);
    expect(safeAreaProblem([none, { ...none, left: 59 }])).toBeNull();
  });
});

// What the note list did during one gesture, with nothing wrong (#778).
const still: GestureProbe = { minTop: 0, maxTop: 0, maxPull: 0, pageMoved: 0, maxRowOffset: 0, firstRowOffset: 0 };

describe('iOS Safari note list gesture checks', () => {
  it('should pass gestures the list followed', () => {
    expect(gestureProblems('swipe', { ...still, maxRowOffset: 84, firstRowOffset: 80 })).toEqual([]);
    expect(gestureProblems('drift-scroll', { ...still, maxTop: 240 })).toEqual([]);
    expect(gestureProblems('pull', { ...still, maxPull: 75 })).toEqual([]);
    expect(gestureProblems('scroll-after-pull', { ...still, maxTop: 240 })).toEqual([]);
  });

  it('should flag a swipe that left the row shut', () => {
    expect(gestureProblems('swipe', still)).toEqual(['the swiped row is open 0px, not 80px']);
  });

  it('should flag a row that slid during a vertical scroll, or a scroll that did not happen', () => {
    expect(gestureProblems('drift-scroll', { ...still, maxTop: 10, maxRowOffset: 35 })).toEqual([
      'the list scrolled only 10px',
      'a row slid 35px during a vertical scroll',
    ]);
  });

  it('should flag a pull that WebKit rubber-banded or scrolled instead', () => {
    expect(gestureProblems('pull', { ...still, minTop: -60, maxTop: 12, pageMoved: 40 })).toEqual([
      'the page itself moved 40px',
      'the pull moved the list only 0px',
      'the list rubber-banded to scrollTop -60 during the pull',
      'the list scrolled to 12 during the pull',
    ]);
  });

  it('should flag a list stuck at the top after a pull', () => {
    expect(gestureProblems('scroll-after-pull', still)).toEqual(['the list stuck at the top: it scrolled only 0px after the pull']);
  });

  it('should flag a focus zoom and a viewport that blocks pinch zoom', () => {
    const meta = 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content';
    expect(zoomProblems('the sign-in field', 1, meta)).toEqual([]);
    expect(zoomProblems('the sign-in field', 1.12, meta)).toEqual(['focusing the sign-in field zoomed the page to 1.12x']);
    expect(zoomProblems('x', 1, 'width=device-width, maximum-scale=1')).toEqual(['the viewport meta blocks pinch zoom: "width=device-width, maximum-scale=1"']);
    expect(zoomProblems('x', 1, 'width=device-width, user-scalable=no')).toHaveLength(1);
    expect(zoomProblems('x', NaN, meta)).toEqual(['could not read visualViewport.scale after focusing x']);
  });
});

describe('iOS Safari reload boot check (#901)', () => {
  const marks = [
    { step: 'react', ms: 400 },
    { step: 'db-ready', ms: 3300 },
    { step: 'ui', ms: 3400 },
  ];

  it('should time the boot by the ui mark, not by when the check saw it', () => {
    expect(bootProblem(marks, 8_000)).toBeNull();
    expect(bootProblem(marks, 3_000)).toBe('the app showed 3400 ms after the reload, over 3 s');
  });

  it('should report a boot that never reached the app', () => {
    expect(bootProblem(marks.slice(0, 2), 8_000)).toBe('the app never showed (no ui boot mark)');
  });
});

describe('iOS app page height (#1699)', () => {
  it('should pass an app tab bar right above the home indicator', () => {
    expect(appTabBarProblem(818, 852)).toBeNull();
  });

  it('should fail when the page ends above the bottom of the screen', () => {
    expect(appTabBarProblem(725, 852)).toBe('the page ends at 759, the screen at 852');
  });

  it('should fail an app tab bar under the home indicator', () => {
    expect(appTabBarProblem(852, 852)).toBe('the page ends at 886, the screen at 852');
  });

  it('should pass only an app toolbar that sits on the keyboard', () => {
    expect(appToolbarProblem(548, 561)).toBeNull();
    expect(appToolbarProblem(455, 561)).toBe('the toolbar buttons end 106 pt above the keyboard, not 13');
    expect(appToolbarProblem(641, 561)).toBe('the toolbar buttons end -80 pt above the keyboard, not 13');
  });
});
