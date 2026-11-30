import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';

const extension = path.resolve('dist');
const browser = await chromium.launchPersistentContext('', {
  channel: 'chromium', executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  headless: true, viewport: {width: 1450, height: 910},
  args: ['--load-extension='+extension, '--disable-extensions-except='+extension]
});
try {
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker');
  const page = await browser.newPage();
  await browser.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(new URL('reader.html',worker.url()).href);
  // The test supplies genuine browser filesystem handles in place of the native OS chooser.
  async function choose(directory) {
    await page.evaluate(async dir => {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle(dir, {create:true});
      const handle = await folder.getFileHandle('20260205.md', {create:true});
      const file = await handle.getFile();
      if (!file.size) {
        const writer = await handle.createWritable();
        await writer.write('# 阅读批注\n\n本段用于核对选段。\n\n| 项目 |\n| --- |\n| 表格里的原文 |');
        await writer.close();
      }
      window.showDirectoryPicker = async () => folder;
      window.showOpenFilePicker = async () => [handle];
    },directory);
    await page.getByRole('button',{name:'打开单个文件',exact:true}).click();
    await expect(page.locator('article h1')).toHaveText('阅读批注');
  }
  async function annotate(selector, text) {
    const line = page.locator(selector).first();
    await line.scrollIntoViewIfNeeded();
    const rect = await line.evaluate(el => {
      const range = new Range(); range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return {left:r.left, right:r.right, y:r.top+r.height/2};
    });
    await page.mouse.move(rect.left,rect.y);
    await page.mouse.down();
    await page.mouse.move(rect.right+1,rect.y,{steps:12});
    await page.mouse.up();
    await page.getByRole('button',{name:'写批注',exact:true}).click();
    await page.getByRole('textbox',{name:'批注意见'}).fill(text);
    await page.getByRole('button',{name:'保存批注'}).click();
  }
  await choose('A');
  await expect(page.getByRole('button',{name:'批注 0',exact:true})).toBeVisible();
  await expect(page.locator('.review-path')).toContainText('相对路径');
  await annotate('article p','第一条意见');
  await annotate('article td','第二条意见');
  // Older stored records have no resolution flag. They must still export as open comments.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage).filter(k=>k.startsWith('md-review:note:'))) {
      const value=JSON.parse(localStorage.getItem(key));
      delete value.resolved;
      localStorage.setItem(key, JSON.stringify(value));
    }
  });
  await page.reload();
  await expect(page.getByRole('button',{name:'批注 2',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'复制给 Agent'}).click();
  let output = await page.evaluate(()=>navigator.clipboard.readText());
  for (const value of ['20260205.md','本段用于核对选段。','表格里的原文','第一条意见','第二条意见']) assert.ok(output.includes(value));
  assert.equal(output, [
    "I've left review comments on `20260205.md`. Please revise the document to address them.",
    "",
    "Edit the file directly. Don't add annotations, comments, or replies — just make the changes.",
    "If you disagree with a comment or need clarification, tell me instead of guessing.",
    "", '1. On: "本段用于核对选段。"', '   > 第一条意见',
    "", '2. On: "表格里的原文"', '   > 第二条意见'
  ].join('\n'));
  const first = page.locator('.review-card').filter({hasText:'本段用于核对选段。'});
  const paragraph = await page.locator('article p').first().boundingBox();
  const card = await first.boundingBox();
  assert.ok(card.x >= paragraph.x + paragraph.width && Math.abs(card.y - paragraph.y) < 20);
  await first.getByRole('button',{name:'编辑',exact:true}).click();
  await first.getByRole('textbox').fill('修改后的意见');
  await first.getByRole('button',{name:'保存批注'}).click();
  await first.getByRole('button',{name:'解决',exact:true}).click();
  await expect(page.getByRole('button',{name:'复制给 Agent (1)',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'复制给 Agent (1)',exact:true}).click();
  const pending = await page.evaluate(()=>navigator.clipboard.readText());
  assert.ok(pending.includes('第二条意见') && !pending.includes('修改后的意见'));
  await page.reload();
  await page.getByRole('button',{name:'已解决 1',exact:true}).click();
  await expect(first).toContainText('修改后的意见');
  await first.getByRole('button',{name:'重新打开'}).click();
  await page.getByRole('button',{name:'待处理 2',exact:true}).click();
  await expect(first).toContainText('修改后的意见');
  await choose('B');
  await expect(page.getByRole('button',{name:'批注 0',exact:true})).toBeVisible();
  await choose('A');
  await expect(page.getByRole('button',{name:'批注 2',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'选择所在文件夹',exact:true}).click();
  await expect(page.getByRole('button',{name:'20260205.md',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'批注 2',exact:true})).toBeVisible();
  await page.getByRole('tab',{name:'最近事项'}).click();
  await page.getByRole('combobox',{name:'最近事项范围'}).selectOption('directory');
  await expect(page.locator('.recent-row')).toHaveCount(1);
  await page.locator('.recent-row').click();
  await expect(page.getByRole('button',{name:'批注 2',exact:true})).toBeVisible();
  await page.getByRole('tab',{name:'文件',exact:true}).click();
  await expect(page.getByText('第二条意见',{exact:true})).toBeVisible();
  await page.screenshot({path:'.test-output/picker-review.png'});
  assert.equal(await page.evaluate(()=>CSS.highlights.get('md-review').size),2);
  await first.getByRole('button',{name:'删除'}).click();
  await expect(page.locator('.review-card')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('button',{name:'批注 1',exact:true})).toBeVisible();
  await expect(first).toHaveCount(0);
  // The compatibility input returns only a File. Restore its selected copy after a reload.
  await page.locator('input[type=file]').setInputFiles({name:'import.md',mimeType:'text/markdown',buffer:Buffer.from('# 导入测试\n\n通过文件输入框阅读。')});
  await expect(page.locator('article h1')).toHaveText('导入测试');
  await expect(page.getByRole('button',{name:'批注 0',exact:true})).toBeVisible();
  await annotate('article p','导入意见');
  await page.reload();
  await expect(page.getByRole('button',{name:'批注 1',exact:true})).toBeVisible();
  console.log('PASS picker without absolute path: two annotations, reloaded highlights/notes, exported quotes and opinions, same-name isolation, directory switch preserves the reviewed file.');
} finally {await browser.close();}
