import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SHOT_DIR = path.join('test-results', 'screenshots');
const TAB_IDS = {
  ホーム: 'home',
  整備: 'maint',
  売上: 'delivery',
  配達: 'delivery',
  分析: 'stats',
  経費: 'books',
};

function tabButton(page, label) {
  return page.locator(`.tabbar button[data-tab="${TAB_IDS[label]}"]`);
}

function shotPath(projectName, name) {
  mkdirSync(SHOT_DIR, { recursive: true });
  return path.join(SHOT_DIR, `${projectName}-${name}.png`);
}

function attachErrorGuards(page) {
  const errors = [];
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

async function assertNoErrors(errors) {
  expect(errors, errors.join('\n')).toEqual([]);
}

async function assertNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

async function modalIsOpen(page) {
  return page.evaluate(() => {
    const modal = document.getElementById('modal');
    return !!(modal && !modal.hidden);
  });
}

async function assertTapTarget(locator, { sticky = false } = {}) {
  let lastError;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      if (!sticky) await locator.scrollIntoViewIfNeeded();
      await expect(locator).toBeVisible();
      const box = await locator.boundingBox();
      expect(box).toBeTruthy();
      expect(box.width).toBeGreaterThan(0);
      expect(box.height).toBeGreaterThan(0);
      const viewport = locator.page().viewportSize();
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
      if (sticky) {
        expect(box.y).toBeGreaterThanOrEqual(-1);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
      }
      return;
    } catch (err) {
      lastError = err;
      await locator.page().waitForTimeout(150);
    }
  }
  throw lastError;
}

async function saveShot(page, name) {
  await page.screenshot({
    path: shotPath(test.info().project.name, name),
    fullPage: true,
  });
}

async function waitForPublicApp(page) {
  await page.goto('/');
  await expect(page.locator('#app')).not.toBeEmpty();
  await expect(page.locator('.tabbar')).toBeVisible();
  await page.waitForTimeout(800);
}

async function unlockDevApp(page) {
  await page.goto('/dev/');
  await expect(page.locator('#full-lock')).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-locked');
    if (typeof startApp !== 'function') throw new Error('startApp is not available');
    startApp();
  });
  await expect(page.locator('.tabbar')).toBeVisible();
  await page.waitForTimeout(400);
  const skip = page.locator('[data-action="tutorial-done"]');
  if (await skip.count()) {
    await skip.first().click();
  }
  await expect.poll(() => modalIsOpen(page)).toBe(false);
}

async function closeOpenModal(page) {
  if (!(await modalIsOpen(page))) return;
  const closeBtn = page.locator('#modal [data-action="close-modal"], #modal [data-action="modal-cancel"]').first();
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click();
  }
  if (await modalIsOpen(page)) {
    await page.keyboard.press('Escape');
  }
  if (await modalIsOpen(page)) {
    const viewport = page.viewportSize();
    await page.mouse.click(Math.round(viewport.width / 2), 8);
  }
  await expect.poll(() => modalIsOpen(page)).toBe(false);
}

async function assertJsonExportKeepsApp(page) {
  const fallback = page.locator('#modal [data-action="save-fallback-share"], #modal [data-action="save-fallback-copy"]').first();
  let download = null;
  const onDownload = (event) => { download = event; };
  page.on('download', onDownload);
  try {
    await page.locator('[data-action="export-json"]').click();
    const deadline = Date.now() + 10_000;
    let outcome = null;
    while (Date.now() < deadline) {
      if (download) {
        outcome = { kind: 'download', download };
        break;
      }
      if (await fallback.isVisible().catch(() => false)) {
        outcome = { kind: 'fallback' };
        break;
      }
      await page.waitForTimeout(100);
    }
    expect(outcome, 'JSON export should download a file or open the save fallback sheet').toBeTruthy();
    if (outcome.kind === 'download') {
      expect(outcome.download.suggestedFilename()).toMatch(/\.json$/);
    } else {
      await expect(page.locator('#modal [data-action="save-fallback-share"]')).toBeVisible();
    }
    await assertAppStillAlive(page);
    if (outcome.kind === 'fallback') await closeOpenModal(page);
  } finally {
    page.off('download', onDownload);
  }
}

async function assertAppStillAlive(page) {
  expect(page.url()).not.toMatch(/^blob:/);
  expect(page.url()).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//);
  await expect(page.locator('#app')).not.toBeEmpty();
  const visible = await page.evaluate(() => {
    const app = document.getElementById('app');
    return !!(app && app.innerHTML.trim() && getComputedStyle(app).display !== 'none');
  });
  expect(visible).toBe(true);
}

