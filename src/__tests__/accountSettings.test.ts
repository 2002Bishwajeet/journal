// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, createElement } from 'react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { sync, logout, pending } = vi.hoisted(() => ({
    sync: vi.fn(async () => {}),
    logout: vi.fn(async () => {}),
    pending: { total: 0, failed: 0 },
}));

// The private notes offer needs a query client and the identity's opt-in state (#1539)
vi.mock('@/components/auth/PrivateNotesBanner', () => ({ PrivateNotesBanner: () => null, PrivateNotesRow: () => null }));
vi.mock('@/hooks/auth/useAuth', () => ({
    useAuth: () => ({ getIdentity: () => 'frodo.dotyou.cloud', logout }),
}));

vi.mock('@/hooks/useSyncService', () => ({
    useSyncService: () => ({
        syncStatus: 'idle',
        lastSyncedAt: new Date(),
        pendingCount: { notes: pending.total, folders: 0, images: 0, savedSearches: 0, total: pending.total, failed: pending.failed },
        sync,
    }),
}));

vi.mock('@/components/author/AuthorImage', () => ({ OwnerImage: () => null }));
vi.mock('@/hooks/useOwnerPhoto', () => ({ useOwnerName: () => undefined }));
vi.mock('@/hooks/auth/useJournalPermissions', () => ({ useJournalPermissions: () => null }));

import AccountSection from '@/components/settings/sections/AccountSection';

function buttonByText(text: string) {
    return [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
}

describe('Account settings', () => {
    let host: HTMLDivElement;
    let root: Root;

    beforeEach(async () => {
        sync.mockClear();
        host = document.createElement('div');
        document.body.appendChild(host);
        root = createRoot(host);
    });

    afterEach(async () => {
        await act(async () => { root.unmount(); });
        host.remove();
    });

    async function render(pendingTotal: number, failed = 0) {
        pending.total = pendingTotal;
        pending.failed = failed;
        await act(async () => { root.render(createElement(AccountSection)); });
    }

    async function openSignOutDialog() {
        await act(async () => { buttonByText('Sign out')?.click(); });
        return document.querySelector('[role="dialog"]')?.textContent ?? '';
    }

    it('shows the signed-in identity', async () => {
        await render(0);
        expect(host.textContent).toContain('frodo.dotyou.cloud');
    });

    it('warns that unsynced changes will be lost when changes are pending', async () => {
        await render(3);
        expect(host.textContent).toContain('3 changes waiting to sync · last synced');
        expect(host.textContent).not.toContain('Up to date');
        const dialog = await openSignOutDialog();
        expect(dialog).toContain('Sign out?');
        expect(dialog).toContain("3 changes on this device haven't synced");
    });

    it("counts changes sync stopped retrying apart from waiting ones, links them to Diagnostics and warns before sign-out (#874)", async () => {
        await render(1, 6);
        expect(host.textContent).toContain('1 change waiting to sync');
        expect(host.textContent).toContain("6 changes couldn't sync");
        const opened = vi.fn();
        window.addEventListener('journal:open-settings', opened);
        await act(async () => { buttonByText('View')?.click(); });
        window.removeEventListener('journal:open-settings', opened);
        expect((opened.mock.calls[0][0] as CustomEvent).detail).toBe('diagnostics');
        expect(await openSignOutDialog()).toContain("7 changes on this device haven't synced");
    });

    it('shows no couldn\'t-sync row when nothing failed', async () => {
        await render(0);
        expect(host.textContent).not.toContain("couldn't sync");
    });

    it('says "Up to date" only when nothing is pending', async () => {
        await render(0);
        expect(host.textContent).toContain('Up to date · last synced');
        expect(host.textContent).not.toContain('waiting');
    });

    it('leads with "Last synced" on a phone, where the row is one line (#1182)', async () => {
        window.__JOURNAL_NATIVE__ = { platform: 'ios' };
        try {
            await render(0);
            expect(host.textContent).toContain('Last synced');
            expect(host.textContent).not.toContain('Up to date');
        } finally {
            window.__JOURNAL_NATIVE__ = undefined;
        }
    });

    it('uses the singular for one pending change', async () => {
        await render(1);
        expect(host.textContent).toContain('1 change waiting to sync');
    });

    it('reassures the notes are safe when nothing is pending', async () => {
        await render(0);
        const dialog = await openSignOutDialog();
        expect(dialog).toContain('Sign out?');
        expect(dialog).not.toContain("haven't synced");
        expect(dialog).toContain('Your notes stay safe in your Homebase');
    });

    it('Sync now triggers a sync', async () => {
        await render(0);
        await act(async () => { buttonByText('Sync now')?.click(); });
        expect(sync).toHaveBeenCalledTimes(1);
    });
});
