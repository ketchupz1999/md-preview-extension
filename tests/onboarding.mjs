import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

await mkdir('.test-output', { recursive:true });
const extension = path.resolve('dist');
const context = await chromium.launchPersistentContext('', {
  channel:'chromium', executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  headless:true, viewport:{width:1280,height:800},
  args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
});
const outbound = [], errors = [], checks = [];
const pass = name => { checks.push(name); console.log(`PASS ${name}`); };
await context.route(/^https?:\/\//, async route => { outbound.push(route.request().url()); await route.abort(); });
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  // Simulate permission responses on this isolated extension page. Do not open or modify Chrome settings.
  await page.addInitScript(() => {
    window.__fileAccessAllowed = false;
    chrome.extension.isAllowedFileSchemeAccess = callback => queueMicrotask(() => callback(window.__fileAccessAllowed));
    chrome.tabs.create = async options => { window.__requestedSettingsURL = options.url; return {id:-1,url:options.url}; };
  });
  await page.goto(new URL('reader.html',worker.url()).href);
  await expect(page.getByRole('heading',{name:'开始阅读本地 Markdown',exact:true})).toBeVisible();
  await expect(page.getByText('自动预览尚未开启',{exact:true})).toBeVisible();
  await expect(page.getByRole('tab',{name:'文件',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.getByRole('button',{name:'去开启自动预览',exact:true})).toBeInViewport();
  await expect(page.getByRole('button',{name:'选择 Markdown 文件',exact:true})).toBeInViewport();
  await expect(page.locator('.welcome-setting-target')).toContainText('Allow access to file URLs');
  await expect(page.locator('.welcome-setting-example')).toContainText('不是上方 Site access');
  await page.screenshot({path:'.test-output/onboarding-blocked.png',animations:'disabled'});
  pass('missing permission is explained on the default screen with the exact Chrome switch and a visible action');

  await page.getByRole('button',{name:'去开启自动预览',exact:true}).click();
  const id = new URL(worker.url()).host;
  assert.equal(await page.evaluate(() => window.__requestedSettingsURL), `chrome://extensions/?id=${id}`);
  await page.getByRole('button',{name:'我已开启，重新检测',exact:true}).click();
  await expect(page.locator('.welcome-check-result')).toContainText('尚未开启');
  pass('settings action targets this extension; rechecking reports a still-disabled permission');

  await page.evaluate(() => { window.__fileAccessAllowed = true; window.dispatchEvent(new Event('focus')); });
  await expect(page.getByText('自动预览已开启',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'去开启自动预览',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'选择 Markdown 文件',exact:true})).toBeVisible();
  await expect(page.locator('.welcome-ready')).toContainText('请刷新一次');
  await page.screenshot({path:'.test-output/onboarding-ready.png',animations:'disabled'});
  await page.getByRole('button',{name:'切换深色主题',exact:true}).click();
  await page.evaluate(() => { window.__fileAccessAllowed = false; document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByText('自动预览尚未开启',{exact:true})).toBeVisible();
  await page.screenshot({path:'.test-output/onboarding-dark.png',animations:'disabled'});
  pass('focus and tab visibility refresh permission state in both directions, including dark theme');

  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const file = await root.getFileHandle('manual.md',{create:true});
    const writer = await file.createWritable(); await writer.write('# 手动阅读\n\n文件权限未开启时，也能选择文件阅读。'); await writer.close();
    window.showOpenFilePicker = async () => [file];
  });
  await page.getByRole('button',{name:'选择 Markdown 文件',exact:true}).click();
  await expect(page.locator('article h1')).toHaveText('手动阅读');
  await expect(page.locator('.welcome')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'查看源码',exact:true})).toBeVisible();
  pass('manual file selection reads a real local handle without file-URL access; guidance leaves the document view');
  await page.getByRole('button',{name:'查看源码',exact:true}).click();
  await expect(page.locator('.source-code')).toContainText('# 手动阅读');
  await page.getByRole('button',{name:'阅读设置',exact:true}).click();
  await page.getByRole('button',{name:'关闭并忘记位置',exact:true}).click();
  await expect(page.getByRole('heading',{name:'开始阅读本地 Markdown',exact:true})).toBeVisible();
  await expect(page.getByText('自动预览尚未开启',{exact:true})).toBeVisible();
  await expect(page.locator('.source-code')).toHaveCount(0);
  pass('closing and forgetting a document from source mode returns to the usable setup guide');
  assert.deepEqual(outbound, []); assert.deepEqual(errors, []);
  await writeFile('.test-output/onboarding-results.json',JSON.stringify({checks,outbound,errors,permissionTesting:'Simulated API responses; no Chrome settings were accessed or changed.'},null,2));
  console.log(`${checks.length} onboarding checks passed; outbound requests: ${outbound.length}`);
} finally { await context.close(); }
