---
id: mei-4a-en-u1
title: Unit 1 The Best Drink
kid: 妹妹
grade: 四上
subject: 英語
---
英語教材檔（格式見 docs/英語島.md）。英語產生器（engine/generators/english.js）只讀這個檔，
程式裡不寫英文題目；關卡檔的 bank 欄位寫這個檔的 id。題目的句子都是重新造的，不照抄課本故事。

每一行：`- 欄位 | 欄位 | 名稱=值 | 名稱=值`。前面沒有「=」的是固定欄位（各段的說明寫在段名後面），後面是附加資料。
句型裡的 {…} 會換成字：{drink} 飲料、{drink2} 另一種飲料、{who} 一個別人（he／she）、{Who} 開頭大寫、
{pron} he／she、{Pron} He／She、{group} 好幾個人（they）；後面加 Zh 是中文（{drinkZh}、{drink2Zh}、{whoZh}、{groupZh}）。

## drinks 飲料（英文 | 中文 | pic=圖檔名）
- coffee | 咖啡 | pic=coffee
- cola | 可樂 | pic=cola
- lemonade | 檸檬汁 | pic=lemonade
- tea | 茶 | pic=tea
- bubble tea | 珍珠奶茶 | pic=bubble-tea
- hot chocolate | 熱可可 | pic=hot-chocolate
- soy milk | 豆漿 | pic=soy-milk
- water | 水 | pic=water
- juice | 果汁 | pic=juice
- milk | 牛奶 | pic=milk
- milk tea | 奶茶 | pic=milk-tea

## people 人（英文 | 中文 | pron=I／you／we／they／he／she | name=1 表示句中也大寫）
- I | 我 | pron=I
- you | 你 | pron=you
- we | 我們 | pron=we
- they | 他們 | pron=they
- Amy | Amy | pron=she | name=1
- Ben | Ben | pron=he | name=1
- Kate | Kate | pron=she | name=1
- Leo | Leo | pron=he | name=1
- Mom | 媽媽 | pron=she | name=1
- Dad | 爸爸 | pron=he | name=1
- Grandpa | 爺爺 | pron=he | name=1
- Grandma | 奶奶 | pron=she | name=1
- my sister | 我姐姐 | pron=she
- my brother | 我哥哥 | pron=he
- my friends | 我的朋友們 | pron=they
- Grandpa and Grandma | 爺爺和奶奶 | pron=they
- Tom and Amy | Tom 和 Amy | pron=they

## patterns 問答句型（問句 | 正確回答 | ctx=題目前面的情境 | wrong=錯的選項，用 ;; 隔開 | tip=解題技巧）
- Do you like {drink}? | Yes, I do. | ctx=（你喜歡{drinkZh}。） | wrong=Yes, I does. ;; No, I don't. ;; Yes, I am. | tip=Do 問、do 答：問 you，用 I 回答，Yes, I do.
- Do you like {drink}? | No, I don't. I like {drink2}. | ctx=（你不喜歡{drinkZh}，你喜歡{drink2Zh}。） | wrong=No, I doesn't. I like {drink2}. ;; No, I don't. I likes {drink2}. ;; Yes, I do. | tip=Do 問、do 答：No, I don't.（don't ＝ do not）。I 後面的 like 不加 s。
- Does {who} like {drink}? | Yes, {pron} does. | ctx=（{whoZh}喜歡{drinkZh}。） | wrong=Yes, {pron} do. ;; No, {pron} doesn't. ;; Yes, {pron} is. | tip=Does 問、does 答：{who} 是 {pron}，回答 Yes, {pron} does.
- Does {who} like {drink}? | No, {pron} doesn't. {Pron} likes {drink2}. | ctx=（{whoZh}不喜歡{drinkZh}，喜歡{drink2Zh}。） | wrong=No, {pron} don't. {Pron} likes {drink2}. ;; No, {pron} doesn't. {Pron} like {drink2}. ;; Yes, {pron} does. | tip=Does 問、does 答：No, {pron} doesn't.（doesn't ＝ does not）。{pron} 後面的 like 要加 s：{Pron} likes {drink2}.
- Do {group} like {drink}? | Yes, they do. | ctx=（{groupZh}都喜歡{drinkZh}。） | wrong=Yes, they does. ;; No, they don't. ;; Yes, they are. | tip=好幾個人用 they，they 用 do：Yes, they do.
- Do {group} like {drink}? | No, they don't. | ctx=（{groupZh}都不喜歡{drinkZh}。） | wrong=No, they doesn't. ;; Yes, they do. ;; No, they aren't. | tip=好幾個人用 they，they 用 do：No, they don't.（don't ＝ do not）

