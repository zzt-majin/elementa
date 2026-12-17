---
id: jie-6a-en-u4
title: Unit 4 When Is Your Birthday?
kid: 姐姐
grade: 六上
subject: 英語
---
英語教材檔（格式見 docs/英語島.md）。英語產生器（engine/generators/english.js）只讀這個檔，
程式裡不寫英文題目；所有問答情境、例句與閱讀短文都是自己重寫的，不照抄課本故事和人物。

句型裡的 {…} 會換成字：
{month} 月份（April）、{monthZh} 中文（四月）、{nth} 序數（10th）、{date} 日期（April 10th）、{dateZh}（4 月 10 日）；
{month2}、{nth2}、{date2}、{month2Zh}、{date2Zh} 是另一個月的日期；
{who} 一個別人、{whoS} 他的（Amy's、your mom's）、{whoSZh}（Amy 的）、{Pron} He／She；{group} 一群人（they）。
序數的字尾（st、nd、rd、th）是程式照規則算的：1、21、31 加 st，2、22 加 nd，3、23 加 rd，其他加 th，11、12、13 也是 th。

## months 月份（英文 | 中文 | abbr=縮寫 | n=第幾個月 | days=這個月有幾天 | tip=小提醒）
- January | 一月 | abbr=Jan. | n=1 | days=31 | tip=一年的第一個月，元旦是 January 1st。
- February | 二月 | abbr=Feb. | n=2 | days=28 | tip=最短的月份，通常只有 28 天；農曆新年常常在一月或二月。
- March | 三月 | abbr=Mar. | n=3 | days=31 | tip=March 是三月，不要和 May（五月）搞混。
- April | 四月 | abbr=Apr. | n=4 | days=30 | tip=四月有兒童節（April 4th），復活節找彩蛋也常在三、四月。
- May | 五月 | abbr=May | n=5 | days=31 | tip=May 只有三個字母，所以縮寫還是 May；母親節在五月。
- June | 六月 | abbr=Jun. | n=6 | days=30 | tip=June 是六月，e 結尾；端午節划龍舟常在五、六月。
- July | 七月 | abbr=Jul. | n=7 | days=31 | tip=July 是七月，y 結尾，不要和 June 搞混。
- August | 八月 | abbr=Aug. | n=8 | days=31 | tip=August 是八月，暑假的月份。
- September | 九月 | abbr=Sep. | n=9 | days=30 | tip=September 是九月，開學的月份。
- October | 十月 | abbr=Oct. | n=10 | days=31 | tip=萬聖節在 October 31st，有南瓜燈。
- November | 十一月 | abbr=Nov. | n=11 | days=30 | tip=November 是十一月，美國人在這個月過感恩節、吃火雞。
- December | 十二月 | abbr=Dec. | n=12 | days=31 | tip=耶誕節在 December 25th，有雪人和耶誕樹。

## ordinals 序數（寫法 | 唸法和中文 | 規則）：只放學習卡，題目由程式照規則出
- 1st | first（1 日） | 1 結尾加 st
- 2nd | second（2 日） | 2 結尾加 nd
- 3rd | third（3 日） | 3 結尾加 rd
- 4th | fourth（4 日） | 4～20 大多加 th
- 5th | fifth（5 日） | ve 變成 f 再加 th
- 9th | ninth（9 日） | nine 去掉 e 再加 th
- 11th | eleventh（11 日） | 11、12、13 是例外，加 th
- 12th | twelfth（12 日） | 11、12、13 是例外，加 th
- 13th | thirteenth（13 日） | 11、12、13 是例外，加 th
- 20th | twentieth（20 日） | y 變成 ie 再加 th
- 21st | twenty-first（21 日） | 21、31 又照規則加 st
- 22nd | twenty-second（22 日） | 22 加 nd
- 23rd | twenty-third（23 日） | 23 加 rd
- 30th | thirtieth（30 日） | y 變成 ie 再加 th
- 31st | thirty-first（31 日） | 31 加 st

