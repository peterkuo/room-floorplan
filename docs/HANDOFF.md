# room-floorplan 專案交接

- **狀態**：**本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**
- **版本**：`v001 · Beta`（`version.js` 為 `const RELEASE = 'v001';`，介面頁首顯示 `v001 · Beta`）
- **專案路徑**：`C:\projects\webApp\room-floorplan`（獨立 Git 儲存庫，分支 `main`）
- **預計公開儲存庫與網址**：`https://github.com/peterkuo/room-floorplan` / `https://peterkuo.github.io/room-floorplan/`（尚未建倉、尚未推送）
- **跨專案規範基準**：依 `webapp-kit`（`AGENTS.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`、`docs/TASTE.md`）建置；快照位於 `docs/WEBAPP-RULES.md`。

## 目標與使用情境

Top 100 榜 #090「2D 室內平面圖與家具擺放」（對標 RoomSketcher / Planner 5D）。聚焦 80/20 純淨核心：免付費、免登入、零浮水印 PNG 匯出、自由自訂家具尺寸，並提供動線淨寬標註（小於 60 cm 溫和提示）。

## 已完成範圍

- 純 Canvas 2D 格線繪圖引擎（`furniture.js` + `app.js`）：預設開箱即有「一房一廳示範」（7.2m × 5.4m，含隔間、門扇、窗戶、16 件比例家具與 3 條動線尺寸線），另附「臥室配置」與「空白房間」範本。
- 工具列：`選取` / `畫牆` / `門`（4 向開門方向翻轉）/ `窗` / `測距` + 50 步復原重做 + 縮放／適應全圖 + 一鍵匯出無浮水印高解析 PNG。
- 27 款俯視建築繪製家具（客廳、臥室、餐廚、衛浴／自訂），支援拖曳、四角自由調尺寸、上方旋轉把手、智慧對齊參考線、屬性欄精確輸入寬／深／旋轉／名稱／配色／鎖定／複製／刪除。
- 單位切換（`cm / m²`；繁中同步顯示 `坪`；美制 `in / ft²`）、格線吸附（10 / 5 / 1 cm）、尺寸線與標籤顯示開關。
- 紀錄型工具安全防護：本機自動保存 + 一鍵 JSON 匯出／匯入備份 + 兩段式清空（可復原）+ 「？」內含離線單檔 HTML、PWA 加入主畫面教學與意見許願箱入口。
- 雙語（繁中＋英文完整，並補齊全 18 語系 `locales.js` 鍵值以通過 `verify.mjs`；`tools/directory-names.json` 18 語系名稱全數填妥）。
- 專屬程式化 PNG 圖示（`tools/icons.mjs` 產生 `180/192/512` 建築平面圖風格圖示）。
- `site.js` 已配置 GoatCounter 統計（`https://taione.goatcounter.com/count`，固定路徑 `/room-floorplan/`，僅於正式站線上頂層開啟時計數）。

## 檔案分工與快取

- `index.html`、`style.css`、`furniture.js`、`app.js`、`locales.js`、`version.js`、`site.js`、`download.js`、`versions.js`、`sw.js`、`manifest.webmanifest`
- `offline.html`（由 `node tools/prepare-preview.mjs` 產生，固定版號離線單檔）
- `icons/app-{180,192,512}.png`
- `tools/directory-names.json`（18 語系公開目錄名稱）

## 共用測試清單與 GH 發布員待辦

- Local 測試清單：已登記至 `webapp-kit` `catalog.local`（收尾時執行 `node tools/catalog.mjs --add room-floorplan "平面圖擺設"` 與 `--refresh`）。
- GH 發布員單線待辦：
  1. 依 75 秒節流建立公開儲存庫 `peterkuo/room-floorplan`（branch `main`）。
  2. 推送本機 `main` 並啟用 GitHub Pages（`main` 根目錄）。
  3. 設定英文 About 與 Website 網址 `https://peterkuo.github.io/room-floorplan/`。
  4. 驗證線上 `v001`、`/room-floorplan/` GoatCounter 請求與離線單檔，並投遞 `directory-queue` 同步 `webApps`（標記 `Beta` 標籤）。

## 測試結果與未驗證項目

- 自動化測試：`node --test tools/verify.mjs`（19/19 PASS）、`stability-lint.mjs room-floorplan`（0 error / 0 warn）、`stability-smoke.mjs room-floorplan`（5/5 gates PASS）。
- 無頭 Edge E2E 與視覺檢查：桌面 `1280×800`、手機直式 `390×844`、橫式 `844×390`、`de` 最長字、`ar` RTL、`file:// offline.html` 均無水平溢位、無遮擋控件、無 `console.error`/`pageerror`。
- 實機待測項目（待 GH 上線後補測）：iPhone/iPad Safari 加入主畫面、雙指縮放、PNG/JSON 實體下載流程、Android Chrome 安裝與斷網重開。

## 已知限制與下一步

- 面積讀數目前採外牆包圍盒估算（適合標準矩形空間），L 型或複雜多邊形房間尚未實作多邊形閉合面積偵測。
- Beta 轉正前可依 `PERSONA-QA.md` 執行 5 角色黑盒假人驗貨並補齊非中英 15 語系的全量家具細項翻譯。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T18:13:08.537Z
- **GitHub 儲存庫**：https://github.com/peterkuo/room-floorplan（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/room-floorplan/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs room-floorplan --sync --queue` 投遞至 `webApps` 待合批收錄。
