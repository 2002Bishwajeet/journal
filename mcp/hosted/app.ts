import { AsyncLocalStorage } from 'node:async_hooks';
import net from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import {
    OAuthAuthorizationServer,
    OAuthResourceServer,
    authorizationErrorRedirect,
    type AuthRequest,
    type OAuthResourceContext,
} from '@cloudflare/workers-oauth-provider';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { LATEST_PROTOCOL_VERSION } from '@modelcontextprotocol/sdk/types.js';
import { createEccPair, hasValidToken } from '@homebase-id/js-lib/auth';
import { getDomainFromUrl } from '@homebase-id/js-lib/helpers';
import { SERVER_INFO, createJournalMcpServer, type McpDriveDeps } from '../createServer';
import type { McpCredentials } from '../credentials';
import { createClient } from '../client';
import { createDriveDeps } from '../drive';
import { MCP_PATH } from '../http';
import { runScript } from '../runScript';
import { buildAuthUrl, checkIdentity, finalizeYouAuth } from '../youauth';
import { UPLOAD_PATH, hostedImages } from './images';
import { serveFont } from './fonts';
import { asUpstreamCall } from './publicFetch';
import type { SqliteKv } from './kv';
import { consentPage, html, messagePage } from './pages';
import { HOSTED_SCRIPT_LIMITS, scriptSlots, workerGuest } from './scripts';

/** What the hosted server needs from Homebase: replaced by fakes in tests. */
export interface HomebaseDeps {
    checkIdentity(identity: string): Promise<boolean>;
    finalize(identity: string, privateKey: CryptoKey, publicKey: string, salt: string): Promise<{ clientAuthToken: string; sharedSecret: string }>;
    /** false once the owner revoked the app (Homebase answers 401/403), null when it can't tell. */
    tokenValid(creds: McpCredentials): Promise<boolean | null>;
    driveDeps(creds: McpCredentials): McpDriveDeps;
}

// Homebase calls are upstream calls (publicFetch.ts): direct to an MCP_DIRECT_HOSTS host, else through the relay.
const realHomebase: HomebaseDeps = {
    checkIdentity: (identity) => asUpstreamCall(() => checkIdentity(identity)),
    finalize: (...args) => asUpstreamCall(() => finalizeYouAuth(...args)),
    tokenValid: (creds) => asUpstreamCall(() => hasValidToken(createClient(creds))),
    driveDeps: createDriveDeps,
};

export interface HostedOptions {
    /** The public origin, e.g. https://mcp.cloudx.run. Every URL is built from it, never from Host. */
    origin: string;
    kv: SqliteKv;
    /** The image uploads (uploadsDb), apart from the grants in `kv`. */
    uploads: DatabaseSync;
    homebase?: HomebaseDeps;
    /** MCP requests per user per minute. */
    rateLimit?: number;
    /** Outbound requests (through the egress relay, when one is set) per user per minute. */
    fetchLimit?: number;
    /** The module run_script's worker starts on: the hosted bundle itself (mcp/hosted/main.ts). */
    scriptWorker: URL;
}

const BASE = '/journal';
const AUTHORIZE_PATH = `${BASE}/authorize`;
const CALLBACK_PATH = `${BASE}/callback`;
const REVOKE_PATH = `${BASE}/revoke`;
const REGISTER_PATH = `${BASE}/oauth/register`;
const TOKEN_PATH = `${BASE}/oauth/token`;
const PRM_PATH = `/.well-known/oauth-protected-resource${MCP_PATH}`;
const ASM_PATH = `/.well-known/oauth-authorization-server${BASE}`;
const DAY = 24 * 60 * 60;
/** Per client IP per minute: dynamic client registrations, consent pages and forms, and token requests. */
const REGISTER_LIMIT = 10;
const AUTHORIZE_LIMIT = 30;
const TOKEN_LIMIT = 60;
/** From every IP together, per minute: registrations, and consent pages and forms. */
const REGISTER_LIMIT_ALL = 60;
const AUTHORIZE_LIMIT_ALL = 300;
/** Seconds a new registration lasts until the client's first sign-in. */
const UNUSED_CLIENT_TTL = 60 * 60;
const CLIENT_TTL = 7 * DAY;
/** Registered clients the store holds before it refuses more. */
const MAX_CLIENTS = 5000;
/** Per client IP per minute: upload pages and uploads. */
const UPLOAD_LIMIT = 30;
/** Larger than any real client's registration. */
const MAX_REGISTRATION_BYTES = 8 * 1024;
/** How long a token Homebase turned away must keep failing before its grant is revoked. */
const REVOKE_AFTER_MS = 60_000;
/** How long an address that isn't a Homebase identity is refused without being fetched again, and how many are kept. */
const NOT_IDENTITY_MS = 10 * 60_000;
const MAX_NOT_IDENTITIES = 10_000;