## people 人（英文 | 中文 | pron=I／you／we／they／he／she | name=1 表示句中也大寫 | s=他的）
- I | 我 | pron=I
- you | 你 | pron=you
- we | 我們 | pron=we
- they | 他們 | pron=they
- Amy | Amy | pron=she | name=1
- Leo | Leo | pron=he | name=1
- Nina | Nina | pron=she | name=1
- Ben | Ben | pron=he | name=1
- your mom | 你媽媽 | pron=she | s=your mom's
- your dad | 你爸爸 | pron=he | s=your dad's
- your sister | 你妹妹 | pron=she | s=your sister's
- my friends | 我的朋友們 | pron=they
- the twins | 那對雙胞胎 | pron=they

## patterns 問答句型（問句 | 正確回答 | ctx=情境 | wrong=錯選項用 ;; 隔開 | tip=解題技巧）
- What's the date today? | It's {date}. | ctx=（今天是 {dateZh}。） | wrong=It's on {date}. ;; It's in {month}. ;; Yes, it is. | tip=問「今天幾月幾日」，回答 It's + 日期，前面不加 on：It's {date}.
- When is your birthday? | It's on {date}. | ctx=（你的生日是 {dateZh}。） | wrong=It's in {date}. ;; It's on {month}. ;; Yes, it is. | tip=有幾月幾日，前面用 on：It's on {date}.
- When is your birthday? | It's in {month}. | ctx=（你的生日在{monthZh}，你只說月份。） | wrong=It's on {month}. ;; It's in {date}. ;; No, it isn't. | tip=只有月份，前面用 in：It's in {month}.
- When is your birthday? | My birthday is in {month}. | ctx=（你的生日在{monthZh}。） | wrong=My birthday is on {month}. ;; My birthday in {month}. ;; I'm in {month}. | tip=只有月份用 in；句子裡要有 is：My birthday is in {month}.
- Is your birthday in {month}? | Yes, it is. It's on {date}. | ctx=（你的生日是 {dateZh}。） | wrong=No, it isn't. It's on {date}. ;; Yes, it is. It's in {date}. ;; Yes, I am. | tip=生日真的在{monthZh}，回答 Yes, it is.；說出幾月幾日要用 on。
- Is your birthday in {month2}? | No, it isn't. It's in {month}. | ctx=（你的生日在{monthZh}。） | wrong=Yes, it is. It's in {month}. ;; No, it isn't. It's on {month}. ;; No, I'm not. | tip=生日不在{month2Zh}，回答 No, it isn't.；只有月份用 in：It's in {month}.
- When is {whoS} birthday? | It's on {date}. | ctx=（{whoSZh}生日是 {dateZh}。） | wrong=It's in {date}. ;; It's on {month}. ;; Yes, it is. | tip=問 When（什麼時候），要回答日期；有幾月幾日用 on：It's on {date}.
- Is {whoS} birthday in {month}? | Yes, it is. It's on {date}. | ctx=（{whoSZh}生日是 {dateZh}。） | wrong=No, it isn't. It's in {month2}. ;; Yes, it is. It's in {date}. ;; Yes, {pron} is. | tip=Is … birthday …? 用 Yes, it is. 或 No, it isn't. 回答（it 是生日）。
- Is today {date2}? | No, it isn't. It's {date}. | ctx=（今天其實是 {dateZh}。） | wrong=Yes, it is. It's {date}. ;; No, it isn't. It's on {date}. ;; No, it isn't. It's in {date}. | tip=說今天的日期，日期前面不加 on、也不加 in：It's {date}.
- Happy birthday! | Thank you! | ctx=（今天是你的生日，朋友對你說：） | wrong=You're welcome. ;; Happy birthday! ;; Take a guess. | tip=別人祝你生日快樂，要說 Thank you!
- Can we have dinner here? | No, we can't. Grandpa is waiting. | ctx=（爺爺在家等你們吃晚餐。） | wrong=Yes, we can. Grandpa is waiting. ;; No, I'm not. ;; It's on {date}. | tip=Can we…? 用 Yes, we can. 或 No, we can't. 回答；爺爺在等，所以不能在這裡吃。

