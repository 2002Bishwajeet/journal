// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act, createElement } from 'react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn(), useInRouterContext: () => false }));
vi.mock('@/lib/db', () => ({ getPendingImageUpload: async () => null }));
vi.mock('@/hooks/useDiagnostics', () => ({
    useDiagnostics: () => ({
        status: [],
        items: [],
        log: [],
        starts: [
            { at: 1_000, why: 'open', steps: [['react', 80], ['ui', 1240]] },
            { at: 2_000, why: 'chunk-error', steps: [['db-start', 100]] },
        ],
        shareDriveFixes: [],
    }),
}));

import DiagnosticsSection from '@/components/settings/sections/DiagnosticsSection';

describe('Diagnostics lists the recent starts', () => {
    it('shows each start, newest first, with its reason, result and steps', async () => {
        const host = document.createElement('div');
        const root = createRoot(host);
        await act(async () => { root.render(createElement(DiagnosticsSection, { close: () => {} })); });

        const rows = [...host.querySelectorAll('[aria-label="Recent starts"] li')].map((row) => row.textContent);
        expect(rows).toHaveLength(2);
        expect(rows[0]).toContain('never finished, last step db-start');
        expect(rows[0]).toContain('Reloaded: chunk-error');
        expect(rows[1]).toContain('usable after 1240 ms');
        expect(rows[1]).toContain('Opened');
        expect(rows[1]).toContain('react 80 ms, ui 1240 ms');

        await act(async () => { root.unmount(); });
    });
});
