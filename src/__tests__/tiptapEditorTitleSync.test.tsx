// @vitest-environment happy-dom
/**
 * #534: the title field follows metadata.title unless the user is typing in it.
 * #1700: the stored "Untitled" is the field's placeholder, not its value, and the loading text waits.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { DocumentMetadata } from '@/types';

const context = vi.hoisted(() => ({ editor: null, isLoading: false }));
vi.mock('@/components/editor/EditorContext', () => ({ useEditorContext: () => context }));
vi.mock('@/hooks', () => ({ useDeviceType: () => 'desktop' }));
vi.mock('@/components/editor/EditorToolbar', () => ({ default: () => null }));
vi.mock('@/components/editor/MobileToolbar', () => ({ default: () => null }));
vi.mock('@/components/editor/BubbleMenuToolbar', () => ({ default: () => null }));
vi.mock('@/components/editor/table/TableColumnMenu', () => ({ TableColumnMenu: () => null }));
vi.mock('@/components/editor/table/TableRowMenu', () => ({ TableRowMenu: () => null }));
vi.mock('@/components/editor/TagInput', () => ({ TagInput: () => null }));
vi.mock('@/components/editor/NoteCover', () => ({ NoteCover: () => null }));

import TipTapEditor from '@/components/editor/TipTapEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const meta = (title: string) => ({ title, timestamps: {} }) as unknown as DocumentMetadata;

let root: Root;
let host: HTMLElement;
const field = () => host.querySelector<HTMLTextAreaElement>('textarea[placeholder="Untitled"]')!;
const save = vi.fn<(metadata: DocumentMetadata) => void>();
const show = (title: string) =>
  act(async () => {
    root.render(createElement(TipTapEditor, { noteId: 'n', metadata: meta(title), onMetadataChange: save }));
  });

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('TipTapEditor title sync', () => {
  it('shows a title changed elsewhere', async () => {
    await show('A');
    expect(field().value).toBe('A');
    await show('B');
    expect(field().value).toBe('B');
  });

  it('does not overwrite the field while it is focused', async () => {
    await show('A');
    field().focus();
    await show('B');
    expect(field().value).toBe('A');
  });

  it('shows an "Untitled" note as an empty field, also when the title becomes "Untitled" elsewhere', async () => {
    await show('Untitled');
    expect(field().value).toBe('');
    await show('A');
    await show('Untitled');
    expect(field().value).toBe('');
  });

  it('keeps a title that only contains "Untitled"', async () => {
    await show('Untitled draft');
    expect(field().value).toBe('Untitled draft');
  });

  it('saves nothing for an "Untitled" note whose field is left empty', async () => {
    save.mockClear();
    await show('Untitled');
    field().focus();
    field().blur();
    await act(async () => root.render(null));
    expect(save).not.toHaveBeenCalled();
  });
});

describe('TipTapEditor loading text', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    context.isLoading = true;
  });
  afterEach(() => {
    vi.useRealTimers();
    context.isLoading = false;
  });
  const loading = () => host.querySelector('[data-note-loading]');

  it('shows after 300 ms, with its element there from the start', async () => {
    await show('A');
    expect(loading()).not.toBeNull();
    await act(async () => vi.advanceTimersByTime(299));
    expect(loading()!.textContent).toBe('');
    await act(async () => vi.advanceTimersByTime(1));
    expect(loading()!.textContent).toBe('Loading document…');
  });

  it('never shows for a note that opens sooner', async () => {
    await show('A');
    await act(async () => vi.advanceTimersByTime(200));
    context.isLoading = false;
    await show('A');
    await act(async () => vi.advanceTimersByTime(1000));
    expect(host.textContent).not.toContain('Loading document');
    expect(field().value).toBe('A');
  });
});
