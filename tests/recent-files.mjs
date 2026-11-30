import { chromium, expect } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, utimes, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const root = await mkdtemp(path.join(tmpdir(),'md-review-recent-'));
const entry = path.join(root,'首页.md');
const extension = path.resolve('dist');
const browser = await chromium.launchPersistentContext('',{
  channel:'chromium',executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,headless:true,
  viewport:{width:1450,height:910},args:['--load-extension='+extension,'--disable-extensions-except='+extension]
});
try {
  await mkdir(path.join(root,'测试事项'));
  await mkdir(path.join(root,'_scratch'));
  await writeFile(entry,'# 首页');
  for(let i=0;i<55;i++){
    const filename=path.join(root,'测试事项','文档'+i+'.md');
    await writeFile(filename,'# 文档'+i+'\n\n等待读者批注。');
    await utimes(filename,1700000000+i,1700000000+i);
  }
  await writeFile(path.join(root,'_scratch','隐藏临时文件.md'),'# 不展示');
  const worker=browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker');
  const page=await browser.newPage();
  await page.goto(new URL('reader.html',worker.url()).href+'?file='+encodeURIComponent(pathToFileURL(entry).href));
  await expect(page.locator('article h1')).toHaveText('首页');
  await page.getByRole('tab',{name:'最近事项'}).click();
  const scope=page.getByRole('combobox',{name:'最近事项范围'});
  const rows=page.locator('.recent-row');
  // The current directory works on a clean install. A fixed directory is configured locally.
  await expect(rows).toHaveCount(50);
  await page.getByRole('button',{name:'配置最近事项'}).click();
  const fixedPath = path.join(root,'测试事项');
  await page.getByLabel('固定目录',{exact:true}).fill(fixedPath);
  await page.getByLabel('最多显示的文件数').fill('3');
  await page.getByRole('button',{name:'保存最近事项设置'}).click();
  await scope.selectOption('projects');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('文档54.md');
  await rows.first().click();
  await expect(page.locator('.review-path')).toContainText(path.join(fixedPath,'文档54.md'));
  await page.goto(new URL('reader.html',worker.url()).href+'?file='+encodeURIComponent(pathToFileURL(entry).href));
  await page.getByRole('tab',{name:'最近事项'}).click();
  await expect(scope).toHaveValue('projects');
  await expect(rows).toHaveCount(3);
  await page.getByRole('button',{name:'配置最近事项'}).click();
  await expect(page.getByLabel('固定目录',{exact:true})).toHaveValue(fixedPath);
  await page.getByLabel('固定目录',{exact:true}).fill('');
  await page.getByLabel('最多显示的文件数').fill('50');
  await page.getByRole('button',{name:'保存最近事项设置'}).click();
  await scope.selectOption('directory');
  await expect(rows.first()).toContainText('首页.md');
  await expect(rows.nth(1)).toContainText('文档54.md');
  await expect(rows).toHaveCount(50);
  const updated=path.join(root,'测试事项','文档0.md');
  await writeFile(updated,'# 刚刚修改的文档\n\n请批注这一句。');
  await utimes(updated,Date.now()/1000+4,Date.now()/1000+4);
  await page.getByRole('button',{name:'刷新最近事项'}).click();
  await expect(rows.first()).toContainText('文档0.md');
  await rows.first().click();
  await expect(page.locator('article h1')).toHaveText('刚刚修改的文档');
  await expect(page.locator('.review-path')).toContainText(updated);
  const paragraph=page.locator('article p').first();
  await paragraph.evaluate(el=>{const r=new Range();r.selectNodeContents(el);getSelection().removeAllRanges();getSelection().addRange(r);});
  await page.getByRole('button',{name:'写批注',exact:true}).click();
  await page.getByRole('textbox',{name:'批注意见'}).fill('从最近事项打开后留下的意见。');
  await page.getByRole('button',{name:'保存批注'}).click();
  await expect(page.getByRole('button',{name:'批注 1',exact:true})).toBeVisible();
  await browser.grantPermissions(['clipboard-read','clipboard-write']);await page.bringToFront();
  await page.getByRole('button',{name:'复制给 Agent'}).click();
  const clip=await page.evaluate(()=>navigator.clipboard.readText());
  assert.ok(clip.includes(updated)&&clip.includes('请批注这一句。')&&clip.includes('从最近事项打开后留下的意见。'));
  const newer=path.join(root,'新增加的.html');
  await writeFile(newer,'<h1>新增加的页面</h1>');await utimes(newer,Date.now()/1000+8,Date.now()/1000+8);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(rows.first()).toContainText('新增加的.html');
  await rows.first().click();
  await expect(page.frameLocator('iframe.html-preview').locator('h1')).toHaveText('新增加的页面');
  console.log('PASS current folder: top 50, accurate recursive mtime, unopened file moves to top, excluded scratch, Markdown note/clipboard, focus refresh and HTML switch.');
} finally {await browser.close();await rm(root,{recursive:true,force:true});}
