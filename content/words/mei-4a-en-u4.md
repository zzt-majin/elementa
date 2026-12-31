---
id: mei-4a-en-u4
title: Unit 4 My Favorite Subject
kid: 妹妹
grade: 四上
subject: 英語
---
英語教材檔（格式見 docs/英語島.md）。英語產生器（engine/generators/english.js）只讀這個檔，
程式裡不寫英文題目；所有問答情境、例句與閱讀短文皆原創重寫，不照抄課本故事和人物。

句型裡的 {…} 會換成字：{subject} 科目、{subjectZh} 中文、{subject2} 另一個科目、{subject2Zh} 中文、
{who} 一個別人（he／she）、{Who} 開頭大寫、{whoZh} 中文、{poss} 他的／她的（his／her）、{Poss} 開頭大寫、
{Poss2} 相反的那一個（His ↔ Her，錯選項用）、{pronZh} 他／她、
{group} 一群人（they）、{groupZh} 中文、{day} 星期、{dayZh} 中文、{dayAbbr} 縮寫、{day2} 另一個星期、{day2Zh} 中文。

## subjects 科目（英文 | 中文 | pic=圖 | tip=小提醒）
- art | 美勞 | pic=subj-art | tip=art 是美勞課（畫畫、做勞作）。
- Chinese | 國語 | pic=subj-chinese | tip=Chinese 是語言，字首 C 一定要大寫！
- English | 英語 | pic=subj-english | tip=English 是語言，字首 E 一定要大寫！
- math | 數學 | pic=subj-math | tip=math 是數學，在句中用小寫。
- music | 音樂 | pic=subj-music | tip=music 是音樂，在句中用小寫。
- PE | 體育 | pic=subj-pe | tip=PE 是體育課，兩個字母都要大寫。
- science | 自然 | pic=subj-science | tip=science 是自然科學，sc 後面是 i-e-n-c-e。
- social studies | 社會 | pic=subj-social-studies | tip=social studies 是社會課，兩個字中間要空一格，studies 是複數。

## people 人（英文 | 中文 | pron=I／you／we／they／he／she | name=1 表示句中也大寫）
- I | 我 | pron=I
- you | 你 | pron=you
- we | 我們 | pron=we
- they | 他們 | pron=they
- Amy | Amy | pron=she | name=1
- Ben | Ben | pron=he | name=1
- Lily | Lily | pron=she | name=1
- Kevin | Kevin | pron=he | name=1
- Nina | Nina | pron=she | name=1
- Tom | Tom | pron=he | name=1
- Mom | 媽媽 | pron=she | name=1
- Dad | 爸爸 | pron=he | name=1
- my sister | 我姐姐 | pron=she
- my brother | 我哥哥 | pron=he
- my friends | 我的朋友們 | pron=they
- Anna and Kate | Anna 和 Kate | pron=they
- Ben and Leo | Ben 和 Leo | pron=they

## possess 是誰的（主詞 | 是誰的 | 中文 | 中文「的」）
- I | my | 我 | 我的
- you | your | 你 | 你的
- he | his | 他 | 他的
- she | her | 她 | 她的
- we | our | 我們 | 我們的
- they | their | 他們 | 他們的

## days 星期（英文 | 中文 | abbr=縮寫）
- Sunday | 星期日 | abbr=SUN
- Monday | 星期一 | abbr=MON
- Tuesday | 星期二 | abbr=TUE
- Wednesday | 星期三 | abbr=WED
- Thursday | 星期四 | abbr=THUR
- Friday | 星期五 | abbr=FRI
- Saturday | 星期六 | abbr=SAT

