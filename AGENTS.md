# room-floorplan 專案規則

此為獨立的 GitHub Pages Web App（Top 100 #090｜美食居家寵物與美妝，對標 RoomSketcher / Planner 5D）。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。用繁體中文（台灣）溝通。

- 每次施工先依共用開工流程檢查規範更新，再按固定順序查本專案 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。
- **首發狀態**：`v001 · Beta`（依 `webapp-kit/publishing.md` 採用三位數版號，僅於介面顯示 `v001 · Beta`，`version.js` 維持 `'v001'`）。首發採 GH 單線解耦流程，由常駐窗口「GH 發布員」單線建倉、推送與啟用 Pages。

## 本專案特有需求與紅線

- **80/20 純淨核心**：純 Canvas 2D 格線畫牆、拖放比例家具並免費自訂長寬尺寸、門窗自動吸附牆面、拉動線／淨寬尺寸線（< 60 cm 溫和提醒），一鍵匯出無浮水印高解析 PNG。
- **零上傳與相容性**：100% 純前端靜態網頁（零外部 CDN、零後端、免登入、無 40MB+ AI 模型、免 COOP/COEP）；畫布 DPR 夾在 `≤ 2`、PNG 匯出最大邊長夾在 `2800 px` 以保護 iOS Safari 記憶體。
- **紀錄型備份**：設計狀態自動儲存於瀏覽器本機儲存，附一鍵 JSON 匯出／匯入備份與 PWA 加入主畫面引導（收於「？」）。
- **離線與歷史相容規則**：`index.html` 與 JS 檔禁止額外 `href=` / `src=`（Blob 下載一律用 `setAttribute('href', url)`）、禁止 `fetch(` 或額外儲存 API，且 `style.css` 禁止 `@import` / `url(`，確保 `offline.html` 與 `history.mjs` 靜態安全掃描通過。
- **常用指令**（於本專案根目錄執行）：
  - `node tools/prepare-preview.mjs`
  - `node --test tools/verify.mjs`
  - `node tools/preview.mjs`
