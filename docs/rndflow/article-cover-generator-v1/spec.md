# 文章封面图生成器 V1 Spec

## 状态

当前处于 Spec Review，上游权威输入是已批准的 `direction.md`；实现尚未开始。本文件批准前，不创建 Skill、安装依赖、生成奈月正式素材或实现渲染代码。

## 建设内容

创建项目级 Skill `naiyue-cover`。它把文章转换为经过人工确认的封面内容卡，再调用确定性渲染脚本，为一组明确宽高输出内容一致、布局不同的 PNG，最后生成自动检查报告和多尺寸联系表。

V1 是个人 Codex 工作流，不是独立应用。日常运行不调用外部图片 API；只有建立新奈月角色素材时，才由 Skill 调用当前宿主可用的图片生成能力，并保留角色资产 Review。

## 非建设内容

- 不做 Web UI、桌面应用、数据库、服务端、队列、账号系统或平台自动发布。
- 不接受 URL 作为文章或图片输入，避免引入网络抓取与远程文件风险。
- 不支持竖版、方图或任意极端比例；V1 只支持宽高比 1.5 到 2.5 的横向封面。
- 不实时为每篇文章生成新的奈月姿势。
- 不让图片模型绘制最终标题、关键点或流程文字。
- 不做完整信息图；流程最多五步，关键点最多三个。
- 不建立或更新 `naiyue-skill-builder` 的共享模板类型。

## 技术选择

### 运行时

- Node.js：要求 `>=20.9.0`；当前环境已验证为 `v24.14.0`。
- 模块格式：原生 ESM JavaScript，文件扩展名 `.mjs`。
- 测试：Node.js 内置 `node:test`，不增加测试框架。
- 唯一生产依赖：固定安装 `sharp@0.35.3`。
- 包管理：npm，提交 `package-lock.json` 锁定依赖和传递依赖。

不使用 TypeScript，避免引入编译器和第二套构建配置；不使用 Playwright，避免下载浏览器；不使用 Canvas，避免与 Sharp 同时维护两套绘图机制。

### 选择 Sharp 的原因

Sharp 能在一个依赖中完成：

它可以从 UTF-8 和 Pango markup 生成带颜色、粗体和透明通道的文本图层，使用明确字体文件和按字符换行，读取与合成透明 PNG、SVG 和文本图层，创建精确尺寸画布并输出 PNG，并通过 metadata 验证宽度、高度、格式和 alpha 信息。

### 字体

项目配置使用当前机器已经存在的字体：

```text
/System/Library/Fonts/Hiragino Sans GB.ttc
```

配置同时保存字体族名 `Hiragino Sans GB`。启动检查必须验证字体文件存在，并用“耐阅封面测试”渲染一次中文探针；失败时返回 `BLOCKED_FONT`，不能静默换成未知字体。

字体路径只出现在项目配置中，不散落在代码或 Skill 文本的步骤里。未来迁移机器时只修改该配置。

### 图片生成

- 使用 Codex 内置图片生成能力创建奈月候选素材，不在代码中调用远程 API。
- 不需要 API key、token 或第三方账号。
- 候选素材先生成在单次运行目录，不直接写入正式素材清单。
- 复杂头发透明处理先走平坦纯色背景和本地去色；如果需要切换到需要额外确认的原生透明后备路径，必须单独请求用户同意。

## 项目结构

本实现超过八个文件，因为 Skill 指令、确定性渲染模块、验证模块和测试必须分离；每个文件保持单一职责且不超过 500 行。

```text
naiyue-cover-generator/
├── .gitignore
├── package.json
├── package-lock.json
├── assets/
│   └── references/
│       └── naiyue-cover-example.png
├── docs/rndflow/article-cover-generator-v1/
│   ├── brief.md
│   ├── direction.md
│   └── spec.md
├── skills/
│   └── naiyue-cover/
│       ├── SKILL.md
│       ├── agents/
│       │   └── openai.yaml
│       ├── assets/
│       │   ├── renderer.json
│       │   └── characters/
│       │       ├── manifest.json
│       │       └── <approved-asset-id>.png
│       ├── references/
│       │   ├── workflow.md
│       │   └── formats.md
│       └── scripts/
│           ├── render.mjs
│           ├── guard-asset-attempt.mjs
│           ├── check-project.mjs
│           └── lib/
│               ├── spec-validator.mjs
│               ├── text-layer.mjs
│               ├── layout.mjs
│               ├── renderer.mjs
│               ├── output-validator.mjs
│               └── contact-sheet.mjs
├── tests/
│   ├── helpers.mjs
│   ├── spec-validator.test.mjs
│   ├── layout.test.mjs
│   ├── render.test.mjs
│   └── asset-attempt.test.mjs
├── .agents/skills/naiyue-cover -> ../../skills/naiyue-cover
└── .claude/skills/naiyue-cover -> ../../skills/naiyue-cover
```

