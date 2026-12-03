---
id: mei-4a-en-u2
title: Unit 2 Let's Make Fruit Salad
kid: 妹妹
grade: 四上
subject: 英語
---
英語教材檔（格式見 docs/英語島.md）。英語產生器（engine/generators/english.js）只讀這個檔，
程式裡不寫英文題目；關卡檔的 bank 欄位寫這個檔的 id。所有例句與題目皆原創重寫，不照抄課本故事。

句型裡的 {…} 會換成字：{fruit} 水果複數、{fruitSg} 水果單數、{fruitZh} 水果中文、{fruitUnit} 水果量詞、
{fruit2} 另一種水果複數、{fruit2Zh} 另一種水果中文、{num} 英文數字（2～10）、{numZh} 中文數字、
{who} 一個別人（he／she）、{Who} 開頭大寫、{whoZh} 中文、{pron} he／she、{Pron} He／She、{group} 好幾個人（they）、{groupZh} 中文。

## fruits 水果（複數英文 | 中文 | sg=單數英文 | pic=圖檔名 | unit=中文量詞）
- apples | 蘋果 | sg=apple | pic=apples | unit=顆
- bananas | 香蕉 | sg=banana | pic=bananas | unit=根
- grapes | 葡萄 | sg=grape | pic=grapes | unit=顆
- guavas | 芭樂 | sg=guava | pic=guavas | unit=顆
- oranges | 柳橙 | sg=orange | pic=oranges | unit=顆
- papayas | 木瓜 | sg=papaya | pic=papayas | unit=顆
- pineapples | 鳳梨 | sg=pineapple | pic=pineapples | unit=顆

## numbers 數量（英文 | 中文 | n=阿拉伯數字）
- one | 一 | n=1
- two | 兩 | n=2
- three | 三 | n=3
- four | 四 | n=4
- five | 五 | n=5
- six | 六 | n=6
- seven | 七 | n=7
- eight | 八 | n=8
- nine | 九 | n=9
- ten | 十 | n=10

## people 人（英文 | 中文 | pron=I／you／we／they／he／she | name=1 表示句中也大寫）
- I | 我 | pron=I
- you | 你 | pron=you
- we | 我們 | pron=we
- they | 他們 | pron=they
- Amy | Amy | pron=she | name=1
- Ben | Ben | pron=he | name=1
- Kate | Kate | pron=she | name=1
- Leo | Leo | pron=he | name=1
- Nina | Nina | pron=she | name=1
- Sam | Sam | pron=he | name=1
- Mom | 媽媽 | pron=she | name=1
- Dad | 爸爸 | pron=he | name=1
- Grandpa | 爺爺 | pron=he | name=1
- Grandma | 奶奶 | pron=she | name=1
- my sister | 我姐姐 | pron=she
- my brother | 我哥哥 | pron=he
- my friends | 我的朋友們 | pron=they
- Mom and Dad | 爸爸和媽媽 | pron=they
- Leo and Kate | Leo 和 Kate | pron=they

## patterns 問答句型（問句 | 正確回答 | ctx=題目前面的情境 | wrong=錯的選項，用 ;; 隔開 | tip=解題技巧）
- How many {fruit} do you need? | I need {num} {fruit}. | ctx=（你需要{numZh}{fruitUnit}{fruitZh}。） | wrong=I needs {num} {fruit}. ;; I need {num} {fruitSg}. ;; Yes, I do. | tip=問 How many 要回答數量，不能用 Yes／No；I 後面用 need（不加 s），數量 2 以上名詞加 s：{num} {fruit}。
- How many {fruit} do you need? | I need one {fruitSg}. | ctx=（你只需要一{fruitUnit}{fruitZh}。） | wrong=I need one {fruit}. ;; I needs one {fruitSg}. ;; Yes, I do. | tip=只有 1 個的時候，水果用單數不加 s：I need one {fruitSg}.
- How many {fruit} do you need? | We need {num} {fruit}. | ctx=（你們大家一起需要{numZh}{fruitUnit}{fruitZh}。） | wrong=We needs {num} {fruit}. ;; We need {num} {fruitSg}. ;; Yes, we do. | tip=We 後面用 need（不加 s），數量 2 以上水果加 s：We need {num} {fruit}.
- How many {fruit} does {who} need? | {Pron} needs {num} {fruit}. | ctx=（{whoZh}需要{numZh}{fruitUnit}{fruitZh}。） | wrong={Pron} need {num} {fruit}. ;; {Pron} needs {num} {fruitSg}. ;; Yes, {pron} does. | tip={who} 是 {pron}，肯定句要寫 {Pron} needs（加 s），數量 2 以上水果要加 s：{num} {fruit}。
- How many {fruit} does {who} need? | {Pron} needs one {fruitSg}. | ctx=（{whoZh}只需要一{fruitUnit}{fruitZh}。） | wrong={Pron} need one {fruitSg}. ;; {Pron} needs one {fruit}. ;; Yes, {pron} does. | tip={who} 是 {pron}，動詞用 needs；但只有 1 個時水果用單數：{Pron} needs one {fruitSg}.
- How many {fruit} do {group} need? | They need {num} {fruit}. | ctx=（{groupZh}需要{numZh}{fruitUnit}{fruitZh}。） | wrong=They needs {num} {fruit}. ;; They need {num} {fruitSg}. ;; Yes, they do. | tip={group} 是複數（they），用 need（不加 s）：They need {num} {fruit}.
- Does {who} need {fruit}? | Yes, {pron} does. | ctx=（{whoZh}需要{fruitZh}。） | wrong=Yes, {pron} do. ;; No, {pron} doesn't. ;; Yes, {pron} needs. | tip=Does 開頭的問句用 does 回答：Yes, {pron} does.
- Does {who} need {fruit}? | No, {pron} doesn't. {Pron} needs {fruit2}. | ctx=（{whoZh}不需要{fruitZh}，需要{fruit2Zh}。） | wrong=No, {pron} don't. {Pron} needs {fruit2}. ;; No, {pron} doesn't. {Pron} need {fruit2}. ;; Yes, {pron} does. | tip=否定回答 No, {pron} doesn't. 後面再接 {Pron} needs {fruit2}.（{pron} 後面 need 要加 s）。
- What do {group} both need? | They both need {fruit}. | ctx=（{groupZh}兩邊都需要{fruitZh}。） | wrong=They both needs {fruit}. ;; Yes, they do. ;; He needs {fruit}. | tip=both 是「兩者都」；They 後面用原形 need：They both need {fruit}.

