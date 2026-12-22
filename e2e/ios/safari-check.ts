// TEMPORARY (#1654), reverted right after its run: the one-off Simulator proof of the last
// screen's picture. It takes the place of the Safari check, whose job has the Simulator.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const OUT = 'test-results/ios-safari';
const APP = 'com.biswa.journal';
const UDID = process.env.IOS_UDID!;
mkdirSync(OUT, { recursive: true });
setTimeout(() => {
  note('gave up after 22 minutes');
  process.exit(1);
}, 22 * 60_000).unref();

const run = (cmd: string, args: string[], env = {}) => execFileSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } });
const simctl = (...args: string[]) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' });
const started = Date.now();
const stamp = () => ((Date.now() - started) / 1000).toFixed(2);
function note(text: string) {
  console.log(`[${stamp()}] ${text}`);
  appendFileSync(`${OUT}/timeline.log`, `[${stamp()}] ${text}\n`);
}

// The page: the hermetic sign-in and a long note on the first launch, and its state on every change.
interface State { path: string; splash: boolean; restored: boolean | null; top: number | null }
const page = `<script>
if (!localStorage.getItem('proof')) for (const { name, value } of ${JSON.stringify(
  JSON.parse(readFileSync('e2e/fixtures/hermetic-auth.json', 'utf8')).origins[0].localStorage,
)}) localStorage.setItem(name, value);
{
  let last = '';
  setInterval(() => {
    const scroller = [...document.querySelectorAll('[data-note-scroller]')].find((el) => el.clientHeight > 0);
    const restored = window.__JOURNAL_RESTORED__ ?? null;
    if (restored && scroller && localStorage.getItem('proof') === 'seeded' && scroller.scrollHeight > 3000) {
      localStorage.setItem('proof', 'scrolled');
      scroller.scrollTop = 1200;
    }
    const state = JSON.stringify({ path: location.pathname, splash: !!document.querySelector('[data-splash]'), restored, top: scroller ? Math.round(scroller.scrollTop) : null });
    if (state === last) return;
    last = state;
    fetch('http://localhost:4175/', { method: 'POST', body: state }).catch(() => { last = ''; });
  }, 50);
  addEventListener('error', (e) => fetch('http://localhost:4175/', { method: 'POST', body: JSON.stringify({ error: String(e.message) }) }).catch(() => {}));
}
</script>`;
let state: State = { path: '', splash: true, restored: null, top: null };
createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    res.setHeader('access-control-allow-origin', '*');
    res.end();
    if (!body) return;
    note(`page ${body}`);
    if (!body.includes('"error"')) state = JSON.parse(body);
  });
}).listen(4175);

writeFileSync(
  'src/proofSeed.ts',
  `import { PHASE_PROGRESS, getBootProgress } from '@/lib/bootProgress';
import { createNoteFromMarkdownInDb } from '@/lib/notes/createNote';
import { flushToIndexedDb } from '@/lib/db/pglite';
import { MAIN_FOLDER_ID } from '@/lib/homebase';
const wait = () => new Promise((r) => setTimeout(r, 200));
void (async () => {
  while (getBootProgress() < PHASE_PROGRESS['db-ready'] || document.querySelector('[data-splash]')) await wait();
  await new Promise((r) => setTimeout(r, 2000));
  const content = Array.from({ length: 60 }, (_, i) => \`## Day \${i + 1}\\n\\nWalked along the river to stop \${i + 1} and wrote this down before lunch.\`).join('\\n\\n');
  const { docId, folderId } = await createNoteFromMarkdownInDb({ title: 'Travel diary', content, folderId: MAIN_FOLDER_ID });
  await flushToIndexedDb();
  localStorage.setItem('proof', 'seeded');
  location.assign(\`/\${folderId}/\${docId}\`);
})();
`,
);
appendFileSync('src/main.tsx', `\nif (!localStorage.getItem('proof')) void import('./proofSeed');\n`);

