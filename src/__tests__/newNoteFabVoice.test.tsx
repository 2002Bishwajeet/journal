// @vitest-environment happy-dom
/** #1258: long-pressing the New note button opens "New note / Voice note" with a haptic; a tap still creates a note. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, createElement } from 'react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({ haptic: vi.fn() }));
vi.mock('@/lib/haptics', () => ({ haptic: mocks.haptic }));

import { NewNoteFab } from '@/components/layout/NewNoteFab';

let host: HTMLDivElement;
let root: Root;
const onClick = vi.fn();
const onVoice = vi.fn();

const fab = () => host.querySelector<HTMLButtonElement>('button[aria-label="New note"]')!;
const menuItem = (name: string) =>
    [...document.body.querySelectorAll<HTMLButtonElement>('[data-radix-popper-content-wrapper] button')].find((b) => b.textContent === name);

const pointer = (type: string) => act(async () => { fab().dispatchEvent(new Event(type, { bubbles: true })); });
const click = () => act(async () => { fab().click(); });

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
});

afterEach(async () => {
    await act(async () => { root.unmount(); });
    host.remove();
    vi.useRealTimers();
});

describe('New note button long press', () => {
    it('a tap creates a note and opens no menu', async () => {
        await act(async () => { root.render(createElement(NewNoteFab, { onClick, onVoice })); });
        await pointer('pointerdown');
        await act(async () => { vi.advanceTimersByTime(100); });
        await pointer('pointerup');
        await click();
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(menuItem('Voice note')).toBeUndefined();
        expect(mocks.haptic).not.toHaveBeenCalled();
    });

    it('a long press plays a haptic and offers New note / Voice note, without creating a note', async () => {
        await act(async () => { root.render(createElement(NewNoteFab, { onClick, onVoice })); });
        await pointer('pointerdown');
        await act(async () => { vi.advanceTimersByTime(600); });
        await pointer('pointerup');
        await click();
        expect(mocks.haptic).toHaveBeenCalledWith('medium');
        expect(onClick).not.toHaveBeenCalled();
        expect(menuItem('New note')).toBeDefined();

        await act(async () => { menuItem('Voice note')!.click(); });
        expect(onVoice).toHaveBeenCalledTimes(1);
        expect(onClick).not.toHaveBeenCalled();
    });

    it('a click after a long press (Esc, then Enter) creates a note', async () => {
        await act(async () => { root.render(createElement(NewNoteFab, { onClick, onVoice })); });
        await pointer('pointerdown');
        await act(async () => { vi.advanceTimersByTime(600); });
        await pointer('pointerup');
        await click();
        expect(onClick).not.toHaveBeenCalled();
        await click();
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('has no long press without a voice handler', async () => {
        await act(async () => { root.render(createElement(NewNoteFab, { onClick })); });
        await pointer('pointerdown');
        await act(async () => { vi.advanceTimersByTime(600); });
        await pointer('pointerup');
        await click();
        expect(mocks.haptic).not.toHaveBeenCalled();
        expect(onClick).toHaveBeenCalledTimes(1);
    });
});