## make 造句（英文句子 | 中文）：聽寫和點字卡重組句子用
- How many {fruit} do you need? | 你需要幾{fruitUnit}{fruitZh}？
- How many {fruit} does {who} need? | {whoZh}需要幾{fruitUnit}{fruitZh}？
- How many {fruit} do {group} need? | {groupZh}需要幾{fruitUnit}{fruitZh}？
- I need {num} {fruit}. | 我需要{numZh}{fruitUnit}{fruitZh}。
- We need one {fruitSg}. | 我們需要一{fruitUnit}{fruitZh}。
- {Who} needs {num} {fruit}. | {whoZh}需要{numZh}{fruitUnit}{fruitZh}。
- {Who} needs one {fruitSg}. | {whoZh}需要一{fruitUnit}{fruitZh}。
- They need {num} {fruit}. | 他們需要{numZh}{fruitUnit}{fruitZh}。

## sentences 句型和文法（英文 | 中文 | 說明）：只放學習卡
- How many apples do you need? | 你需要幾顆蘋果？ | I need two apples.／We need one apple.（How many 後面名詞一定要加 s！）
- How many oranges does he need? | 他需要幾顆柳橙？ | He needs seven oranges.（he 後面 need 要加 s → needs）
- How many papayas does she need? | 她需要幾顆木瓜？ | She needs one papaya.（只有 1 個時水果不加 s）
- How many guavas do they need? | 他們需要幾顆芭樂？ | They need four guavas.（they 用 do 和 need）
- How many + 複數名詞 | 問數量一定要用複數 | 即使答案只有 1 個，問句還是問 How many apples / oranges / bananas ...?
- I、you、we、they → need | 不用加 s | I need three bananas.／They need five grapes.
- he、she、單一人名 → needs | 肯定句要加 s | Amy needs two pineapples.／Ben needs one orange.
- Does he need ...? | 問句裡用原形 need | do、does 後面動詞回原形，不能寫 Does he needs ...?

## long-i 長母音 i：唸 /aɪ/（英文 | 中文 | spell=i_e／ie／igh | name=1 人名）
- bite | 咬 | spell=i_e
- rice | 米飯 | spell=i_e
- like | 喜歡 | spell=i_e
- Mike | 人名 | spell=i_e | name=1
- pipe | 管子 | spell=i_e
- time | 時間 | spell=i_e
- line | 線；排隊 | spell=i_e
- fine | 好的 | spell=i_e
- nine | 九 | spell=i_e
- kite | 風箏 | spell=i_e
- fire | 火 | spell=i_e
- pie | 派 | spell=ie
- tie | 領帶；綁 | spell=ie
- light | 燈；光 | spell=igh
- night | 夜晚 | spell=igh
- bright | 明亮的 | spell=igh
- right | 對的；右邊 | spell=igh
- sight | 視力；景象 | spell=igh
- might | 可能 | spell=igh
- sigh | 嘆氣 | spell=igh
- high | 高的 | spell=igh

## short-i 非長母音 i 的對照字（英文 | 中文 | long=聽起來像的長 i 字）
- bit | 一點點 | long=bite
- Brit | 英國人（簡稱） | long=bright
- sit | 坐 | long=sight
- kit | 工具組 | long=kite
- fin | 魚鰭 | long=fine
- tea | 茶 | long=tie
- pea | 豌豆 | long=pie
- pig | 豬
- big | 大的
- six | 六
- pin | 別針
- lip | 嘴唇

## extras 補充字（英文 | 中文）：只放學習卡，不出題（故事、閱讀、零浪費與生活詞彙）
- fruit | 水果
- salad | 沙拉
- yogurt | 優格
- cherry tomato | 櫻桃番茄
- first | 首先
- save | 保存
- peel | （水果）外皮
- cleaner | 清潔劑
- a lot | 很多
- That was close! | 好險！
- careful | 小心的
- jar | 罐子
- add | 加入
- strain | 過濾
- week | 星期；週
- smart | 聰明的
- tasty | 美味的
- body | 身體
- enough | 充足的
- different | 不同的
- kind | 種類
- sugar apple | 釋迦
- wax apple | 蓮霧
- soft | 軟的
- crunchy | 鬆脆的
- both | 兩者；雙方
- supermarket | 超市
- fresh | 新鮮的
- sour | 酸的
- bottle | 瓶
- health | 健康