// Traces what the native side decides, into the app's Documents folder.
function patch(file: string, changes: [string, string][]) {
  let source = readFileSync(file, 'utf8');
  for (const [from, to] of changes) {
    if (source.split(from).length !== 2) throw new Error(`not once in ${file}: ${from}`);
    source = source.replace(from, () => to);
  }
  writeFileSync(file, source);
}
patch('src-tauri/src/last_screen.rs', [
  [
    '    const JPEG_QUALITY',
    `    pub fn trace(text: String) {
        use std::io::Write;
        let path = std::path::Path::new(&std::env::var("HOME").unwrap_or_default()).join("Documents/trace.log");
        if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
            let at = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |t| t.as_millis());
            let _ = writeln!(file, "{at} {text}");
        }
    }

    const JPEG_QUALITY`,
  ],
  ['        PAGE_ALLOWS.store(keep, Ordering::SeqCst);\n', '        trace(format!("keep {keep}"));\n        PAGE_ALLOWS.store(keep, Ordering::SeqCst);\n'],
  ['RunEvent::Opened { .. } => uncover(false)', 'RunEvent::Opened { .. } => { trace("opened".into()); uncover(false) }'],
  [
    '        let Some(window) = app.get_webview_window("main") else {\n            return;\n        };\n        std::thread::spawn(move || {\n',
    `        let Some(window) = app.get_webview_window("main") else {
            return;
        };
        trace(format!("resized: {}", sizes()));
        let sampled = window.clone();
        std::thread::spawn(move || {
            for _ in 0..60 {
                let _ = sampled.with_webview(|_| trace(format!("sample: {}", sizes())));
                std::thread::sleep(Duration::from_millis(20));
            }
        });
        std::thread::spawn(move || {
`,
  ],
  ['                if cover_was_resized() {', '                trace(format!("after a turn: {}", sizes()));\n                if cover_was_resized() {'],
  [
    '    fn cover_was_resized() -> bool {',
    `    fn sizes() -> String {
        COVER.with(|cover| {
            let cover = cover.borrow();
            let Some(view) = cover.as_ref() else { return "no cover".into() };
            let parent = view.superview();
            format!(
                "cover {:?} parent {:?} {:?} safe area {:?} window {:?}",
                view.bounds().size,
                parent.as_ref().map(|p| p.class().name().to_owned()),
                parent.as_ref().map(|p| p.frame()),
                parent.as_ref().map(|p| p.safeAreaInsets()),
                view.window().map(|w| w.bounds()),
            )
        })
    }

    fn cover_was_resized() -> bool {`,
  ],
  ['        let sealed = seal(&picture_key(&key), look, &jpeg', '        trace(format!("save {look:?} image {:?}", unsafe { image.size() }));\n        let sealed = seal(&picture_key(&key), look, &jpeg'],
  ['            let covered = cover(', '            trace("show".into());\n            let covered = cover('],
  ['            if let Err(e) = path(&app)', '            trace("active".into());\n            if let Err(e) = path(&app)'],
  [
    '        let key = picture_key(&db_key::last_screen_key(app)?);\n        let (then, jpeg) = read(&path(app).ok()?, &key)?;\n',
    `        let raw = db_key::last_screen_key(app);
        trace(format!("cover: key {:?} file {:?}", raw.as_ref().map(Vec::len), path(app).map(|p| p.exists())));
        let key = picture_key(&raw?);
        let picture = read(&path(app).ok()?, &key);
        trace(format!("cover: then {:?} now {:?}", picture.as_ref().map(|p| &p.0), look(app, web_view)));
        let (then, jpeg) = picture?;
`,
  ],
  ['        COVER.with(|cover| cover.replace(Some(view)));', '        trace(format!("covered: frame {:?} window {}", view.frame(), web_view.window().is_some()));\n        COVER.with(|cover| cover.replace(Some(view)));'],
  ['    fn uncover(fade: bool) {\n', '    fn uncover(fade: bool) {\n        trace(format!("uncover fade {fade}, covered {}", COVER.with(|cover| cover.borrow().is_some())));\n'],
]);
patch('src-tauri/src/db_key.rs', [
  [
    '    match read_secrets(state.secrets.lock().unwrap().as_ref()) {\n        Ok(AuthSecrets::Secrets(secrets)) if',
    `    #[cfg(target_os = "ios")]
    crate::last_screen::trace(format!(
        "key: lock {} secrets {:?} key {:?}",
        state.files.lock.exists(),
        read_secrets(state.secrets.lock().unwrap().as_ref()).map(|s| match s {
            AuthSecrets::Secrets(s) => s.into_keys().collect::<Vec<_>>(),
            _ => vec!["unavailable".into()],
        }),
        state.keychain.get().map(|k| k.map(|k| k.len())).map_err(|_| "error"),
    ));
    match read_secrets(state.secrets.lock().unwrap().as_ref()) {
        Ok(AuthSecrets::Secrets(secrets)) if`,
  ],
]);

note('build the page');
run('npx', ['vite', 'build', '--mode', 'e2e']);
writeFileSync('dist/index.html', readFileSync('dist/index.html', 'utf8').replace('<head>', `<head>${page}`));
note('build the app');
run('brew', ['install', 'xcodegen'], { HOMEBREW_NO_AUTO_UPDATE: '1' });
run('rustup', ['toolchain', 'install', 'stable', '--profile', 'minimal', '--target', 'aarch64-apple-ios-sim']);
run('rustup', ['default', 'stable']);
run('npm', ['run', 'tauri:ios:init']);
run('npx', ['tauri', 'ios', 'build', '--debug', '--target', 'aarch64-sim', '--config', '{"build":{"beforeBuildCommand":""}}']);
const app = execFileSync('find', ['src-tauri/gen/apple/build', '-name', '*.app', '-not', '-path', '*.xcarchive/*', '-prune'], { encoding: 'utf8' }).split('\n')[0];
note(`install ${app}`);
simctl('install', UDID, app);
const data = simctl('get_app_container', UDID, APP, 'data').trim();
const picture = `${data}/Library/Caches/${APP}/last-screen`;

