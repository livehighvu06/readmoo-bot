# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案概況

**readmoo-telegram-bot** 是一個運行在 Cloudflare Workers 上的 Telegram 機器人，用於推送 Readmoo（台灣線上書店）的四種排行榜資訊（綜合榜、暢銷榜、閱讀榜、新書榜）。

## 開發命令

```bash
npm run dev          # 啟動開發伺服器（本地 Cloudflare Workers 環境）
npm test             # 執行測試套件
npm run test:watch   # 監視模式執行測試
npm run deploy       # 部署至 Cloudflare Workers
```

## 架構概覽

### 入點層
- **[src/index.ts](src/index.ts)** - Cloudflare Workers 主程式
  - 處理 POST `/webhook` (Telegram 訊息更新)
  - 處理 GET `/` (健檢端點)
  - 定時任務 (`scheduled`) 於每日 01:00 UTC 推送閱讀榜

### API 整合層
- **[src/telegram.ts](src/telegram.ts)** - Telegram Bot API 封裝
  - `callApi()` - 通用 API 呼叫器，含驗證與錯誤處理
  - `sendMessage()` / `sendPhoto()` - 訊息發送函數（支援 HTML 格式）
  - `pushLeaderboard()` - 推送榜單到指定 chat ID（含 300ms 延遲以避免速率限制）

### 資料爬蟲層
- **[src/readmoo.ts](src/readmoo.ts)** - Readmoo 網站爬蟲
  - `fetchLeaderboard(key, limit)` - 抓取並解析指定榜單
  - `extractArray<T>()` - 核心解析邏輯：從 HTML 中 Readmoo 嵌入的 JS object literal 中抽出 JSON 陣列
  - `findMatchingBracket()` - 括號計數演算法，正確處理字串內的轉義與括號
  - `normalizeBooks()` - 將原始資料轉換為內部 `Book` 型別

### 格式化層
- **[src/format.ts](src/format.ts)** - 訊息內容格式化
  - `escapeHtml()` / `escapeAttr()` - HTML 跳脫（Telegram HTML mode 要求）
  - `buildCaption()` - 構建 book card caption，遵守 1024 字元上限，自動截斷簡介並加省略號

### 型別定義
- **[src/types.ts](src/types.ts)**
  - `LeaderboardKey` - 四種榜單類型 (instant/sale/reading/new)
  - `Book` - 書籍資訊結構（rank, title, author, description, bookUrl, coverUrl）
  - `Env` - Cloudflare Workers 環境變數型別 (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, WEBHOOK_SECRET)

## 重要技術細節

### HTML 解析策略
Readmoo 頁面內嵌 `window.READMOO_LEADERBOARD` JS object literal，非標準 JSON（key 無引號）。解析流程：
1. 用 regex 定位 `top_books: [` 和 `cover_data: [`
2. 用括號計數演算法找出陣列邊界，同時跳過字串內的括號與轉義
3. 對確定的字串範圍呼叫 `JSON.parse()`

### Telegram 訊息限制
- Caption 上限 1024 字元（photo message）
- `buildCaption()` 使用二分搜尋找最長能放進預算的描述前綴
- 推送多則訊息時於每則間隔 300ms（避免 Telegram API 速率限制）

### 错误處理
- 訊息推送失敗時，錯誤沿著呼叫鏈拋出，由 webhook/scheduled handler 捕捉
- Handler 嘗試寄送錯誤通知至 chat ID；如果通知本身也失敗則 log 記錄

## 開發建議

- 新增榜單類型時，同步更新 `types.ts` 的 `COMMAND_TO_KEY` 和 `LEADERBOARD_LABEL`，以及 `readmoo.ts` 的 `LEADERBOARD_URLS`
- HTML 解析邏輯變更時務必執行 `npm test` 以驗證 fixture 相容性（test/fixtures/instant.html）
- 部署前確保環境變數已設置於 Cloudflare Workers 後台 (Dashboard > Settings)