## make 造句（英文句子 | 中文）：聽寫和點字卡重組句子用
- What's the date today? | 今天是幾月幾日？
- It's {month} {nth}. | 今天是 {dateZh}。
- When is your birthday? | 你的生日是什麼時候？
- My birthday is on {month} {nth}. | 我的生日是 {dateZh}。
- My birthday is in {month}. | 我的生日在{monthZh}。
- Is your birthday in {month}? | 你的生日在{monthZh}嗎？
- When is {whoS} birthday? | {whoSZh}生日是什麼時候？
- It's on {month2} {nth2}. | 是在{date2Zh}。

## sentences 句型和文法（英文 | 中文 | 說明）：只放學習卡
- What's the date today? | 今天是幾月幾日？ | 回答 It's December 1st.，日期前面不加 on
- When is your birthday? | 你的生日是什麼時候？ | 有幾月幾日用 on：It's on April 10th.
- My birthday is in December. | 我的生日在十二月。 | 只有月份用 in
- Is your birthday in July? Yes, it is. It's on July 3rd. | 你的生日在七月嗎？是的，在 7 月 3 日。 | Is … ? 用 Yes, it is.／No, it isn't. 回答
- When is your mom's birthday? | 你媽媽的生日是什麼時候？ | 別人的生日：名字或稱呼後面加 's
- 1st, 2nd, 3rd, 4th, 21st, 22nd, 23rd | 日期的寫法 | 11th、12th、13th 是例外，都加 th
- I could eat a horse! | 我餓扁了！ | 課本的 Words of Wisdom：餓到可以吃下一匹馬

## silent 不發音的字母（英文 | 中文 | spell=字母組合 | sil=不發音的字母）
- knight | 騎士 | spell=kn,gh | sil=k,gh
- light | 燈；光 | spell=gh | sil=gh
- right | 右邊；對的 | spell=gh | sil=gh
- night | 晚上 | spell=gh | sil=gh
- might | 可能 | spell=gh | sil=gh
- sigh | 嘆氣 | spell=gh | sil=gh
- thigh | 大腿 | spell=gh | sil=gh
- tight | 緊的 | spell=gh | sil=gh
- bright | 明亮的 | spell=gh | sil=gh
- high | 高的 | spell=gh | sil=gh
- wrap | 包起來 | spell=wr | sil=w
- write | 寫 | spell=wr | sil=w
- wrong | 錯的 | spell=wr | sil=w
- wring | 擰乾 | spell=wr | sil=w

## silent-rules 不發音的規則（字母組合 | 說明 | alt=填空題的錯選項）
- gh | igh 裡的 gh 不發音，igh 唸 /aɪ/（light 唸起來像 lite）。 | alt=g,h
- wr | wr 在字的開頭時，w 不發音，只唸 /r/（write 唸起來像 rite）。 | alt=r,w
- kn | Unit 3 學過：kn 在字的開頭時，k 不發音（knight 的 k 和 gh 都不發音）。 | alt=n,k

## silent-pairs 聽音分辨（沒有不發音字母的字 | 有不發音字母的字 | 中文）
- sing | sigh | sing 唱歌／sigh 嘆氣
- thing | thigh | thing 東西／thigh 大腿
- lit | light | lit 點亮了／light 燈
- fit | fight | fit 合身／fight 打架
- wit | write | wit 機智／write 寫
- clap | wrap | clap 拍手／wrap 包起來

