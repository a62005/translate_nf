# Netflix 即時雙語字幕 Chrome 擴充套件設計規格書 (Design Spec)

## 1. 專案概述 (Overview)

本專案旨在開發一款 Chrome 擴充套件 (Manifest V3)，在使用者觀看 Netflix 影片時，於原有字幕下方或上方額外同步顯示原生英文字幕軌（English Subtitles），實現雙語字幕對照學習效果，同時完全不影響 Netflix 原生字幕與影片播放介面。

---

## 2. 技術棧與規範 (Tech Stack & Specifications)

- **Extension Specification**: Chrome Extension Manifest V3
- **Language / Framework**: Vanilla JavaScript (ES6+), HTML5, CSS3
- **Build Tools**: 無需編譯工具 (Zero-build / Pure Native)
- **Version Control**: Git

---

## 3. 專案目錄結構 (Project Directory Structure)

```text
translate_nf/
├── .git/                      # Git 版本控制目錄
├── .gitignore                 # Git 忽略檔案設定
├── manifest.json              # Chrome Extension 清單設定檔 (Manifest V3)
├── popup/                     # 控制面板 UI (設定雙字幕顯示樣式與開關)
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── scripts/
│   ├── content.js             # Content Script (DOM Overlay 渲染與與頁面溝通)
│   ├── injected.js            # Main World 注入腳本 (擷取 Netflix Player API 字幕軌)
│   └── background.js          # Background Service Worker (處理擴充套件狀態與 Storage 同步)
├── styles/
│   └── overlay.css            # 雙字幕 Overlay 樣式檔 (字體大小、背景色、顯示位置)
└── icons/                     # 擴充套件圖示目錄 (16x16, 48x48, 128x128)
```

---

## 4. 系統架構與資料流 (System Architecture & Data Flow)

### 4.1 模組分工

1. **Injected Script (`scripts/injected.js`)**
   - 運作於頁面上下文 (Main World)。
   - 讀取 `window.netflix.appContext` 之 Video Player API。
   - 取得當前影片 active session 與可用字幕軌 (Track List)。
   - 解析語言為 `en` 的 TimedText URL 並下載 Cue 時間區間資料 (`[{ start, end, text }]`)。
   - 監聽影片播放 `timeupdate` 事件，透過 `window.postMessage` 傳送當前對應英文字幕至 `content.js`。

2. **Content Script (`scripts/content.js`)**
   - 運作於隔離 Context (Content Script World)。
   - 動態注入 `injected.js` 到 DOM `document.head` 或 `document.body` 中。
   - 在 Netflix 播放器容器 (`.watch-video` 或影片全螢幕容器) 中建立自訂容器 `<div id="nf-dual-subtitle-container">`。
   - 接收來自 `injected.js` 的 `message` 事件並即時渲染英文字幕內容。
   - 監聽 `chrome.storage.sync` 變更以即時更新字幕位置與視覺樣式。

3. **Popup Panel (`popup/`)**
   - 控制雙字幕開啟/關閉。
   - 設定英文字幕顯示位置 (原字幕下方 / 原字幕上方)。
   - 設定字體大小 (例如 18px ~ 36px)。
   - 設定字體背景半透明度與顏色。

4. **Background Service Worker (`scripts/background.js`)**
   - 管理擴充套件安裝與預設設定值初始化。

---

## 5. 邊界情況與例外處理 (Edge Cases & Exception Handling)

1. **影片無英文字幕軌**: `injected.js` 找不到 `en` 字幕時傳回提示訊號，`content.js` 靜默隱藏或提示 "No English Subtitles available"。
2. **切換集數 / 換片**: 監聽 URL `/watch/*` 變更與 Player Session 重新初始化事件，自動清空並重新下載新字幕檔案。
3. **全螢幕模式 (Fullscreen)**: Overlay 容器掛載於播放器根節點，確保全螢幕下樣式與置中維持正常。

---

## 6. Git 版本管理規範 (Git Workflow)

- 主分支: `main`
- Commit 訊息採用 Conventional Commits 格式 (`feat: ...`, `fix: ...`, `docs: ...`)。
