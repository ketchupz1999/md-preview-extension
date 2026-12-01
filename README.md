<p align="center"><img src="docs/brand/banner.png" alt="Markdown Review All-in-One — a highlighted passage with a review comment in the margin" width="100%"></p>

<p align="center"><a href="README.zh-CN.md">简体中文</a> · <a href="https://github.com/ketchupz1999/markdown-review-allinone/releases/latest">Download</a> · <a href="docs/PRIVACY.md">Privacy</a></p>

# Markdown Review All-in-One

Preview local Markdown in Chrome and Edge, with an outline, a file explorer, syntax highlighting, and Mermaid diagrams. All processing happens on your device.

The interface is in Simplified Chinese. Documents can contain any language.

![Markdown preview](docs/chrome-store/assets/01-reading-1280x800.png)

## Features

- **Automatic preview.** Open local Markdown after enabling file URL access.
- **Document navigation.** An outline, a separate file tree, and filename search.
- **Readable content.** Tables, task lists, code highlighting, and Mermaid sequence diagrams, flowcharts, state diagrams, and ER diagrams.
- **Flexible layout.** Content fills the reading area at any browser zoom. Wide tables scroll within their own region; diagrams open in an enlarged view.
- **Reading tools.** Light and dark themes, source view, adjustable text size, automatic refresh, and reading-position recovery.
- **Related files.** Static HTML previews with supported local styles and images, plus CSS syntax highlighting and color swatches.

<details><summary>File explorer, diagrams, dark theme, and HTML preview</summary>

![File explorer](docs/chrome-store/assets/02-files-1280x800.png)
![Mermaid diagrams](docs/chrome-store/assets/03-mermaid-1280x800.png)
![Dark theme](docs/chrome-store/assets/04-dark-1280x800.png)
![Static HTML preview](docs/chrome-store/assets/05-html-1280x800.png)

</details>

## Review and recent files

Open **最近事项** in the sidebar to see files sorted by modification time. Use **配置最近事项** to set a fixed local directory and a limit of 1–500 files (default 50). Leave the directory blank to use the open folder. Select a passage to add a margin comment. Edit, delete, resolve or reopen a comment in its card. **复制给 Agent** copies an English revision prompt containing the file reference and only open comments, in document order. For standalone images, use the zoom, original-size and fit-to-window controls. These features are available when building this branch.

## Install

Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/md-preview/flkpjbddgjpnmfipmkhpphdkejbcbhjd), or load the ZIP manually:

1. Download the ZIP from [Releases](https://github.com/ketchupz1999/markdown-review-allinone/releases/latest) and extract it to a permanent folder.
2. Open `chrome://extensions` or `edge://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Open the extension's **Details** and enable **Allow access to file URLs**.
5. Open a local `.md` file in your browser, or click the extension icon to choose a file or folder.

To update a manual installation, replace the files in the same folder and click **Reload** on the extensions page. The [`examples/`](examples) folder includes documents to try.

The setup guide explains why automatic preview is inactive and links to this extension's settings. Enable the separate **Allow access to file URLs** switch below **Allow in Incognito**, then refresh any Markdown tabs already open. The grey `file:///*` entry under Site access is not this switch. You can also select or drop files into the reader without enabling automatic preview.

| Shortcut | Action |
| --- | --- |
| `⌘ / Ctrl + K` | Search files |
| `⌘ / Ctrl + B` | Toggle the sidebar |
| `Esc` | Close an enlarged diagram |

## Privacy

Files are read-only. MD Preview has no backend, account system, advertising, analytics, or telemetry. Rendering libraries are bundled; the reader blocks remote connections, scripts, images, and fonts.

The browser stores your most recent local file or folder reference, reading position, and preferences. Review comments and quotations are saved locally. The compatibility file-input mode also keeps a local copy of the selected Markdown so it can reopen after refresh. See the [privacy policy](docs/PRIVACY.md) for data handling and controls.

## Compatibility

Desktop Chrome and Edge 121 or later. Markdown extensions: `.md`, `.markdown`, `.mdown`, `.mkd`, and `.mdx`. MDX components and raw Markdown HTML are not executed. HTML previews are static; remote documents, interactive scripts, standalone SVG files, and math typesetting are not supported.

## Development

Requires Node.js 22.12 or later. Installing dependencies needs internet access; running the extension does not.

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:browser
npm run test:files
npm run test:html
npm run test:onboarding
npm run package
```

Load `dist/` for development. The installable ZIP is written to `release/`. See [Development](docs/DEVELOPMENT.md) and [Chrome Web Store assets](docs/chrome-store/README.md).

Report bugs or suggest improvements through [Issues](https://github.com/ketchupz1999/markdown-review-allinone/issues).

## License

[MIT](LICENSE). Every build includes third-party license notices.
