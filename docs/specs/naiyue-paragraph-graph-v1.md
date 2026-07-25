# `naiyue-paragraph-graph` V1 Spec

## 状态

`APPROVED`

用户已批准本 Spec。实现阶段必须保持本文件冻结的范围；发现必须超出范围时，先更新 Spec 并重新确认。

## 1. 目标与范围

新增项目级 Skill `naiyue-paragraph-graph`，把用户指定的一段或几段文章内容，转成带奈月形象的横向段落说明图。

V1 只做：

1. AI 从原文识别对象、关系、作者结论和必要证据。
2. AI 在五种图型中选择一种，生成结构化 Visual Card。
3. 用户批准 Visual Card 后，内置 `image_gen` 生成完整段落图。
4. 代码登记真实 artifact，确定性输出用户指定的精确像素，禁止拉伸。
5. AI 检查中文、额外文字/符号、奈月身份、结构和风格。
6. 用户分别批准完整母图和最终尺寸成品。

V1 不是通用制图平台，也不改变已验收的 `naiyue-cover` 公开入口。

## 2. 当前数据流与可复用能力

已通过的最小实验位于：

```text
experiments/naiyue-paragraph-graph/platform-choice-v1/
```

当前真实数据流：

```mermaid
flowchart LR
  A["平台选择段落"] --> B["AI 提炼 decision-map Visual Card"]
  B --> C{"visual-card-review"}
  C --> D["按卡片编写 prompt"]
  D --> E["主风格图 + 奈月 IP"]
  E --> F["内置 image_gen"]
  F --> G["raw.png 1672×941"]
  G --> H["Sharp 等比归一化"]
  H --> I["output-1600x900.png + artifact + AI review"]
```

实验已经证明：

- `decision-map` 能把长比较段落压缩成分叉路线图。
- 奈月可以重画成指向推荐项的姿势，并保持核心身份。
- 规定中文和英文在本次图中全部正确。
- 段落图应使用小题头、18%～24% 的人物和无完整外边框构图。
- 图标里的独立 `$` 说明“允许文字”和“允许语义符号”必须分开。

实验缺少正式 schema、五种图型约束、完整母图 Review、多尺寸管线和最终交付 Review。

`naiyue-cover` V3 已提供并通过 24 个测试的能力：

- 来源、prompt、reference、artifact 和 Review 的 SHA-256 接线。
- 生图前 attempt guard 和不可覆盖的 attempt 快照。
- raw 到 master 的等比归一化。
- 同比例多尺寸派生；不同比例重新生图。
- 精确像素、无横纵拉伸、联系表和最终验证。

封面的固定 3～4 步流程、超大标题、25%～32% 人物、完整外框和平台安全留边不能直接带入段落图。

当前基线：

```text
npm run build -> PROJECT_CHECK_PASS
npm test      -> 24 pass, 0 fail
```

## 3. 目标数据流

```mermaid
flowchart LR
  A["段落 + 精确输出尺寸"] --> B["AI 提取对象、关系、结论和证据"]
  B --> C["选择五种图型之一"]
  C --> D["Visual Card"]
  D --> E{"visual-card-review"}
  E -->|批准| F["graph-spec.json"]
  F --> G["按完全相同宽高比分组"]
  G --> H["prompt + references + attempt guard"]
  H --> I["image_gen 完整生图"]
  I --> J["登记 raw 和精确 master"]
  J --> K["AI 质量检查"]
  K --> L{"full-graph-review"}
  L -->|批准| M["确定性派生精确尺寸"]
  M --> N["outputs + artifacts + validation + contact sheet"]
  N --> O{"final-output-review"}
  O -->|批准| P["COMPLETED_SCOPE"]
```

三个适用的人审门禁都不能由 AI 自评、机械校验或用户沉默代替。

## 4. 五种视觉路由

用户明确指定图型时，以用户指定为准。未指定时，AI 按主要关系选择：

| 原文主要关系 | 图型 |
|---|---|
| “第一步、然后、最后”、操作顺序、因果推进 | `flow` |
| 年份、阶段、前后变化、演进过程 | `timeline` |
| 多个候选、适用人群、怎么选，并且有作者推荐 | `decision-map` |
| 多个候选，主要是客观比较，没有主推荐 | `comparison` |
| 为什么、如何工作、由什么组成、中心概念与部件关系 | `concept-diagram` |

这不是关键词匹配器。冲突时按以下顺序处理：

1. 有明确推荐的多候选内容优先 `decision-map`。
2. 没有推荐的多候选内容使用 `comparison`。
3. 时间变化优先于一般步骤。
4. 操作顺序优先于泛化的“如何工作”。
5. 仍有歧义时，AI在 Visual Card 中写首选图型、理由和主动省略，由用户决定。

## 5. Visual Card 与机器合同

Visual Card 是语义事实源；prompt 是派生产物。

每张 Visual Card 包含：

