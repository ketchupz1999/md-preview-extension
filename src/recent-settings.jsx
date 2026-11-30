import { useEffect, useState } from 'preact/hooks';
import { localFileURL } from './file-url-policy.js';

const storageKey = 'md-review.recent-settings';
const defaults = { path: '', limit: 50 };

function validLimit(value) {
  return Number.isInteger(value) && value >= 1 && value <= 500;
}

export function directoryURL(path) {
  let value = path.trim();
  if (/^[a-z]:[\\/]/i.test(value)) value = '/' + value.replaceAll('\\', '/');
  if (!value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return null;
  const encoded = value.split('/').map(encodeURIComponent).join('/').replace(/^\/([a-z])%3A\//i, '/$1:/');
  const url = 'file://' + encoded;
  return localFileURL(url.endsWith('/') ? url : url + '/');
}

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey)) || {};
    return {
      path: typeof saved.path === 'string' && directoryURL(saved.path) ? saved.path : '',
      limit: validLimit(saved.limit) ? saved.limit : defaults.limit
    };
  } catch { return defaults; }
}

export function useRecentSettings() {
  const [settings, setSettings] = useState(readSettings);
  useEffect(() => {
    const sync = event => {
      if (event.key === storageKey || event.key === null) setSettings(readSettings());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function save(next) {
    localStorage.setItem(storageKey, JSON.stringify(next));
    setSettings(next);
  }
  return [settings, save];
}

export function RecentSettings({ settings, onSave }) {
  const [path, setPath] = useState(settings.path);
  const [count, setCount] = useState(String(settings.limit));
  const [error, setError] = useState('');
  function submit(event) {
    event.preventDefault();
    const directory = path.trim();
    if (directory && !directoryURL(directory)) return setError('请输入本机目录的绝对路径，或留空使用当前目录。');
    if (!validLimit(Number(count))) return setError('请输入 1 到 500 之间的整数。');
    try { onSave({ path: directory, limit: Number(count) }); }
    catch { setError('保存失败，请检查浏览器的本地存储权限。'); }
  }
  return <form class="recent-settings" onSubmit={submit}>
    <strong>最近事项</strong>
    <label>固定目录<input value={path} placeholder="留空使用当前目录" onInput={e => setPath(e.currentTarget.value)} /></label>
    <label>最多显示的文件数<input type="number" min="1" max="500" required value={count} onInput={e => setCount(e.currentTarget.value)} /></label>
    {error && <small role="alert">{error}</small>}
    <button type="submit">保存最近事项设置</button>
  </form>;
}
