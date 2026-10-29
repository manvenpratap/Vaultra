// Script to audit console errors across all screens in the running Android WebView
const wsUrl = process.argv[2];
if (!wsUrl) {
  console.error('Usage: node audit_console.mjs <wsUrl>');
  process.exit(1);
}

const ws = new WebSocket(wsUrl);

let id = 1;
const callbacks = new Map();

function send(method, params = {}) {
  return new Promise((resolve) => {
    const msgId = id++;
    callbacks.set(msgId, resolve);
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
}

const routes = [
  '/',
  '/accounts',
  '/trading',
  '/portfolio',
  '/risk',
  '/ai',
  '/backtest',
  '/reports',
  '/settings'
];

let currentRoute = '/';
const consoleLogs = [];

ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data.toString());
  if (msg.id && callbacks.has(msg.id)) {
    callbacks.get(msg.id)(msg.result);
    callbacks.delete(msg.id);
  }

  if (msg.method === 'Runtime.consoleAPICalled') {
    const type = msg.params.type;
    const text = msg.params.args.map(a => a.value || a.description || JSON.stringify(a)).join(' ');
    if (type === 'error' || type === 'warn') {
      consoleLogs.push({ route: currentRoute, type, text });
      console.log(`[LOG] [${currentRoute}] [${type}]: ${text}`);
    }
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const text = msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || '');
    consoleLogs.push({ route: currentRoute, type: 'exception', text });
    console.log(`[EXCEPTION] [${currentRoute}]: ${text}`);
  } else if (msg.method === 'Log.entryAdded') {
    const entry = msg.params.entry;
    if (entry.level === 'error' || entry.level === 'warning') {
      consoleLogs.push({ route: currentRoute, type: entry.level, text: entry.text });
      console.log(`[ENTRY] [${currentRoute}] [${entry.level}]: ${entry.text}`);
    }
  }
});

ws.addEventListener('open', async () => {
  console.log('Connected to WebView CDP');

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  for (const route of routes) {
    currentRoute = route;
    console.log(`Auditing route: ${route}`);
    await send('Runtime.evaluate', {
      expression: `window.location.hash = ''; window.history.pushState({}, '', '${route}'); window.dispatchEvent(new PopStateEvent('popstate'));`
    });
    await new Promise(r => setTimeout(r, 1500));
  }

  console.log('\n===== CONSOLE AUDIT REPORT =====');
  if (consoleLogs.length === 0) {
    console.log('Zero console errors or warnings found across all screens!');
  } else {
    console.log(`Found ${consoleLogs.length} issues:`);
    for (const log of consoleLogs) {
      console.log(`[${log.route}] [${log.type.toUpperCase()}]: ${log.text}`);
    }
  }

  ws.close();
  process.exit(0);
});