test.describe('initial screens', () => {
  for (const route of [
    { path: '/', name: 'public-home', ready: '#app .tabbar' },
    { path: '/full/', name: 'full-gate', ready: '#full-lock' },
    { path: '/dev/', name: 'dev-gate', ready: '#full-lock' },
  ]) {
    test(`${route.path} loads without console errors or page exceptions`, async ({ page }) => {
      const errors = attachErrorGuards(page);
      await page.goto(route.path);
      await expect(page.locator(route.ready)).toBeVisible();
      await page.waitForTimeout(800);
      await assertNoHorizontalOverflow(page);
      await page.setViewportSize({ width: 390, height: page.viewportSize().height });
      await assertNoHorizontalOverflow(page);
      await saveShot(page, route.name);
      await assertNoErrors(errors);
    });
  }
});

test.describe('public demo UI', () => {
  test('main controls, tabs, announcements, and JSON export stay usable', async ({ page }) => {
    const errors = attachErrorGuards(page);
    await waitForPublicApp(page);

    const start = page.locator('[data-action="save-vehicles"]');
    if (await start.count()) {
      await assertTapTarget(start);
      await start.click();
    }

    for (const tab of ['ホーム', '整備', '売上']) {
      const button = tabButton(page, tab);
      await assertTapTarget(button, { sticky: true });
      await button.click();
      await expect(tabButton(page, tab)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('#app')).not.toBeEmpty();
      await assertNoHorizontalOverflow(page);
    }
    await saveShot(page, 'public-tabs');

    const bell = page.getByRole('button', { name: 'お知らせ' });
    await assertTapTarget(bell, { sticky: true });
    await bell.click();
    await expect.poll(() => modalIsOpen(page)).toBe(true);
    await expect(page.getByRole('dialog', { name: 'お知らせ' })).toBeVisible();
    await saveShot(page, 'public-announcements');
    await closeOpenModal(page);

    await page.locator('[data-action="tab"][data-tab="settings"]').click();
    await expect(page.locator('[data-action="export-json"]')).toBeVisible();
    await saveShot(page, 'public-settings');

    const downloadPromise = page.waitForEvent('download');
    await page.locator('[data-action="export-json"]').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.json$/);
    await assertAppStillAlive(page);
    await saveShot(page, 'public-after-json-export');
    await assertNoErrors(errors);
  });
});

test.describe('developer UI after test unlock', () => {
  test('five tabs, drawer, announcements, modal close, and JSON export', async ({ page }) => {
    const errors = attachErrorGuards(page);
    await unlockDevApp(page);
    await saveShot(page, 'dev-home');

    for (const tab of ['ホーム', '整備', '配達', '分析', '経費']) {
      const button = tabButton(page, tab);
      await assertTapTarget(button, { sticky: true });
      await button.click();
      await expect(tabButton(page, tab)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('#app')).not.toBeEmpty();
      await assertNoHorizontalOverflow(page);
    }
    await tabButton(page, 'ホーム').click();
    await saveShot(page, 'dev-tabs');

    const menu = page.getByRole('button', { name: 'メニューを開く' });
    await assertTapTarget(menu, { sticky: true });
    await menu.click();
    await expect(page.locator('#app-drawer')).toBeVisible();
    await saveShot(page, 'dev-drawer');
    await page.locator('[data-action="drawer-close"]').click();
    await expect(page.locator('#app-drawer')).toHaveCount(0);

    await page.getByRole('button', { name: 'お知らせ' }).click();
    await expect(page.getByRole('dialog', { name: 'お知らせ' })).toBeVisible();
    await saveShot(page, 'dev-announcements');
    await closeOpenModal(page);

    await menu.click();
    await page.locator('[data-action="open-backup"]').click();
    await expect(page.locator('#backup-modal')).toBeVisible();
    await saveShot(page, 'dev-backup-modal');
    await closeOpenModal(page);

    await menu.click();
    await page.locator('[data-action="open-backup"]').click();
    await assertJsonExportKeepsApp(page);
    await saveShot(page, 'dev-after-json-export');
    await assertNoErrors(errors);
  });
});

test.describe('member gate UI', () => {
  test('/full/ login gate controls stay on screen and tappable', async ({ page }) => {
    const errors = attachErrorGuards(page);
    await page.goto('/full/');
    await expect(page.locator('#full-auth-title')).toHaveText('ログイン');
    const login = page.locator('#full-auth-submit');
    const signup = page.locator('[data-auth-mode="signup"]');
    await assertTapTarget(login);
    await assertTapTarget(signup);
    await signup.click();
    await expect(page.locator('#full-auth-title')).toHaveText('新規登録');
    await page.locator('[data-auth-mode="login"]').click();
    await expect(page.locator('#full-auth-title')).toHaveText('ログイン');
    await assertNoHorizontalOverflow(page);
    await saveShot(page, 'full-gate-toggled');
    await assertNoErrors(errors);
  });
});
