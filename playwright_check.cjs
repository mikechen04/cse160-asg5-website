/* eslint-disable no-console */
const { chromium } = require('playwright');

async function run() {
  const url = 'http://localhost:8000/asgn5.html';

  const browser = await chromium.launch({
    headless: true
  });

  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 }
  });

  const consoleMsgs = [];
  const pageErrors = [];
  const requestFailed = [];
  const httpErrors = [];

  page.on('console', (msg) => {
    consoleMsgs.push({
      type: msg.type(),
      text: msg.text()
    });
  });

  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });

  page.on('requestfailed', (req) => {
    requestFailed.push({
      url: req.url(),
      failure: req.failure()
    });
  });

  page.on('response', (res) => {
    const status = res.status();
    if (status >= 400) {
      httpErrors.push({ url: res.url(), status });
    }
  });

  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 });
  await page.waitForTimeout(1500);

  const initial = await page.evaluate(() => {
    const overlay = document.querySelector('#overlay');
    const hud = document.querySelector('#hud');
    const canvas = document.querySelector('canvas');

    const overlayVisible =
      !!overlay && getComputedStyle(overlay).display !== 'none' && overlay.getBoundingClientRect().width > 0;

    const hasWebGL = (() => {
      try {
        if (!canvas) return false;
        return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
      } catch {
        return false;
      }
    })();

    return {
      hasCanvas: Boolean(canvas),
      hasWebGL,
      startBtnExists: Boolean(document.querySelector('#startBtn')),
      overlayVisible,
      pointerLocked: document.pointerLockElement != null,
      hudText: hud ? hud.innerText : null
    };
  });

  await page.screenshot({ path: 'playwright_asgn5_initial.png', fullPage: true });

  // Try to lock pointer via the Start button.
  let afterStart = null;
  try {
    await page.click('#startBtn', { timeout: 5000 });
    await page.waitForTimeout(750);
    afterStart = await page.evaluate(() => {
      const overlay = document.querySelector('#overlay');
      return {
        pointerLocked: document.pointerLockElement != null,
        overlayDisplay: overlay ? getComputedStyle(overlay).display : null
      };
    });
  } catch (e) {
    afterStart = { error: String(e) };
  }

  await page.screenshot({ path: 'playwright_asgn5_after_start.png', fullPage: true });

  // Best-effort input simulation.
  // - Movement: hold W briefly and screenshot to confirm viewpoint change.
  // - Flashlight: press F (can't easily introspect light state; we at least verify no errors).
  // - Collect orb: sweep mouse a bit and click until score increments.
  let afterInputs = null;
  try {
    await page.keyboard.press('KeyF');

    // Move forward a bit.
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(900);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'playwright_asgn5_after_move.png', fullPage: true });

    const getOrbs = async () =>
      page.evaluate(() => {
        const txt = document.querySelector('#hud')?.innerText || '';
        const m = txt.match(/orbs:\s*(\d+)\s*\/\s*(\d+)/i);
        return m ? { collected: Number(m[1]), total: Number(m[2]), raw: txt } : { collected: null, total: null, raw: txt };
      });

    const beforeCollect = await getOrbs();
    let current = beforeCollect;

    // Small sweep pattern to bring an orb under the center ray.
    const moves = [
      [30, 0],
      [-60, 0],
      [30, 0],
      [0, 30],
      [0, -60],
      [0, 30],
      [45, 0],
      [-90, 0],
      [45, 0]
    ];

    for (let i = 0; i < moves.length; i++) {
      await page.mouse.move(640 + moves[i][0], 360 + moves[i][1]);
      await page.mouse.click(640, 360);
      await page.waitForTimeout(200);
      current = await getOrbs();
      if (
        typeof beforeCollect.collected === 'number' &&
        typeof current.collected === 'number' &&
        current.collected > beforeCollect.collected
      ) {
        break;
      }
    }

    await page.waitForTimeout(300);
    await page.screenshot({ path: 'playwright_asgn5_after_collect_attempt.png', fullPage: true });

    afterInputs = {
      beforeCollect,
      afterCollectAttempt: current
    };
  } catch (e) {
    afterInputs = { error: String(e) };
    consoleMsgs.push({ type: 'error', text: `input simulation failed: ${String(e)}` });
  }

  const report = {
    url,
    initial,
    afterStart,
    afterInputs,
    consoleMsgs,
    pageErrors,
    requestFailed,
    httpErrors
  };

  console.log(JSON.stringify(report, null, 2));

  await browser.close();
}

run().catch((e) => {
  console.error('playwright_check failed', e);
  process.exitCode = 1;
});

