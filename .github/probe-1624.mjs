// TEMPORARY probe for #1624: does an older or zoomed WebKit mis-draw HTML labels of the tall flowchart (#1525)?
import { readFileSync, mkdirSync } from 'node:fs';
import { webkit } from 'playwright';

const TALL = ['flowchart TD', '  T[Token held by your app] -->|SHA-256| R[Token record lookup]', '  T -->|HMAC-SHA-256| K[Wrapping key]', '  R --> WK[Wrapped grant key]', '  WK --> U[AES-KW unwrap]', '  K --> U', '  U --> G[Grant key]', '  G -->|AES-256-GCM decrypt| P[Identity, Homebase app token, shared secret]'].join('\n');
const mermaid = readFileSync('node_modules/mermaid/dist/mermaid.min.js', 'utf8').replace(/<\/script/g, '<\\/script');
const style = '#journal-mermaid{display:flex;overflow-x:auto;padding:1rem;font-size:0.875rem}#journal-mermaid svg[style*="max-width"]{flex:none;width:10000px;margin:0 auto}body>[id^="dmermaid-"]{position:absolute;left:0;right:0;visibility:hidden}';
const frame = `<!doctype html><style>body{margin:0;font-family:sans-serif}${style}</style><div id="journal-mermaid"></div><script>${mermaid}</script><script>
mermaid.initialize({startOnLoad:false,securityLevel:'strict',look:'classic',theme:'base',htmlLabels:true});
mermaid.render('mermaid-1', ${JSON.stringify(TALL)}).then(r => { document.getElementById('journal-mermaid').innerHTML = r.svg; document.title = 'drawn'; });</script>`;

mkdirSync('shots', { recursive: true });
const browser = await webkit.launch();
const tag = `${process.platform}-webkit${browser.version()}`;
const cases = [['plain', {}, ''], ['retina', { deviceScaleFactor: 2 }, ''], ['zoom125', {}, 'zoom:1.25'], ['zoom80', {}, 'zoom:0.8'], ['scaled', {}, 'transform:scale(0.9);transform-origin:top left'], ['narrow', { viewport: { width: 390, height: 1600 } }, '']];
for (const [name, options, css] of cases) {
  const page = await browser.newPage({ viewport: { width: 700, height: 1600 }, ...options });
  await page.setContent(`<!doctype html><body style="margin:0;${css}"><p>Before.</p><iframe sandbox="allow-scripts" style="width:100%;height:1300px;border:0"></iframe><p>After.</p>`);
  await page.locator('iframe').evaluate((el, srcdoc) => { el.srcdoc = srcdoc; }, frame);
  const body = page.frameLocator('iframe').locator('body');
  await page.frameLocator('iframe').locator('svg[id="mermaid-1"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  const result = await body.evaluate(() => {
    const svg = document.querySelector('#journal-mermaid svg');
    const bad = [];
    for (const node of svg.querySelectorAll('g.node')) {
      const shape = node.firstElementChild.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(node.querySelector('foreignObject').firstElementChild);
      const t = range.getBoundingClientRect();
      if (t.width < 10 || t.left < shape.left - 1 || t.right > shape.right + 1 || t.top < shape.top - 1 || t.bottom > shape.bottom + 1) bad.push(node.textContent.trim());
    }
    const s = svg.getBoundingClientRect();
    return { labels: svg.querySelectorAll('foreignObject').length, height: Math.round(s.height), viewBox: svg.getAttribute('viewBox'), bad };
  });
  console.log(`PROBE ${tag} ${name} ${JSON.stringify(result)}`);
  await page.screenshot({ path: `shots/${tag}-${name}.png` });
  await page.close();
}
await browser.close();
