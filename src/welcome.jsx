import { useState } from 'preact/hooks';
import { Icon } from './icons.jsx';

/** First-use guidance uses the browser's actual permission state, not a remembered setup flag. */
export function Welcome({ fileAccess, onOpenSettings, onCheckAccess, onOpenFile, onOpenFolder, pendingFile, onResume }) {
  const [checkMessage, setCheckMessage] = useState('');
  async function checkAccess() {
    setCheckMessage('正在检测…');
    try {
      const allowed = await onCheckAccess();
      setCheckMessage(allowed ? '' : '尚未开启。请确认「Allow access to file URLs」这一行的开关已打开。');
    } catch { setCheckMessage('暂时无法检测，请重新打开阅读器。'); }
  }

  return <section class="welcome" aria-labelledby="welcome-title">
    <header class="welcome-header">
      <span class="welcome-kicker">MD PREVIEW</span>
      <h1 id="welcome-title">开始阅读本地 Markdown</h1>
      <p>清晰排版、大纲与文件树，内容留在你的电脑上。</p>
    </header>

    {fileAccess === null ? <p class="welcome-checking" role="status">正在检测本地文件权限…</p> : fileAccess ?
      <div class="welcome-ready" role="status">
        <span class="welcome-ready-mark" aria-hidden="true">✓</span>
        <div><strong>自动预览已开启</strong><p>用浏览器打开本地 .md 文件即可阅读。已经打开的 Markdown 页面，请刷新一次。</p></div>
      </div> :
      <section class="welcome-setup" aria-labelledby="setup-title">
        <div class="welcome-setup-heading"><span class="welcome-status-dot" aria-hidden="true"/><strong id="setup-title">自动预览尚未开启</strong></div>
        <p class="welcome-reason">Chrome 还没有允许此扩展访问本地文件，因此打开 .md 时仍会显示源码。开启下面的权限即可。</p>
        <div class="welcome-steps-layout">
          <ol class="welcome-steps">
            <li><span class="welcome-step-number">1</span><div><strong>打开此扩展的设置</strong><p>点击下方按钮，直接进入 MD Preview 的详情页。</p></div></li>
            <li><span class="welcome-step-number">2</span><div><strong>开启「允许访问文件网址」</strong><p>英文名称是 <b>Allow access to file URLs</b>，在允许无痕模式下方。</p></div></li>
            <li><span class="welcome-step-number">3</span><div><strong>回来继续阅读</strong><p>返回这里会自动检测；原先打开的 .md 页面需要刷新。</p></div></li>
          </ol>
          <figure class="welcome-setting-example">
            <figcaption>在 Chrome 设置中找到这一行</figcaption>
            <div class="welcome-setting-neighbor">Allow in Incognito</div>
            <div class="welcome-setting-target"><strong>Allow access to file URLs</strong><span>允许访问文件网址 · 请开启这一项</span></div>
            <div class="welcome-setting-neighbor">Collect errors</div>
            <p>不是上方 Site access 区域里的 file:///*。</p>
          </figure>
        </div>
        <div class="welcome-setup-actions">
          <button class="welcome-primary" type="button" onClick={onOpenSettings}><Icon name="settings"/>去开启自动预览</button>
          <button class="welcome-text-button" type="button" onClick={checkAccess}>我已开启，重新检测</button>
        </div>
        <p class="welcome-check-result" role="status">{checkMessage}</p>
      </section>}

    {fileAccess === true && pendingFile && <div class="welcome-pending"><span>已准备打开：{pendingFile}</span><button class="welcome-primary" type="button" onClick={onResume}>继续打开文档</button></div>}
    <section class="welcome-open" aria-labelledby="open-title">
      <h2 id="open-title">{fileAccess === true ? '选择文档，开始阅读' : '也可以直接选择文档'}</h2>
      <p>{fileAccess === true ? '选择文件夹可以一起浏览目录中的其他文档。' : '手动选择文件或文件夹即可阅读，无需开启自动预览。'}</p>
      <div class="welcome-open-actions">
        <button type="button" class={fileAccess === true ? 'welcome-primary' : 'welcome-secondary'} aria-label="选择 Markdown 文件" onClick={onOpenFile}><Icon name="file"/>选择文件</button>
        <button type="button" class="welcome-secondary" aria-label="选择阅读文件夹" onClick={onOpenFolder}><Icon name="folder"/>选择文件夹</button>
        <span>或将文件拖入此窗口</span>
      </div>
    </section>
  </section>;
}
