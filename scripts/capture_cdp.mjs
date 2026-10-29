import fs from 'fs';

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const [outPath, evalCode, navPath] = args;

async function main() {
  const res = await fetch('http://localhost:9222/json');
  const pages = await res.json();
  const page = pages.find(p => p.type === 'page');
  if (!page) {
    console.error('No page found');
    process.exit(1);
  }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let id = 1;
  const callbacks = new Map();
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data.toString());
    if (data.id && callbacks.has(data.id)) {
      callbacks.get(data.id)(data);
      callbacks.delete(data.id);
    }
  };

  function send(method, params = {}) {
    return new Promise((resolve) => {
      const msgId = id++;
      callbacks.set(msgId, resolve);
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  if (process.argv.includes('--reset')) {
    await send('Emulation.clearDeviceMetricsOverride');
  } else if (process.argv.includes('--desktop')) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false
    });
    await new Promise(r => setTimeout(r, 400));
  }

  if (navPath) {
    await send('Runtime.evaluate', {
      expression: `window.location.hash = ''; window.history.pushState({}, '', '${navPath}'); window.dispatchEvent(new PopStateEvent('popstate'));`
    });
    await new Promise(r => setTimeout(r, 600));
  }

  if (evalCode) {
    const evalRes = await send('Runtime.evaluate', {
      expression: evalCode,
      returnByValue: true,
      awaitPromise: true
    });
    console.log('Eval result:', JSON.stringify(evalRes.result?.result));
    await new Promise(r => setTimeout(r, 400));
  }

  if (outPath) {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot.result?.data) {
      fs.writeFileSync(outPath, Buffer.from(shot.result.data, 'base64'));
      console.log(`Saved screenshot to ${outPath}`);
    }
  }

  ws.close();
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
