import test from 'node:test';
import assert from 'node:assert/strict';

test('installation and toolbar entry provide a reader without requiring content-script injection', async () => {
  const callbacks = {}, calls = [];
  const id = 'a'.repeat(32);
  globalThis.chrome = {
    runtime: {
      id, getURL: path => `chrome-extension://${id}/${path}`,
      onInstalled: { addListener: fn => { callbacks.installed = fn; } },
      onMessage: { addListener: fn => { callbacks.message = fn; } },
    },
    action: { onClicked: { addListener: fn => { callbacks.clicked = fn; } } },
    tabs: {
      create: options => { calls.push({type:'create', ...options}); return Promise.resolve(); },
      update: () => { throw new Error('Manual preview must preserve the original file tab'); },
      reload: () => { throw new Error('Manual opening must not depend on refreshing a raw Markdown page'); },
    },
  };
  try {
    await import('../src/background.js');
    callbacks.installed({reason:'install'});
    assert.deepEqual(calls.splice(0), [{type:'create',url:`chrome-extension://${id}/reader.html`}]);
    for (const reason of ['update', 'chrome_update', 'shared_module_update']) callbacks.installed({reason});
    assert.deepEqual(calls, []);

    const fileURL = 'file:///tmp/%E7%AC%94%E8%AE%B0%20guide.md#Intro';
    callbacks.clicked({id:7,url:fileURL});
    const [opened] = calls.splice(0);
    assert.equal(opened.type, 'create');
    assert.equal(opened.openerTabId, 7);
    assert.equal(new URL(opened.url).protocol, 'chrome-extension:');
    assert.equal(new URL(opened.url).host, id);
    assert.equal(new URL(opened.url).pathname, '/reader.html');
    assert.equal(new URL(opened.url).searchParams.get('file'), fileURL);

    for (const url of [undefined, 'https://example.com/note.md', 'file://server/note.md', 'file:///tmp/page.html']) {
      callbacks.clicked({id:7,url});
      assert.deepEqual(calls.splice(0), [{type:'create',url:`chrome-extension://${id}/reader.html`}]);
    }
    let response;
    callbacks.message({type:'open-local-markdown',fileURL:'file:///tmp/forged.md'}, {id,frameId:0,tab:{id:7},url:fileURL}, value => { response = value; });
    assert.equal(new URL(response.readerURL).searchParams.get('file'), fileURL);
    for (const sender of [{id:'other',frameId:0,tab:{id:7},url:fileURL}, {id,frameId:1,tab:{id:7},url:fileURL}, {id,frameId:0,tab:{id:7},url:'https://example.com/note.md'}]) {
      response = undefined;
      callbacks.message({type:'open-local-markdown'}, sender, value => { response = value; });
      assert.equal(response, undefined);
    }
  } finally { delete globalThis.chrome; }
});
