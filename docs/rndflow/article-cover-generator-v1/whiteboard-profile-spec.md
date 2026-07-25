# 奈月手绘知识白板封面 V1 优化 Spec

状态：已于 2026-07-22 获用户批准，按本文实现  
目标 Skill：`skills/naiyue-cover`  
暂定 profile ID：`naiyue-whiteboard`（本 Spec 获批后锁定）

## 1. 目标与边界

把现有“企业蓝背景 + 大标题 + PPT 流程框 + 奈月贴图”改成稳定的个人封面语言：暖米白纸张、炭黑手绘线、珊瑚粉主强调、少量耳麦青、一个标题层级、3～4 个线稿流程图标，以及作为讲解者参与内容表达的奈月。允许使用原始 IP 作为身份参考生成新的奈月姿势，但最终中文文字、白板图形、布局和精确尺寸仍由确定性代码完成。

本次只优化文章封面的视觉规划、确定性渲染、平台安全区和生成后检查；不增加 ASCII replace、Markdown 扫描与写回、多模式路由、自动发布、品牌搜索或批量任务。

## 2. 当前事实与数据流

当前实现没有独立 prompt 文件，也没有普通封面 `image_gen` 调用。AI 在对话中理解文章并写内容卡和 `cover-spec.json`，代码直接在用户要求的最终像素尺寸上绘制 SVG/Pango 图层，再用 Sharp 合成奈月 PNG。

```mermaid
flowchart LR
  A["文章或 brief + width/height"] --> B["AI 提炼标题和图解"]
  B --> C["article.md + content-card.md"]
  C --> D{"content-card-review"}
  D -->|批准| E["cover-spec.json V1"]
  E --> F["spec/path/hash/font/角色校验"]
  F --> G["按最终尺寸计算 title/diagram/character 盒"]
  G --> H["蓝色几何 SVG 背景"]
  G --> I["Pango 白黄标题 + 重阴影"]
  G --> J["矩形流程框 + 箭头 + 标签"]
  G --> K["等比缩放 presenting.png"]
  H --> L["Sharp 合成最终 PNG"]
  I --> L
  J --> L
  K --> L
  L --> M["尺寸/边界/节点/角色 ID 校验"]
  M --> N["outputs + validation.json + contact-sheet.png"]
  N --> O{"final-cover-review"}
```

当前可复用能力：

- 文章和角色 SHA-256、项目内路径与透明 PNG 校验。
- `render.mjs --spec ...` CLI、严格 JSON schema 和结构化错误。
- Pango 中文文字渲染与字号适配。
- Sharp 等比缩放、合成、精确像素输出和原子写入。
- 布局逻辑盒、语义节点完整性报告和联系表。
- 内容卡与最终视觉的人工 Review 门禁。

当前缺口：

- `default-blue` 主题与布局规则混在 `renderer.json`，没有独立 visual profile。
- 没有封面规划 prompt、固定图标 ID、姿势 ID 或核心视觉隐喻字段。
- 没有平台 preset、真实安全区、脸部锚点或裁切预览。
- 没有原始 renderer artifact、输入 reference 清单或固定质量 rubric。
- 机械校验只证明元素在画布内，不能证明标题、脸和核心概念位于裁切安全区。

## 3. 目标数据流

后续采用“姿势生图 + 确定性封面合成”的混合路线。`cover.md` 负责让 AI 输出结构化 cover plan；只有当所需姿势或版式比例族没有已批准素材时，才调用内置 `image_gen` 生成无背景、无正文文字的奈月姿势候选。整张封面、中文标题、流程图标、白板背景和最终尺寸不交给图片模型。