## patterns 問答句型（問句 | 正確回答 | ctx=情境 | wrong=錯選項用 ;; 隔開 | tip=解題技巧）
- What's your favorite subject? | My favorite subject is {subject}. | ctx=（你最喜歡{subjectZh}。） | wrong=Your favorite subject is {subject}. ;; His favorite subject is {subject}. ;; Yes, I do. | tip=別人問 your（你的），回答要說 my（我的）：My favorite subject is {subject}.
- What's your favorite subject? | My favorite subject is {subject}. | ctx=（你說：I like {subject} the best.） | wrong=I favorite subject is {subject}. ;; My favorite subject is {subject2}. ;; It's {day}. | tip=I like {subject} the best.（我最喜歡{subjectZh}）＝ My favorite subject is {subject}. 主詞 I 變成 my。
- What's {who}'s favorite subject? | {Poss} favorite subject is {subject}. | ctx=（{whoZh}最喜歡{subjectZh}。） | wrong={Poss2} favorite subject is {subject}. ;; My favorite subject is {subject}. ;; {Poss} favorite subject is {subject2}. | tip={who} 是{pronZh}，「{pronZh}的」要用 {poss}：{Poss} favorite subject is {subject}.
- What's {poss} favorite subject? | {Poss} favorite subject is {subject}. | ctx=（{pronZh}最喜歡{subjectZh}。） | wrong={Poss2} favorite subject is {subject}. ;; Your favorite subject is {subject}. ;; Yes, {pron} is. | tip=問 {poss}（{pronZh}的），回答也用 {Poss}：{Poss} favorite subject is {subject}.
- What's {group}'s favorite subject? | Their favorite subject is {subject}. | ctx=（{groupZh}都最喜歡{subjectZh}。） | wrong=His favorite subject is {subject}. ;; Her favorite subject is {subject}. ;; They favorite subject is {subject}. | tip={group} 是兩個人（they），「他們的」要用 their：Their favorite subject is {subject}.
- What class do you have on {day}? | I have {subject} class on {day}. | ctx=（功課表：{dayAbbr}（{dayZh}）有{subjectZh}課。） | wrong=I have {subject2} class on {day}. ;; It's {day}. ;; Yes, I do. | tip=看功課表：{dayZh}有{subjectZh}課，回答 I have {subject} class on {day}.（on + 星期）
- Do you have {subject} class on {day}? | Yes, I do. | ctx=（功課表：{dayZh}有{subjectZh}課。） | wrong=No, I don't. ;; Yes, it is. ;; Yes, I am. | tip=Do you ...? 用 do 回答：功課表上真的有，回答 Yes, I do.
- Do you have {subject} class on {day2}? | No, I don't. | ctx=（功課表：{subjectZh}課在{dayZh}，{day2Zh}沒有。） | wrong=Yes, I do. ;; No, it isn't. ;; No, I'm not. | tip={subjectZh}課在{dayZh}，不在{day2Zh}，回答 No, I don't.（don't ＝ do not）

## make 造句（英文句子 | 中文）：聽寫和點字卡重組句子用
- What's your favorite subject? | 你最喜歡的科目是什麼？
- My favorite subject is {subject}. | 我最喜歡的科目是{subjectZh}。
- What's {poss} favorite subject? | {pronZh}最喜歡的科目是什麼？
- {Poss} favorite subject is {subject}. | {pronZh}最喜歡的科目是{subjectZh}。
- Their favorite subject is {subject}. | 他們最喜歡的科目是{subjectZh}。
- I have {subject} class on {day}. | 我{dayZh}有{subjectZh}課。
- I like {subject} the best. | 我最喜歡{subjectZh}。

## fill 單字填空（句子，___ 是空格 | 單字從哪一段抽）：看中文填單字、聽單字拼字用
- My favorite subject is ___. | subjects
- I like ___ the best. | subjects
- I have ___ class on {day}. | subjects
- Do you have ___ class today? | subjects
- We have ___ class on {day}. | subjects

## sentences 句型和文法（英文 | 中文 | 說明）：只放學習卡
- What's your favorite subject? | 你最喜歡的科目是什麼？ | 回答：My favorite subject is English.（your 問、my 答）
- What's his favorite subject? | 他最喜歡的科目是什麼？ | 回答：His favorite subject is science.（男生用 his）
- What's her favorite subject? | 她最喜歡的科目是什麼？ | 回答：Her favorite subject is art.（女生用 her）
- What's Amy's favorite subject? | Amy 最喜歡的科目是什麼？ | 人名後面加 's 表示「誰的」：Amy's ＝ Amy 的。回答用 Her。
- What's their favorite subject? | 他們最喜歡的科目是什麼？ | 回答：Their favorite subject is PE.（兩個人以上用 their）
- I like math the best. | 我最喜歡數學。 | ＝ My favorite subject is math.（the best ＝ 最）
- I have PE class on Tuesday. | 我星期二有體育課。 | on + 星期：在星期幾。
- Do you have PE class on Tuesday? | 你星期二有體育課嗎？ | 有：Yes, I do.　沒有：No, I don't.（Do 問，就用 do 回答）
- Is it Monday today? | 今天是星期一嗎？ | 是：Yes, it is.　不是：No, it isn't.（Is 問，才用 is 回答。不要和 Do you have …? 搞混！）
- I → my、you → your、he → his、she → her、we → our、they → their | 是誰的 | 主詞（誰）和「誰的」要配好，例如 She likes art. → Her favorite subject is art.

