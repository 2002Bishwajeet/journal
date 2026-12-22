import { getDomainFromUrl } from '@homebase-id/js-lib/helpers';
import type { McpDriveDeps } from './createServer';
import type { McpCredentials } from './credentials';

const ADDRESS_SETTING = 'Claude → Settings → Extensions → Journal → Homebase address';
const reason = (err: Error) => err.message.replace(/\.$/, '');

export interface FirstRunDeps {
    loadCredentials(): McpCredentials | null;
    /** `journal-mcp login <identity>`: opens the approval page in the browser, then saves the credentials. */
    login(identity: string, onAuthUrl: (url: string) => void): Promise<void>;
    openBrowser(url: string): void | Promise<void>;
    createDriveDeps(creds: McpCredentials): McpDriveDeps;
}

/**
 * The Claude Desktop extension's first run (#1457). Claude Desktop starts the server with the Homebase
 * address typed at install (`JOURNAL_MCP_IDENTITY`, the bundle's `user_config`). With a saved login for
 * that address the server runs as usual. Without one it starts the login itself, so no terminal is needed:
 * the approval page opens in the browser, and the credentials go to the keychain as `journal-mcp login`
 * puts them. The server connects at once either way, since Claude Desktop won't wait minutes for it.
 * Until the login is done the returned getter throws what to do, which each tool returns as its error;
 * a call after a failed or timed-out login starts a new one. Its `connect` is the connect_journal tool (#1470).
 */
export function firstRunDeps(identityInput: string, d: FirstRunDeps) {
    const identity = (getDomainFromUrl(identityInput) ?? identityInput).toLowerCase();
    const savedForIdentity = () => {
        const creds = d.loadCredentials();
        return creds?.identity.toLowerCase() === identity ? creds : null;
    };

    let deps: McpDriveDeps | null = null;
    let pending = false;
    let authUrl = '';
    let failure: Error | null = null;
    /** Settles once the pending login has its approval link, or has ended without one. */
    let ready = Promise.resolve();

    const startLogin = () => {
        pending = true;
        authUrl = '';
        failure = null;
        ready = new Promise((resolve) => {
            d.login(identity, (url) => {
                authUrl = url;
                resolve();
            })
                .then(() => {
                    const creds = savedForIdentity();
                    if (!creds) throw new Error('no credentials were saved');
                    deps = d.createDriveDeps(creds);
                })
                .catch((err: unknown) => {
                    failure = err instanceof Error ? err : new Error(String(err));
                    console.error(`Journal sign-in failed: ${failure.message}`);
                })
                .finally(() => {
                    pending = false;
                    resolve();
                });
        });
    };

    const saved = savedForIdentity();
    if (saved) deps = d.createDriveDeps(saved);
    else startLogin();

    /** Why a login ended without connecting, in words for the person. */
    const explain = (err: Error) =>
        err.name === 'NotAHomebaseError'
            ? `Journal couldn't find a Homebase at ${identity}: the address doesn't answer, or it isn't a Homebase. ` +
              `Check it in ${ADDRESS_SETTING}.`
            : `Signing in to Journal as ${identity} failed: ${reason(err)}. Ask me again to retry.`;

    /** The pending login's link, starting a new login if none is pending. Throws when there is no link to give. */
    const signInLink = async () => {
        if (!pending) startLogin();
        await ready;
        if (failure) throw new Error(explain(failure));
        return authUrl;
    };

    const getDeps = async (): Promise<McpDriveDeps> => {
        if (deps) return deps;
        const last = failure;
        const url = await signInLink();
        if (deps) return deps;
        let why = '';
        if (last?.name === 'NotAHomebaseError') why = ` ${explain(last)}`;
        else if (last) why = ` The last sign-in didn't work: ${reason(last)}. If the address is wrong, change it in ${ADDRESS_SETTING}.`;
        // The space before the full stop keeps it out of the link.
        throw new Error(
            `Journal isn't connected yet. Open this link to sign in: ${url} . Then ask me again.${why} If the sign-in page doesn't show, ask me: "Connect Journal".`
        );
    };

    const connect = async () => {
        const connected = `Journal is already connected as ${identity}.`;
        if (deps) return connected;
        const pageAlreadyOpened = pending && authUrl !== '';
        const url = await signInLink();
        if (deps) return connected;
        if (pageAlreadyOpened) await d.openBrowser(url);
        return `Open this link to sign in: ${url} . Then ask me again.`;
    };

    return Object.assign(getDeps, { connect });
}
