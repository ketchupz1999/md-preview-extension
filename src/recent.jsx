import { useEffect, useMemo, useState } from 'preact/hooks';
import { LocalURLDirectory } from './file-url.js';
import { isMarkdown } from './files.js';
import { IconButton } from './icons.jsx';

import { directoryURL } from './recent-settings.jsx';
const excluded = new Set(['node_modules','__pycache__','venv','tmp','_scratch','private','Library']);
const documentType = /\.(md|markdown|mdown|mkd|mdx|txt|html?|csv|png|jpe?g|json|ya?ml|py|js|ts|go|sql|sh)$/i;

function age(time) {
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (!minutes) return '刚刚';
  if (minutes < 60) return minutes + ' 分钟前';
  if (minutes < 1440) return Math.floor(minutes / 60) + ' 小时前';
  return Math.floor(minutes / 1440) + ' 天前';
}

async function recentFiles(root, limit, signal) {
  const queue = [{dir:root, path:'', depth:0}];
  const files = [];
  let skipped = 0, capped = false;
  for (let i = 0; i < queue.length; i++) {
    const parent = queue[i];
    try {
      for await (const [name, handle] of parent.dir.entries()) {
        if (signal.aborted) return;
        if (name.startsWith('.') || excluded.has(name) || /credential|secret|\.local\.|\.log$|\.bak$|\.key$|\.pem$/i.test(name)) continue;
        const path = parent.path ? parent.path + '/' + name : name;
        if (handle.kind === 'directory') {
          // A file URL listing has no inode. Bound traversal even when directory links form a cycle.
          if (parent.depth < 16 && queue.length < 2000) queue.push({dir:handle,path,depth:parent.depth+1});
          else capped = true;
        } else if (documentType.test(name)) {
          try {
            const time = handle.url ? handle.modified : (await handle.getFile()).lastModified;
            if (!Number.isFinite(time)) { skipped++; continue; }
            files.push({name,path,handle,time});
          } catch { skipped++; }
        }
      }
    } catch (error) {
      if (i === 0) throw error;
      skipped++;
    }
    if (signal.aborted) return;
  }
  files.sort((a,b) => b.time - a.time || a.path.localeCompare(b.path,'zh-CN'));
  return {rows:files.slice(0,limit), skipped, capped};
}

export function Recent({ directory, settings, onConfigure, fileAccess, onOpen, onOpenLocal, onChoose, onSettings, selectedPath }) {
  const projects = useMemo(() => settings.path ? new LocalURLDirectory(directoryURL(settings.path)) : null, [settings.path]);
  const [preferredScope, setScope] = useState(() => localStorage.getItem('recent.scope') || (fileAccess === false ? 'directory' : 'projects'));
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState(null);
  const scope = projects ? preferredScope : 'directory';
  const root = scope === 'projects' ? projects : directory;
  const permitted = root && (!root.url || fileAccess === true);
  useEffect(() => {
    if (!permitted) return;
    const controller = new AbortController();
    setResult(null);
    recentFiles(root, settings.limit, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({...data,root});
    }).catch(() => { if (!controller.signal.aborted) setResult({root,error:true}); });
    return () => controller.abort();
  }, [root, permitted, revision, settings.limit]);
  useEffect(() => {
    const onFocus = () => { if (!document.hidden) refresh(n=>n+1); };
    window.addEventListener('focus',onFocus);
    document.addEventListener('visibilitychange',onFocus);
    return () => {window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);};
  }, []);
  return <section role="tabpanel" id="recent-panel" aria-labelledby="recent-tab" class="sidebar-section recent-panel">
    <div class="recent-tools"><select aria-label="最近事项范围" value={scope} onChange={e=>{
      const value=e.currentTarget.value;setScope(value);localStorage.setItem('recent.scope',value);
    }}>{projects && <option value="projects">固定目录 · {projects.name}</option>}<option value="directory">当前目录{directory ? ' · ' + directory.name : ''}</option></select>
    <IconButton icon="settings" label="配置最近事项" onClick={onConfigure}/>
    <IconButton icon="refresh" label="刷新最近事项" disabled={!permitted} onClick={()=>refresh(n=>n+1)}/></div>
    {!root ? <p class="tree-message">选择所在文件夹即可查看最近修改。 <button onClick={onChoose}>选择文件夹</button></p> :
      !permitted ? <p class="tree-message">读取工作目录需要本地文件访问权限。 <button onClick={onSettings}>打开扩展设置</button></p> :
      !result || result.root !== root ? <p class="tree-message" role="status">正在读取修改时间…</p> :
      result.error ? <p class="tree-message" role="status">目录暂时不可读，请检查目录或切换范围。</p> :
      <><small class="recent-caption">{result.rows.length ? '最近 ' + result.rows.length + ' 个文件 · 按修改时间排序' : '这个目录还没有可预览的文档。'}</small>
      {(result.skipped>0 || result.capped) && <small class="recent-caption">部分内容未读到，以下为已读取的结果。</small>}
      <div class="section-scroll">{result.rows.map(entry=>{
        const group = entry.path.includes('/') ? entry.path.split('/')[0] : root.name;
        const current = entry.handle.url ? entry.handle.url === selectedPath.url : scope === 'directory' && entry.path === selectedPath.path;
        return <button key={entry.path} class={'recent-row'+(current?' selected':'')} title={entry.path+'\n'+new Date(entry.time).toLocaleString()}
          onClick={()=>scope==='projects' ? onOpenLocal(entry.handle.url) : onOpen(entry)}>
          <span class="recent-kind" aria-hidden="true">{isMarkdown(entry.name)?'M↓':/\.html?$/i.test(entry.name)?'<>':'·'}</span>
          <span class="recent-details"><strong>{entry.name}</strong><small>{group} · {age(entry.time)}</small></span></button>;
      })}</div></>}
  </section>;
}
