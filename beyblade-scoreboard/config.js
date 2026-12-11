// 陀螺對戰計分表：共用伺服器設定
//
// 把你部署好的 Cloudflare Worker 網址填進 apiURL（部署方法見 README.md），
// 推上 GitHub 之後，所有人打開同一個網頁就會連到同一份資料、可以同時編輯。
// 例如：https://beyblade-scoreboard-api.yichonezhu.workers.dev
//
// 留空 = 本機模式（資料只存在這台裝置的瀏覽器裡）。
// 也可以不改這個檔案，直接在網頁的「設定」裡貼上網址，再用「複製分享連結」傳給朋友。
window.SCOREBOARD_CONFIG = {
  apiURL: "",
};
