---
id: mei-4a-en-u3
title: Unit 3 A Fun Day
kid: 妹妹
grade: 四上
subject: 英語
---
英語教材檔（格式見 docs/英語島.md）。英語產生器（engine/generators/english.js）只讀這個檔，
程式裡不寫英文題目；所有問答情境、例句與閱讀短文皆原創重寫，不照抄課本故事。

句型裡的 {…} 會換成字：{day} 今天星期幾、{dayZh} 中文、{dayAbbr} 英文縮寫、
{day2} 另一個星期、{day2Zh} 中文、{day2Abbr} 縮寫、
{prevDay} 昨天、{prevDayZh} 昨天中文、{prevAbbr} 昨天縮寫、
{nextDay} 明天、{nextDayZh} 明天中文、{nextAbbr} 明天縮寫。

## days 星期一到星期日（英文 | 中文 | abbr=縮寫 | tip=記憶口訣）
- Sunday | 星期日 | abbr=SUN | tip=Sun（太陽）＋ day ＝ Sunday，星期字首一定要大寫！
- Monday | 星期一 | abbr=MON | tip=Mon ＋ day ＝ Monday，字首 M 要大寫。
- Tuesday | 星期二 | abbr=TUE | tip=Tues ＋ day ＝ Tuesday（注意和星期四 Thursday 區分！）。
- Wednesday | 星期三 | abbr=WED | tip=分三段記：Wed-nes-day，中間的 d 不發音但一定要寫喔！
- Thursday | 星期四 | abbr=THUR | tip=Thurs ＋ day ＝ Thursday，開頭是 Th（注意和星期二 Tuesday 區分！）。
- Friday | 星期五 | abbr=FRI | tip=Fri ＋ day ＝ Friday，字首 F 要大寫。
- Saturday | 星期六 | abbr=SAT | tip=Sat-ur-day，字首 S 要大寫。

## proper 專有名詞：字首一定要大寫（英文 | 中文 | cat=類別 | sent=例句，空格不在句首）
- Taipei | 台北 | cat=城市地名 | sent=I live in ___.（台北）
- Taichung | 台中 | cat=城市地名 | sent=My grandpa lives in ___.（台中）
- Kaohsiung | 高雄 | cat=城市地名 | sent=We go to ___ on Sunday.（高雄）
- Taiwan | 台灣 | cat=國家地名 | sent=I love ___.（台灣）
- Amy | Amy（人名） | cat=人名 | sent=My sister is ___.（Amy）
- Kevin | Kevin（人名） | cat=人名 | sent=This gift is for ___.（Kevin）
- Santa | 聖誕老人 | cat=人物稱呼 | sent=Dear ___, I want a bike.（聖誕老人）
- English | 英語 | cat=語言科目 | sent=I like ___ class.（英語）
- Christmas | 聖誕節 | cat=節日 | sent=I want a toy for ___.（聖誕節）
- November | 十一月 | cat=月份 | sent=My birthday is in ___.（十一月）
- Sunday | 星期日 | cat=星期 | sent=We take a rest on ___.（星期日）
- Saturday | 星期六 | cat=星期 | sent=I have a party on ___.（星期六）

## common 一般名詞：在句中用小寫（英文 | 中文 | sent=例句，空格不在句首）
- teacher | 老師 | sent=She is a nice ___.（老師）
- mother | 媽媽 | sent=I love my ___.（媽媽）
- ball | 球 | sent=Look at the red ___.（球）
- bird | 小鳥 | sent=I see a little ___.（小鳥）
- pencil | 鉛筆 | sent=This is my ___.（鉛筆）
- water | 水 | sent=I need some ___.（水）
- boy | 男孩 | sent=He is a good ___.（男孩）
- bike | 腳踏車 | sent=I want a blue ___.（腳踏車）
- park | 公園 | sent=Let's go to the ___.（公園）
- zoo | 動物園 | sent=We like the ___.（動物園）

