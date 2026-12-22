// Signs the e2e build in dist/ in for the iOS app (#1018, .github/workflows/ios-safari.yml): the
// hermetic suite's session, in place before the app's own scripts run. Without the store plugin
// the app is unlocked: the Simulator has no App Store to start a trial in.
import { readFileSync, writeFileSync } from 'node:fs';

const [{ localStorage: session }] = JSON.parse(readFileSync('e2e/fixtures/hermetic-auth.json', 'utf8')).origins;
const seed = `<script>
for (const { name, value } of ${JSON.stringify(session)}) localStorage.setItem(name, value);
__JOURNAL_NATIVE__.plugins = __JOURNAL_NATIVE__.plugins.filter((name) => name !== 'journal-iap');
</script>`;
const page = 'dist/index.html';
writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', `<head>${seed}`));