## extras 補充字（英文 | 中文）：只放學習卡，不出題（課本故事、閱讀、漫畫）
- It's beautiful! I love the sunset here. | 好美！我好愛這裡的夕陽。
- Take a guess. | 猜猜看。
- Here we are. | 我們到了。
- It's dark inside. You go first. | 裡面好暗，你先走。
- Surprise! Happy birthday! | 驚喜！生日快樂！
- sunset | 日落；夕陽
- nearby | 在附近
- surprise | 驚喜
- I just ordered. | 我剛剛點好餐了。
- Sizihwan Bay | 西子灣（高雄，看夕陽的地方）
- Kaohsiung Music Center | 高雄流行音樂中心
- Formosa Boulevard Station | 美麗島站（高雄捷運，有漂亮的玻璃天花板）
- ferry | 渡輪
- Qijin | 旗津（高雄的小島）
- seafood | 海鮮
- concert | 演唱會
- tour | 巡迴
- schedule | 行程表
- free | 免費的

## passages 原創小閱讀短文（編號 | 標題 | 內文，用 \n 換行）
- 1 | 🎂 生日派對邀請卡 | Dear Ben,\nMy birthday is on March 23rd. Please come to my birthday party!\nTime: 2:00 p.m., Saturday\nPlace: my house, near the park\nWe can eat cake, play games, and sing songs.\nYour friend,\nNina
- 2 | 🎤 演唱會行程表 | Lucky Star Music Tour\nJuly 12th: Taipei\nJuly 19th: Taichung\nAugust 2nd: Kaohsiung (Kaohsiung Music Center)\nAugust 9th: Hualien\nOn August 9th, tickets for kids are free!
- 3 | 🚢 高雄兩天一夜 | November 8th\nToday my cousin Sam and I took a ferry to Qijin. It's a small island. We ate seafood and flew a kite on the beach. At night, we walked around the music center. The lights were beautiful!\nNovember 9th\nWe rode bikes at Sizihwan Bay. Then we watched the sunset. I love Kaohsiung!\nMia
- 4 | 📅 Leo 的行事曆 | Leo's Calendar\nJan. 1st: New Year's Day\nFeb. 14th: Grandma's birthday\nApr. 4th: Children's Day\nJun. 21st: Leo's birthday\nOct. 31st: Halloween party\nDec. 25th: Christmas
- 5 | 🎉 六年二班生日表 | Class 6-2 Birthdays\nAmy: January 9th\nBen: April 1st\nCindy: April 22nd\nDavid: August 30th\nEmma: December 3rd\nThe teacher says, "Ben's birthday is on April Fool's Day!"
- 6 | ✈️ 暑假日本行 | Our Summer Trip\nJuly 5th: Fly to Japan\nJuly 6th: Visit a big zoo\nJuly 8th: Go to a famous temple\nJuly 10th: Fly back to Taiwan\nMy birthday is on July 7th. We will eat a birthday cake in Japan!\nMark
- 7 | 🏅 學校活動公告 | Sunny School Events\nSports Day: October 25th\nBook Fair: November 12th – November 14th\nChristmas Party: December 24th\nOn Sports Day, all students wear their PE clothes.

