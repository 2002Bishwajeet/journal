// TEMPORARY probe for #1624: the tall flowchart with HTML labels in a sandboxed srcdoc frame.
import { readFileSync, writeFileSync } from 'node:fs';
const TALL = ['flowchart TD', '  T[Token held by your app] -->|SHA-256| R[Token record lookup]', '  T -->|HMAC-SHA-256| K[Wrapping key]', '  R --> WK[Wrapped grant key]', '  WK --> U[AES-KW unwrap]', '  K --> U', '  U --> G[Grant key]', '  G -->|AES-256-GCM decrypt| P[Identity, Homebase app token, shared secret]'].join('\n');
const style = '#journal-mermaid{display:flex;overflow-x:auto;padding:1rem;font-size:0.875rem}#journal-mermaid svg[style*="max-width"]{flex:none;width:10000px;margin:0 auto}body>[id^="dmermaid-"]{position:absolute;left:0;right:0;visibility:hidden}';
const mermaid = readFileSync('node_modules/mermaid/dist/mermaid.min.js', 'utf8').replace(/<\/script/g, '<\\/script');
const measure = () => {
  const svg = document.querySelector('#journal-mermaid svg');
  const bad = [];
  for (const node of svg.querySelectorAll('g.node')) {
    const shape = node.firstElementChild.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(node.querySelector('foreignObject').firstElementChild);
    const t = range.getBoundingClientRect();
    if (t.width < 10 || t.left < shape.left - 1 || t.right > shape.right + 1 || t.top < shape.top - 1 || t.bottom > shape.bottom + 1) bad.push(node.textContent.trim());
  }
  return { ua: navigator.userAgent, labels: svg.querySelectorAll('foreignObject').length, height: Math.round(svg.getBoundingClientRect().height), viewBox: svg.getAttribute('viewBox'), bad };
};
const frame = `<!doctype html><style>body{margin:0;font-family:sans-serif}${style}</style><div id="journal-mermaid"></div><script>${mermaid}</script><script>
mermaid.initialize({startOnLoad:false,securityLevel:'strict',look:'classic',theme:'base',htmlLabels:true});
mermaid.render('mermaid-1', ${JSON.stringify(TALL)}).then(r => {
  document.getElementById('journal-mermaid').innerHTML = r.svg;
  setTimeout(() => parent.postMessage(JSON.stringify((${measure})()), '*'), 1000);
});</script>`;
writeFileSync('page.html', `<!doctype html><meta charset="utf-8"><body style="margin:0"><p>Before.</p><iframe sandbox="allow-scripts" style="width:100%;height:1300px;border:0"></iframe><p>After.</p><script>
addEventListener('message', e => { window.probeResult = e.data; });
document.querySelector('iframe').srcdoc = ${JSON.stringify(frame).replace(/<\/script/g, '<\\/script').replace(/<!--/g, '<\\!--')};</script>`);