## patterns 問答句型（問句 | 正確回答 | ctx=情境 | wrong=錯選項用 ;; 隔開 | tip=解題技巧）
- What day is today? | It's {day}. | ctx=（今天是{dayZh}，縮寫 {dayAbbr}。） | wrong=Yes, it is. ;; It's {day2}. ;; No, it isn't. | tip=What day is today? 問「今天是星期幾？」，不能用 Yes／No，要回答 It's {day}. 或 Today is {day}.
- What day is today? | Today is {day}. | ctx=（日曆順序：{prevAbbr} →［今天］→ {nextAbbr}） | wrong=Yes, it is. ;; Today is {day2}. ;; It's sunny. | tip={prevDayZh}（{prevAbbr}）的隔天、{nextDayZh}（{nextAbbr}）的前一天是{dayZh}：Today is {day}.
- Is it {day} today? | Yes, it is. | ctx=（今天是{dayZh}，縮寫 {dayAbbr}。） | wrong=No, it isn't. ;; Yes, I do. ;; It's {day2}. | tip=Is it ... today? 用 is 問、is 答：今天真的是{dayZh}，回答 Yes, it is.
- Is it {day} today? | Yes, it is. | ctx=（昨天是{prevDayZh}，明天是{nextDayZh}。） | wrong=No, it isn't. ;; Yes, it does. ;; No, it is. | tip=昨天是{prevDayZh}、明天是{nextDayZh}，所以今天就是{dayZh}，回答 Yes, it is.
- Is it {day2} today? | No, it isn't. It's {day}. | ctx=（今天是{dayZh}，不是{day2Zh}。） | wrong=Yes, it is. ;; No, it don't. It's {day}. ;; No, it isn't. It's {day2}. | tip=今天是{dayZh}不是{day2Zh}，否定回答 No, it isn't. It's {day}.（isn't ＝ is not）。
- Is it {day2} today? | No, it isn't. It's {day}. | ctx=（日曆上昨天是 {prevAbbr}（{prevDayZh}）。） | wrong=Yes, it is. ;; No, I don't. It's {day}. ;; Yes, it isn't. | tip=昨天是{prevDayZh}，今天是{dayZh}不是{day2Zh}，回答 No, it isn't. It's {day}.

## make 造句（英文句子 | 中文）：聽寫和點字卡重組句子用
- What day is today? | 今天是星期幾？
- It's {day}. | 今天是{dayZh}。
- Today is {day}. | 今天是{dayZh}。
- Is it {day} today? | 今天是{dayZh}嗎？
- Yes, it is. | 是的，今天是。
- No, it isn't. | 不是。

## fill 單字填空（句子，___ 是空格 | 單字從哪一段抽）：看中文填單字、聽單字拼字用
- Today is ___. | days
- It's ___ today. | days
- I have a party on ___. | days
- We play ball on ___. | days
- Let's go to the zoo on ___. | days

## sentences 句型和文法（英文 | 中文 | 說明）：只放學習卡
- What day is today? | 今天是星期幾？ | 回答：It's Sunday. 或 Today is Sunday.（不能用 Yes/No）
- Is it Monday today? | 今天是星期一嗎？ | 肯定：Yes, it is.／否定：No, it isn't. It's Tuesday.（isn't ＝ is not）
- Sunday ～ Saturday 字首大寫 | 星期是專有名詞 | 不管放在句首或句尾，星期第一個字母都要大寫！
- 專有名詞要大寫 | 地名、人名、星期、月份、節日、語言 | 例如 Taipei、Amy、Sunday、November、Christmas、English。
- 一般名詞在句中小寫 | 常見物品、動物、稱呼 | 例如 teacher、mother、ball、bird、pencil、water、boy、bike。
- on + 星期幾 | 表示「在星期幾」 | 例：We clean the bedroom on Monday.（在星期一）
- We can have a good time, rain or shine. | 無論晴雨，我們都能玩得開心。 | rain or shine ＝ 無論晴雨。
- We can take a rest on Sunday. | 我們星期日可以休息。 | take a rest ＝ 休息。

## long-o 長母音 o：唸 /oʊ/（英文 | 中文 | spell=o_e／oa／ow）
- hole | 洞 | spell=o_e
- mole | 鼴鼠 | spell=o_e
- hope | 希望 | spell=o_e
- code | 密碼 | spell=o_e
- note | 筆記；音符 | spell=o_e
- rose | 玫瑰 | spell=o_e
- home | 家 | spell=o_e
- nose | 鼻子 | spell=o_e
- bone | 骨頭 | spell=o_e
- rope | 繩子 | spell=o_e
- boat | 船 | spell=oa
- goat | 山羊 | spell=oa
- coat | 外套 | spell=oa
- loaf | 一條麵包 | spell=oa
- road | 馬路 | spell=oa
- soap | 肥皂 | spell=oa
- toast | 吐司 | spell=oa
- snow | 雪 | spell=ow
- yellow | 黃色 | spell=ow
- row | 划船 | spell=ow
- low | 低的 | spell=ow
- mow | 割草 | spell=ow
- bow | 蝴蝶結；弓 | spell=ow
- show | 展示；表演 | spell=ow
- slow | 慢的 | spell=ow
- window | 窗戶 | spell=ow

