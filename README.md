# 故事島（elementa）

給國小孩子用的 3D 群島學習網站：涵蓋數學、國語、英語、自然、社會五座學習島（限時測驗塔、學習屋重點卡、60 秒搶答賽）、商店「✨ 造型室」、故事島家庭留言板，以及魔法任意門 3D 空中遊樂園（大老二、摩天輪、巴洛克旋轉木馬）。

純前端靜態網站（無建置步驟，瀏覽器原生 ES modules ＋ `three.js`），託管於 GitHub Pages，進度與帳號存於家庭自管的 Google 試算表＋Apps Script。

## 資料夾結構

| 資料夾 | 放什麼 |
|---|---|
| `engine/` | 純計算規則與 6 科出題模組（不含 DOM、不含題目與個資） |
| `world/` | `three.js` 3D 場景、HUD、測驗／學習屋／造型室／留言板介面 |
| `avatar/` | 平滑立體小公主、臉部與服裝（12 類×20 款）、寵物、海邊女神、OBB 走路碰撞 |
| `games/` | `quiz-race`（60 秒搶答賽）、`big-two`（台灣四人標準大老二）、`poker`（Poker Room 選單、撲克牌共用外框、撿紅點） |
| `content/` | `levels/`（98 關 `.md`）、`words/`（15 份教材檔）、`calendar/`、`updates.md` |
| `assets/` | 原創自繪 SVG 圖卡與模擬地圖（皆附 `LICENSE.md`） |
| `config/` | 所有數值、文案、主題、科目、造型與後台設定 JSON |
| `backend/` | Google Apps Script 雲端進度與留言板後台（`Code.gs`） |
| `docs/` | 29 份中文設計說明與交接文件（AI／工程師接手請先讀 `AGENTS.md` 與 `docs/交接_給接手開發者.md`） |
| `tests/` | 34 支 Node 單元測試（Node 22 免安裝任何套件即可直接執行） |

## 資安與授權

- **本 repo 為公開專案**：嚴禁放入考卷掃描檔、真實姓名、學校、作答紀錄或密碼。
- 第三方元件與原創素材授權清單見 [LICENSES.md](LICENSES.md)。

## 執行全套測試（34 支）

Bash / macOS / Linux：
```bash
for f in tests/*.test.mjs; do echo -n "$f: "; node "$f" | tail -1; done
```

Windows PowerShell 5.1：
```powershell
Get-ChildItem tests\*.test.mjs | Sort-Object Name | ForEach-Object { $out = node $_.FullName 2>&1; Write-Output "$($_.Name) [exit=$LASTEXITCODE]: $($out | Select-Object -Last 1)" }
```