```mermaid
flowchart LR
  A["文章或 brief + platform + width/height"] --> B["加载 visual profile / platform preset / 图标与姿势目录"]
  B --> C["保存填充后的 prompt.md"]
  C --> D["AI 生成内容卡和结构化 cover plan"]
  D --> E{"content-card-review"}
  E -->|批准| F{"已有兼容 pose variant?"}
  F -->|否| G["attempt guard + pose prompt + 原始 IP reference"]
  G --> H["内置 image_gen 生成纯色背景候选"]
  H --> I["保存 raw artifact + 去色键 + alpha 校验"]
  I --> J{"character-asset-review"}
  J -->|批准| K["登记 approved pose variant"]
  F -->|是| L["选择 approved pose variant"]
  K --> L
  L --> M["cover-spec.json V2"]
  M --> N["按每个最终尺寸独立排版"]
  N --> O["白板背景 + 真实中文 + 固定图标"]
  N --> P["奈月 pose variant + 手势锚点"]
  O --> Q["Sharp 确定性合成"]
  P --> Q
  Q --> R["layer artifact + 最终 PNG + 裁切预览"]
  R --> S["quality validation + contact sheet"]
  S --> T{"final-cover-review"}
```

每个输出直接按最终 `width × height` 绘制，不先做另一比例的整图再拉伸。相同姿势和相同版式比例族可以复用同一个已批准透明姿势，并做等比缩放与重新排版；不同安全区、宽高比或手势关系无法兼容时，生成新的 pose variant，而不是裁切固定整图。外部 PNG 只能使用保持比例的 `fit: inside/cover`，禁止非等比缩放。

## 4. Cover plan / `cover-spec.json` V2

保留公开 CLI：

```bash
node skills/naiyue-cover/scripts/render.mjs --spec runs/<run-id>/cover-spec.json
```

V1 schema 无法表达 profile、platform、核心隐喻、固定 icon 和 pose，因此规格升级到 V2；这是本次唯一必要的接口变更。旧运行文件保留但不自动覆盖或迁移。

```json
{
  "version": 2,
  "run_id": "article-slug",
  "source": {
    "article_path": "runs/article-slug/article.md",
    "article_sha256": "64-char-lowercase-hex"
  },
  "profile_id": "naiyue-whiteboard",
  "title": {
    "lines": [
      {
        "segments": [
          { "text": "让 Skill", "emphasis": false },
          { "text": "自己证明自己", "emphasis": true }
        ]
      }
    ]
  },
  "core_concept": {
    "summary": "用受约束的循环验证功能声称",
    "metaphor_id": "evidence-loop"
  },
  "flow": {
    "items": [
      { "id": "claims", "icon_id": "clipboard-check", "label": "提取声称" },
      { "id": "review", "icon_id": "human-review", "label": "人工确认" },
      { "id": "test", "icon_id": "sandbox-test", "label": "循环实测" },
      { "id": "verdict", "icon_id": "evidence-verdict", "label": "证据结论" }
    ]
  },
  "character": {
    "identity_id": "naiyue",
    "pose_id": "presenting"
  },
  "outputs": [
    {
      "id": "cover-1920x1080",
      "platform_id": "custom-landscape",
      "width": 1920,
      "height": 1080,
      "pose_variant_id": "presenting-standard-v1"
    }
  ]
}
```

约束：

- 标题 1～2 行，只有一个标题簇；不生成第二组同级大标题。
- 流程固定 3～4 步；`icon_id` 必须来自内置白名单。
- `label` 是事实与可访问性字段，默认不绘制长标签；profile 决定是否显示短标签。
- `metaphor_id`、`icon_id`、`pose_id` 都是有限枚举，AI 不能提交任意 SVG、颜色、坐标或文件路径。
- `pose_variant_id` 必须指向已完成人工 Review 的正式资产；没有兼容 variant 时先走角色素材流程，不能直接渲染未批准候选。
- `platform_id` 选择安全区和裁切预览；最终尺寸始终以用户提供的 `width/height` 为机械事实源。
- 抖动 seed 由代码根据 `run_id + profile version + output id` 推导，同一规格重渲染必须逐字节稳定。

## 5. Visual profile、平台与 IP

`references/visual-profiles/naiyue-whiteboard.yaml` 是视觉语言的单一来源：