`runs/` 只在实际调用时产生并被 Git 忽略，不创建空占位目录。测试需要的图片在测试运行中临时生成，不把假文章、假奈月或演示封面提交为产品数据。

## Skill 设计

### 名称与触发

- Skill 名称：`naiyue-cover`。
- 目标位置：`skills/naiyue-cover/`。
- 使用官方 `skill-creator/scripts/init_skill.py` 初始化，并生成 `agents/openai.yaml`。
- `SKILL.md` frontmatter 只包含 `name` 和 `description`。
- description 覆盖这些触发：用户提供文章或文章文件，要求生成带奈月形象的文章封面、多平台封面、多分辨率封面，或调整已有运行中的标题、图解、人物位置与单个平台版式。
- 不触发于一般图片生成、纯文章摘要、平台发布或角色绘画请求。

### Skill 正文职责

`SKILL.md` 保留下列核心流程，详细格式放入一层 references：

1. 确认当前目录是项目根目录。
2. 检查输入文章、输出尺寸、配置和正式角色素材。
3. 创建 `runs/<run-id>/`，保存文章原文和 SHA-256。
4. 生成封面内容卡。
5. 停在内容卡人工 Review。
6. 用户批准后写 `cover-spec.json`。
7. 调用确定性渲染脚本。
8. 展示验证报告和联系表。
9. 停在最终视觉 Review。
10. 定点修改只更新内容规格或布局 override；只有用户要求新姿势时才进入角色素材流程。

### 人工 Review 继承

Skill 必须保留三个可能的暂停点：

1. `content-card-review`：每篇文章必需。
2. `character-asset-review`：只有创建新奈月素材时触发。
3. `final-cover-review`：每篇文章必需。

每次暂停都返回：状态、checkpoint、完整产物路径、需要确认的问题和恢复位置。外层 `rndflow skip` 或 `only` 不能绕过这三个 Skill 内部确认点。

## 单次运行目录

每次运行使用只包含小写字母、数字和连字符的 `run_id`，最长 64 个字符：

```text
runs/<run-id>/
├── article.md
├── content-card.md
├── cover-spec.json
├── asset-attempts.json
├── character-candidates/
├── outputs/
│   └── <output-id>.png
├── validation.json
└── contact-sheet.png
```

只有实际需要的文件和目录才创建。普通封面使用已有角色素材时，不创建 `character-candidates/` 和 `asset-attempts.json`。

## 内容卡格式

`content-card.md` 必须完整展示：

- 文章来源路径和 SHA-256。
- 一到两行标题，以及每行的普通片段和强调片段。
- 图解类型：`concept`、`points`、`flow` 或 `comparison`。
- 所有图解文案和顺序/分组关系。
- 奈月角色素材 ID 和姿势说明。
- 主题 ID。
- 所有输出 ID、宽度和高度。
- 被省略的文章信息及省略理由，防止把封面误当全文摘要。
- Review 选项：批准、修改内容、要求新角色素材、停止。

内容卡批准前不能创建 `cover-spec.json`，避免未审内容成为下游权威输入。

## `cover-spec.json` 接口

顶层结构固定为：

```json
{
  "version": 1,
  "run_id": "article-slug",
  "source": {
    "article_path": "runs/article-slug/article.md",
    "article_sha256": "64-char-lowercase-hex"
  },
  "title": {
    "lines": [
      {
        "segments": [
          { "text": "普通文字", "emphasis": false },
          { "text": "重点文字", "emphasis": true }
        ]
      }
    ]
  },
  "visual": {
    "kind": "flow",
    "items": [
      { "id": "step-1", "label": "第一步" },
      { "id": "step-2", "label": "第二步" },
      { "id": "step-3", "label": "第三步" }
    ]
  },
  "character": {
    "asset_id": "presenting"
  },
  "theme": "default-blue",
  "outputs": [
    {
      "id": "x",
      "width": 1280,
      "height": 544,
      "character_adjustment": {
        "scale": 1,
        "shift_x": 0,
        "shift_y": 0
      }
    }
  ]
}
```

### 严格规则

