# 陀螺對戰計分表

把手寫的「正」字計分表做成網頁：手機打開就能用，多人可以同時計分、即時同步，並且能撤銷、重做和回溯到任何一步。

不用安裝 App。網頁放在 GitHub Pages，共用資料放在你自己 Cloudflare 帳號裡的 Worker + D1 資料庫（免費方案）。

## 功能

- **點一下 = 一勝**：點玩家下面的紅色區域，那個人就 +1 勝。勝場用手畫的「正」字表示（一、丅、下、止、正）：每一筆都像紅色麥克筆寫的，新加的那一筆會照筆順「畫上去」，別人加的分也會在你的畫面上畫出來。旁邊也顯示數字，目前領先的人會標 ★。名字和數字使用手寫字體（Caveat、霞鶩文楷）。點錯了就按「撤銷」，或按那個人下面的 −1。
- **＋今天**：右上角的綠色按鈕會用今天的日期（例如 `2026/12/11（五）`）開一張新賽表，自動沿用目前的玩家名單，勝場從 0 開始。如果今天的表已經存在，就直接打開它。
- **照片 / GIF**：賽表最下面有照片區，按「＋ 上傳」可以一次放好幾張當天比賽的照片或 GIF，每張賽表各自保存，大家都看得到。點照片可以放大、下載或刪除。一般照片會自動縮小到最長邊 1600px 再上傳；GIF 保留動畫，大小上限 7MB。
- **玩家管理**：按「＋」新增玩家；點名字可以改名、左右移動或隱藏。隱藏的玩家紀錄會保留，可以在「設定」裡恢復。
- **撤銷 / 重做**：每次計分後畫面下方會出現「撤銷」，底部也有撤銷和重做按鈕。電腦上可以用 Ctrl+Z 和 Ctrl+Shift+Z。
- **歷史紀錄 / 回溯**：
  - 每一筆計分都會記下時間、記錄者和分數，任何一筆都能單獨撤銷或恢復。
  - 拖曳滑桿（或直接點某一筆紀錄）可以看到「當時」的比分。
  - 按「還原到這一步」會把之後的紀錄全部標成已撤銷。資料不會真的被刪掉，按「復原」或在歷史紀錄裡點「恢復」都能救回來。
- **多張賽表**：點左上角的標題可以切換、新增、改名或刪除賽表，以前的賽表都會保留。
- **多人同時編輯**：每次計分都是一筆獨立的紀錄，兩個人同時按也不會互相覆蓋。
- **斷線也能用**：沒網路時照常計分，右上角會顯示「離線・待送 N」，連線恢復後自動補送。
- **匯出**：在「設定」可以匯出 CSV（Excel 能開）或 JSON 備份。

## 使用方式

### 1. 只有自己用（本機模式）

直接打開 `index.html` 就能用。資料存在這台裝置的瀏覽器裡，右上角會顯示「本機模式」。

### 2. 大家一起編輯（共用模式）

資料存在你自己的 Cloudflare 帳號裡：一個 Worker 加上一個 D1 資料庫，做法跟 delivery-tally 一樣，免費方案就夠用。只需要部署一次。

#### 方法一：在 Cloudflare 網頁後台操作（不用裝任何東西）

