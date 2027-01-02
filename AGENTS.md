# AGENTS.md — 故事島（elementa）AI 開發指南

歡迎接手開發 **故事島（elementa）**！動手改程式前，請先閱讀本檔與 `docs/交接_給接手開發者.md`。

## 1. 專案速覽
- **性質**：純前端靜態 3D 群島學習網站（無 npm / 無建置步驟），原生 ES modules ＋ `three.js 0.182.0`（cdnjs），發佈在 GitHub Pages，後台為 Google 試算表＋Apps Script（`backend/Code.gs`）。
- **內容規模**：數學、國語、英語、自然、社會五座島全員上線（230 關、37 份教材檔）、商店造型室、魔法任意門 3D 空中遊樂園（大老二、撿紅點、德州撲克、抓鬼牌、雲端快跑、守護神彈珠台／摩天輪／旋轉木馬）、故事島 1×3 家庭留言板、隱藏測試模式（`BABA`）。
- **核心設計**：**不存餘額**，所有歐巴幣、五色寶石、熟練度、造型、戰績皆從「作答紀錄」和「建設本」依 `config/*.json` 即時重算。

## 2. 必須遵守的三條紅線
1. **程式與資料徹底分離**：`engine/`、`world/`、`avatar/`、`games/` 中不可寫死小孩名字、年級、題目、數值或畫面文字（數值放 `config/*.json`，文字放 `config/text.json`，內容放 `content/`）。
2. **零成本、100% 原創、零版權問題**：所有題目、短文、對話、3D 模型、SVG 圖示、音效音樂一律原創，不抄課本與考卷原文、不用卡通角色；新增第三方套件或素材前須先徵得家長同意並記進 `LICENSES.md`。
3. **公開 Repo 零個資**：絕不把考卷掃描檔、真名、學校、班級、作答紀錄、密碼或金鑰放進 repo（小孩一律稱「姐姐」「妹妹」）。

## 3. 與家長的協作慣例
- **語言**：全程使用繁體中文（台灣用語），畫面文案與公告寫給國小學生看。
- **先規劃再動工**：新功能或新單元請先提出設計方案（必要時畫文字示意圖），等家長回覆「ok」再開始實作。
- **收尾必附 Commit 文字**：每次修改完成，請提供給 **GitHub Desktop** 用的中文 **Commit Summary** 與 **Description**，並提醒 Push 後檢查 GitHub Actions 綠勾及瀏覽器按 `Ctrl+F5`。
- **每個 commit 都有版號**（規則和全部對照表在 `docs/版號.md`）：`v大.中.小`，新功能／新關卡加「中」、修錯和文件加「小」、換階段加「大」（先問家長）。Commit Summary 開頭寫版號（例 `v5.24.0 潛水衣：…`），對話名稱也改成「`v版號 這次要做的事`」，並在 `docs/版號.md` 最後加一列、改 `engine/version.js` 的 `VERSION`（網站靠它自己更新）。
- **同步更新文件與公告**：對小孩可見的新功能須在 `content/updates.md` 最上方新增公告（隱藏測試模式除外）、更新 `docs/*.md` 與 `docs/交接_給接手開發者.md`。
- **主動控管對話長度**：對話變長快影響效能時，主動提醒家長開新對話並準備好交接 Prompt。

## 4. 關鍵開發規範與測試
- **引擎純計算**：新規則先寫進 `engine/`（不碰 DOM、不碰 three.js），補 Node 單元測試後再接 `world/`；所有動態文字一律 `textContent` 防 XSS。
- **會動的 3D 零件要取名字**（`obj.name`），沒有名字的會被 `world/merge.js` 合併，見 `docs/畫面變順和小公主的眼睛.md`。
- **相對路徑**：網站掛在 `/elementa/` 子路徑下，所有資源路徑必須為相對路徑。
- **免改 Apps Script 原則**：優先借用 `backend/Code.gs` 既有的 10 種建設本 `kind` 與 `key`（`^[a-z0-9-]{1,60}$`），既有前綴表見 `docs/交接_給接手開發者.md` 第 3.1 節。
- **必跑全套測試（目前 83 支，Node 22 免安裝，全部必過）**：
  - PowerShell 5.1（Windows）：
    ```powershell
    Get-ChildItem tests\*.test.mjs | Sort-Object Name | ForEach-Object { $out = node $_.FullName 2>&1; Write-Output "$($_.Name) [exit=$LASTEXITCODE]: $($out | Select-Object -Last 1)" }
    ```
  - Bash / macOS / Linux：
    ```bash
    for f in tests/*.test.mjs; do echo -n "$f: "; node "$f" | tail -1; done
    ```

## 5. 必讀文件入口
1. 全局交接與架構：[docs/交接_給接手開發者.md](docs/交接_給接手開發者.md)
1. 版號規則和歷史：[docs/版號.md](docs/版號.md)
2. 動到特定子系統時，先讀 `docs/` 對應文件（如 `出題模組.md`、`英語島.md`、`國語島.md`、`自然島.md`、`社會島.md`、`造型室.md`、`家庭留言板.md`、`遊戲世界與大老二.md`、`畫面變順和小公主的眼睛.md`、`光影天空草.md`、`天氣和日夜.md`、`鯨魚和海豚.md`、`聖誕老人.md`、`網站自動更新.md`、`網站載入變快.md`、`測試模式.md`、`資源帳本.md`、`雲端進度.md`）。