/** What the upstream (Homebase) transaction keeps, sealed under its `state`, for the callback. */
interface Upstream {
    identity: string;
    privateKey: JsonWebKey;
}

/**
 * The grant serving the current MCP request: its identity, whether Homebase turned its token away, whether it
 * ran out of outbound requests, and `mayFetch`, which counts one.
 */
const grantContext = new AsyncLocalStorage<{ identity: string; rejected: boolean; throttled: boolean; mayFetch(): boolean }>();
let watchingFetch = false;

/**
 * Wraps the global fetch once, to notice a 401 or 403 from the identity of the grant whose MCP request
 * made the call: the drive providers swallow some failures, so their errors can't be relied on for it.
 * Also stops a grant's fetches past its per-minute budget, so one user can't spend the relay's quota.
 */
function watchHomebaseRejections(): void {
    if (watchingFetch) return;
    watchingFetch = true;
    const inner = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
        const grant = grantContext.getStore();
        if (grant && !grant.mayFetch()) {
            grant.throttled = true;
            throw new Error('Too many outbound requests');
        }
        const response = await inner(input, init);
        if (grant && (response.status === 401 || response.status === 403)) {
            const url = input instanceof Request ? input.url : String(input);
            if (new URL(url).host === grant.identity) grant.rejected = true;
        }
        return response;
    };
}

export const RETRY_MESSAGE =
    'Homebase turned this request away. Try again in a minute; if it keeps failing, Journal will ask you to reconnect this connector.';

export const RECONNECT_MESSAGE =
    'Journal lost access to your notes: the Journal MCP app was removed or its access revoked on your Homebase identity. Reconnect this Journal connector (sign in again) to keep using it.';

const redirect = (location: string, headers = new Headers()) => {
    headers.set('Location', location);
    return new Response(null, { status: 302, headers });
};
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const tooMany = () => new Response('Too many requests', { status: 429, headers: { 'Retry-After': '60' } });
/**
 * Set by the reverse proxy from the client IP on every request. An IPv6 address is keyed by its /64,
 * which one host usually holds whole.
 */
