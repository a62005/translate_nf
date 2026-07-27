# Netflix 即時雙語字幕 Chrome 擴充套件設計規格書 (Design Spec)

## 1. 專案概述 (Overview)

本專案旨在開發一款 Chrome 擴充套件 (Manifest V3)，在使用者觀看 Netflix 影片時，於原有字幕下方或上方額外同步顯示英文字幕（English Subtitles），實現雙語字幕對照學習效果，同時完全不影響 Netflix 原生字幕與影片播放介面。

本系統具備 **原生英文字幕優先 + 即時機器翻譯退回 (Machine Translation Fallback)** 雙軌機制，確保 100% 所有 Netflix 影片均能顯示英文字幕。

---

## 2. 技術棧與規範 (Tech Stack & Specifications)

- **Extension Specification**: Chrome Extension Manifest V3
- **Language / Framework**: Vanilla JavaScript (ES6+), HTML5, CSS3
- **Translation API**: Google Translate API (`client=gtx`)
- **Build Tools**: 無需編譯工具 (Zero-build / Pure Native)
- **Version Control**: Git / GitHub (`https://github.com/a62005/translate_nf.git`)

---

## 3. 專案目錄結構 (Project Directory Structure)

```text
translate_nf/
├── manifest.json              # Chrome Extension 清單設定檔 (Manifest V3)
├── popup/                     # 控制面板 UI (設定雙字幕顯示樣式與開關)
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── scripts/
│   ├── content.js             # Content Script (DOM Overlay 渲染與與頁面溝通)
│   ├── injected.js            # Main World 腳本 (擷取 Netflix Player API 字幕軌與 Google 翻譯)
│   └── background.js          # Background Service Worker (處理擴充套件狀態與 Storage 同步)
├── styles/
│   └── overlay.css            # 雙字幕 Overlay 樣式檔 (字體大小、背景色、顯示位置)
└── icons/                     # 擴充套件圖示目錄 (16x16, 48x48, 128x128)
```

---

## 4. 系統架構與資料流 (System Architecture & Data Flow)

### 4.1 雙軌字幕模式 (Dual-Mode Subtitle Architecture)

1. **Native Mode (原生英文字幕模式)**
   - 當影片在庫存中包含官方英文字幕軌 (`bcp47: 'en'`) 時觸發。
   - 直接讀取原生 TimedText 字幕軌數據，精準呈現官方譯文。

2. **Translate Fallback Mode (機器翻譯退回模式)**
   - 當影片無官方英文字幕軌時自動觸發。
   - 擷取使用者目前選擇的非英文字幕軌（如中文字幕軌），並即時呼叫 Google 翻譯 API 翻譯為英文。
   - 內建 `Map` 快取與 `pendingTranslations` 集合，避免重複 API 請求。

### 4.2 模組分工

1. **Injected Script (`scripts/injected.js`)**
   - 運作於頁面上下文 (Main World)。
   - 讀取 `window.netflix.appContext` 之 Video Player API。
   - 自動判斷 `NATIVE` 或 `TRANSLATE` 模式並載入對應 TimedText。
   - 監聽 `video.currentTime` 並透過 `window.postMessage` 將對應英文字幕發送至 `content.js`。

2. **Content Script (`scripts/content.js`)**
   - 運作於隔離 Context (Content Script World)。
   - 在 Netflix 播放器容器 (`.watch-video`) 中建立自訂容器 `<div id="nf-dual-subtitle-container">`。
   - 接收來自 `injected.js` 的 `message` 事件並即時渲染英文字幕內容。
   - 監聽 `chrome.storage.sync` 變更以即時更新字幕位置與視覺樣式。

3. **Popup Panel (`popup/`)**
   - 控制雙字幕開啟/關閉、位置、字體大小與背景。

---

## 5. 邊界情況與例外處理 (Edge Cases & Exception Handling)

1. **無原生英文字幕**: 自動啟動 Google 即時翻譯退回機制，無縫翻譯。
2. **網路異常 / 翻譯失敗**: 捕獲 catch 錯誤回傳原始文本，維護系統穩定不崩潰。
3. **切換集數 / 換片**: 監聽 URL 變更與 Session 重置，清空快取並重新載入字幕檔。
4. **全螢幕模式 (Fullscreen)**: Overlay 掛載於播放器根節點，維持正確位置與置中。

---

## 6. Git 版本管理規範 (Git Workflow)

- 主分支: `main`
- 遠端倉庫: `https://github.0com/a62005/translate_nf.git`
- Commit 訊息採用 Conventional Commits 格式 (`feat: ...`, `fix: ...`, `docs: ...`)。