## make 造句（英文句子 | 中文）：聽寫和點字卡重組句子用
- I like {drink}. | 我喜歡{drinkZh}。
- We don't like {drink}. | 我們不喜歡{drinkZh}。
- {Who} likes {drink}. | {whoZh}喜歡{drinkZh}。
- {Who} doesn't like {drink}. | {whoZh}不喜歡{drinkZh}。
- Do you like {drink}? | 你喜歡{drinkZh}嗎？
- Does {who} like {drink}? | {whoZh}喜歡{drinkZh}嗎？
- Do {group} like {drink}? | {groupZh}喜歡{drinkZh}嗎？

## sentences 句型和文法（英文 | 中文 | 說明）：只放學習卡
- Do you like lemonade? | 你喜歡檸檬汁嗎？ | Yes, I do.／No, I don't. I like milk.（don't ＝ do not）
- Does Ben like milk tea? | Ben 喜歡奶茶嗎？ | Yes, he does.／No, he doesn't. He likes juice.（doesn't ＝ does not）
- Does Kate like coffee? | Kate 喜歡咖啡嗎？ | Yes, she does.／No, she doesn't. She likes tea.
- Do they like cola? | 他們喜歡可樂嗎？ | Yes, they do.／No, they don't.
- Do：I、you、we、they | 用 do 問、用 do 答 | Do you like water? Yes, I do.
- Does：he、she、it、一個人的名字 | 用 does 問、用 does 答 | Does Mom like tea? No, she doesn't.
- I like juice.／Amy likes juice. | 我喜歡果汁。／Amy 喜歡果汁。 | he、she 和一個人的名字後面，like 要加 s。
- Does Amy like juice? | Amy 喜歡果汁嗎？ | do、does 後面的動詞用原形：不能寫 Does Amy likes juice?

## long-e 長母音 e：唸 /i/（英文 | 中文 | spell=e_e／ea／ee 是哪一種寫法 | name=1 人名）
- these | 這些 | spell=e_e
- Eve | 人名 | spell=e_e | name=1
- Pete | 人名 | spell=e_e | name=1
- Steve | 人名 | spell=e_e | name=1
- tea | 茶 | spell=ea
- peach | 桃子 | spell=ea
- seat | 座位 | spell=ea
- beat | 打敗 | spell=ea
- read | 閱讀 | spell=ea
- eat | 吃 | spell=ea
- meat | 肉 | spell=ea
- sea | 海 | spell=ea
- green | 綠色 | spell=ee
- tree | 樹 | spell=ee
- see | 看見 | spell=ee
- bee | 蜜蜂 | spell=ee
- feet | 腳（兩隻） | spell=ee
- sheep | 綿羊 | spell=ee
- weed | 雜草 | spell=ee
- three | 三 | spell=ee

## short 短母音的字：不是長 e（英文 | 中文 | long=聽起來很像的長 e 字）
- pet | 寵物 | long=Pete
- bet | 打賭 | long=beat
- sit | 坐 | long=seat
- wed | 結婚 | long=weed
- red | 紅色
- bed | 床
- ten | 十
- pen | 筆
- egg | 蛋

## extras 補充字（英文 | 中文）：只放學習卡，不出題（含閱讀頁和下午茶那頁）
- thirsty | 口渴的
- need | 需要
- more | 更多的
- best | 最好的
- still | 仍然
- How come? | 為什麼？
- sweet | 甜的
- sugar | 糖
- healthy | 有益健康的
- popular | 受歡迎的
- often | 經常
- sometimes | 有時
- rarely | 很少
- sweets | 甜點
- scones | 司康餅
- sandwiches | 三明治
- spoon | 湯匙
- teacup | 茶杯