function clientIp(request: Request): string {
    const ip = request.headers.get('x-real-ip') || 'unknown';
    if (!net.isIPv6(ip)) return ip;
    if (/^::ffff:\d+\./i.test(ip)) return ip.slice(7);
    const [head, tail] = ip.split('::');
    const h = head ? head.split(':') : [];
    const t = tail ? tail.split(':') : [];
    const all = tail === undefined ? h : [...h, ...Array<string>(8 - h.length - t.length).fill('0'), ...t];
    return `${all.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}

/**
 * At most `limit` calls per key in a fixed minute, in memory: a restart resets it, which is fine for
 * a limit meant to stop a runaway agent or a flood. Windows over a minute old are swept once a minute.
 */
function rateLimiter(limit: number) {
    const windows = new Map<string, { start: number; count: number }>();
    let swept = Date.now();
    return (key: string): boolean => {
        const now = Date.now();
        if (now - swept >= 60_000) {
            for (const [k, w] of windows) if (now - w.start >= 60_000) windows.delete(k);
            swept = now;
        }
        const window = windows.get(key);
        if (!window || now - window.start >= 60_000) {
            windows.set(key, { start: now, count: 1 });
            return true;
        }
        return ++window.count <= limit;
    };
}

/**
 * The hosted Journal MCP (#1505): an OAuth 2.1 authorization server toward MCP clients (discovery, CIMD and DCR,
 * PKCE S256, RFC 8707 resource, RFC 9207 iss, rotating refresh tokens with an idle TTL; all of it
 * @cloudflare/workers-oauth-provider's) and a Homebase app toward the user's identity. The consent page signs the
 * user in to Homebase with YouAuth; the app token it gets back is the grant's props, which the library stores
 * encrypted under a per-grant key that only the grant's own tokens unwrap. The client never sees the Homebase
 * token, and Homebase never sees the client's.
 */
export function createHostedApp({ origin, kv, uploads, homebase = realHomebase, rateLimit = 120, fetchLimit = 300, scriptWorker }: HostedOptions) {
    const issuer = `${origin}${BASE}`;
    const resource = `${origin}${MCP_PATH}`;
    const env = { OAUTH_KV: kv };
    const ctx = () => ({ waitUntil() {}, passThroughOnException() {}, props: {} });
    watchHomebaseRejections();

    const as = new OAuthAuthorizationServer({
        issuer,
        resources: [resource],
        authorizeEndpoint: `${origin}${AUTHORIZE_PATH}`,
        tokenEndpoint: `${issuer}/oauth/token`,
        clientRegistrationEndpoint: `${issuer}/oauth/register`,
        scopesSupported: ['journal', 'offline_access'],
        clientIdMetadataDocumentEnabled: true,
        // Unauthenticated DCR fills the store: a client unused for a week registers again.
        clientRegistrationTTL: CLIENT_TTL,
        accessTokenTTL: 60 * 60,
        // Sliding: each refresh moves a grant's end to 30 days after it, so a connector in use never expires.
        refreshTokenTTL: 30 * DAY,
        refreshTokenIdleTTL: 30 * DAY,
    });
    const oauth = as.getOAuthApi(env);

    const rs = new OAuthResourceServer<typeof env, McpCredentials>({
        resourceMetadata: { resource, authorization_servers: [issuer], resource_name: 'Journal' },
        requiredScopes: ['journal'],
        validateToken: () => (res, token) => as.validateToken(res, token, env),
        handler: { fetch: (request, _env, context) => serveMcp(request, context) },
    });

    /** Deletes the grant an access token belongs to; false when the token is unknown. */
    async function revokeGrantOf(token: string): Promise<boolean> {
        const summary = await oauth.unwrapToken(token);
        if (!summary) return false;
        await oauth.revokeGrant(summary.grantId, summary.userId);
        return true;
    }

    const allowMcp = rateLimiter(rateLimit);
    const allowFetch = rateLimiter(fetchLimit);
    const allowRegister = rateLimiter(REGISTER_LIMIT);
    const allowRegisterAll = rateLimiter(REGISTER_LIMIT_ALL);
    const allowAuthorize = rateLimiter(AUTHORIZE_LIMIT);
    const allowAuthorizeAll = rateLimiter(AUTHORIZE_LIMIT_ALL);
    const allowToken = rateLimiter(TOKEN_LIMIT);
    const allowUpload = rateLimiter(UPLOAD_LIMIT);
    const admitScript = scriptSlots();
    const scriptGuest = workerGuest(scriptWorker);
    const images = hostedImages(uploads, origin);

    async function serveMcp(request: Request, context: OAuthResourceContext<McpCredentials>): Promise<Response> {
        if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
        // Per user, so registering more clients doesn't buy more requests.
        const user = context.auth.userId ?? '';
        if (!allowMcp(user)) return tooMany();
        const creds = context.props;
        const body: unknown = await request
            .clone()
            .json()
            .catch(() => null);
        const grant = { identity: creds.identity, rejected: false, throttled: false, mayFetch: () => allowFetch(user) };
        // Uploaded images are bound to the grant, looked up only for a call that uploads or places one.
        let grantId: Promise<string> | undefined;
        const grantIdOf = () => (grantId ??= oauth.unwrapToken(context.auth.token).then((token) => token!.grantId));
        /** Uploads this request took, put back if no call in it succeeded: the agent can retry with the same source. */
        const taken: (() => void)[] = [];

        // The drive's calls are Homebase calls (publicFetch.ts asUpstreamCall).
        const response = await grantContext.run(grant, () => asUpstreamCall(async () => {
            // Stateless, as mcp/http.ts: a fresh server and transport per POST.
            const server = createJournalMcpServer(() => homebase.driveDeps(creds), undefined, {
                loadImage: async (src) => images.load(await grantIdOf(), src, taken),
                createImageUpload: async (filename) => images.create(user, await grantIdOf(), filename),
                runScript: (deps, code, dryRun) => admitScript(user, () => runScript(deps, code, dryRun, scriptGuest)),
                scriptCpuMs: HOSTED_SCRIPT_LIMITS.cpuMs,
            });
            const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
            await server.connect(transport);
            try {
                return await transport.handleRequest(request);
            } finally {
                await server.close();
            }
        }));
        if (taken.length) {
            const answers = [await response.clone().json().catch(() => null)].flat() as { result?: { isError?: boolean } }[];
            if (!answers.some((a) => a?.result && !a.result.isError)) for (const putBack of taken) putBack();
        }
        if (grant.throttled) return tooMany();

        // A 401/403 can also be one call the app may not make, or a Homebase hiccup: only an app token that
        // verifytoken calls dead, and still dead a minute later, ends the grant.
        const suspectKey = `hosted:suspect:${user}|${context.auth.clientId}`;
        const since = Number(await kv.get(suspectKey));
        if (!grant.rejected || (await homebase.tokenValid(creds)) !== false) {
            if (since) await kv.delete(suspectKey);
            return response;
        }
        if (!since) await kv.put(suspectKey, String(Date.now()), { expirationTtl: DAY });
        if (!since || Date.now() - since < REVOKE_AFTER_MS) return answerEach(body, RETRY_MESSAGE);
        await revokeGrantOf(context.auth.token);
        await kv.delete(suspectKey);
        return answerEach(body, RECONNECT_MESSAGE);
    }

    /** `text` as the tool error answering each request in a JSON-RPC message or batch. */
    function answerEach(body: unknown, text: string): Response {
        const requests = (Array.isArray(body) ? body : [body]).filter(
            (m): m is { id: string | number } => typeof m === 'object' && m !== null && 'id' in m && 'method' in m
        );
        const answers = requests.map(({ id }) => ({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: true } }));
        return Response.json(Array.isArray(body) ? answers : answers[0]);
    }

    /**
     * The library has one lifetime for every registered client, so a new record is cut to UNUSED_CLIENT_TTL and loses
     * `registrationExpiresAt`: it renews any stamped client on a 200 from the token endpoint, a junk revocation too.
     */
    async function registerClient(request: Request): Promise<Response> {
        const response = await as.fetch(request, env, ctx());
        if (response.status !== 201) return response;
        const { client_id } = (await response.clone().json()) as { client_id: string };
        const key = `client:${client_id}`;
        const record = (await kv.get(key, 'json')) as Record<string, unknown>;
        await kv.put(key, JSON.stringify({ ...record, registrationExpiresAt: undefined }), { expirationTtl: UNUSED_CLIENT_TTL });
        return response;
    }

    /** A client's first issued token puts back the stamp, so the library keeps renewing it from there. */
    async function token(request: Request): Promise<Response> {
        const response = await as.fetch(request, env, ctx());
        if (!response.ok) return response;
        // A revocation is a 200 with no body.
        const body = (await response.clone().json().catch(() => null)) as { access_token?: string } | null;
        if (!body?.access_token) return response;
        const key = `client:${(await oauth.unwrapToken(body.access_token))!.grant.clientId}`;
        // A CIMD client has no record.
        const record = (await kv.get(key, 'json')) as { registrationExpiresAt?: number } | null;
        if (record && record.registrationExpiresAt === undefined) {
            const registrationExpiresAt = Math.floor(Date.now() / 1000) + CLIENT_TTL;
            await kv.put(key, JSON.stringify({ ...record, registrationExpiresAt }), { expiration: registrationExpiresAt });
        }
        return response;
    }

    /** When each address that isn't a Homebase identity was last checked: anyone can make the server fetch one. */
    const notIdentities = new Map<string, number>();
    async function isIdentity(identity: string): Promise<boolean> {
        if (Date.now() - (notIdentities.get(identity) ?? 0) < NOT_IDENTITY_MS) return false;
        notIdentities.delete(identity);
        if (await homebase.checkIdentity(identity)) return true;
        if (notIdentities.size >= MAX_NOT_IDENTITIES) notIdentities.delete(notIdentities.keys().next().value!);
        notIdentities.set(identity, Date.now());
        return false;
    }

    /** GET: the consent page. POST: its form, which goes on to the user's Homebase identity or back to the client. */
    async function authorize(request: Request): Promise<Response> {
        if (!allowAuthorize(clientIp(request)) || !allowAuthorizeAll('')) return tooMany();
        if (request.method === 'GET') {
            let authRequest: AuthRequest;
            try {
                authRequest = await oauth.parseAuthRequest(request);
            } catch (e) {
                // Never redirected: the redirect URI itself may be the problem.
                return html(messagePage('This connection request is not valid', message(e)), 400);
            }
            const consent = await oauth.describeConsent(authRequest);
            const { handle, headers } = await oauth.beginConsent(authRequest);
            return html(consentPage(consent, handle, AUTHORIZE_PATH), 200, headers);
        }
        if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });

        const form = await request.formData();
        const handle = String(form.get('handle') ?? '');
        try {
            if (form.get('action') === 'deny') return new Response(null, { status: 302, headers: (await oauth.denyConsent(request, handle)).headers });

            // The handle and this browser's binding cookie first: nothing is fetched for a form posted from elsewhere.
            const approved = await oauth.approveConsent(request, handle);
            const consent = await oauth.describeConsent(approved.request);
            const identity = (getDomainFromUrl(String(form.get('identity') ?? '').trim()) ?? '').toLowerCase();
            // A port means a dev box, never a hosted user's identity.
            if (identity.includes(':') || !(await isIdentity(identity))) {
                // The handle is used up: a fresh consent page, so fixing a typo still works.
                const again = await oauth.beginConsent(approved.request);
                const headers = new Headers(approved.headers);
                again.headers.forEach((value, name) => (name === 'set-cookie' ? headers.append(name, value) : headers.set(name, value)));
                const problem = `That is not a Homebase identity: ${identity || '(empty)'}. Check the address and try again.`;
                return html(consentPage(consent, again.handle, AUTHORIZE_PATH, problem), 400, headers);
            }
            const { clientName } = consent;
            const ecc = await createEccPair();
            const upstream: Upstream = { identity, privateKey: await crypto.subtle.exportKey('jwk', ecc.privateKey) };
            // The key pair waits under the state, sealed, single-use, for 10 minutes (the library's transaction).
            const { state, headers } = await oauth.beginUpstream(approved.request, { data: upstream, headers: approved.headers });
            const friendlyName = `Journal MCP (${clientName.slice(0, 60)})`;
            return redirect(await buildAuthUrl(identity, `${origin}${CALLBACK_PATH}`, ecc.publicKey, friendlyName, state), headers);
        } catch (e) {
            return html(messagePage('This connection request expired', `${message(e)} Start again from your app.`), 400);
        }
    }

    /** Homebase's finalize redirect: finish the key exchange, then the client's grant. */
    async function callback(request: Request): Promise<Response> {
        let resumed: Awaited<ReturnType<typeof oauth.finishUpstream<Upstream>>>;
        try {
            resumed = await oauth.finishUpstream<Upstream>(request);
        } catch (e) {
            return html(messagePage('This sign-in expired', `${message(e)} Start again from your app.`), 400);
        }
        const params = new URL(request.url).searchParams;
        const publicKey = params.get('public_key');
        const salt = params.get('salt');
        const { identity } = resumed.data;
        const fail = (code: 'access_denied' | 'server_error', description: string) =>
            redirect(authorizationErrorRedirect(resumed.request, code, description), resumed.headers);
        if (!publicKey || !salt) return fail('access_denied', 'The Homebase sign-in was not approved');
        if (params.get('identity')?.toLowerCase() !== identity) return fail('access_denied', 'The Homebase sign-in came back for another identity');

        let tokens: { clientAuthToken: string; sharedSecret: string };
        try {
            const privateKey = await crypto.subtle.importKey('jwk', resumed.data.privateKey, { name: 'ECDH', namedCurve: 'P-384' }, false, ['deriveKey', 'deriveBits']);
            tokens = await homebase.finalize(identity, privateKey, publicKey, salt);
        } catch {
            return fail('server_error', 'The Homebase sign-in could not be finished');
        }
        const props: McpCredentials = { identity, ...tokens };
        const { redirectTo } = await oauth.completeAuthorization({
            request: resumed.request,
            // userId may not hold ':', which an identity with a port has.
            userId: encodeURIComponent(identity),
            metadata: {},
            scope: resumed.request.scope,
            props,
        });
        return redirect(redirectTo, resumed.headers);
    }

    /** Disconnect: POST with the connector's access token as a Bearer, and its grant is gone. */
    async function revoke(request: Request): Promise<Response> {
        if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
        const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
        if (!token || !(await revokeGrantOf(token))) return Response.json({ error: 'invalid_token' }, { status: 401 });
        return Response.json({ revoked: true });
    }

    return {
        oauth,
        /** For the node bridge: a live upload URL may take an image-sized body without a Bearer token. */
        opensLargeBody: images.isLive,
        /** For the node bridge: whether a Bearer token is a live one, before an MCP call's body is read. */
        validBearer: async (token: string) => (await oauth.unwrapToken(token)) !== null,
        async fetch(request: Request): Promise<Response> {
            const { pathname } = new URL(request.url);
            // The pages' fonts, at their exact paths: nothing else under /journal/assets/ exists.
            const font = serveFont(pathname);
            if (font) return font;
            if (pathname.startsWith(UPLOAD_PATH)) return allowUpload(clientIp(request)) ? images.serve(request) : tooMany();
            if (pathname === AUTHORIZE_PATH) return authorize(request);
            if (pathname === CALLBACK_PATH) return callback(request);
            if (pathname === REVOKE_PATH) return revoke(request);
            if (pathname === MCP_PATH && request.method === 'GET' && !request.headers.get('accept')?.includes('text/event-stream')) {
                return Response.json({ ...SERVER_INFO, protocolVersion: LATEST_PROTOCOL_VERSION }, { headers: { 'Cache-Control': 'no-store', Vary: 'Accept' } });
            }
            // Exact paths only: the resource server would also take every path under /journal as protected.
            if (pathname === MCP_PATH || pathname === PRM_PATH) return rs.fetch(request, env, ctx());
            if (pathname === TOKEN_PATH) return allowToken(clientIp(request)) ? token(request) : tooMany();
            if (pathname === REGISTER_PATH) {
                if (!allowRegister(clientIp(request)) || !allowRegisterAll('')) return tooMany();
                if (kv.count('client:') >= MAX_CLIENTS) {
                    return Response.json({ error: 'temporarily_unavailable', error_description: 'Journal is not taking new client registrations right now. Try again later.' }, { status: 503 });
                }
                // Checked here, before the library parses it: what it stores is what the client sent.
                if ((await request.clone().arrayBuffer()).byteLength > MAX_REGISTRATION_BYTES) return new Response('Registration too large', { status: 413 });
                return registerClient(request);
            }
            if (pathname.startsWith(`${BASE}/oauth/`) || pathname === ASM_PATH) return as.fetch(request, env, ctx());
            return new Response('Not found', { status: 404 });
        },
    };
}
