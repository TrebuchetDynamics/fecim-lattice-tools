// Standalone only: run from web/ after npm run build:hosted.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { preview } from 'vite';
import { chromium, firefox, expect } from '@playwright/test';
import config from '../../playwright.config.mjs';
import { buildFixture, hashes } from './late-comparison-fixture.mjs';

const port = Number(process.env.AUTOWORK_PORT_BASE);
assert(Number.isInteger(port) && port > 1024 && port <= 65535, 'Set AUTOWORK_PORT_BASE to your reserved loopback port');
const origin = `http://127.0.0.1:${port}`;
const rejection = 'comparison requires 2 to 4 distinct runs';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const enter = locator => locator.press('Enter');

async function journey(browser, dir) {
  const fixture = dir !== 'dist';
  const context = await browser.newContext();
  context.setDefaultTimeout(10_000);
  const errors = [], requests = [];
  context.on('request', request => requests.push(request));
  context.on('page', page => {
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() !== 'error') return;
      // Chromium probes this absent icon even on the untouched candidate.
      if (message.location().url === origin + '/favicon.ico' && message.text().includes('404')) return;
      errors.push(message.location().url + ': ' + message.text());
    });
    page.on('download', () => errors.push('Unexpected download'));
  });
  const app = await context.newPage();
  const alert = app.getByRole('alert');
  const runs = app.getByRole('checkbox', { name: /^Select run / });
  const compare = () => enter(button(app, 'Compare metrics'));
  const heading = name => app.getByRole('heading', { name, level: 1, exact: true });
  const failure = async () => {
    await expect(alert.getByText(rejection, { exact: true })).toBeVisible();
    await expect(alert).toBeFocused();
    await enter(button(app, 'Dismiss error'));
    await expect(alert).toHaveCount(0);
  };
  const success = async () => {
    await enter(button(app, 'Apply query'));
    await expect(app.locator('#runs caption')).toBeFocused();
    await runs.nth(1).press('Space');
    await compare();
    await expect(app.locator('#comparison th[scope=col]')).toHaveCount(3);
    await expect(app.getByRole('heading', { name: 'Compare metrics' })).toBeFocused();
    await runs.nth(1).press('Space');
  };
  await app.goto(origin + '/projects');
  await enter(button(app, 'Open small example'));
  for (const name of ['Continue to Configuration', 'Continue to Experiment'])
    await enter(app.getByRole('link', { name }));
  await enter(button(app, 'Run study'));
  await expect(app.getByTestId('experiment-state')).toContainText(/Execution succeeded|finished/, { timeout: 60_000 });
  await enter(app.getByRole('link', { name: 'View study results' }));
  await expect(runs).toHaveCount(8);
  await runs.first().press('Space');
  await compare();
  await failure();
  console.log(browser.browserType().name(), fixture ? 'fixture' : 'normal', '8 results, unarmed:', rejection);

  if (fixture) {
    const control = await context.newPage();
    await control.goto(origin + '/control.html');
    const status = control.getByRole('status');
    const arm = button(control, 'Arm');
    const release = button(control, 'Release');
    const activate = async target => {
      // After expiry Tab can wrap through browser chrome before reaching Arm.
      for (let i = 0; i < 3; i++) {
        await control.keyboard.press('Tab');
        if (await target.evaluate(el => el === document.activeElement)) break;
      }
      await expect(target).toBeFocused();
      await control.keyboard.press('Enter');
    };
    const start = async () => {
      await control.bringToFront();
      await expect(arm).toBeEnabled();
      await expect(release).toBeDisabled();
      await activate(arm);
      await expect(status).toHaveText('Armed');
      await expect(arm).toBeDisabled();
      await app.bringToFront();
    };
    const hold = async () => {
      await compare();
      await control.bringToFront();
      await expect(status).toHaveText('Held');
      await expect(alert).toHaveCount(0);
      await app.bringToFront();
    };
    const settle = async () => {
      await control.bringToFront();
      await expect(status).toHaveText('Held');
      await activate(release);
      await expect(status).toHaveText('Settled');
      await expect(release).toBeDisabled();
      await app.bringToFront();
    };

    // Replay the actual spent Arm exchange, including any document binding.
    // All real releases use the keyboard page.
    const observeArm = () => control.evaluateHandle(name => {
      const observer = new BroadcastChannel(name);
      const messages = [];
      observer.onmessage = ({ data }) => {
        if (data.type === 'arm' && !data.armed) messages.push(data);
        if (data.armed) observer.onmessage = null;
      };
      return () => {
        if (!messages.length) throw new Error('Missing Arm exchange');
        for (const message of messages) observer.postMessage(message);
        observer.onmessage = ({ data }) => {
          if (data.type === 'held') {
            observer.postMessage({ type: 'release', id: messages[0].id });
            observer.close();
          }
        };
      };
    }, basename(dir));
    const firstArm = await observeArm();
    await start();
    await runs.first().press('Space');
    await compare(); // same Go rejection, but no IDs: must not consume the arm
    await failure();
    await runs.first().press('Space');
    await success();
    await expect(status).toHaveText('Armed');
    await hold();
    await settle();
    await firstArm.evaluate(replay => replay());
    await failure();
    await success();
    await expect(status).toHaveText('Settled');
    await compare(); // consumed: one selection now fails immediately
    await failure();

    await start();
    await hold();
    const duplicate = await context.newPage();
    await duplicate.goto(origin + '/control.html');
    await enter(button(duplicate, 'Arm'));
    await expect(duplicate.getByRole('status')).toHaveText('Invalid');
    await duplicate.close();
    await app.bringToFront();
    await enter(app.getByRole('link', { name: 'Configuration', exact: true }));
    await expect(heading('Configuration')).toBeFocused();
    await settle();
    await expect(heading('Configuration')).toBeFocused();
    await expect(alert).toHaveCount(0);
    await app.goBack();
    await expect(heading('Results')).toBeFocused();
    await expect(runs.first()).toBeChecked();
    await expect(alert).toHaveCount(0);
    await app.goForward();
    await expect(heading('Configuration')).toBeFocused();
    await app.goBack();
    await expect(heading('Results')).toBeFocused();

    // Only advance the expiry clock, never use timing to order navigation.
    await context.clock.install();
    await start();
    await hold();
    await context.clock.fastForward(121_000);
    await expect(status).toHaveText('Invalid');
    await failure();
    await start();
    await hold();
    await control.reload();
    await context.clock.fastForward(121_000);
    await failure();
    const beforeReload = await observeArm();
    await start();
    await hold();
    await app.reload();
    // Unload broadcasts can be lost. A missing acknowledgement is also invalid.
    await context.clock.fastForward(126_000);
    await expect(status).toHaveText('Invalid');
    await expect(app.getByText('No study is open.')).toBeVisible();
    await enter(app.getByRole('link', { name: 'Go to Projects' }));
    await enter(button(app, 'Open small example'));
    await expect(app.getByRole('link', { name: 'Continue to Configuration' })).toBeVisible();
    await beforeReload.evaluate(replay => replay());
    await start();
    await context.clock.fastForward(121_000);
    await expect(status).toHaveText('Invalid');
    await expect(arm).toBeEnabled();
    console.log('Release, one-shot, stale controls, Configuration, history, expiry and reload OK');
  } else {
    await success();
    await expect(button(app, 'Arm')).toHaveCount(0);
    await expect(button(app, 'Release')).toHaveCount(0);
  }
  await context.close();
  assert.deepEqual(errors, []);
  const paths = new Set();
  for (const request of requests) {
    const url = new URL(request.url());
    assert.equal(url.origin, origin);
    if (url.protocol === 'blob:') continue;
    assert.equal(request.method(), 'GET');
    assert.equal(request.postData(), null);
    assert.equal(url.search, '');
    assert.match(url.pathname, /^\/(projects|results|control\.html|assets\/[\w.-]+\.(js|css)|engine\/(manifest\.json|research\.wasm|wasm_exec\.js|hysteresis-worker\.mjs))$/);
    paths.add(url.pathname);
  }
  assert.equal(paths.has('/control.html'), fixture);
  assert(paths.has('/engine/manifest.json'));
  console.log(requests.length, 'requests, only expected static reads and in-memory blobs; no application errors');
}

