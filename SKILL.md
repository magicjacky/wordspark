---
name: wordspark
display_name: "英语单词表变发声听写工作台"
description: "把英语课本单词表拍图、PDF、CSV、Excel 或文本一键变成绘本游戏风单文件离线 HTML 英语工作台（WordQuest 2.0）：内置白日/星夜双绘本舞台、3 位双姿态萌宠伙伴、4 只守关怪兽与 96 词原版手绘插画图集，支持离线真人美英双音/例句/中文朗读、3D 反光拼读闪卡、60fps 怪兽擂台 3 连击超必杀、60 秒图文电弧闪消、家长免张嘴自动报听写、看图四线三格 A4 默写卷、跨年级无损追加与 4×2 新词自动切图补画。"
version: "2.0.0"
---

# WordSpark 2.0（英语单词表变发声听写工作台 · WordQuest）

将任意英语单词表（课本拍图、PDF、CSV、Excel、JSON 或纯文本）整理并打包为一个**零外部依赖、发到手机微信断网也能玩和听写的单文件 HTML 工作台**。

## 技能内置目录结构

- `wordspark.py`：主入口 CLI（支持 `doctor` / `build` / `append` / `slice-sheet` / `prompt-sheets`）。
- `engine/`：`parser.py`、`audio_synth.py`、`art_packer.py`、`builder.py`。
- `ui/`：`template.html`、`styles.css`、`app.js`（完整 WordQuest 2.0 前端与 60fps 擂台引擎）。
- `core_art/`：12 张核心游戏美术（白日冒险岛 / 星夜魔法院双舞台、3 位双姿态伙伴、4 只守关怪兽）。
- `word_sheets/`：12 张 `4×2` 原创无字手绘单词插画图集 + `index.json`（覆盖 96 个小学高频词，命中即零成本直出）。
- `data/sample_grade8_unit.csv`：示例跨年级追加词表。

## 三层单词配图机制

1. **第一层（内置 96 词原版手绘插画图集）**：凡命中 `word_sheets/index.json` 的单词，零成本、零等待直接提取对应手绘水彩插画。
2. **第二层（新词 4×2 无字八宫格补画 + 自动切图）**：对未命中的新词，`wordspark.py build` 会自动在成品同目录写出 `*_新词4x2配图提示词.txt`（每 8 词合并为 1 张 16:9 无字八宫格）。若当前环境支持生图且用户需要补画，可生成 4×2 图后运行 `wordspark.py slice-sheet` 自动切图并传入 `--art-dir` 打包。
3. **第三层（手绘音节徽章兜底）**：尚未配图的新词自动展示同画风暖纸自然拼读徽章卡，绝不出现空白或裂图。

## 标准执行步骤

### 第 1 步：检查运行环境

```bash
python -X utf8 "<SKILL_DIR>/wordspark.py" doctor
```

若缺少 `edge_tts`、`PIL`、`numpy` 或 `openpyxl`，自动安装 `requirements.txt` 中的依赖。

### 第 2 步：解析用户输入并整理词表

- 若用户发来**课本单词表拍照或 PDF**：逐词识别所有英文单词、音标、词性、中文释义，并将荧光笔/红笔标注的易错重点写入 `tip` 巧记字段；补全自然拼读音节数组 `syllables`（如 `["Wed","nes","day"]`）和双语例句 `example_en` / `example_zh`，保存为 UTF-8 JSON（结构含 `workbench_title` 与 `books[].units[].words[]`）。
- 若用户提供 `.csv` / `.xlsx` / `.txt`（参考 `data/sample_grade8_unit.csv` 格式），可直接传给 `--input`。

### 第 3 步：生成单文件离线工作台（`build`）

```bash
python -X utf8 "<SKILL_DIR>/wordspark.py" build \
  --input "<输入词表路径>" \
  --output "<输出单文件HTML路径>" \
  --workbench-title "五年级英语 · 魔法单词大冒险"
```

命令会打印 JSON 统计，含 `books`、`units`、`words`、`audio_clips`、`illustrated_words`（已配实景插画词数）、`emblem_fallback_words`（徽章兜底词数）与 `sheet_prompt_file`（如有新词补画提示词路径）。

### 第 4 步（可选）：新词 4×2 插画表自动切图与合入（`slice-sheet`）

```bash
python -X utf8 "<SKILL_DIR>/wordspark.py" slice-sheet \
  --sheet "<新生成的4x2图路径>" \
  --words "word1,word2,word3,word4,word5,word6,word7,word8" \
  --out-dir "<切图输出目录>"
```

切图完成后在 `build` 或 `append` 命令中附加 `--art-dir "<切图输出目录>"` 即可自动嵌入实景插画。

### 第 5 步：无损追加新单元或跨年级词库（`append`）

当用户在已有单文件基础上追加新单元或另一册年级时，必须使用 `append` 以完整保留旧词库、离线音频和已有手绘插画：

```bash
python -X utf8 "<SKILL_DIR>/wordspark.py" append \
  --target "<已有工作台HTML路径>" \
  --input "<新增词表路径>" \
  --title "人教版八年级上册" \
  --grade "八年级" \
  --workbench-title "五·八年级英语 · 魔法单词大冒险"
```

追加后顶栏会自动出现「教材/年级」切换下拉框，旧课程与练习数据完全保留。
