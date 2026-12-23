// @vitest-environment happy-dom
/** #1691: a title waiting for its save is saved when the page goes away, and copied to localStorage. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { DocumentMetadata } from '@/types';

vi.mock('@/components/editor/EditorContext', () => ({
  useEditorContext: () => ({ editor: null, isLoading: false }),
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
import { TitleSaver } from '@/lib/yjs/titleSaver';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-06-10T12:00:00.000Z');
const KEY = 'journal-unsaved-title:n';

let root: Root;
let host: HTMLElement;
let save: ReturnType<typeof vi.fn<(metadata: DocumentMetadata) => void>>;

const show = (title: string, modified = '2026-06-10T11:00:00.000Z') =>
  act(async () => {
    const metadata = { title, timestamps: { modified } } as unknown as DocumentMetadata;
    root.render(createElement(TipTapEditor, { noteId: 'n', metadata, onMetadataChange: save }));
  });
const type = (title: string) =>
  act(async () => {
    const field = host.querySelector<HTMLTextAreaElement>('textarea[placeholder="Untitled"]')!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, title);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};
const savedTitles = () => save.mock.calls.map(([metadata]) => metadata.title);
const copy = () => {
  const stored = localStorage.getItem(KEY);
  return stored && JSON.parse(Buffer.from(stored, 'base64').toString());
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  localStorage.clear();
  save = vi.fn();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await show('Old');
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  setVisibility('visible');
  vi.useRealTimers();
});

describe('the title on leaving', () => {
  it('saves a pending title at once when the page becomes hidden, and once only', async () => {
    await type('New é');
    expect(save).not.toHaveBeenCalled();
    setVisibility('hidden');
    expect(savedTitles()).toEqual(['New é']);
    expect(copy()).toEqual({ title: 'New é', from: ['Old'], at: NOW.toISOString() });
    window.dispatchEvent(new Event('pagehide'));
    vi.advanceTimersByTime(5000);
    expect(savedTitles()).toEqual(['New é']);
  });

  it('saves a pending title at once on pagehide, and once only', async () => {
    await type('New');
    window.dispatchEvent(new Event('pagehide'));
    expect(savedTitles()).toEqual(['New']);
    setVisibility('hidden');
    vi.advanceTimersByTime(5000);
    expect(savedTitles()).toEqual(['New']);
  });

  it('saves a pending title when the note closes', async () => {
    await type('New');
    await act(async () => root.render(null));
    expect(savedTitles()).toEqual(['New']);
    expect(copy().title).toBe('New');
  });

  it('still saves once per pause while the user types, and not when the page shows again', async () => {
    await type('N');
    vi.advanceTimersByTime(499);
    setVisibility('visible');
    await type('Ne');
    vi.advanceTimersByTime(499);
    expect(save).not.toHaveBeenCalled();
    expect(copy()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(savedTitles()).toEqual(['Ne']);
  });

  it('copies a title saved before the page was left too, over every title the database can still hold', async () => {
    await type('First');
    vi.advanceTimersByTime(500);
    await type('Second');
    vi.advanceTimersByTime(500);
    vi.advanceTimersByTime(3000);
    setVisibility('hidden');
    expect(copy()).toEqual({ title: 'Second', from: ['Old', 'First'], at: new Date(NOW.getTime() + 1000).toISOString() });
  });

  it('dates the copy no earlier than the row, whose time a sync takes from the server', async () => {
    await show('Old', '2026-06-10T12:00:30.000Z');
    await type('New');
    setVisibility('hidden');
    expect(copy().at).toBe('2026-06-10T12:00:30.000Z');
  });

  it('writes no copy for a title that was not edited', () => {
    setVisibility('hidden');
    window.dispatchEvent(new Event('pagehide'));
    expect(copy()).toBeNull();
  });

  it('writes the copy when a desktop window closes', async () => {
    await type('New');
    await TitleSaver.saveAll();
    expect(savedTitles()).toEqual(['New']);
    expect(copy().title).toBe('New');
  });
});
