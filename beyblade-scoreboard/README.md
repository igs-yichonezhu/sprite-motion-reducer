# 陀螺對戰計分表

把手寫的「正」字計分表做成網頁：手機打開就能用，多人可以同時計分、即時同步，並且能撤銷、重做和回溯到任何一步。

不用安裝，也不用另外架伺服器，只要一個靜態網頁（GitHub Pages）加上一個免費的 Firebase Realtime Database。

## 功能

- **點一下 = 一勝**：點玩家下面的紅色區域，那個人就 +1 勝。勝場用「正」字畫出來（一、丅、下、止、正），旁邊也顯示數字，目前領先的人會標 ★。點錯了就按「撤銷」，或按那個人下面的 −1。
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

只需要設定一次：

1. 到 [Firebase Console](https://console.firebase.google.com/) 用 Google 帳號登入，點「新增專案」。名稱隨意，Google Analytics 可以關掉。
2. 在左側選單選「建構 → Realtime Database」，然後按「建立資料庫」。
   - 位置建議選 `asia-southeast1`（新加坡），台灣連線比較快。
   - 安全性規則先選「以鎖定模式啟動」。
3. 切到「規則」分頁，把內容換成下面這段，再按「發布」：

   ```json
   {
     "rules": {
       "boardIndex": { ".read": true, ".write": true },
       "boards": {
         "$board": { ".read": true, ".write": true }
       },
       "photoData": {
         "$board": { ".read": true, ".write": true }
       }
     }
   }
   ```

4. 回到「資料」分頁，複製上方的資料庫網址，例如：
   `https://beyblade-score-default-rtdb.asia-southeast1.firebasedatabase.app`
5. 接下來二選一：
   - **A. 寫進專案（推薦）**：把網址填進 `config.js` 的 `databaseURL`，commit 並推上 GitHub。之後所有人打開 GitHub Pages 的網址，就會連到同一份資料。
   - **B. 不改檔案**：打開網頁，在「⚙︎ 設定」貼上網址並儲存，再按「複製分享連結」傳給朋友。他們點開連結後會自動連到同一個資料庫，裝置也會記住設定。

設定完成後，右上角會顯示綠燈「已同步」。

### GitHub Pages 網址

這個資料夾放在 `sprite-motion-reducer` repo 裡。GitHub Pages 從 `main` 分支發佈時，網址會是：

```
https://igs-yichonezhu.github.io/sprite-motion-reducer/beyblade-scoreboard/
```

在手機瀏覽器打開後選「加入主畫面」，就能像 App 一樣使用。

## 注意事項

- 規則設成任何人都能讀寫，所以**知道網址的人都能編輯**。這適合朋友之間使用，網址不要公開張貼。
- Firebase 免費方案（Spark）可以存 1 GB 資料、每月下載 10 GB、同時 100 個連線。計分用不完；照片一張大約 200–400 KB，放幾千張也還在額度內。
- 本機模式下照片存在這台裝置的瀏覽器裡（IndexedDB），只有這台裝置看得到。
- 刪除對戰表就真的刪掉了，所有人都看不到，建議先到「設定」匯出備份。撤銷和回溯則不會刪資料。

## 資料結構

```
boardIndex/{boardId}           { name, created }                 對戰表清單
boards/{boardId}/meta          { name, created }
boards/{boardId}/players/{id}  { name, order, created, archived? }
boards/{boardId}/events/{id}   { p: 玩家id, d: 分數, t: 時間, by: 記錄者, u?: 撤銷時間 }
boards/{boardId}/photos/{id}   { type: jpg|gif, w, h, size, t, by }  照片資訊（即時同步）
photoData/{boardId}/{id}       "data:image/...;base64,..."        照片本身（要看的時候才下載）
```

每個玩家的總分 = 這位玩家所有沒被撤銷的 events 的 `d` 加總。回溯也是用同一份 events 算出當時的比分，所以不需要另外存快照。