- 拒绝未知顶层字段和未知嵌套字段。
- `title.lines` 只能有一到两行。
- 每行至少一个片段；每个片段文本非空；最终文本禁止包含控制字符。
- `emphasis` 必须是布尔值；至少一个标题片段为强调片段。
- 所有用户文字在生成 Pango markup 前转义 `& < > " '`，禁止标记注入。
- `concept` 恰好一个 item；`points` 两到三个；`flow` 三到五个。
- `comparison` 不使用 `items`，改为恰好两个 `columns`，每列一到三个 item。
- item ID 在本次规格内唯一，符合小写字母、数字和连字符规则。
- `character.asset_id` 必须存在于正式 `manifest.json`，规格不能直接传文件路径。
- `theme` 必须存在于 `renderer.json`。
- `outputs` 一到六个，ID 唯一。
- 宽高必须是整数，分别在 320 到 4096 之间，总像素不超过 16,777,216。
- 宽高比必须在 1.5 到 2.5 之间，包含边界。
- `scale` 范围 0.8 到 1.2；`shift_x` 和 `shift_y` 是相对画布比例，范围 -0.1 到 0.1。
- `source.article_path` 必须解析到当前 `runs/<run-id>/article.md`，并重新计算 SHA-256 验证一致。

所有阈值放入 `assets/renderer.json`；验证器从配置读取，不在多个模块复制常量。

## 角色素材清单

`assets/characters/manifest.json` 是正式角色素材的权威清单：

```json
{
  "version": 1,
  "assets": [
    {
      "id": "presenting",
      "file": "characters/presenting.png",
      "sha256": "64-char-lowercase-hex",
      "facing": "left",
      "reviewed": true
    }
  ]
}
```

规则：

- 文件路径必须相对于 `skills/naiyue-cover/assets/`，解析后仍位于 `characters/`。
- 禁止 `..`、绝对路径和软链接逃逸。
- 正式文件必须是带 alpha 通道的 PNG。
- SHA-256 必须匹配。
- `reviewed` 只能为 `true`；未批准候选不能进入 manifest。
- 渲染前检查角色图包含非透明像素，且画布边缘没有大面积非透明像素；失败时返回 `BLOCKED_CHARACTER_ASSET`。

## 三次失败熔断

`guard-asset-attempt.mjs` 只管理生成式角色/背景素材尝试，不管理确定性代码测试失败。

每个问题使用稳定 `issue_id`，例如 `presenting-right-hand`，记录在本次运行的 `asset-attempts.json`：

```json
{
  "version": 1,
  "issues": {
    "presenting-right-hand": {
      "attempts": 2,
      "status": "active"
    }
  }
}
```

规则：

1. 每次调用图片生成前先执行 guard，原子增加 attempts。
2. attempts 已达到三次时退出非零，不得继续调用图片生成。
3. 有已批准角色素材时回退到该素材，并把状态写为 `fallback`。
4. 没有已批准素材时返回 `BLOCKED_CHARACTER_ASSET`，要求用户补充透明立绘或更多参考图。
5. 同一运行中不能通过改名静默重置同一问题。
6. 用户提供新的参考证据后，可以明确创建新的资产运行；旧记录保留，不原地清零。

确定性渲染或测试遇到同一根因连续三次失败时，服从项目调试协议，停止并向用户报告，不使用这个 asset guard 掩盖代码问题。

## 布局算法

根据宽高比选择三个配置化布局：

- `ultrawide`：比值 2.1 到 2.5。
- `standard`：比值 1.7 到小于 2.1。
- `compact`：比值 1.5 到小于 1.7。

每个布局在 `renderer.json` 定义安全边距、内容区、角色区、标题区、图解区、最小标题字号、节点字号、间距、圆角和角色默认缩放；代码只读取布局参数。

渲染顺序固定：

1. 创建精确宽高的蓝色渐变/几何背景。
2. 计算所有逻辑矩形并验证画布内边界。
3. 为每一行标题从最大字号递减测量，直到在标题区内；低于配置最小字号则失败。
4. 使用 Pango markup 分别绘制普通和强调片段，强调色为黄色并使用粗体。
5. 根据 visual kind 绘制卡片、节点和箭头；用户文案始终由文本图层生成。
6. 从 manifest 载入并校验角色 PNG，使用 `contain` 缩放，不使用 `cover` 裁切。
7. 应用受限的 per-output 角色 adjustment。
8. 组合全部图层，输出 PNG。
9. 对输出运行独立验证，再生成联系表。

## 自动验证

### 输入验证

