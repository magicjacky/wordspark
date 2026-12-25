# WordSpark 2.0 · WordQuest 魔法单词大冒险

> 把任意英语课本单词表（拍图、PDF、CSV、Excel、JSON），一键变成**宫崎骏绘本游戏风 + 离线真人美英双音**的单文件 HTML 工作台。发到手机微信或平板断网就能玩、能听写、能打印红蓝四线三格默写卷。

![魔法单词大冒险首页与三萌宠伙伴](docs/preview_hub.webp)

![3D绘本图鉴闪卡与彩色自然拼读音节](docs/preview_cards.webp)

![60fps 怪兽擂台战与三连击星辰超必杀](docs/preview_battle.webp)

## 核心特色

- **告别 AI 表单味 · 原创绘本游戏世界**：内置白日冒险岛 / 星夜魔法院双舞台、3 位双姿态萌宠伙伴（橘猫小魔导 Mia / 柴犬小骑士 Max / 猫头鹰博士 Ollie）、4 只守关单词怪兽，以及 **96 词人教版小学五年级原版无字手绘插画图集**。
- **彻底解决微信打不开声音**：内置免费离线神经网络语音合成引擎，把每个单词的 **美音 US / 英音 UK / 课本例句 / 中文报读** 压缩成轻量 MP3 全部嵌进同一个 HTML，手机微信转浏览器断网秒出声。
- **五大互动学习与游戏模式**：
  1. **冒险岛首页**：自由切换 3 位专属天赋萌宠与主题词岛关卡；
  2. **3D 反光绘本图鉴卡**：点击手绘插画或彩色自然拼读音节即时弹跳朗读，支持 3D 翻面看例句巧记与「已收服」盖章；
  3. **60fps 怪兽擂台战**：听音看图狙击战 / 字母炮弹拼词战 / 魔王综合终极战，含顿帧、震屏、暴击飘字与 3 连击全屏星辰超必杀；
  4. **60 秒图文闪电消**：绘本插画配对发声英文词，触发跨列魔法电弧与连击倍率；
  5. **家长免张嘴报听写 & 图文四线三格 A4 打印**：支持「看图不露字 / 纯盲听」自动定时播报、红字批改单与错词本，并可一键打印带手绘迷你插画的小学红蓝四线三格默写卷。
- **三层智能配图 & 跨年级无损追加**：命中内置 96 词图集零成本直出；遇到初中/其他版本新词自动导出 `4×2` 无字八宫格补画提示词并支持 `slice-sheet` 一键切图合体；支持 `append` 无损合并多个年级到同一个 HTML 文件。

## 直接下载成品体验（免安装）

前往本仓库右侧 **[Releases](https://github.com/magicjacky/wordspark/releases)** 即可直接下载：

- **`WordQuest-魔法单词大冒险-人教版PEP五年级全册绘本版.html`**：人教版 PEP 五年级上+下册 6 单元 96 词全套手绘插画 + 384 条离线真人双音，下载双击或发微信即可断网畅玩；
- **`wordspark-workbuddy.zip`**：适用于腾讯 WorkBuddy / 豆包工作的即装技能包。

## 在 WorkBuddy / 豆包工作中安装技能

在 WorkBuddy 或豆包工作新建对话，粘贴发送下面两句话即可自动拉取并安装：

```text
请帮我在 GitHub 找到开源项目 magicjacky/wordspark 并安装好技能。
安装过程中如果电脑缺少运行组件，直接帮我自动装好。
```

## 命令行快速使用

```bash
pip install -r requirements.txt
python -X utf8 wordspark.py doctor

# 1. 从词表构建单文件工作台
python -X utf8 wordspark.py build \
  --input data/pep_g5.json \
  --output WordQuest-五年级绘本版.html

# 2. 无损追加新单元或跨年级词表
python -X utf8 wordspark.py append \
  --target WordQuest-五年级绘本版.html \
  --input data/sample_grade8_unit.csv \
  --title "人教版八年级上册" \
  --workbench-title "五·八年级英语 · 魔法单词大冒险"

# 3. 将新生成的 4x2 单词插画八宫格自动切图
python -X utf8 wordspark.py slice-sheet \
  --sheet sheet_1.png \
  --words "wonderful,anyone,anywhere,diary,umbrella,bicycle,building,hungry" \
  --out-dir custom_art
```

## License

MIT License © 2026 [magicjacky (丰泽AI)](https://github.com/magicjacky)
