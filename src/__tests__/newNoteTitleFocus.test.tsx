// @vitest-environment happy-dom
/** #825: "New" focuses the new note's title on touch layouts only, and the mark is used once.
 * #1730: a helper field focused in the tap holds the iOS keyboard until the title takes it over. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { DocumentMetadata } from '@/types';

const note = vi.hoisted(() => ({ isLoading: false }));
vi.mock('@/components/editor/EditorContext', () => ({
  useEditorContext: () => ({ editor: null, isLoading: note.isLoading }),
}));
vi.mock('@/hooks', () => ({ useDeviceType: () => 'desktop' }));
vi.mock('@/components/editor/EditorToolbar', () => ({ default: () => null }));
vi.mock('@/components/editor/MobileToolbar', () => ({ default: () => null }));
vi.mock('@/components/editor/BubbleMenuToolbar', () => ({ default: () => null }));
vi.mock('@/components/editor/table/TableColumnMenu', () => ({ TableColumnMenu: () => null }));
vi.mock('@/components/editor/table/TableRowMenu', () => ({ TableRowMenu: () => null }));
vi.mock('@/components/editor/TagInput', () => ({ TagInput: () => null }));
vi.mock('@/components/editor/NoteCover', () => ({ NoteCover: () => null }));

import TipTapEditor from '@/components/editor/TipTapEditor';
import { closeKeyboard, createNewNote, markNewNote, takeNewNote } from '@/lib/newNoteFocus';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const meta = (title: string) => ({ title, timestamps: {} }) as unknown as DocumentMetadata;

let root: Root;
let host: HTMLElement;
const field = () => host.querySelector<HTMLTextAreaElement>('textarea[placeholder="Untitled"]')!;
const helper = () => document.querySelector<HTMLTextAreaElement>('body > textarea');
const show = (focusNewTitle: boolean, onMetadataChange?: (metadata: DocumentMetadata) => void) =>
  act(async () => {
    root.render(createElement(TipTapEditor, { noteId: 'n', metadata: meta(''), focusNewTitle, onMetadataChange }));
  });

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  closeKeyboard();
  note.isLoading = false;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('TipTapEditor new-note title focus', () => {
  it('focuses the title of a new note on a touch layout', async () => {
    markNewNote('n');
    await show(true);
    expect(document.activeElement).toBe(field());
  });

  it('does not focus on desktop, and clears the mark so a later touch layout does not focus', async () => {
    markNewNote('n');
    await show(false);
    expect(document.activeElement).not.toBe(field());
    expect(takeNewNote('n')).toBe(false);
  });

  it('does not focus a note that New did not create', async () => {
    await show(true);
    expect(document.activeElement).not.toBe(field());
  });
});

describe('the keyboard helper of New note on a phone (#1730)', () => {
  const tapNew = () => {
    vi.stubGlobal('innerWidth', 393);
    return createNewNote(async () => ({ docId: 'n' }));
  };

  it('hands the keyboard over to the title once the note has loaded', async () => {
    note.isLoading = true;
    await tapNew();
    await show(true);
    expect(document.activeElement).toBe(helper());

    note.isLoading = false;
    await show(true);
    expect(document.activeElement).toBe(field());
    expect(helper()).toBeNull();
  });

  it('keeps and saves text typed before the title is ready', async () => {
    const save = vi.fn();
    await tapNew();
    helper()!.value = 'Shopping\nlist';
    await show(true, save);
    expect(field().value).toBe('Shopping list');
    expect(document.activeElement).toBe(field());

    await act(async () => root.unmount());
    root = createRoot(host);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ title: 'Shopping list' }));
  });

  it('the helper field is hidden, off VoiceOver and too large to zoom', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await tapNew();
    const el = helper()!;
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.tabIndex).toBe(-1);
    expect(el.style).toMatchObject({ position: 'fixed', top: '0px', opacity: '0', fontSize: '16px' });
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('goes when it loses the focus, and its text still reaches the title', async () => {
    await tapNew();
    helper()!.value = 'Milk';
    helper()!.blur();
    expect(helper()).toBeNull();
    await show(true);
    expect(field().value).toBe('Milk');
  });

  it('closes after 10 s for a title that never comes', async () => {
    vi.useFakeTimers();
    await tapNew();
    vi.advanceTimersByTime(10_000);
    expect(helper()).toBeNull();
    expect(document.activeElement).toBe(document.body);
    takeNewNote('n');
  });
});