## reading 閱讀理解題（短文編號 | 題目 | 正確答案 | wrong=錯選項用 ;; 隔開 | tip=解題說明）
- 1 | When is Nina's birthday? | It's on March 23rd. | wrong=It's on March 22nd. ;; It's on May 23rd. ;; It's on March 3rd. | tip=邀請卡寫 My birthday is on March 23rd.（3 月 23 日）。March 是三月，May 是五月。
- 1 | Where is the party? | At Nina's house. | wrong=At Ben's house. ;; In the park. ;; At a restaurant. | tip=Place: my house（我家），卡片是 Nina 寫的，所以在 Nina 家；near the park 是「在公園附近」。
- 1 | True or False: The party is in the morning. | False（錯） | wrong=True（對） | tip=Time: 2:00 p.m.，p.m. 是下午，所以是 False。
- 2 | When is the concert in Kaohsiung? | On August 2nd. | wrong=On July 12th. ;; On August 9th. ;; On July 19th. | tip=August 2nd: Kaohsiung（8 月 2 日在高雄）。
- 2 | Where is the concert on July 19th? | In Taichung. | wrong=In Taipei. ;; In Kaohsiung. ;; In Hualien. | tip=July 19th: Taichung（7 月 19 日在台中）。
- 2 | True or False: Kids can go to the concert in Hualien for free. | True（對） | wrong=False（錯） | tip=花蓮是 August 9th，最後一行寫 8 月 9 日小孩的票免費（free），所以是 True。
- 3 | How did Mia and Sam go to Qijin? | By ferry. | wrong=By bike. ;; By train. ;; By car. | tip=took a ferry to Qijin（搭渡輪去旗津）。騎腳踏車是隔天在西子灣。
- 3 | What did they do on November 9th? | They rode bikes and watched the sunset. | wrong=They flew a kite on the beach. ;; They ate seafood on Qijin. ;; They walked around the music center. | tip=November 9th 那一段：rode bikes（騎腳踏車）、watched the sunset（看夕陽）。其他都是 8 日做的。
- 3 | True or False: They went to Qijin on November 9th. | False（錯） | wrong=True（對） | tip=去旗津是 November 8th（第一天），所以是 False。
- 4 | When is Leo's birthday? | It's on June 21st. | wrong=It's on June 12th. ;; It's on January 21st. ;; It's in July. | tip=Jun. 21st: Leo's birthday。Jun. 是 June（六月）的縮寫。
- 4 | Is Grandma's birthday in February? | Yes, it is. | wrong=No, it isn't. ;; Yes, I am. ;; No, it's in April. | tip=Feb. 14th: Grandma's birthday，Feb. 是 February（二月），所以 Yes, it is.
- 4 | What is on October 31st? | A Halloween party. | wrong=Christmas. ;; Children's Day. ;; Leo's birthday. | tip=Oct. 31st: Halloween party（萬聖節派對）。Oct. 是 October 的縮寫。
- 5 | When is Cindy's birthday? | It's on April 22nd. | wrong=It's on April 1st. ;; It's on August 22nd. ;; It's on April 2nd. | tip=表上寫 Cindy: April 22nd（4 月 22 日）。April 1st 是 Ben 的生日。
- 5 | Whose birthday is in August? | David's. | wrong=Amy's. ;; Emma's. ;; Ben's. | tip=David: August 30th，August 是八月。
- 5 | True or False: Emma's birthday is in December. | True（對） | wrong=False（錯） | tip=Emma: December 3rd（12 月 3 日），所以是 True。
- 6 | When will Mark visit the zoo? | On July 6th. | wrong=On July 5th. ;; On July 8th. ;; On June 6th. | tip=July 6th: Visit a big zoo（7 月 6 日去動物園）。July 是七月，June 是六月。
- 6 | When is Mark's birthday? | It's on July 7th. | wrong=It's on July 10th. ;; It's on June 7th. ;; It's on July 17th. | tip=Mark 寫 My birthday is on July 7th.（7 月 7 日）。
- 6 | True or False: Mark will fly back to Taiwan on July 8th. | False（錯） | wrong=True（對） | tip=July 8th 是去廟（temple），飛回台灣是 July 10th，所以是 False。
- 7 | When is the Book Fair? | From November 12th to November 14th. | wrong=On October 25th. ;; On December 24th. ;; From November 2nd to November 4th. | tip=Book Fair: November 12th – November 14th（11 月 12 日到 14 日）。
- 7 | What is on October 25th? | Sports Day. | wrong=The Book Fair. ;; The Christmas Party. ;; Children's Day. | tip=Sports Day: October 25th（10 月 25 日運動會）。
- 7 | True or False: The Christmas Party is on December 25th. | False（錯） | wrong=True（對） | tip=公告寫 Christmas Party: December 24th（12 月 24 日），所以是 False。