- JSON 可解析且字段严格匹配。
- 文章 hash、角色 hash 和运行 ID 匹配。
- 所有路径位于允许目录。
- 角色素材为有效透明 PNG。
- 标题、图解和输出数量符合限制。
- 输出尺寸、像素总数和比例符合限制。

### 布局验证

- 所有逻辑矩形位于安全画布内。
- 标题区、图解区和角色关键区不重叠。
- 标题在最小字号以上完整装入。
- 每个批准节点都有一个布局框，ID 集合完全一致。
- 角色使用 `contain`，不会因为适配比例而裁掉源图。

### 输出验证

- 每个输出文件存在且非空。
- 格式为 PNG，metadata 宽高与规格完全一致。
- 输出 ID 集合与规格一致，没有缺失或额外文件。
- 每张图均记录布局类型、标题片段 ID、节点 ID 和角色 asset ID。
- `validation.json` 中任一检查失败时，渲染命令退出非零，不生成“已完成”结论。
- 联系表只在全部单图通过后产生。

像素检查不能证明汉字语义和角色审美正确，因此内容准确性由内容卡 Review 负责，角色身份与最终视觉由人工 Review 负责；自动验证不得宣称覆盖这两项。

## 调整流程

- 标题或图解文案错误：修改内容卡并重新批准，再更新规格和全部受影响输出。
- 仅一个尺寸布局不理想：只修改该 output 的 character adjustment 或对应布局配置，重新渲染该尺寸并重建联系表。
- 奈月位置或大小不理想：只修改受限 adjustment，不重新生成角色图。
- 背景颜色不理想：修改主题配置并重新渲染，不生成整张 AI 封面。
- 奈月身份、手、头发或配饰错误：进入角色素材流程并受三次失败熔断保护。
- 内容无法放入目标尺寸：返回 `LAYOUT_CONSTRAINT_FAILED`，列出标题、图解或角色区的具体冲突，不静默删内容。

## 错误与日志

内部渲染命令使用结构化错误代码并输出到 stderr：

- `INVALID_SPEC`
- `INVALID_PATH`
- `BLOCKED_FONT`
- `BLOCKED_CHARACTER_ASSET`
- `ASSET_ATTEMPT_LIMIT`
- `LAYOUT_CONSTRAINT_FAILED`
- `RENDER_FAILED`
- `OUTPUT_VALIDATION_FAILED`

关键 IO 失败必须包含操作、相对路径和错误原因；日志不能打印整篇文章、图片二进制、token 或本机个人配置。不存在空 catch；所有失败都以非零退出码结束。

## 安全边界

- 不执行规格中的代码、HTML、SVG 或 shell 内容。
- 所有文本先转义再进入 Pango markup。
- 所有路径使用 `realpath`/解析后边界检查，拒绝目录穿越和软链接逃逸。
- Sharp 保留输入像素限制，不使用 `unlimited`。
- 不读取 URL，也不发网络请求。
- 不覆盖已有运行目录；同名 `run_id` 已存在时要求显式使用调整流程。
- 写文件使用临时文件加原子 rename，避免中断后留下半个 JSON 或 PNG。
- 不修改 `.env`，项目也不需要 `.env`。

## 实现顺序

1. 使用官方 `init_skill.py` 在 `skills/` 下初始化 `naiyue-cover`，只创建 scripts、references、assets 和 `agents/openai.yaml`。
2. 删除全部初始化占位内容，写最小 `SKILL.md`、两个 references 和 renderer 配置。
3. 建立 `.agents` 与 `.claude` 发现软链接，并验证它们指向同一源目录。
4. 创建 package 文件，固定安装 `sharp@0.35.3`。
5. 先写失败测试：规格严格验证、路径穿越、三种比例布局、输出尺寸、素材熔断。
6. 实现规格验证、文本图层、布局、渲染、输出验证和联系表。
7. 实现 asset attempt guard 与测试。
8. 运行项目检查和全部自动测试。
9. 使用当前奈月参考图生成第一个透明姿势候选，停在 `character-asset-review`。
10. 角色批准后写正式 PNG 和 manifest，完成 L3 接线。
11. 使用用户提供的一篇真实文章和三组真实尺寸完成端到端运行，停在内容卡 Review 和最终联系表 Review。
12. 执行 Skill 双重校验、L1/L2/L3 检查和最终只读审查。

公共格式、配置和接线由主 Agent 串行实现。本项目没有可以在 Spec 未冻结前安全并发的写任务，因此不使用子 Agent。