## short-o 非長母音 o 的對照字（英文 | 中文 | long=聽起來容易混淆的長 o 字）
- got | 得到（過去式） | long=goat
- hop | 單腳跳 | long=hope
- cod | 鱈魚 | long=code
- not | 不是 | long=note
- rod | 桿子 | long=road
- lay | 放置 | long=low
- night | 夜晚 | long=note
- leaf | 樹葉 | long=loaf
- may | 五月／可以 | long=mow
- gate | 大門 | long=goat
- bee | 蜜蜂 | long=bow
- rise | 上升 | long=rose
- hot | 熱的
- box | 盒子
- dog | 狗

## extras 補充字（英文 | 中文）：只放學習卡，不出題（故事、家事計畫與節日）
- fun | 有趣的
- day | 一天；一日
- holiday | 假日
- closed | 關門的；休息的
- opening hours | 開放時間
- rain or shine | 無論晴雨
- weekly | 每週一次的
- housework | 家事
- plan | 計畫
- sweep the floor | 掃地
- wipe the table | 擦桌子
- make the bed | 整理床鋪
- clean | 打掃；乾淨的
- bedroom | 臥室
- bathroom | 浴室
- living room | 客廳
- clothes | 衣服
- sofa | 沙發
- take a rest | 休息
- May | 五月
- June | 六月
- November | 十一月
- second | 第二
- third | 第三
- fourth | 第四
- Mother's Day | 母親節
- Father's Day | 父親節
- Thanksgiving | 感恩節

## passages 原創一週計畫閱讀短文（編號 | 標題 | 內文，用 \n 換行）
- 1 | 🧹 小美家的每週家事表 | Hi! I'm Mia. My family has a weekly housework plan.\nOn Monday and Thursday, I sweep the floor.\nOn Tuesday and Friday, my brother wipes the table.\nOn Wednesday, we clean the living room together.\nOn Saturday, Mom and Dad clean the kitchen. On Sunday, we take a rest and go to the park!
- 2 | 🎂 生日派對邀請函 | Dear Leo,\nI have a birthday party on Saturday! The party is at my house. It's at three o'clock in the afternoon. We can play board games and eat a big mango cake. My dog Coco will be there, too! Please come and have fun!\nBest,\nGrace
- 3 | 🦁 快樂動物園開放時間 | Welcome to Star Zoo!\nOpening Hours: Wednesday – Sunday, 9:00 a.m. – 5:00 p.m.\nThe zoo is closed on Monday and Tuesday.\nToday is Tuesday, and it's sunny. Ben wants to see the giraffes, so he will go to Star Zoo tomorrow!
- 4 | 🌦️ 本週旅遊天氣預報 | Look at the weather for Taipei this week:\nMonday is sunny. Tuesday and Wednesday are rainy. Thursday is windy. Friday is cloudy. Saturday and Sunday are sunny and warm!\nKate wants to ride her bike in the park on a sunny weekend, so she plans to go on Saturday.
- 5 | 📚 彩虹圖書館說故事時間 | Rainbow Library\nStory Time: every Wednesday and Saturday, 10:00 a.m.\nThe library is closed on Monday.\nToday is Friday. Amy loves stories, so she will go to the library tomorrow.
- 6 | 🐶 Coco 的散步表 | Tom and his sister Lily walk their dog Coco every day.\nTom walks Coco on Monday, Wednesday, and Friday.\nLily walks Coco on Tuesday and Thursday.\nOn Saturday and Sunday, Dad walks Coco in the park.
- 7 | 🎹 Ken 忙碌的一週 | Hi, I'm Ken. I'm busy this week.\nI have piano class on Tuesday.\nI have swimming class on Thursday.\nOn Saturday morning, I play soccer with my friends.\nOn Sunday, I visit my grandma.\nI don't have any classes on Monday and Wednesday.

