// @vitest-environment happy-dom
/**
 * An app token's caller is 'owner', so the contact drive must be gated on its real grant
 * (#1568): without it no contact queries or saves, with it they run.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ContactConfig } from '@homebase-id/js-lib/network';

const mocks = vi.hoisted(() => ({
    context: undefined as unknown,
    getContactByUniqueId: vi.fn(),
}));

vi.mock('@/hooks/securityContext/useSecurityContext', () => ({ useSecurityContext: () => ({ fetch: { data: mocks.context } }) }));
vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({}) }));
vi.mock('@/lib/providers/ContactSourceProvider', () => ({ fetchConnectionInfo: vi.fn(), fetchDataFromPublic: vi.fn() }));
vi.mock('@/lib/providers/ContactProvider', () => ({ saveContact: vi.fn() }));
vi.mock('@homebase-id/js-lib/network', async (orig) => ({
    ...(await orig<object>()),
    getContactByOdinId: vi.fn(),
    getContactByUniqueId: mocks.getContactByUniqueId,
}));

import { useContact } from '@/hooks/useContact';

const ownerContext = (drives: unknown[]) => ({
    caller: { securityLevel: 'owner' },
    permissionContext: { permissionGroups: [{ driveGrants: drives.map((drive) => ({ permissionedDrive: { drive, permission: [1, 2] } })) }] },
});

function Hook() {
    useContact({ id: 'c1', canSave: true });
    return null;
}

let root: Root;
async function render() {
    root = createRoot(document.createElement('div'));
    await act(async () => root.render(h(QueryClientProvider, { client: new QueryClient() }, h(Hook))));
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.getContactByUniqueId.mockResolvedValue(null);
});
afterEach(() => act(async () => root.unmount()));

describe('useContact grant gate', () => {
    it('makes no contact drive requests for an owner context without the contact grant', async () => {
        mocks.context = ownerContext([]);
        await render();
        expect(mocks.getContactByUniqueId).not.toHaveBeenCalled();
    });

    it('reads the contact drive once the contact grant is held', async () => {
        mocks.context = ownerContext([ContactConfig.ContactTargetDrive]);
        await render();
        expect(mocks.getContactByUniqueId).toHaveBeenCalledTimes(1);
    });
});