- 来源路径与 SHA-256。
- `visual_type`、路由理由和一句话传播目标。
- 一个较小题头。
- 2～6 个元素；每个元素有固定 ID、逐字主文字、0～2 条逐字辅助文字、固定 `icon_id` 和结构角色。
- 元素之间的主要关系。
- `decision-map` 的推荐对象和理由。
- 奈月 `pose_id`、可观察的 `pose_intent` 和可选目标元素。
- 允许出现的语义符号。
- 主动省略的信息。
- 输出尺寸与宽高比组。
- “批准 / 修改 / 停止”选项。

类型约束：

| 图型 | 元素约束 |
|---|---|
| `flow` | 3～5 个 `step`；数组顺序即流程顺序 |
| `timeline` | 3～5 个 `milestone`；数组顺序即时间顺序 |
| `decision-map` | 2～5 个候选；恰好一个 `recommended`，其余为 `option` |
| `comparison` | 2～5 个 `peer`；不允许推荐项 |
| `concept-diagram` | 恰好一个 `center`，加 2～5 个 `component` |

Visual Card 改变后，旧 Review 立即失效。

正式运行目录：

```text
runs/naiyue-paragraph-graph/<run-id>/
```

`graph-spec.json` 的核心结构：

```json
{
  "version": 1,
  "run_id": "platform-choice",
  "source": {
    "path": "runs/naiyue-paragraph-graph/platform-choice/source.md",
    "sha256": "64-char-lowercase-hex"
  },
  "visual_card": {
    "path": "runs/naiyue-paragraph-graph/platform-choice/visual-card.md",
    "sha256": "64-char-lowercase-hex"
  },
  "profile_id": "naiyue-whiteboard-paragraph",
  "plan": {
    "visual_type": "decision-map",
    "title": "云端 ComfyUI 怎么选？",
    "communication_goal": "让读者看懂四个平台定位和作者第一次上手的选择",
    "relationship_summary": "四个候选分叉，RunComfy 是作者推荐",
    "elements": [
      {
        "id": "runcomfy",
        "primary_text": "RunComfy",
        "secondary_texts": ["开箱即用", "24GB · 约 $1.75/hr"],
        "icon_id": "workflow-toolbox",
        "role": "recommended"
      }
    ],
    "recommendation_reason": "更适合先把图跑出来",
    "allowed_symbols": ["currency-dollar", "star"],
    "active_omissions": ["不展示模型目录和运维细节"]
  },
  "character": {
    "identity_id": "naiyue",
    "pose_id": "pointing",
    "pose_intent": "奈月从右侧指向 RunComfy",
    "target_element_id": "runcomfy"
  },
  "aspect_groups": [
    {
      "id": "wide-169",
      "master_output_id": "inline-1600x900"
    }
  ],
  "outputs": [
    {
      "id": "inline-1600x900",
      "width": 1600,
      "height": 900,
      "aspect_group_id": "wide-169"
    }
  ]
}
```

示例只展示字段形状；正式平台选择卡仍需包含全部四个候选。

严格规则：

- 拒绝未知/缺失字段、未知图型、icon、pose、role 和 symbol。
- 类型与角色组合必须满足上表。
- `decision-map` 必须有唯一推荐项和非空理由；`comparison` 不得有推荐理由。
- `target_element_id` 为 `null` 或引用现有元素。
- 规定文字由代码按“题头 → 元素主文字 → 元素辅助文字”唯一计算，不重复维护另一份列表。
- `allowed_symbols` 只记录 `$`、星号、勾、警告等容易误判为文字的图标符号；结构箭头、圆圈和线条不计入文字。
- 奈月发夹固有的 `AI` 是身份例外，不进入题头或元素文字。
- output 为 1～6 个；单边 256～4096；V1 只支持 1.5～2.5 的横图。
- 同组比例必须通过整数交叉乘法完全相等；不同比例必须重新生图。

## 6. Visual Profile、Prompt 与职责

不复制奈月 IP、主风格图或基础 profile。新 Skill 直接引用：

```text
skills/naiyue-cover/assets/ip/naiyue.png
skills/naiyue-cover/assets/ip/manifest.json
skills/naiyue-cover/assets/style-references/whiteboard-primary.png
skills/naiyue-cover/references/visual-profiles/naiyue-whiteboard.yaml
```

只新增一个 paragraph overlay，记录差异：

- 小题头。
- 奈月约占 18%～24%。
- 无完整外边框。
- 75%～85% 中等信息密度。
- 按五种图型构图，不固定为封面流程。

Prompt 由“已批准 Visual Card + 基础 profile + paragraph overlay + 奈月身份规则 + 图型构图规则 + 精确文字/符号合同 + 负面约束”组成。

共同生图规则：

- 完整生成纸张、题头、文字、图标、箭头、奈月和装饰。
- 规定文字逐字出现，不增加标签、伪文字、Logo、签名或水印。
- 允许符号只能作为图标语义出现。
- 奈月依据 identity reference 重画姿势，保持核心身份。
- 保持暖米白、炭黑、珊瑚粉和少量青色。
- 禁止企业蓝 PPT、Dashboard、矩形卡片墙、玻璃、3D、糖果色和大面积空白。
- 每个宽高比组最多一次初始生成加一次定向修正；第二次仍失败则停止。

