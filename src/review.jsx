import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

import { createPortal } from 'preact/compat';
import { reviewPrompt } from './review-prompt.js';
import { noteNamespace, pathAlias } from './review-file.js';
function readNotes(namespace) {
  const result = [];
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(namespace)) continue;
    try {
      const note = JSON.parse(localStorage.getItem(key));
      if (note && typeof note.text === 'string' && typeof note.quote === 'string') result.push(note);
    } catch { /* Keep other notes readable if one stored note is damaged. */ }
  }
  return result.sort((a, b) => a.created - b.created || a.id.localeCompare(b.id));
}

function anchoredRange(root, note, content) {
  let start = note.start;
  if (content.slice(start, start + note.quote.length) !== note.quote) {
    start = content.indexOf(note.quote);
    if (start < 0 || content.indexOf(note.quote, start + 1) >= 0) return null;
  }
  const finish = start + note.quote.length;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let offset = 0;
  let begun = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const end = offset + node.length;
    if (!begun && start >= offset && start < end) {
      range.setStart(node, start - offset);
      begun = true;
    }
    if (begun && finish <= end) {
      range.setEnd(node, finish - offset);
      return range;
    }
    offset = end;
  }
  return null;
}

export async function copyText(text, notify, success) {
  try { await navigator.clipboard.writeText(text); notify(success); }
  catch { notify('剪贴板写入失败，请让此标签页获得焦点后再试。'); }
}