const failures: string[] = [];
function expect(what: string, ok: boolean) {
  note(`${ok ? 'ok' : 'FAILED'}: ${what}`);
  if (!ok) failures.push(what);
}
async function until(what: string, done: () => boolean, seconds: number) {
  const end = Date.now() + seconds * 1000;
  while (!done() && Date.now() < end) await sleep(50);
  expect(what, done());
}
const running = () => simctl('spawn', UDID, 'launchctl', 'list').includes(APP);
const shot = (name: string) => promisify(execFile)('xcrun', ['simctl', 'io', UDID, 'screenshot', `${OUT}/${name}.png`]);

function launch(name: string) {
  state = { path: '', splash: true, restored: null, top: null };
  note(`${name}: launch`);
  simctl('launch', `--stdout=${process.cwd()}/${OUT}/${name}.stdout.log`, `--stderr=${process.cwd()}/${OUT}/${name}.stderr.log`, UDID, APP);
}
const back = () => state.restored === true && (state.top ?? 0) >= 1100;

/** Launches the app and takes screenshots until the note is back, with a recording of it all. */
async function record(name: string, before: () => Promise<void>, expectBack = true) {
  const video = spawn('xcrun', ['simctl', 'io', UDID, 'recordVideo', '--codec', 'h264', '--force', `${OUT}/${name}.mp4`], { stdio: 'inherit' });
  const closed = new Promise((resolve) => video.on('close', resolve));
  await sleep(2500);
  await before();
  launch(name);
  const end = Date.now() + (expectBack ? 40_000 : 12_000);
  let after = 0;
  for (let n = 1; Date.now() < end && after < 3; n++) {
    if (back()) after++;
    const at = `${name}-${String(n).padStart(2, '0')}`;
    const from = stamp();
    await shot(at);
    note(`${at}.png taken ${from}-${stamp()}`);
  }
  if (expectBack) expect(`${name}: the note is back at its scroll position`, back());
  await sleep(1500);
  await shot(`${name}-end`);
  video.kill('SIGINT');
  await closed;
}

/** Another app comes to the front, so Journal is in the background. */
async function leave(name: string) {
  note(`${name}: leave the app`);
  simctl('launch', UDID, 'com.apple.Preferences');
  await until(`${name}: a picture is saved in the background`, () => existsSync(picture), 8);
  await sleep(1500);
}
async function end(name: string) {
  simctl('terminate', UDID, APP);
  await sleep(1000);
  expect(`${name}: the app is not running`, !running());
}

try {
  launch('first');
  await until('the note is open and scrolled', back, 180);
  await sleep(2000);
  await shot('01-before-leaving');
  expect('no picture while the app is active', !existsSync(picture));

  await record('02-ended-in-background', async () => {
    await leave('02');
    await shot('02-other-app');
    const bytes = readFileSync(picture);
    const text = bytes.toString('latin1');
    expect(`the file (${statSync(picture).size} bytes) shows no JPEG, note text or version`, !/JFIF|Exif|Travel|follows_os|version/.test(text));
    await end('02');
    expect('02: the picture is still there', existsSync(picture));
  });
  expect('02: active again, so the picture is gone', !existsSync(picture));

  await record('03-no-picture', async () => {
    await end('03');
    expect('03: no picture', !existsSync(picture));
  });

  await record('04-damaged-file', async () => {
    await leave('04');
    await end('04');
    const bytes = readFileSync(picture);
    bytes[bytes.length >> 1] ^= 1;
    writeFileSync(picture, bytes);
  });
  expect('04: the damaged file is gone', !existsSync(picture));

  simctl('ui', UDID, 'appearance', 'dark');
  await sleep(2000);
  await record('05-dark', async () => {
    await leave('05');
    await end('05');
  });

  await record(
    '06-app-lock-on',
    async () => {
      await leave('06');
      await end('06');
      writeFileSync(`${data}/Library/Application Support/${APP}/app-lock`, '');
    },
    false,
  );
} catch (error) {
  expect(String(error), false);
}
await shot('99-last').catch(() => {});
if (existsSync(`${data}/Documents/trace.log`)) copyFileSync(`${data}/Documents/trace.log`, `${OUT}/trace.log`);
// The next step's own Appium check would wait for this Simulator until the job times out.
for (const pid of execFileSync('sh', ['-c', 'lsof -ti tcp:4723 -sTCP:LISTEN || true'], { encoding: 'utf8' }).split('\n').filter(Boolean)) process.kill(Number(pid));
writeFileSync(`${OUT}/files.log`, execFileSync('find', [data, '-not', '-path', '*WebKit*'], { encoding: 'utf8' }));
const crashes = `${homedir()}/Library/Logs/DiagnosticReports`;
for (const file of existsSync(crashes) ? readdirSync(crashes).filter((name) => /journal/i.test(name)) : []) copyFileSync(`${crashes}/${file}`, `${OUT}/${file}`);
note(failures.length ? `failed:\n${failures.join('\n')}` : 'all ok');
process.exit(failures.length ? 1 : 0);