- 暖米白背景与轻纸纹。
- 炭黑正文和线条。
- 珊瑚粉唯一主强调色。
- 耳麦青只作第二强调色。
- 黄色只表达状态，不参与大标题。
- 禁止企业蓝渐变、重阴影、PPT 矩形、Dashboard 卡片、糖果粉、石油绿/橙棕主配色、3D、玻璃、发光粒子和随机几何背景。
- 标题使用现有可控中文粗体字形；代码用固定 seed 的粗糙墨迹 mask、轻微错位笔触、多笔触下划线和小角度旋转形成马克笔感。文字内容仍由 Pango 真实字形提供，V1 不引入未经授权的第三方字体文件。

`references/platform-presets.yaml` 只保存比例提示、normalized safe area 和 preview crop，不把平台默认尺寸当权威。无平台名时使用 `custom-landscape`；所有 preset 至少保留左右 8%、上下 10% 的裁切风险边距，具体平台可以更保守。

`assets/ip/naiyue.png` 使用用户已确认的原始透明 PNG，作为身份事实源与每次角色生成的必带 reference，不要求所有封面都直接合成这一个姿势。profile/manifest 固定：

- 原图 SHA-256 与 alpha 校验。
- 双马尾、粉色蝴蝶结、AI 发夹、青色耳麦与麦克风、绿色眼睛、白色水手服、粉色领巾、原始发色和服装颜色等核心身份规则。
- 不允许为了适配 profile 改变服装、蝴蝶结、领巾、发色、耳麦或发夹。

正式姿势素材存放在 `assets/ip/poses/<pose-id>/`。每个 pose variant 在 manifest 中记录：

- `pose_id`、`variant_id`、文件 SHA-256 和来源 reference SHA-256。
- 适用的 layout family，例如 `standard`、`ultrawide` 或 `compact`。
- 脸部 normalized bounding box、可见身体范围和手势锚点。
- image generation prompt SHA-256、原始 artifact 路径和人工批准状态。
- 核心身份检查结论。

姿势生成规则：

- 使用内置 `image_gen`，把 `assets/ip/naiyue.png` 明确标为身份 reference，而不是可随意改变的风格参考。
- 生成内容仅包含奈月姿势；背景使用完全平坦的色键，不生成标题、流程、平台标识、随机字母或水印。唯一允许的字母是身份组成中的 `AI` 发夹。
- 默认先走内置工具与色键去除；复杂头发导致透明边缘无法通过时停止并询问，不能静默切换到需要 API Key 的 CLI 原生透明路径。
- 同一身份或姿势缺陷受现有三次 attempt guard 保护；每次只修正明确问题并保留其他已接受特征。
- 机械校验只证明 PNG、alpha、边缘、尺寸和 hash；AI 对照检查与用户 `character-asset-review` 才能判断脸、眼睛、头发、配饰、服装和手是否正确。

人物参与内容表达的机制：流程或核心隐喻与该 variant 的手势锚点对齐，并用手绘引导线连接手掌和关键概念；不是把人物孤立贴在右下角。

## 6. 渲染阶段

1. **内容规划**：文章、标题、核心概念、3～4 步、固定 icon ID 和 pose intent；保留内容卡 Review。
2. **姿势解析**：按输出比例与安全区归并 layout family，优先查找兼容的已批准 pose variant。
3. **姿势生成（按需）**：没有兼容 variant 时调用内置 `image_gen`，保存 prompt、reference 和 raw artifact，去色键并停在角色 Review。
4. **输入与配置校验**：规格、profile、preset、已批准 pose variant、字体、固定枚举和 hash。
5. **安全区布局**：标题左上，流程左下，人物右侧 25%～32%；标题、脸和核心概念必须完全落入 preset 安全区。
6. **纸张与标题层**：暖米白底、低对比纸纹、手绘边框、Pango 真实中文和珊瑚粉马克笔笔触。
7. **内容视觉层**：一个核心隐喻；3～4 个固定黑色线稿图标横向连接，不画密集流程框。
8. **IP 层**：已批准 pose variant 等比合成，根据手势锚点与概念互动。
9. **artifact 与交付层**：保存 layer artifact、最终 PNG、crop preview、安全区 overlay、`validation.json` 和联系表。

## 7. AI 与确定性代码的职责