export function Review({ article, margin, identity, path, absolutePath, parsed, notify }) {
  const namespace = noteNamespace(identity);
  const [notes, setNotes] = useState([]);
  const [selection, setSelection] = useState(null);
  const [draft, setDraft] = useState(null);
  const [text, setText] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [showResolved, setShowResolved] = useState(false);
  const openNotes = notes.filter(n => !n.resolved);
  const visible = notes.filter(n => Boolean(n.resolved) === showResolved);
  const open = expanded ?? (openNotes.length > 0);
  const rail = useRef();
  const input = useRef();
  useLayoutEffect(() => {
    const refresh = (event) => {
      if (event.key === null || event.key === pathAlias(identity) || event.key.startsWith(noteNamespace(identity))) setNotes(readNotes(noteNamespace(identity)));
    };
    setNotes(readNotes(noteNamespace(identity)));
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [namespace, identity]);

  useLayoutEffect(() => {
    const root = article.current;
    if (!root || !CSS.highlights) return;
    function paint() {
      const content = root.textContent;
      const ranges = notes.filter(n => Boolean(n.resolved) === (open && showResolved)).map(note => anchoredRange(root, note, content)).filter(Boolean);
      CSS.highlights.set('md-review', new Highlight(...ranges));
    }
    paint();
    // Mermaid inserts its SVG after the surrounding Markdown is laid out.
    const observer = new MutationObserver(paint);
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); CSS.highlights.delete('md-review'); };
  }, [article, notes, parsed, open, showResolved]);

  useLayoutEffect(() => {
    function capture() {
      const sel = window.getSelection();
      const root = article.current;
      if (!root || !namespace || draft || !sel.rangeCount || sel.isCollapsed) return setSelection(null);
      const range = sel.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer) || !range.toString().trim()) return setSelection(null);
      const before = new Range();
      before.selectNodeContents(root); before.setEnd(range.startContainer, range.startOffset);
      const heading = [...root.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter((h) =>
        h.contains(range.startContainer) || (h.compareDocumentPosition(range.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING)).at(-1);
      const rect = range.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) return setSelection(null);
      setSelection({ quote: range.toString(), start: before.toString().length, section: heading?.textContent || '正文',
        left: Math.max(4, Math.min(window.innerWidth - 90, rect.left)), top: Math.max(4, rect.top - 35) });
    }
    capture();
    document.addEventListener('selectionchange', capture);
    window.addEventListener('scroll', capture, true);
    return () => { document.removeEventListener('selectionchange', capture); window.removeEventListener('scroll', capture, true); };
  }, [namespace, draft, article]);
  useEffect(() => { if (draft && open) input.current?.focus(); }, [draft, open]);

  // Lay out cards in document coordinates so they scroll with their passages.
  useLayoutEffect(() => {
    const panel = rail.current;
    const root = article.current;
    if (!panel || !root) return;
    function layout() {
      const origin = panel.getBoundingClientRect().top;
      const cards = [...panel.querySelectorAll('[data-review-card]')];
      const content = root.textContent;
      let bottom = panel.querySelector('header').getBoundingClientRect().bottom - origin;
      for (const card of cards) {
        const note = card.dataset.reviewCard === 'draft' ? draft : notes.find(n => n.id === card.dataset.reviewCard);
        const anchor = note && anchoredRange(root, note, content);
        const rect = anchor?.getClientRects()[0];
        const gap = rect ? Math.max(8, Math.round(rect.top - origin - bottom)) : 8;
        card.style.marginTop = gap + 'px';
        bottom += gap + card.offsetHeight;
      }
    }
    layout();
    const resize = new ResizeObserver(layout);
    resize.observe(root);
    panel.querySelectorAll('header, [data-review-card]').forEach(el => resize.observe(el));
    const mutations = new MutationObserver(layout);
    mutations.observe(root, {childList:true,subtree:true});
    return () => {resize.disconnect();mutations.disconnect();};
  }, [article, notes, parsed, open, draft, showResolved]);

  function refreshNotes() { setNotes(readNotes(noteNamespace(identity))); }
  function updateNote(id, patch) {
    try {
      const key = noteNamespace(identity) + id;
      const previous = JSON.parse(localStorage.getItem(key));
      if (!previous) { notify('这条批注已删除。'); refreshNotes(); return false; }
      localStorage.setItem(key,JSON.stringify({...previous,...patch}));
      refreshNotes();
      return true;
    } catch { notify('无法保存批注，请检查本机存储空间。'); return false; }
  }
  function finishDraft() {setDraft(null);setText('');setSelection(null);}
  function save() {
    if (!draft || !text.trim()) return;
    if (draft.id) {
      if (updateNote(draft.id,{text:text.trim()})) finishDraft();
      return;
    }
    const note = {id:crypto.randomUUID(),quote:draft.quote,start:draft.start,section:draft.section,text:text.trim(),created:Date.now(),resolved:false};
    try {
      localStorage.setItem(noteNamespace(identity)+note.id,JSON.stringify(note));
      refreshNotes();finishDraft();notify('批注已保存');
    } catch {notify('批注保存失败，请保留输入内容并检查本机存储空间。');}
  }
  function remove(id) {
    try {localStorage.removeItem(noteNamespace(identity)+id);refreshNotes();}
    catch {notify('删除失败，请重试。');}
  }
  function copyAll() {
    const rows = readNotes(noteNamespace(identity)).filter(n => !n.resolved);
    const alias = localStorage.getItem(pathAlias(identity));
    const file = absolutePath || (alias ? decodeURIComponent(new URL(alias).pathname) : path);
    if (rows.length) void copyText(reviewPrompt(file,rows),notify,'已复制 '+rows.length+' 条待处理批注');
  }

  const cards = [...visible];
  if (draft && !draft.id) cards.push(draft);
  cards.sort((a,b)=>a.start-b.start || (a.created||0)-(b.created||0));
  return <div class="review-controls">
    <button class="toolbar-button" aria-expanded={open} onClick={()=>setExpanded(!open)}>批注 {openNotes.length}</button>
    <button class="review-primary" disabled={!openNotes.length} onClick={copyAll}>复制给 Agent ({openNotes.length})</button>
    {selection && !draft && <button class="review-primary review-add" style={{left:selection.left,top:selection.top}} onPointerDown={e=>e.preventDefault()} onClick={()=>{
      setDraft(selection);setSelection(null);setShowResolved(false);setExpanded(true);setText('');
    }}>写批注</button>}
    {open && margin.current && createPortal(<aside class="review-margin-content" ref={rail} aria-label="文档批注">
      <header>
        <button aria-pressed={!showResolved} onClick={()=>{if(!draft)setShowResolved(false);}}>待处理 {openNotes.length}</button>
        <button aria-pressed={showResolved} disabled={Boolean(draft)} onClick={()=>setShowResolved(true)}>已解决 {notes.length-openNotes.length}</button>
        <button aria-label="收起批注" onClick={()=>setExpanded(false)}>×</button>
      </header>
      {!cards.length && <p>{showResolved?'还没有已解决的批注。':'选中原文，再点「写批注」。'}</p>}
      {cards.map(note => {
        const editing = draft && (note === draft || (draft.id && draft.id === note.id));
        return <section key={note.id || 'draft'} data-review-card={note.id || 'draft'} class="review-card">
          <small>{note.section} · {note.created ? new Date(note.created).toLocaleDateString() : '新批注'}</small>
          <blockquote>{note.quote}</blockquote>
          {editing ? <><textarea ref={input} aria-label="批注意见" value={text} onInput={e=>setText(e.currentTarget.value)}
            onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))save();}}/>
            <button class="review-primary" disabled={!text.trim()} onClick={save}>保存批注</button><button onClick={finishDraft}>取消</button></> :
            <><p>{note.text}</p><div class="review-card-actions">
              <button disabled={Boolean(draft)} onClick={()=>{setDraft(note);setText(note.text);}}>编辑</button>
              <button onClick={()=>remove(note.id)}>删除</button>
              <button onClick={()=>updateNote(note.id,{resolved:!note.resolved})}>{note.resolved?'重新打开':'解决'}</button>
            </div></>}
        </section>;
      })}
    </aside>,margin.current)}
  </div>;
}