## 测试路径

### 正常路径

- 一行标题加一个概念。
- 两行标题，普通与强调片段混合。
- 两到三个关键点。
- 三到五步流程。
- 两列对比。
- 同一规格输出 compact、standard、ultrawide 三种代表比例。
- 同一规格运行两次得到相同 PNG SHA-256。

### 错误与边界

- 缺失字段、未知字段、错误类型。
- 没有强调片段、三行标题、空文本或控制字符。
- 图解数量越界、重复 item ID。
- 输出数量越界、尺寸越界、像素超限和比例不支持。
- 文章 hash 不匹配。
- 绝对路径、`..` 和软链接逃逸。
- 缺失字体和中文探针失败。
- 缺失角色、错误 hash、非 PNG、无 alpha 或全透明素材。
- 标题低于最小字号仍无法放入。
- 逻辑区域重叠或越界。
- 第三次素材尝试允许记录，第四次调用在生成前被拒绝。
- 任一单图失败时不生成联系表。

### 人工验收

- 内容卡中的文章结论、标题和重点词准确。
- 奈月脸、头发、眼睛、蝴蝶结、AI 发夹、耳机、麦克风和服装符合参考。
- 三个实际尺寸均保留完整标题、全部图解节点和奈月形象。
- 标题重点在不同尺寸中仍然清楚。
- 联系表可以一眼比较三个版本，不需要逐个打开文件。
- 对一个尺寸做位置调整时，其他已通过尺寸像素 hash 不变。

## 验证命令

实现后必须运行并展示真实输出：

```bash
npm run build
npm test
python3 /Users/zmw/naiyue-skills/skills/naiyue-skill-builder/scripts/quick_validate.py skills/naiyue-cover
python3 /Users/zmw/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/naiyue-cover
rg -n "\\[TODO:|Complete and informative|Structuring This Skill|Replace with the first main section|TODO|TBD" skills/naiyue-cover
```

`npm run build` 对所有 `.mjs` 做语法检查，解析全部项目 JSON，检查必需文件、单一源目录和发现软链接；这是解释型项目的构建检查，不产生编译产物。

Skill 验证还必须逐项证明：

- L1：声明的文件、脚本、配置、软链接和批准资产存在。
- L2：没有 TODO、空函数、占位模板或假数据。
- L3：`SKILL.md` 能到达 references 和 render command；render command 加载配置、manifest、规格、验证器和联系表模块；正式角色素材已被 manifest 引用。

任何一条命令非零，不能声称实现完成。

## 实现所需用户输入

以下输入不阻塞 Spec 审批，但在对应 Build 检查点前必须由用户提供或确认：

1. **角色素材 Review**：如果第一批候选仅根据现有参考图生成，由用户判断是否像奈月；连续三轮失败后，需要用户补充透明立绘或更多角色参考。
2. **端到端真实文章**：由用户提供一篇准备发布的文章正文或本地文件路径，不能用虚构文章代替最终验收。
3. **三个真实输出尺寸**：由用户给出 X、B站和微信公众号本次实际需要的宽高；测试比例不能冒充平台官方规格。

## Change Review 条件

出现以下任一情况必须停下重新确认范围：

- 要求每篇文章实时生成新奈月姿势。
- 要求支持比例小于 1.5、大于 2.5、方图或竖图。
- 要求自动抓取 URL、自动发布或连接平台账号。
- Sharp 无法在目标环境稳定渲染中文，需要更换渲染技术。
- 要求增加 UI、数据库、服务端或多人工作流。
- 要求跳过内容卡、角色资产或最终联系表人工 Review。

## 回退

- 依赖安装失败：删除未提交的 `node_modules` 和 package lock 变更，仓库没有外部状态。
- 渲染技术不成立：保留内容卡格式、规格、角色素材和测试要求，只替换 scripts 实现；需 Change Review。
- 奈月候选不通过：不写入 manifest，回退到已批准素材；若无已批准素材则保持阻塞。
- 整体方向停止：保留 brief、direction、spec 和用户参考图；删除 Skill、依赖、发现链接和运行产物前另行请求用户确认。
- 项目不涉及数据库、生产数据、部署或远程迁移。

## Spec Review 与批准记录

用户已批准本 Spec，并确认新 Skill、代码、配置、测试和运行产物全部归属 `/Users/zmw/naiyue-cover-generator`。允许进入 Build、Verify 和 Review；不授权发布、部署、提交、推送、删除既有资产或切换到需要额外确认的图片生成后备路径。