1. **建資料庫**：到 [Cloudflare Dashboard](https://dash.cloudflare.com/)，左側選「儲存體和資料庫 / Storage & Databases → D1 SQL Database」，按「建立 / Create」，名稱填 `beyblade-scoreboard`。資料表不用自己建，Worker 第一次執行時會自動建立。
2. **建 Worker**：左側選「Workers 和 Pages / Workers & Pages」→「建立 / Create」→「建立 Worker / Create Worker」，名稱填 `beyblade-scoreboard-api`，先按「部署 / Deploy」。
3. **貼程式**：在 Worker 頁面按「編輯程式碼 / Edit code」，把 [`worker/worker.js`](worker/worker.js) 的內容**整個**貼上，蓋掉原本的範例，再按「部署 / Deploy」。
4. **綁定資料庫**：到 Worker 的「設定 / Settings → 繫結 / Bindings」，按「新增 / Add」並選「D1 資料庫 / D1 database」。
   - 變數名稱填 **`DB`**（一定要是這兩個大寫字母）。
   - 資料庫選剛剛建的 `beyblade-scoreboard`，儲存後重新部署。
5. **（建議）加安全設定**：在「設定 / Settings → 變數和祕密 / Variables and Secrets」新增：
   - `PASSCODE`，類型選「祕密 / Secret」：通關密碼，朋友第一次打開網頁時要輸入一次。不設的話，知道網址的人都能改。
   - `ALLOWED_ORIGINS`，類型選「文字 / Text」，值填 `https://igs-yichonezhu.github.io`：只讓你的 GitHub Pages 呼叫這個 API。
6. **確認**：打開 Worker 網址（例如 `https://beyblade-scoreboard-api.yichonezhu.workers.dev`），看到 `{"ok":true,"name":"beyblade-scoreboard-api",...}` 就成功了。有設 `PASSCODE` 的話會看到「需要通關密碼」，這也代表部署成功。

#### 方法二：用 wrangler 指令（會用終端機的話比較快）

```bash
cd beyblade-scoreboard/worker
npx wrangler login
npx wrangler d1 create beyblade-scoreboard      # 把印出來的 database_id 貼進 wrangler.toml
npx wrangler deploy
npx wrangler secret put PASSCODE                # 可選：設定通關密碼
```

#### 把網頁接上 Worker

二選一：

- **A. 寫進專案（推薦）**：把 Worker 網址填進 `config.js` 的 `apiURL`，commit 並推上 GitHub。之後所有人打開 GitHub Pages 的網址，就會連到同一份資料。
- **B. 不改檔案**：打開網頁，在「⚙︎ 設定」貼上 Worker 網址並儲存，再按「複製分享連結」傳給朋友。

接好之後，右上角會顯示綠燈「已同步」。別人的修改大約 2–3 秒後會出現在你的畫面上。

### GitHub Pages 網址

這個資料夾放在 `sprite-motion-reducer` repo 裡。GitHub Pages 從 `main` 分支發佈時，網址會是：

```
https://igs-yichonezhu.github.io/sprite-motion-reducer/beyblade-scoreboard/
```

在手機瀏覽器打開後選「加入主畫面」，就能像 App 一樣使用。

## 注意事項

- **安全性**：資料只存在你自己的 Cloudflare 帳號。設了 `PASSCODE` 之後，沒有密碼的人讀不到也改不了；再加上 `ALLOWED_ORIGINS`，其他網站也不能呼叫你的 API。
- **免費額度**：Workers 每天 10 萬次請求；D1 有 5 GB 空間，每天可讀 500 萬列、寫 10 萬列。網頁開著時每 2.5 秒檢查一次更新（切到背景就暫停），6 個人玩一整晚大約用掉 2–3 萬次請求，綽綽有餘。照片一張大約 200–400 KB，放上萬張也還在額度內。
- 本機模式下照片存在這台裝置的瀏覽器裡（IndexedDB），只有這台裝置看得到。
- 刪除對戰表就真的刪掉了，所有人都看不到，建議先到「設定」匯出備份。撤銷和回溯則不會刪資料。

## 資料結構

```
boardIndex/{boardId}           { name, created }                 對戰表清單
boards/{boardId}/meta          { name, created }
boards/{boardId}/players/{id}  { name, order, created, archived? }
boards/{boardId}/events/{id}   { p: 玩家id, d: 分數, t: 時間, by: 記錄者, u?: 撤銷時間 }
boards/{boardId}/photos/{id}   { type: jpg|gif, w, h, size, t, by }  照片資訊（即時同步）
photoData/{boardId}/{id}       圖片原始檔（存在 D1 的 blobs 資料表）  照片本身（要看的時候才下載）
```

Worker（`worker/worker.js`）把每次寫入存成 `nodes` 資料表的一列（路徑 + JSON + 版本號），讀取時依版本號合併回一棵樹。每次寫入都會讓全域版本號 +1，網頁輪詢時版本號沒變就只回一個很小的回應。

每個玩家的總分 = 這位玩家所有沒被撤銷的 events 的 `d` 加總。回溯也是用同一份 events 算出當時的比分，所以不需要另外存快照。