## long-u 長母音 u：唸 /u/ 或 /ju/（英文 | 中文 | spell=u_e／ue／ui）
- cute | 可愛的 | spell=u_e
- cube | 方塊 | spell=u_e
- tube | 管子；條狀包裝 | spell=u_e
- mule | 騾子 | spell=u_e
- huge | 巨大的 | spell=u_e
- use | 使用 | spell=u_e
- rule | 規則 | spell=u_e
- rude | 沒禮貌的 | spell=u_e
- flute | 長笛 | spell=u_e
- tune | 曲調 | spell=u_e
- blue | 藍色 | spell=ue
- glue | 膠水 | spell=ue
- true | 真的 | spell=ue
- clue | 線索 | spell=ue
- due | 到期的 | spell=ue
- fruit | 水果 | spell=ui
- suit | 西裝 | spell=ui
- juice | 果汁 | spell=ui
- cruise | 坐船旅遊 | spell=ui

## short-u 不是長母音 u 的對照字（英文 | 中文 | long=聽起來容易混淆的長 u 字）
- cub | 小熊；幼獸 | long=cube
- tub | 浴缸 | long=tube
- cut | 剪；切 | long=cute
- us | 我們（受詞） | long=use
- sit | 坐 | long=suit
- coat | 外套 | long=cute
- tree | 樹 | long=true
- glow | 發光 | long=glue
- run | 跑
- bus | 公車
- sun | 太陽
- cup | 杯子
- duck | 鴨子
- mud | 泥巴

## extras 補充字（英文 | 中文）：只放學習卡，不出題（故事、夢想職業、有趣的科學）
- subject | 科目
- favorite | 最喜歡的
- class | 課；班級
- guess | 猜
- have | 有
- has | 有（he／she 用）
- number | 數字
- the best | 最
- good at | 擅長……
- cooking | 做菜
- stay healthy | 保持健康
- personal trainer | 個人健身教練
- dream job | 夢想的工作
- paint | 畫畫（用顏料）
- tee ball | 樂樂棒球
- both | 兩個都
- human | 人類
- plant | 植物
- water | 水
- celery | 芹菜
- ink | 墨水
- leaves | 葉子（複數）
- colored | 有顏色的

## passages 原創小閱讀短文（編號 | 標題 | 內文，用 \n 換行）
- 1 | 📅 Ruby 的功課表 | Hi, I'm Ruby. Here is my class plan for this week.\nOn Monday, I have math and music.\nOn Tuesday, I have English and PE.\nOn Wednesday, I have Chinese and art.\nOn Thursday, I have science.\nOn Friday, I have PE again!\nI like PE the best. It's fun to play ball with my friends.
- 2 | ✉️ 給表哥的信 | Dear Max,\nHow are you? I'm in fourth grade now. My new school is big and nice.\nI have art class on Monday. I love art! I can paint flowers and birds.\nI don't like math. It's hard for me. What's your favorite subject?\nSee you on Sunday!\nLove,\nIvy
- 3 | 🎤 小記者訪問桌球小選手 | Reporter: Hi, Owen. You play table tennis very well. Is PE your favorite subject?\nOwen: No. I'm good at PE, but my favorite subject is science.\nReporter: Why?\nOwen: I like plants and animals. I want to be a science teacher.\nReporter: When do you have science class?\nOwen: On Tuesday and Friday.
- 4 | 🎵 學校社團介紹 | Welcome to Sunny Elementary School!\nThe Music Club meets on Wednesday. You can sing and play the flute.\nThe Art Club meets on Thursday. You can paint and make cards.\nThe Ball Club meets on Friday. You can play basketball and soccer.\nJoe and Mia both love music, so they go to the Music Club.
- 5 | 🏫 新同學 Amy | Hi, everyone! I'm Amy. I'm a new student in Class 4.\nI like music and art, but my favorite subject is English.\nI can read English storybooks.\nI have English class on Monday and Thursday.\nMy brother Ben is in fifth grade. His favorite subject is PE.
- 6 | 📋 四年級最喜歡的科目 | Class 4 Favorite Subjects\nmath: 6 students\nEnglish: 5 students\nPE: 9 students\nart: 4 students\nmusic: 3 students\nThe teacher says, "PE is number one!"
- 7 | 🎵 雙胞胎姐妹 | Rose and Lily are twins. They are in fourth grade.\nRose likes numbers. Her favorite subject is math.\nLily likes to sing. Her favorite subject is music.\nThey both have PE on Friday. They like to play ball together.