## reading 閱讀理解題（短文編號 | 題目 | 正確答案 | wrong=錯選項用 ;; 隔開 | tip=解題說明）
- 1 | When does Mia sweep the floor? | On Monday and Thursday. | wrong=On Tuesday and Friday. ;; On Wednesday. ;; On Sunday. | tip=第二句寫 On Monday and Thursday, I sweep the floor.（星期一和星期四掃地）。
- 1 | Who cleans the living room on Wednesday? | Mia and her brother. | wrong=Mom and Dad. ;; Only Mia. ;; Nobody. | tip=第四句寫 On Wednesday, we clean the living room together.（Mia 和哥哥一起打掃客廳）。
- 1 | True or False: Mia's family cleans the kitchen on Sunday. | False（錯） | wrong=True（對） | tip=最後兩句寫星期六才打掃廚房，星期日是休息和去公園，所以是 False（錯）。
- 2 | What day is Grace's birthday party? | On Saturday. | wrong=On Sunday. ;; On Friday. ;; On Monday. | tip=第一句寫 I have a birthday party on Saturday!（在星期六）。
- 2 | What time is the party? | It's at three o'clock. | wrong=It's at two o'clock. ;; It's at five o'clock. ;; It's at nine o'clock. | tip=邀請函寫 It's at three o'clock in the afternoon.（下午三點）。
- 2 | True or False: Grace has a mango cake for the party. | True（對） | wrong=False（錯） | tip=邀請函寫 We can play board games and eat a big mango cake.，所以是 True（對）。
- 3 | What days is Star Zoo closed? | On Monday and Tuesday. | wrong=On Saturday and Sunday. ;; On Wednesday and Thursday. ;; On Friday. | tip=公告寫 The zoo is closed on Monday and Tuesday.（星期一和星期二休園）。
- 3 | What day is today in the story? | It's Tuesday. | wrong=It's Monday. ;; It's Wednesday. ;; It's Sunday. | tip=短文寫 Today is Tuesday, and it's sunny.（今天是星期二）。
- 3 | What day will Ben go to Star Zoo? | On Wednesday. | wrong=On Monday. ;; On Tuesday. ;; On Friday. | tip=今天是星期二，Ben 決定明天去（tomorrow），星期二的明天是 Wednesday（星期三）。
- 4 | How's the weather on Tuesday and Wednesday? | It's rainy. | wrong=It's sunny. ;; It's windy. ;; It's cloudy. | tip=預報寫 Tuesday and Wednesday are rainy.（星期二和星期三是雨天）。
- 4 | Which day is windy in Taipei? | Thursday. | wrong=Monday. ;; Friday. ;; Saturday. | tip=預報寫 Thursday is windy.（星期四有風）。
- 4 | True or False: Kate plans to ride her bike on Friday. | False（錯） | wrong=True（對） | tip=最後一句寫 Kate 想在晴朗的週末騎車，計畫在 Saturday（星期六）去，不是星期五，所以是 False（錯）。
- 5 | What days is Story Time? | On Wednesday and Saturday. | wrong=On Monday and Friday. ;; On Tuesday. ;; On Sunday. | tip=海報寫 Story Time: every Wednesday and Saturday（每個星期三和星期六）。
- 5 | What day is the library closed? | On Monday. | wrong=On Wednesday. ;; On Saturday. ;; On Friday. | tip=海報寫 The library is closed on Monday.（星期一休館）。
- 5 | What day will Amy go to the library? | On Saturday. | wrong=On Friday. ;; On Sunday. ;; On Monday. | tip=今天是星期五（Friday），Amy 明天（tomorrow）去，星期五的明天是 Saturday（星期六）。
- 6 | Who walks Coco on Thursday? | Lily. | wrong=Tom. ;; Dad. ;; Mom. | tip=短文寫 Lily walks Coco on Tuesday and Thursday.（Lily 星期二和星期四遛狗）。
- 6 | How many days a week does Tom walk Coco? | Three days. | wrong=Two days. ;; Four days. ;; Seven days. | tip=Tom 在 Monday、Wednesday、Friday 遛狗，一共 3 天。
- 6 | True or False: Dad walks Coco on Sunday. | True（對） | wrong=False（錯） | tip=最後一句寫 On Saturday and Sunday, Dad walks Coco（星期六、日爸爸遛狗），所以是 True（對）。
- 7 | When does Ken have swimming class? | On Thursday. | wrong=On Tuesday. ;; On Saturday. ;; On Monday. | tip=Ken 說 I have swimming class on Thursday.（星期四游泳課）。星期二是鋼琴課。
- 7 | What does Ken do on Sunday? | He visits his grandma. | wrong=He plays soccer. ;; He has piano class. ;; He goes swimming. | tip=Ken 說 On Sunday, I visit my grandma.（星期日去看奶奶）。踢足球是星期六早上。
- 7 | True or False: Ken has piano class on Monday. | False（錯） | wrong=True（對） | tip=鋼琴課在 Tuesday（星期二），而且 Ken 說星期一和星期三沒有課，所以是 False（錯）。