| AI 决定 | 代码决定 |
|---|---|
| 从文章提炼标题与强调片段 | 标题真实字形、字号适配、坐标与安全区 |
| 一句话核心概念 | profile 颜色、纸纹、笔触、线宽和层级 |
| 从白名单选择一个隐喻 ID | 隐喻与图标的固定 SVG 语法 |
| 选择 3～4 个步骤及对应 icon ID | 图标尺寸、箭头、抖动 seed 和排布 |
| 选择 pose intent；按缺口提出新姿势生成 prompt | 原始 IP reference、attempt 计数、已批准 variant、等比变换、脸/手势锚点 |
| 说明主动省略内容 | width/height、crop、PNG 编码和文件写入 |

AI 不决定像素尺寸、任意颜色、任意坐标、任意文件路径、自由 SVG 或是否通过质量门禁。图片模型不生成中文标题、流程标签、图标、白板背景或最终封面。

## 8. 运行产物

```text
runs/<run-id>/
├── article.md
├── prompt.md
├── content-card.md
├── cover-spec.json
├── references.json
├── character-candidates/
│   └── <issue-id>/attempt-<n>/
│       ├── prompt.md
│       ├── references.json
│       ├── raw.png
│       ├── candidate.png
│       └── validation.json
├── artifacts/
│   └── <output-id>-layers.json
├── outputs/
│   └── <output-id>.png
├── previews/
│   ├── <output-id>-crop.png
│   └── <output-id>-safe-area.png
├── validation.json
└── contact-sheet.png
```

角色姿势生成必须保存内置 `image_gen` 返回的真实 `raw.png`，不能用本地替代图冒充；去色键后的 `candidate.png` 是派生产物。角色 prompt、reference 路径与 hash、attempt 记录和人工结论一起保留。`prompt.md` 是真实的 cover planning 输入，`*-layers.json` 是最终确定性封面合成的真实 renderer artifact。

## 9. 质量检查

机械检查写入 `validation.json`：

1. PNG 尺寸与用户 `width/height` 完全一致。
2. 所有 raster 变换使用同一缩放因子；没有横向/纵向独立拉伸。
3. 最终标题与可选短标签由 Pango 绘制，render report 中的字符串必须与批准规格逐字一致；确定性渲染器不能绘制清单外的额外文字。
4. 标题实际像素盒、奈月脸部盒、核心概念盒和流程图标盒位于 platform safe area。
5. 最终合成引用的 pose variant 必须在 manifest 中 `reviewed: true`，文件 hash 匹配，并能追溯到原始 IP reference、generation prompt 和 raw artifact。
6. layer artifact 只包含 profile 允许的颜色与 primitive；没有旧蓝色主题、渐变、多层重阴影或矩形卡片。
7. 人物宽度占画布 25%～32%，流程 3～4 步，标题 1～2 行，构图逻辑占用目标为安全区的 75%～85%。
8. crop preview 与 safe-area overlay 存在且尺寸/裁切矩形与 preset 一致。
9. 同一规格重渲染的 SHA-256 一致。

AI 对照检查和人工检查保留：姿势候选中除 `AI` 发夹外是否出现随机字母、数字或水印；标题是否有传播力；隐喻是否贴合文章；奈月脸与核心身份是否准确；姿势与内容是否自然互动；整体是否像个人知识笔记；是否过于幼稚或过于规整。机械检查不能将这些项目标记为最终接受。

同一篇文章的独立验收运行必须做两次：使用两个相互独立的 run 重新产出 cover plan，并各自触发一次新的奈月姿势候选生成；两张都必须通过固定 rubric 和角色 Review，再分别交给用户做最终 Review，不能生成多张后只挑最好的一张。多比例能力还要用至少两个 layout family 的测试 fixture 验证；实际视觉验收尺寸以用户提供为准。

发现缺陷时只允许按明确类别定向修复一次：`title`、`safe-area`、`icon/metaphor`、`character-placement` 或 `profile-style`。修复不得改变未被指出的问题；第二次仍失败则停止并报告，不无限重生。

## 10. 文件范围

新增正式资源：

