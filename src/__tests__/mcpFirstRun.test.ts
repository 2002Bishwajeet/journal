import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createJournalMcpServer, type McpDriveDeps } from '../../mcp/createServer';
import type { McpCredentials } from '../../mcp/credentials';
import { firstRunDeps, type FirstRunDeps } from '../../mcp/firstRun';
import { mcpbManifest } from '../../mcp/mcpb';

const IDENTITY = 'alex.dotyou.cloud';
const CREDS: McpCredentials = { identity: IDENTITY, clientAuthToken: 'tok', sharedSecret: 'sec' };
const AUTH_URL = 'https://alex.dotyou.cloud/api/owner/v1/youauth/authorize?x=1';
const DEPS = { listFolders: async () => [] } as unknown as McpDriveDeps;

/** Lets the login's .then/.catch/.finally run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function fakes(saved: McpCredentials | null) {
    let finishLogin: (err?: Error) => void = () => {};
    const d = {
        loadCredentials: vi.fn(() => saved),
        login: vi.fn(
            (_identity: string, onAuthUrl: (url: string) => void) =>
                new Promise<void>((resolve, reject) => {
                    onAuthUrl(AUTH_URL);
                    finishLogin = (err) => {
                        if (err) return reject(err);
                        saved = CREDS;
                        resolve();
                    };
                })
        ),
        openBrowser: vi.fn(),
        createDriveDeps: vi.fn(() => DEPS),
    } satisfies FirstRunDeps;
    return { d, finishLogin: (err?: Error) => finishLogin(err) };
}

describe('Claude Desktop extension first run (#1457)', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    it('uses the saved login for the address and starts no approval', async () => {
        const { d } = fakes(CREDS);
        const deps = firstRunDeps(IDENTITY, d);

        expect(d.login).not.toHaveBeenCalled();
        expect(d.createDriveDeps).toHaveBeenCalledWith(CREDS);
        expect(await deps()).toBe(DEPS);
    });

    it('matches the saved login however the address was typed', () => {
        const { d } = fakes(CREDS);
        firstRunDeps('https://Alex.dotyou.cloud/', d);
        expect(d.login).not.toHaveBeenCalled();
    });

    it('with no saved login, starts the browser approval and tells the tools to wait for it', async () => {
        const { d, finishLogin } = fakes(null);
        const deps = firstRunDeps(IDENTITY, d);

        expect(d.login).toHaveBeenCalledWith(IDENTITY, expect.any(Function));
        await expect(deps()).rejects.toThrow(AUTH_URL);

        finishLogin();
        await settle();

        expect(d.createDriveDeps).toHaveBeenCalledWith(CREDS);
        expect(await deps()).toBe(DEPS);
        expect(d.login).toHaveBeenCalledTimes(1);
    });

    it('signs in again when the saved login is for another address', () => {
        const { d } = fakes({ ...CREDS, identity: 'someone.else.cloud' });
        firstRunDeps(IDENTITY, d);
        expect(d.login).toHaveBeenCalledWith(IDENTITY, expect.any(Function));
    });

    it('after a failed approval, the next tool call says why and starts a new one', async () => {
        const { d, finishLogin } = fakes(null);
        const deps = firstRunDeps(IDENTITY, d);
        finishLogin(new Error('Login timed out after 5 minutes.'));
        await settle();

        await expect(deps()).rejects.toThrow(/last sign-in didn't work: Login timed out after 5 minutes\./);
        expect(d.login).toHaveBeenCalledTimes(2);
        await expect(deps()).rejects.toThrow(/Journal isn't connected yet/);
        expect(d.login).toHaveBeenCalledTimes(2);
    });

    it('the server connects before the login is done and returns the wait as a tool error', async () => {
        const { d } = fakes(null);
        const server = createJournalMcpServer(firstRunDeps(IDENTITY, d));
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        const client = new Client({ name: 'first-run', version: '0' });
        await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

        const result = await client.callTool({ name: 'list_folders', arguments: {} });
        await client.close();

        expect(result.isError).toBe(true);
        expect(JSON.stringify(result.content)).toContain("Journal isn't connected yet");
    });
});

async function connectClient(source: Parameters<typeof createJournalMcpServer>[0]) {
    const server = createJournalMcpServer(source);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'first-run', version: '0' });
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
    return client;
}

const text = (result: unknown) => (result as { content: { text: string }[] }).content[0].text;

describe('Claude Desktop extension first run, the rough spots (#1470)', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    const REPLY = `Journal isn't connected yet. Open this link to sign in: ${AUTH_URL} . Then ask me again. If the sign-in page doesn't show, ask me: "Connect Journal".`;

    it("every tool's not-signed-in reply starts with the sign-in link and has the Connect Journal hint", async () => {
        const { d } = fakes(null);
        const client = await connectClient(firstRunDeps(IDENTITY, d));
        const tools = (await client.listTools()).tools.filter((t) => t.name !== 'connect_journal');
        const args: Record<string, unknown> = { id: 'x', code: '1', title: 'x', markdown: 'x', query: 'x', noteId: 'x', blockId: 'x' };

        for (const tool of tools) {
            const result = await client.callTool({ name: tool.name, arguments: args });
            expect(result.isError).toBe(true);
            // Tools that reject these arguments never reach the sign-in check.
            if (!text(result).includes('Input validation')) expect(text(result)).toBe(REPLY);
        }
        expect(text(await client.callTool({ name: 'list_folders', arguments: {} }))).toBe(REPLY);
        await client.close();
    });

    it('the not-signed-in reply waits for the link when the sign-in is still starting', async () => {
        const { d } = fakes(null);
        let showUrl = () => {};
        d.login.mockImplementation((_identity, onAuthUrl) => new Promise<void>(() => (showUrl = () => onAuthUrl(AUTH_URL))));
        const deps = firstRunDeps(IDENTITY, d);
        const call = deps().catch((err: Error) => err.message);
        showUrl();
        expect(await call).toBe(REPLY);
    });

    it('connect_journal opens the pending sign-in page again and returns the link', async () => {
        const { d } = fakes(null);
        const client = await connectClient(firstRunDeps(IDENTITY, d));
        expect((await client.listTools()).tools.map((t) => t.name)).toContain('connect_journal');

        const result = await client.callTool({ name: 'connect_journal', arguments: {} });
        await client.close();

        expect(result.isError).toBeFalsy();
        expect(text(result)).toContain(AUTH_URL);
        expect(d.openBrowser).toHaveBeenCalledWith(AUTH_URL);
        expect(d.login).toHaveBeenCalledTimes(1);
    });

    it('connect_journal starts a new sign-in after one failed, which opens the page itself', async () => {
        const { d, finishLogin } = fakes(null);
        const deps = firstRunDeps(IDENTITY, d);
        finishLogin(new Error('Login timed out after 5 minutes.'));
        await settle();

        expect(await deps.connect()).toContain(AUTH_URL);
        expect(d.login).toHaveBeenCalledTimes(2);
        expect(d.openBrowser).not.toHaveBeenCalled();
    });

    it('connect_journal says so when Journal is already connected', async () => {
        const { d } = fakes(CREDS);
        expect(await firstRunDeps(IDENTITY, d).connect()).toBe(`Journal is already connected as ${IDENTITY}.`);
        expect(d.login).not.toHaveBeenCalled();
    });

    it('a server with no first run has no connect_journal tool, and the extension manifest lists it', async () => {
        const client = await connectClient(DEPS);
        expect((await client.listTools()).tools.map((t) => t.name)).not.toContain('connect_journal');
        await client.close();
        expect(mcpbManifest('1.0.0', []).tools.map((t) => t.name)).toEqual(['connect_journal']);
    });

    it('a mistyped address is explained in plain words, with where to fix it', async () => {
        const { d } = fakes(null);
        d.login.mockImplementation(async () => {
            throw Object.assign(new Error('Not a valid Homebase identity: alex.dotyou.clod'), { name: 'NotAHomebaseError' });
        });
        const deps = firstRunDeps('alex.dotyou.clod', d);
        const message =
            "Journal couldn't find a Homebase at alex.dotyou.clod: the address doesn't answer, or it isn't a Homebase. " +
            'Check it in Claude → Settings → Extensions → Journal → Homebase address.';

        await expect(deps()).rejects.toThrow(message);
        await settle();
        await expect(deps()).rejects.toThrow(message);
        await expect(deps.connect()).rejects.toThrow(message);
    });

    it('a retry after the network returns explains the earlier failure in plain words', async () => {
        const { d, finishLogin } = fakes(null);
        const deps = firstRunDeps(IDENTITY, d);
        finishLogin(Object.assign(new Error(`Not a valid Homebase identity: ${IDENTITY}`), { name: 'NotAHomebaseError' }));
        await settle();

        await expect(deps()).rejects.toThrow(
            `Then ask me again. Journal couldn't find a Homebase at ${IDENTITY}: the address doesn't answer, or it isn't a Homebase. ` +
                'Check it in Claude → Settings → Extensions → Journal → Homebase address. If the sign-in page'
        );
    });
});

describe('Claude Desktop extension manifest (#1457)', () => {
    const manifest = mcpbManifest('1.2.3', [{ name: 'list_folders', description: 'Lists folders. More.' }]);

    it('starts the bundled server with the Homebase address typed at install', () => {
        expect(manifest.server.mcp_config.args).toEqual([`\${__dirname}/${manifest.server.entry_point}`]);
        expect(manifest.server.mcp_config.env.JOURNAL_MCP_IDENTITY).toBe('${user_config.identity}');
        expect(manifest.user_config.identity.required).toBe(true);
    });

    it('carries the version and each tool with its first sentence', () => {
        expect(manifest.version).toBe('1.2.3');
        expect(manifest.tools).toContainEqual({ name: 'list_folders', description: 'Lists folders.' });
    });
});
