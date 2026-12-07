// The app registration and its drives live in src/ (#1554), so the live e2e can sign in as the MCP from the browser.
export { JOURNAL_MCP_APP_ID, JOURNAL_MCP_APP_SLUG, JOURNAL_MCP_APP_NAME, MCP_FEED_DRIVE_REQUEST, mcpDriveRequests } from '@/lib/agent/mcpApp';

/** The Journal app the MCP's login page and note links point at: JOURNAL_MCP_APP_ORIGIN, or the hosted app. */
export function appOrigin(): string {
    return (process.env.JOURNAL_MCP_APP_ORIGIN || 'https://journal.cloudx.run').replace(/\/+$/, '');
}