- `skills/naiyue-cover/assets/ip/naiyue.png`
- `skills/naiyue-cover/assets/ip/manifest.json`
- `skills/naiyue-cover/assets/ip/poses/<pose-id>/<variant-id>.png`（只有人审批准后进入）
- `skills/naiyue-cover/assets/style-references/whiteboard-primary.png`
- `skills/naiyue-cover/assets/style-references/whiteboard-grid.png`
- `skills/naiyue-cover/assets/style-references/whiteboard-tech.png`
- `skills/naiyue-cover/assets/style-references/whiteboard-negative-color.png`
- `skills/naiyue-cover/references/visual-profiles/naiyue-whiteboard.yaml`
- `skills/naiyue-cover/references/prompt-templates/cover.md`
- `skills/naiyue-cover/references/prompt-templates/character-pose.md`
- `skills/naiyue-cover/references/platform-presets.yaml`
- `skills/naiyue-cover/references/quality-rubric.md`
- `skills/naiyue-cover/scripts/lib/config-loader.mjs`
- `skills/naiyue-cover/scripts/lib/whiteboard-svg.mjs`
- `skills/naiyue-cover/scripts/lib/crop-preview.mjs`
- `skills/naiyue-cover/scripts/validate-character.mjs`
- `skills/naiyue-cover/scripts/validate-run.mjs`
- 对应的 profile、crop、quality/validation 测试文件。

修改现有能力：

- `SKILL.md`、`agents/openai.yaml`、`references/workflow.md`、`references/formats.md`
- `assets/renderer.json`
- `scripts/render.mjs`、`scripts/check-project.mjs`
- `scripts/lib/spec-validator.mjs`、`layout.mjs`、`text-layer.mjs`、`renderer.mjs`、`output-validator.mjs`、`contact-sheet.mjs`
- `tests/helpers.mjs` 以及现有 spec、layout、render 测试。
- `package.json` / `package-lock.json`：增加 `yaml`。已核验当前 `yaml@2.9.0` 无声明的运行依赖，解包约 686 KB；Node 标准库不解析 YAML，因此这是唯一计划新增的运行依赖。

保留现有角色生成 attempt guard 并接入新姿势流程。旧 `assets/characters/presenting.png` 和 `characters/manifest.json` 暂不删除；实现时把已批准姿势迁入新的 IP manifest 后仍保留旧文件，除非用户另行批准清理。

## 11. 验证命令与完成条件

```bash
npm run build
npm test
python3 /Users/zmw/naiyue-skills/skills/naiyue-skill-builder/scripts/quick_validate.py skills/naiyue-cover
# 再运行当前宿主官方 skill-creator quick validation
node skills/naiyue-cover/scripts/render.mjs --spec runs/<acceptance-run>/cover-spec.json
node skills/naiyue-cover/scripts/validate-character.mjs --candidate runs/<acceptance-run>/character-candidates/<issue-id>/attempt-<n>/candidate.png
node skills/naiyue-cover/scripts/validate-run.mjs --run <acceptance-run>
```

完成前必须满足：

- 所有旧测试与新测试通过，构建 0 错误。
- L1：声明的 profile、preset、原始 IP、已批准 pose variant、参考图、prompt、rubric、脚本和测试存在。
- L2：没有 TODO、空实现或占位素材。
- L3：SKILL 可到达 content prompt、character prompt、profile、preset 和角色 Review；render 实际加载已批准 variant，validator 实际检查 image_gen artifact、renderer artifact 与安全区。
- 使用用户提供的文章做两次独立验收运行，两张均通过固定 rubric。
- 最终 visual profile、IP 原图、两次独立生成的奈月候选和两张验收图由用户人工确认后，才能描述为本次优化完成。

## 12. 明确不做

- 不调用 `image_gen` 生成整张封面、中文标题、流程标签、固定图标或白板背景；只允许按需生成奈月透明姿势候选。
- 不引入 ASCII replace、Markdown 扫描/写回、内容图模式或批处理。
- 不查询品牌、不下载图标、不自动发布。
- 不增加竖图、方图、任意布局编辑器、主题市场或 profile 管理 UI。
- 不修改 `.env`，不提交、不推送、不发布、不删除旧资产。