## reading 閱讀理解題（短文編號 | 題目 | 正確答案 | wrong=錯選項用 ;; 隔開 | tip=解題說明）
- 1 | What's Ruby's favorite subject? | Her favorite subject is PE. | wrong=Her favorite subject is math. ;; His favorite subject is PE. ;; Her favorite subject is art. | tip=最後兩句寫 I like PE the best.（最喜歡體育），Ruby 是女生，所以用 Her。
- 1 | What classes does Ruby have on Wednesday? | Chinese and art. | wrong=Math and music. ;; English and PE. ;; Science. | tip=短文寫 On Wednesday, I have Chinese and art.（星期三有國語和美勞）。
- 1 | True or False: Ruby has PE class two days a week. | True（對） | wrong=False（錯） | tip=星期二和星期五（again 再一次）都有 PE，一週兩天，所以是 True（對）。
- 2 | What's Ivy's favorite subject? | Art. | wrong=Math. ;; Music. ;; PE. | tip=信裡寫 I love art! I can paint flowers and birds.（Ivy 最愛美勞）。
- 2 | When does Ivy have art class? | On Monday. | wrong=On Sunday. ;; On Friday. ;; On Tuesday. | tip=信裡寫 I have art class on Monday.（星期一）。Sunday 是她們見面的日子。
- 2 | True or False: Ivy likes math. | False（錯） | wrong=True（對） | tip=信裡寫 I don't like math. It's hard for me.（不喜歡數學，覺得很難），所以是 False（錯）。
- 3 | Is PE Owen's favorite subject? | No. His favorite subject is science. | wrong=Yes. His favorite subject is PE. ;; No. Her favorite subject is science. ;; No. His favorite subject is music. | tip=Owen 說 I'm good at PE, but my favorite subject is science.（擅長體育，但最喜歡自然）。Owen 是男生，用 His。
- 3 | What does Owen want to be? | A science teacher. | wrong=A PE teacher. ;; A reporter. ;; A table tennis player. | tip=Owen 說 I want to be a science teacher.（想當自然老師）。
- 3 | When does Owen have science class? | On Tuesday and Friday. | wrong=On Monday and Thursday. ;; On Wednesday. ;; On Saturday. | tip=最後一句 On Tuesday and Friday.（星期二和星期五）。
- 4 | What can you do in the Art Club? | Paint and make cards. | wrong=Sing and play the flute. ;; Play basketball and soccer. ;; Cook and eat. | tip=短文寫 The Art Club ... You can paint and make cards.
- 4 | What day does the Ball Club meet? | On Friday. | wrong=On Wednesday. ;; On Thursday. ;; On Monday. | tip=短文寫 The Ball Club meets on Friday.（星期五）。
- 4 | What's Joe and Mia's favorite subject? | Their favorite subject is music. | wrong=His favorite subject is music. ;; Their favorite subject is art. ;; Her favorite subject is PE. | tip=最後一句 Joe and Mia both love music.（兩個人都愛音樂），兩個人用 Their。
- 5 | What's Amy's favorite subject? | Her favorite subject is English. | wrong=Her favorite subject is music. ;; His favorite subject is English. ;; Her favorite subject is PE. | tip=Amy 說 my favorite subject is English.（最喜歡英語）。Amy 是女生，用 Her。
- 5 | When does Amy have English class? | On Monday and Thursday. | wrong=On Tuesday and Friday. ;; On Wednesday. ;; On Sunday. | tip=Amy 說 I have English class on Monday and Thursday.
- 5 | What's Ben's favorite subject? | His favorite subject is PE. | wrong=Her favorite subject is PE. ;; His favorite subject is English. ;; His favorite subject is art. | tip=最後一句 His favorite subject is PE.（Ben 最喜歡體育），Ben 是男生，用 His。
- 6 | How many students like math? | Six students. | wrong=Five students. ;; Nine students. ;; Three students. | tip=表上寫 math: 6 students（6 個人喜歡數學）。
- 6 | Which subject do the most students like? | PE. | wrong=Math. ;; English. ;; Music. | tip=PE 有 9 個人，是最多的，老師也說 PE is number one!
- 6 | True or False: Three students like music. | True（對） | wrong=False（錯） | tip=表上寫 music: 3 students（3 個人喜歡音樂），所以是 True（對）。
- 7 | What's Rose's favorite subject? | Her favorite subject is math. | wrong=Her favorite subject is music. ;; His favorite subject is math. ;; Her favorite subject is PE. | tip=短文寫 Rose likes numbers. Her favorite subject is math.
- 7 | Why does Lily like music? | She likes to sing. | wrong=She likes numbers. ;; She likes to paint. ;; She likes to play ball. | tip=短文寫 Lily likes to sing.（Lily 喜歡唱歌），所以最喜歡音樂。
- 7 | When do Rose and Lily have PE? | On Friday. | wrong=On Monday. ;; On Wednesday. ;; On Sunday. | tip=短文寫 They both have PE on Friday.（兩個人星期五都有體育課）。
