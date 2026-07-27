# Netflix 雙語字幕 Chrome 擴充套件 (Netflix Dual Subtitles)

專為 Netflix 影片打造的 Google Chrome 雙語字幕擴充套件（採用 Manifest V3 規範）。在不影響與遮蔽 Netflix 原生字幕的前提下，自動即時擷取字幕並透過 **Background Service Worker + Google Translate API** 提供多語言即時翻譯對照。

---

## ✨ 核心特色與功能

- 🎬 **雙字幕對照**：保留 Netflix 影片預設字幕，並額外同步顯示翻譯後的第二語言字幕。
- 🌐 **多國語言支援**：支援翻譯為 **繁體中文**、簡體中文、英文、日文、韓文、西班牙文、法文、德文等多國語言。
- ⚡ **雙軌擷取與毫秒級對齊**：
  - **網路與播放器 API 攔截**：Main World 腳本 (`injected.js`) 自動攔截 Netflix Subtitle (TimedText) 請求並進行 Cues 解析。
  - **DOM 即時備援擷取**：Content Script 自動偵測 Netflix 播放器 DOM 字幕變更（支援多種播放器 Selector 規範），雙重保障 100% 成功擷取。
- 🛡️ **繞過 Netflix CSP 限制**：翻譯請求交由擴充套件背景 Service Worker (`background.js`) 發送，完全擺脫網頁前端 CSP (Content Security Policy) 阻擋問題，確保安定翻譯。
- 🚀 **高效快取機制**：系統層快取 (Memory Cache)，重複字幕瞬間回應零延遲。
- 🎨 **彈性控制面板 (Popup UI)**：
  - **總開關**：隨時開啟或關閉雙字幕顯示。
  - **目標語言**：隨時切換想要對照翻譯的語言種類。
  - **顯示位置**：自由設定雙字幕顯示於原字幕的「下方」或「上方」。
  - **字體大小**：支援 16px ~ 40px 滑動調整。
  - **背景視覺**：可選擇半透明黑底、純黑底或完全透明背景。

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
2. 播放時系統會自動翻譯並在原字幕旁同步顯示雙語字幕。
3. 點擊 Chrome 網址列右側的拼圖圖示（擴充套件選單），點選 **「Netflix 雙語字幕」** 即可呼出控制選單進行目標語言與樣式設定。
4. **注意**：若剛更新擴充套件，請重新整理 (`F5`) 正在播放 Netflix 的頁面以套用最新腳本。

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
│   ├── background.js          # Background Service Worker (Google 翻譯發送與快取管理)
│   ├── content.js             # Content Script (DOM 雙字幕容器渲染與翻譯協調)
│   └── injected.js            # Main World 腳本 (攔截 Fetch/XHR 字幕軌與播放器 API)
├── styles/
│   └── overlay.css            # 雙字幕 Overlay 視覺樣式檔
└── icons/                     # 擴充套件圖示目錄 (16x16, 48x48, 128x128)
```

---

## 🛠️ 技術棧 (Tech Stack)

- **Specification**: Chrome Extension Manifest V3
- **Language**: Vanilla JavaScript (ES6+), HTML5, CSS3
- **Translation API**: Google Translate API (Background Service Worker)
- **Version Control**: Git / GitHub

---

## 📜 授權條款 (License)

MIT License