async function serve(outDir, manual) {
  const server = await preview({ configFile: false, build: { outDir },
    preview: { host: '127.0.0.1', port, strictPort: true, cors: false, headers: { 'Cache-Control': 'no-store' } } });
  try {
    if (manual) {
      console.log(`Study: ${origin}/projects\nControl: ${origin}/control.html\nCtrl+C to stop (30 minute maximum).`);
      await new Promise(resolve => {
        process.once('SIGINT', resolve);
        setTimeout(resolve, 30 * 60_000).unref();
      });
      return;
    }
    for (const engine of [firefox, chromium]) {
      const project = config.projects.find(p => p.name === `desktop-${engine.name()}`);
      const browser = await engine.launch(project.use.launchOptions ?? config.use.launchOptions);
      try {
        await journey(browser, outDir);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
}

const manual = process.argv[2] === '--serve';
const normal = () => ({ ...hashes('dist'), ...hashes('node_modules/.fecim') });
const before = normal();
assert(!('dist/control.html' in before));
for (const file of Object.keys(before).filter(path => path.startsWith('dist/assets/') && path.endsWith('.js')))
  assert(!readFileSync(file, 'utf8').includes('BroadcastChannel'), file);
const dir = mkdtempSync(join(tmpdir(), 'orca-comparison-'));
const clean = () => rmSync(dir, { recursive: true, force: true });
process.once('exit', clean); // Vite handles SIGTERM itself.
try {
  if (!manual) await serve('dist', false);
  await buildFixture(dir);
  await serve(dir, manual);
} finally {
  process.off('exit', clean);
  clean();
  assert.deepEqual(normal(), before, 'Normal build or staged engine changed');
}
