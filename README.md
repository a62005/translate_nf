# Netflix 雙語字幕 Chrome 擴充套件 (Netflix Dual Subtitles)

專為 Netflix 影片打造的 Google Chrome 雙語字幕擴充套件（採用 Manifest V3 規範）。在不影響與遮蔽 Netflix 原生字幕的前提下，自動優先讀取官方原生英文字幕，並具備 **Google 即時機器翻譯退回機制**，確保 100% 所有影片都能顯示英文字幕對照。

---

## ✨ 核心特色與功能

- 🎬 **雙字幕對照**：保留 Netflix 影片預設字幕，並額外同步顯示英文字幕。
- ⚡ **原生 API 介接與高精準對齊**：直接讀取 Netflix TimedText 原生字幕軌，字幕時間軸與影片時間（`currentTime`）毫秒級完美對齊。
- 🤖 **自動機器翻譯退回機制 (Translation Fallback)**：
  - 若影片 **有** 官方英文字幕 ➔ **優先採用官方原生英文字幕**（語意最道地）。
  - 若影片 **無** 官方英文字幕 ➔ **自動擷取當前字幕並透過 Google Translate 即時翻譯成英文**，確保所有影片皆能雙語學習。
  - 具備快取 (Cache) 機制，極速回應不卡頓。
- 🎨 **彈性控制面板 (Popup UI)**：
  - **總開關**：隨時開啟或關閉雙字幕顯示。
  - **顯示位置**：自由設定英文字幕顯示於原字幕的「下方」或「上方」。
  - **字體大小**：支援 16px ~ 40px 滑動調整。
  - **背景視覺**：可選擇半透明黑底、純黑底或完全透明背景。
- 🛡️ **輕量且安全**：使用原生 JavaScript (Vanilla JS) 開發，無需第三方模組打包，零額外效能負擔。

---

## 🚀 安裝與使用方法 (Installation & Usage)

### 1. 取得專案程式碼

使用 Git 將專案 Clone 至本地電腦：
```bash
git clone https://github.com/a62005/translate_nf.git
```

### 2. 載入至 Google Chrome 瀏覽器

1. 開啟 **Google Chrome** 瀏覽器。
2. 在網址列輸入 `chrome://extensions/` 並按下 Enter。
3. 開啟頁面右上角的 **「開發者模式 (Developer mode)」** 開關。
4. 點擊頁面左上角的 **「載入解壓縮擴充功能 (Load unpacked)」** 按鈕。
5. 選擇本專案 `translate_nf` 資料夾。
6. 成功載入後，列表中即會出現 **「Netflix 雙語字幕」** 擴充套件！

---

### 3. 開始使用與自訂設定

1. 在 Chrome 中開啟 [Netflix 網站](https://www.netflix.com) 並播放任何影片。
2. 播放時系統會自動載入英文字幕（或自動翻譯）並呈現在影片畫面上。
3. 點擊 Chrome 網址列右側的拼圖圖示（擴充套件選單），點選 **「Netflix 雙語字幕」** 即可呼出控制選單進行個人化設定。

---

## 📁 專案目錄結構 (Project Structure)

```text
translate_nf/
├── manifest.json              # Chrome Extension 清單設定檔 (Manifest V3)
├── popup/                     # 控制面板 UI
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── scripts/
│   ├── background.js          # Background Service Worker (預設設定初始化)
│   ├── content.js             # Content Script (DOM 雙字幕容器渲染與樣式監聽)
│   └── injected.js            # Main World 腳本 (介接 Netflix Player API、字幕解析與 Google 翻譯)
├── styles/
│   └── overlay.css            # 雙字幕 Overlay 視覺樣式檔
└── icons/                     # 擴充套件圖示目錄 (16x16, 48x48, 128x128)
```

---

## 🛠️ 技術棧 (Tech Stack)

- **Specification**: Chrome Extension Manifest V3
- **Language**: Vanilla JavaScript (ES6+), HTML5, CSS3
- **Translation API**: Google Translate API (Fallback)
- **Version Control**: Git / GitHub

---

## 📜 授權條款 (License)

MIT License
