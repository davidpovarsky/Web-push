const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

globalThis.fetch = async () => { throw new Error('Live network is forbidden in these tests'); };

const sourceDir = process.env.WEB_PUSH_SOURCE_DIR || path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(sourceDir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
assert.equal(scripts.length, 1, 'Exercise the actual checked-in page script');
const pageSource = scripts[0];
const workerSource = fs.readFileSync(path.join(sourceDir, 'sw.js'), 'utf8');
const elementIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));

function createPage({ search = '', configured = false, responseStatus = 204, fetchError = null } = {}) {
  const nodes = new Map();
  const stored = new Map();
  const listeners = new Map();
  const timers = [];
  const fetchCalls = [];
  const registrationCalls = [];
  const subscriptionCalls = [];
  const location = { search, href: 'https://example.test/push/index.html' };
  function node(id) {
    assert.ok(elementIds.has(id), `Fixture references an existing page element: ${id}`);
    if (!nodes.has(id)) {
      const classes = new Set();
      nodes.set(id, {
        textContent: '', innerHTML: '', style: {},
        parentElement: { scrollTop: 0, scrollHeight: 0 },
        classList: { add: value => classes.add(value), remove: value => classes.delete(value), contains: value => classes.has(value) },
      });
    }
    return nodes.get(id);
  }
  const subscription = { endpoint: 'https://push.invalid/synthetic', keys: { p256dh: 'synthetic', auth: 'synthetic' } };
  const context = {
    URL, URLSearchParams, Uint8Array, atob, encodeURIComponent, decodeURIComponent,
    location,
    console: { log() {}, error() {} },
    document: {
      getElementById: node,
      querySelector: selector => node(selector.match(/^#([^ ]+)/)[1]),
    },
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
    navigator: {
      serviceWorker: {
        async register(script) {
          registrationCalls.push(script);
          return { scope: 'https://example.test/push/', pushManager: {
            async subscribe(options) { subscriptionCalls.push(options); return { toJSON: () => subscription }; },
          } };
        },
      },
    },
    Notification: { async requestPermission() { return 'granted'; } },
    async fetch(url, options) {
      fetchCalls.push({ url, options });
      if (fetchError) throw fetchError;
      return { ok: responseStatus >= 200 && responseStatus < 300, status: responseStatus,
        async text() { return 'Synthetic response'; } };
    },
    setTimeout: callback => { timers.push(callback); return timers.length; },
  };
  context.window = { location, addEventListener: (event, callback) => listeners.set(event, callback) };
  for (const id of ['btnInit', 'btnPermission', 'btnSubscribe', 'btnInit2', 'btnPermission2', 'btnSubscribe2']) {
    context[id] = node(id);
  }
  vm.createContext(context);
  vm.runInContext(pageSource + '\n;globalThis.__subject = { initServiceWorker, subscribePush, parseBody, markSetupDone, get lastFinalUrl() { return lastFinalUrl; } };', context);
  if (configured) context.__subject.markSetupDone();
  return {
    subject: context.__subject, nodes, stored, fetchCalls, registrationCalls, subscriptionCalls, location,
    load: () => listeners.get('load')(),
    runTimers: () => { while (timers.length) timers.shift()(); },
    setupDone: () => [...stored.values()].includes('true'),
  };
}

async function workerClickQuery({ pushBody = '', pushUrl = '' }) {
  const listeners = new Map();
  const opened = [];
  let pending;
  const clients = {
    async matchAll() { return []; },
    async openWindow(url) { opened.push(url); },
  };
  const self = { clients, registration: { async showNotification() {} },
    addEventListener: (event, callback) => listeners.set(event, callback) };
  vm.runInNewContext(workerSource, { self, clients, encodeURIComponent });
  listeners.get('notificationclick')({ notification: { data: { pushBody, pushUrl }, close() {} },
    waitUntil(promise) { pending = promise; } });
  await pending;
  assert.equal(opened.length, 1);
  return new URL(opened[0], 'https://example.test/push/').search;
}

test('worker-delivered percent text loads and preserves the shortcut parameter', async () => {
  const search = await workerClickQuery({ pushBody: 'SHORTCUT=Demo;PARAM=100% ready' });
  const page = createPage({ search, configured: true });
  assert.doesNotThrow(() => page.load());
  assert.equal(new URL(page.subject.lastFinalUrl).searchParams.get('text'), '100% ready');
});

test('worker-delivered literal percent escape is decoded only once', async () => {
  const search = await workerClickQuery({ pushBody: 'SHORTCUT=Demo;PARAM=literal%2Ftext' });
  const page = createPage({ search, configured: true });
  page.load();
  assert.equal(new URL(page.subject.lastFinalUrl).searchParams.get('text'), 'literal%2Ftext');
});

test('worker-delivered shortcut URL retains its own encoded query delimiters', async () => {
  const pushUrl = 'shortcuts://run-shortcut?name=Demo&input=text&text=a%26b%3Dc';
  const search = await workerClickQuery({ pushUrl });
  const page = createPage({ search, configured: true });
  page.load();
  assert.equal(page.subject.lastFinalUrl, pushUrl);
  page.runTimers();
  assert.equal(page.location.href, pushUrl);
});

test('body parser preserves every equals sign after the first separator', () => {
  const page = createPage();
  const parsed = page.subject.parseBody('SHORTCUT=Demo;PARAM=https://example.test/?q=a=b');
  assert.equal(parsed.PARAM, 'https://example.test/?q=a=b');
  assert.equal(parsed.SHORTCUT, 'Demo');
});

for (const status of [401, 503]) {
  test(`HTTP ${status} cannot complete persistent subscription setup`, async () => {
    const page = createPage({ responseStatus: status });
    await page.subject.initServiceWorker();
    await page.subject.subscribePush();
    page.runTimers();
    assert.equal(page.setupDone(), false);
    assert.notEqual(page.nodes.get('mainScreen')?.style.display, 'flex');
    assert.equal(page.fetchCalls.length, 1);
    assert.match(page.nodes.get('statusLine').innerHTML, /class="bad"/);
  });
}

test('successful HTTP acknowledgement preserves setup, request and navigation behavior', async () => {
  const page = createPage();
  await page.subject.initServiceWorker();
  await page.subject.subscribePush();
  assert.equal(page.setupDone(), true);
  assert.deepEqual(page.registrationCalls, ['./sw.js']);
  assert.equal(page.subscriptionCalls.length, 1);
  assert.equal(page.subscriptionCalls[0].userVisibleOnly, true);
  assert.equal(page.fetchCalls[0].options.method, 'POST');
  assert.equal(JSON.parse(page.fetchCalls[0].options.body).endpoint, 'https://push.invalid/synthetic');
  page.runTimers();
  assert.equal(page.nodes.get('mainScreen').style.display, 'flex');
});

test('network rejection leaves setup incomplete', async () => {
  const page = createPage({ fetchError: new Error('Synthetic offline failure') });
  await page.subject.initServiceWorker();
  await assert.rejects(page.subject.subscribePush(), /Synthetic offline failure/);
  assert.equal(page.setupDone(), false);
});

test('missing worker registration keeps the existing guarded setup behavior', async () => {
  const page = createPage();
  await page.subject.subscribePush();
  assert.equal(page.fetchCalls.length, 0);
  assert.equal(page.setupDone(), false);
});

test('normal first launch still opens setup without a service call', () => {
  const page = createPage();
  page.load();
  assert.equal(page.nodes.get('setupScreen').classList.contains('visible'), true);
  assert.equal(page.fetchCalls.length, 0);
});

test('body parser keeps ordinary whitespace and empty-value compatibility', () => {
  const page = createPage();
  const parsed = page.subject.parseBody(' SHORTCUT = Demo ;PARAM=;ignored');
  assert.equal(parsed.SHORTCUT, 'Demo');
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, 'PARAM'), false);
});
