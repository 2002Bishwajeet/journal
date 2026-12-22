import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createJournalMcpServer } from './createServer';
import { loadCredentials, deleteCredentials } from './credentials';
import { firstRunDeps } from './firstRun';
import { checkForUpdate, updateNotice } from './updateCheck';

const USAGE = `Usage: journal-mcp [login [--no-browser] [identity] | logout | --help]

  (no command)  Start the MCP server over stdio.
  login [id]    Register the Journal MCP app on your identity and save credentials.
                --no-browser: for SSH / headless machines. Prints the approval URL,
                then asks you to paste the code the Journal app shows.
  logout        Delete saved credentials (OS keychain and fallback file).
  --help        Show this message.
`;

async function main(): Promise<void> {
    // Node 18 has no global crypto or File; without this it fails later as "crypto is not defined".
    const nodeMajor = Number(process.versions.node.split('.')[0]);
    if (nodeMajor < 20) {
        console.error(`Journal MCP needs Node 20 or newer (found ${process.versions.node}). Install Node 20+ or remove the old version, then restart your MCP client.`);
        process.exit(1);
    }

    const [, , command, ...rest] = process.argv;

    if (command === '--help' || command === '-h') {
        console.error(USAGE);
        process.exit(0);
    }

    if (command === 'login') {
        const { login } = await import('./login');
        await login(
            rest.find((arg) => !arg.startsWith('--')),
            { noBrowser: rest.includes('--no-browser') }
        );
        return;
    }

    if (command === 'logout') {
        deleteCredentials();
        console.error('Logged out. Credentials removed.');
        return;
    }

    if (command) {
        console.error(`Unknown command: ${command}\n\n${USAGE}`);
        process.exit(1);
    }

    // Set by the Claude Desktop extension (mcp/mcpb.ts): the address typed at install, signed in on first run.
    const identity = process.env.JOURNAL_MCP_IDENTITY;
    const creds = loadCredentials();
    if (!creds && !identity) {
        console.error('Not logged in. Run: journal-mcp login <identity> (Claude Code plugin: /journal:login)');
        process.exit(1);
    }

    // Deferred: pulls in the Homebase drive providers and Yjs markdown extraction, which
    // --help/login/logout have no need for.
    const { createDriveDeps } = await import('./drive');
    const deps = identity
        ? firstRunDeps(identity, {
              loadCredentials,
              login: async (id, onAuthUrl) => (await import('./login')).login(id, { onAuthUrl }),
              openBrowser: async (url) => (await import('./login')).openBrowser(url),
              createDriveDeps,
          })
        : createDriveDeps(creds!);
    // The packaged build defines JOURNAL_MCP_VERSION (mcp/vite.config.ts); a checkout has none and skips the check.
    const version = process.env.JOURNAL_MCP_VERSION;
    const server = createJournalMcpServer(deps, updateNotice(version));
    if (version) void checkForUpdate();
    await server.connect(new StdioServerTransport());
    // Correct stdio behaviour for an MCP server: exit when the client closes our stdin
    // instead of lingering as an orphaned process.
    process.stdin.on('end', () => process.exit(0));
}

main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
});