职责：

- AI：提炼语义、选择图型、写 Visual Card、选择图标/姿势、编写真实 prompt、调用 imagegen、做图片语义检查。
- 代码：校验 schema/path/hash/尺寸/比例，计算规定文字，登记真实 artifact，等比派生，生成 validation 和 contact sheet。
- 人：批准 Visual Card、完整母图和最终输出。

V1 让新 Skill 依赖同项目的 `naiyue-cover` 共享视觉资源，不搬迁已验收资产。这样只有一份 IP、风格图、基础 profile 和身份 hash；代价是新 Skill 不能脱离本项目单独复制运行。只有出现第三个视觉 Skill或确需独立分发时，再提取项目级共享视觉包。

## 7. 运行产物与修改范围

每个 run 保存：

```text
source.md
visual-plan-prompt.md
visual-card.md
graph-spec.json
graph-attempts.json
reviews/visual-card.json
aspect-groups/<id>/{prompt,references,raw,master,artifact,ai-review,user-review}
aspect-groups/<id>/attempts/attempt-<n>/
outputs/<output-id>.png
artifacts/<output-id>.json
references.json
validation.json
contact-sheet.png
reviews/final-output.json
```

`raw.png` 必须是内置 `image_gen` 返回的真实 artifact。

预计新增：

- `skills/naiyue-paragraph-graph/` 下的 `SKILL.md`、`agents/openai.yaml`、运行配置。
- `references/` 下的 workflow、formats、visual vocabulary、paragraph profile overlay、两个 prompt 模板和 quality rubric。
- 四个 CLI：attempt guard、master 登记、尺寸输出、run 验证。
- 三个内部模块：配置加载、spec 校验、artifact/尺寸管线。
- 三个测试：schema、artifact、端到端 CLI。
- `.agents/skills/` 与 `.claude/skills/` 的同名发现软链接。

预计修改：

- `skills/naiyue-cover/scripts/check-project.mjs`：让项目构建同时检查新 Skill 的必需文件、脚本行数、初始化残留和发现软链接。

复用但不改：

- `naiyue-cover` 的 IP、manifest、风格图、基础 profile、V2/V3 API 和测试。
- 已测试的 attempt、原子写入、hash、错误和 contact sheet 工具。
- `package.json` 与依赖版本。

如果实现必须超出上述范围，先更新本 Spec 并重新确认。

## 8. Builder 模板取舍

`naiyue-skill-builder` 当前只有“证据门禁式调研”模板。它与本任务只共享结构化事实源、人工门禁和确定性校验，调研发现与证据结论并不是本 Skill 的主流程。

V1 不强套该模板；从官方 `skill-creator` 最小结构开始，以已验收的 `naiyue-cover` 为同项目参考。等出现第二个同类视觉生成 Skill 后，再考虑提炼视觉模板。

## 9. 验证与真实验收

机械测试覆盖：

- 五种合法图型及各自数量、角色和推荐约束。
- 未知字段/枚举、路径逃逸、Review 缺失或过期。
- 规定文字的唯一计算和文字/符号分离。
- attempt、prompt/reference/raw/master 的 hash 接线与不可覆盖快照。
- 同比例多尺寸精确输出、重复运行 hash 相同、无横纵拉伸。
- 近似但不完全相同比例不能同组，跨比例不能复用 master。
- 没有 `full-graph-review` 不能输出；没有最终 Review 不能完成。

AI review 必须记录 expected/observed/unexpected text、allowed/observed/unexpected symbols、全部奈月 identity traits、pose intent、图型与元素、推荐关系、profile 和 defects。

实现完成后，用当前“四个平台怎么选”原文建立正式 `decision-map` run：

1. 重新生成正式 Visual Card，停在 `visual-card-review`。
2. 用户批准后生成真实母图，停在 `full-graph-review`。
3. 用户批准后输出 `1600 × 900`，停在 `final-output-review`。
4. 用户最终批准后，才把 V1 描述为验收通过。

完成命令：

```bash
npm run build
npm test
python3 /Users/zmw/naiyue-skills/skills/naiyue-skill-builder/scripts/quick_validate.py skills/naiyue-paragraph-graph
python3 /Users/zmw/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/naiyue-paragraph-graph
rg -n "\\[TODO:|Complete and informative|Structuring This Skill|Replace with the first main section|TODO|TBD" skills/naiyue-paragraph-graph
```

同时验证 L1 文件存在、L2 无占位/假 artifact、L3 Skill 能实际到达 imagegen、三个 Review、artifact 登记、精确尺寸和最终校验。

## 10. V1 非目标

- Markdown 自动扫描/写回、整篇批量处理、自动发布。
- 品牌搜索、价格联网更新或外部事实补全。
- 平台截图 calibration、安全留边或裁切模拟。
- 方图、竖图或比例 1.5～2.5 之外的图片。
- Web UI、数据库、服务、队列或无人值守模式。
- 确定性关键词分类器。
- 迁移或复制现有奈月 IP 与基础 profile。
- 修改 `.env`、提交、推送、发布、删除旧代码或清理实验。
