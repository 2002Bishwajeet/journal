// @vitest-environment happy-dom
/** Who the "Shared" pill's list names, and with which role. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/hooks/useSheetMode', () => ({ useSheetMode: () => false }));
vi.mock('@/hooks/useCanEdit', () => ({ useCanEdit: () => true }));
vi.mock('@/hooks/circles/useCircles', () => ({ useCircles: () => ({ fetch: { data: [{ id: 'c1', name: 'Friends' }], isLoading: false } }) }));
vi.mock('@/hooks/useContact', () => ({ useContact: () => ({ fetch: { data: undefined } }) }));
vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({ getHostIdentity: () => 'me.id' }) }));
vi.mock('@/components/author/AuthorImage', () => ({ AuthorImage: () => null }));

import { SharedAccessPopover } from '@/components/editor/SharedAccessPopover';
import type { DocumentMetadata } from '@/types';

const metadata = {
    isCollaborative: true, circleIds: ['c1'], editorOdinIds: ['pip.id'], odinIds: ['sam.id'], recipients: ['member.id', 'pip.id'],
} as DocumentMetadata;

describe('SharedAccessPopover', () => {
    let host: HTMLDivElement;
    let root: Root;
    beforeEach(() => {
        host = document.createElement('div');
        document.body.appendChild(host);
        root = createRoot(host);
    });
    afterEach(async () => {
        await act(async () => { root.unmount(); });
        host.remove();
    });

    async function rows(isOwner: boolean) {
        await act(async () => {
            root.render(createElement(MemoryRouter, null, createElement(SharedAccessPopover, { noteId: 'n1', metadata, isOwner, owner: 'me.id' })));
        });
        await act(async () => { document.querySelector<HTMLButtonElement>('button[aria-label="Show who can access this note"]')!.click(); });
        return [...document.querySelectorAll('ul[aria-label="People with access"] li')].map((li) => li.textContent);
    }

    it('lists the people the owner named as Editor or Viewer (#1656), and a circle by name, not its members', async () => {
        expect(await rows(true)).toEqual(['FriendsEditor', 'me.idOwner', 'pip.idEditor', 'sam.idViewer']);
    });

    it('lists everyone the note names once to a receiver', async () => {
        expect(await rows(false)).toEqual(['me.idOwner', 'member.idEditor', 'pip.idEditor', 'sam.idViewer']);
    });
});
