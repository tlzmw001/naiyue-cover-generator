# 奈月文章封面 V3：整图生图与确定性平台适配 Spec

## 状态

`APPROVED`

本文件把已经通过的视觉、姿势、尺寸和安全留边实验固化为实现合同。用户已批准本 Spec，可以按冻结范围实现；超出第 13 节的修改仍需先更新 Spec 并重新确认。

## 1. 目标

把当前“AI 规划内容 + 透明人物姿势 + 代码绘制整张封面”的 V2 流程，升级为：

1. AI 从文章生成经过人工确认的结构化内容卡。
2. 内置 `image_gen` 按宽高比族生成完整封面母图，包括准确标题、奈月、手绘流程、纸张、边框和装饰。
3. 代码只负责 artifact 登记、等比归一化、精确像素、多尺寸派生、平台裁切预览、安全留边和机械校验。
4. 图片中的标题、奈月身份、姿势、风格和整体视觉继续由 AI 对照检查与用户人工 Review 决定。

V3 只解决稳定的个人文章封面生产，不增加发布、批处理、编辑器或多主题系统。

## 2. 已锁定的产品与实验结论

以下内容不在实现阶段重新讨论：

- 主风格是“奈月手绘知识白板”：暖米白纸张、炭黑粗糙线条、珊瑚粉主强调、少量青色、中等信息密度。
- 标题、边框、箭头、图标、人物和纸张必须属于同一套手绘语言。
- 奈月位于右侧并通过朝向、手势或引导关系参与内容表达。
- 标题是一个 1～2 行的标题簇；流程为 3～4 个无长标签的简单语义图形。
- 不使用企业蓝渐变、PPT 流程框、Dashboard 卡片、重阴影、玻璃拟态、光滑 3D、糖果色或大面积空白。
- 确定性代码标题虽然文字可靠，但没有达到用户认可的参考图质感，因此不作为 V3 默认标题路线。
- 两张独立的 `image_gen` 标题候选均已通过用户视觉 Review，证明图片模型可以达到目标标题质感，但不能证明每次文字天然正确。
- `pointing` 新姿势、约 1.91:1 的重新构图，以及同一比例母图派生 `1200 × 628` 和 `600 × 314` 已通过最小实验。
- 严格安全区不能只靠 prompt 保证；首次生成和一次定向修正都可能越线。
- 把完整封面等比缩进平台可见框、外围只补暖米白纸张的方案已通过用户视觉 Review。
- 安全留边后的外围不能出现第二圈边框、胶带、装饰、标题、人物或语义内容。

## 3. 当前 V2 数据流

```mermaid
flowchart LR
  A["文章或 brief + platform + width/height"] --> B["AI 生成 prompt.md 与内容卡"]
  B --> C{"content-card-review"}
  C -->|批准| D["cover-spec.json V2"]
  D --> E["按比例选择 layout family"]
  E --> F{"已有兼容且人审的透明 pose variant?"}
  F -->|否| G["image_gen 生成纯色背景人物候选"]
  G --> H["去色键、alpha 与 hash 校验"]
  H --> I{"character-asset-review"}
  I -->|批准| J["登记 pose manifest"]
  F -->|是| K["选择 pose variant"]
  J --> K
  K --> L["Pango 中文 + SVG 图标/箭头/纸张"]
  L --> M["Sharp 合成完整封面"]
  M --> N["尺寸、安全区与接线校验"]
  N --> O["裁切预览 + 联系表"]
  O --> P{"final-cover-review"}
```

当前链路的机械文字可靠，但人物、标题和手绘内容来自不同渲染体系；代码标题与参考图质感存在已被用户证实的差距。

## 4. V3 目标数据流

```mermaid
flowchart LR
  A["文章或 brief + 明确输出尺寸"] --> B["结构化内容卡"]
  B --> C{"content-card-review"}
  C -->|批准| D["cover-spec.json V3"]
  D --> E["按完全相同宽高比划分 aspect group"]
  E --> F["生成真实 cover prompt 与 reference 清单"]
  F --> G["attempt guard"]
  G --> H["内置 image_gen 生成完整母图"]
  H --> I["登记 raw artifact 并等比归一化为 master.png"]
  I --> J["AI 检查标题、额外文字、身份、姿势与风格"]
  J --> K{"full-cover-review"}
  K -->|批准| L["同一比例族等比派生精确尺寸"]
  L --> M{"输出需要证据化平台裁切适配?"}
  M -->|否| N["直接输出精确尺寸 PNG"]
  M -->|是| O["加载已批准平台 calibration"]
  O --> P["完整封面缩入 visible crop"]
  P --> Q["外围补纸张纹理，无第二边框或内容"]
  N --> R["生成 artifact、预览与机械报告"]
  Q --> R
  R --> S{"final-output-review"}
  S -->|批准| T["COMPLETED_SCOPE"]
```

不同宽高比必须建立不同 `aspect_group` 并重新生成或重构母图。只有完全相同宽高比的输出可以共享一张已批准母图。

## 5. 事实源与责任边界

| 事实 | 唯一来源 | 不能替代它的内容 |
|---|---|---|
| 文章事实 | `article.md` + SHA-256 | 模型常识、示例文章 |
| 标题、重点、流程、姿势意图 | 已批准 `content-card.md` 与 V3 spec | 生图结果中的猜测 |
| 视觉语言 | `naiyue-whiteboard.yaml` +主参考图 | 临时 prompt 自由配色 |
| 奈月身份 | `assets/ip/naiyue.png` + hash +核心身份规则 | 已生成封面中的人物 |
| 最终像素 | 每个 output 的 `width` / `height` | 平台名、模型原始尺寸 |
| 母图像素 | `raw.png` 与归一化 `master.png` 的 hash | 本地替代图或聊天缩略图 |
| 平台可见范围 | 用户截图派生且已人工批准的 calibration | 通用平台经验、V2 估算 safe area |
| 最终接受 | 与产物 hash 绑定的人工 Review | 机械校验或 AI 自评 |

### 5.1 AI 决定

- 从文章提炼标题、重点片段和一句话核心概念。
- 选择 3～4 个流程步骤及固定 `icon_id`。
- 选择 `pose_id` 和可观察的 `pose_intent`。
- 为每个宽高比族填充真实封面 prompt。
- 调用内置 `image_gen`。
- 对照标题事实源、身份原图、风格参考和 rubric 形成结构化 AI 检查结论。
- 分析用户提供的平台截图并提出 `visible_crop` calibration 候选。

### 5.2 代码决定

- 路径、hash、字段、枚举、尺寸、像素上限和宽高比合法性。
- 哪些输出属于完全相同的宽高比族。
- 保存真实 prompt、reference 清单、raw artifact 和派生关系。
- 使用单一缩放因子归一化与派生图片，禁止横纵独立拉伸。
- 输出最终精确 `width × height`。
- 根据已批准 calibration 生成安全留边、裁切 overlay 和模拟可见结果。
- 外围只绘制 profile 的暖米白纸张纹理。
- 生成 validation、artifact manifest 和联系表。

### 5.3 人决定

- `content-card-review`：标题、流程、隐喻和姿势意图。
- `full-cover-review`：逐字标题、额外文字、奈月身份、手、姿势、构图和风格。
- `platform-calibration-review`：截图对应的具体平台、页面、设备条件和可见框。
- `final-output-review`：精确尺寸成品、平台裁切结果和安全留边后的传播效果。

## 6. V3 `cover-spec.json`

V3 继续使用 `cover-spec.json` 文件名，但使用独立 CLI；V2 CLI 和 V2 schema 保留。

```json
{
  "version": 3,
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
          { "text": "让 ", "emphasis": false },
          { "text": "Skill", "emphasis": true }
        ]
      },
      {
        "segments": [
          { "text": "自己证明自己", "emphasis": false }
        ]
      }
    ]
  },
  "core_concept": {
    "summary": "让 Skill 通过审阅、实测和证据验证声称",
    "metaphor_id": "evidence-loop"
  },
  "flow": {
    "items": [
      { "id": "claims", "icon_id": "clipboard-check", "meaning": "声称清单" },
      { "id": "review", "icon_id": "human-review", "meaning": "人工审阅" },
      { "id": "test", "icon_id": "sandbox-test", "meaning": "沙箱实测" },
      { "id": "verdict", "icon_id": "evidence-verdict", "meaning": "证据结论" }
    ]
  },
  "character": {
    "identity_id": "naiyue",
    "pose_id": "pointing",
    "pose_intent": "奈月从右侧用食指指向最后一个证据结论图形"
  },
  "aspect_groups": [
    {
      "id": "wide-191",
      "master_output_id": "x-1200x628"
    }
  ],
  "outputs": [
    {
      "id": "x-1200x628",
      "platform_id": "x-landscape",
      "width": 1200,
      "height": 628,
      "aspect_group_id": "wide-191",
      "adaptation": {
        "mode": "none"
      }
    },
    {
      "id": "x-600x314",
      "platform_id": "x-landscape",
      "width": 600,
      "height": 314,
      "aspect_group_id": "wide-191",
      "adaptation": {
        "mode": "evidence-safe-padding",
        "calibration_path": "runs/article-slug/calibrations/x-feed/calibration.json"
      }
    }
  ]
}
```

严格规则：

- 拒绝未知或缺失字段。
- 沿用现有安全 ID、标题、流程、像素总量和横向比例限制；V3 单边最小值配置为 256，以覆盖已验证的 `600 × 314`，V2 的 320 下限不变。
- 标题 1～2 行，每行 1～4 个片段，至少一个 `emphasis: true`。
- `flow.items` 为 3～4 个；`icon_id` 和 `metaphor_id` 使用现有白名单。
- `character.identity_id` 必须是 hash-pinned 且人审的 `naiyue`。
- `pose_id` 是语义 ID；V3 不要求存在透明 pose variant。
- 每个 output 必须只属于一个 `aspect_group`。
- `master_output_id` 必须引用同组 output。
- 同组所有 output 的比例必须通过整数交叉乘法完全相等；比例不同即使视觉接近也必须拆组。
- `adaptation.mode` 只允许 `none` 或 `evidence-safe-padding`。
- `evidence-safe-padding` 必须引用本次 run 内已批准且平台匹配的 calibration。
- `width` 和 `height` 始终是最终上传图的机械事实源。

## 7. 平台 calibration

V3 不把当前 `platform-presets.yaml` 中的估算 safe area 当作真实平台裁切证据。preset 只保留平台 ID、比例提示和 prompt 构图提示。

用户提供真实上传截图后，AI 分析并建立：

```text
runs/<run-id>/calibrations/<calibration-id>/
├── source.png
├── calibration.json
└── review.json
```

`calibration.json`：

```json
{
  "version": 1,
  "id": "bilibili-desktop-upload-preview",
  "platform_id": "bilibili-landscape",
  "surface_id": "desktop-upload-preview",
  "source": {
    "path": "runs/article-slug/calibrations/bilibili-desktop-upload-preview/source.png",
    "sha256": "64-char-lowercase-hex",
    "width": 1600,
    "height": 900
  },
  "sample_upload": {
    "width": 1200,
    "height": 628
  },
  "visible_crop": {
    "left": 0.08,
    "top": 0.10,
    "right": 0.92,
    "bottom": 0.90
  },
  "basis": "visual-analysis-of-user-platform-screenshot",
  "notes": "只适用于记录的平台页面与设备条件"
}
```

`review.json` 必须包含：

- `checkpoint: platform-calibration-review`
- `status: approved`
- calibration 的项目内路径和 SHA-256
- 用户确认的平台、surface 和适用条件
- 审核时间

约束：

- `visible_crop` 使用最终上传图坐标系的 0～1 normalized 边界。
- `left < right`、`top < bottom`，并且全部位于 `[0, 1]`。
- `sample_upload` 与引用它的 output 必须是完全相同宽高比。
- 一个截图只证明一个明确的 platform/surface/device context，不能自动泛化到整个平台。
- 没有真实截图或没有人工批准时，V3 可以生成普通成品和提示性预览，但不能声称平台裁切已保证，也不能启用 `evidence-safe-padding`。

## 8. 完整母图生成与 artifact 合同

每个 `aspect_group` 使用：

```text
runs/<run-id>/aspect-groups/<group-id>/
├── prompt.md
├── references.json
├── raw.png
├── master.png
├── artifact.json
├── ai-review.json
└── user-review.json
```

规则：

1. `prompt.md` 必须是本次传给内置 `image_gen` 的真实 prompt。
2. `references.json` 至少包含：
   - `primary-style-authority`
   - `mandatory-identity-reference`
   - 不同宽高比重构时可包含已批准的 `approved-master-cover-reference`
3. 所有 reference 记录项目内路径、角色、SHA-256。
4. `raw.png` 必须是内置 `image_gen` 返回的真实 artifact，不允许用本地渲染图冒充。
5. 登记脚本把 raw 只读复制到 canonical path，并用 `fit: cover`、居中和单一缩放因子生成 `master.png`。
6. `master.png` 的精确尺寸等于该组 `master_output_id` 的 `width × height`。
7. `artifact.json` 记录 raw/master 尺寸、hash、统一缩放、实际裁切和来源 prompt/reference hash。
8. 用户 Review 的对象是归一化后的 `master.png`，其批准记录必须绑定 master hash。
9. 同一文章的其他比例族可以把已批准 master 作为视觉与内容关系参考，但必须重新生成，不从旧 master 直接裁出新比例。
10. 每次登记在 `attempts/attempt-<n>/` 保留 prompt、references、raw、master 和 artifact 的不可覆盖快照；组根目录只表示当前候选。

### 8.1 标题与身份检查

`ai-review.json` 必须逐项记录：

- 从 V3 spec 拼出的逐行标题事实源。
- AI 从 `master.png` 实际读到的逐行标题。
- 是否逐字一致。
- 除标题与发夹 `AI` 外是否出现额外文字、数字、水印或伪文字。
- 奈月核心身份特征是否逐项保持。
- `pose_id` 和 `pose_intent` 是否可观察地成立。
- 流程数量、顺序和语义是否匹配。
- 是否违反视觉 profile 的负面约束。
- 明确缺陷列表。

V3 第一版不增加 OCR 依赖。结构化 AI 检查只用于筛查，不能把 raster 文字变成机械事实。只有 `user-review.json` 对当前 master hash 明确批准，才能派生最终输出。

## 9. 生成次数与定向修正

- 每个 `aspect_group` 初次生成前调用 cover attempt guard。
- 初次生成失败后，只允许针对一个明确缺陷进行一次局部编辑或重生。
- 总上限为两次：一次初始生成加一次定向修正。
- 第二次仍存在标题、身份、手、姿势、构图或风格问题时停止并报告。
- 不通过改 `issue_id` 静默重置同一问题。
- attempt 状态保存在 `runs/<run-id>/cover-attempts.json`。
- V2 透明人物素材的三次 attempt guard 保留，不与 V3 cover attempt 状态混用。

## 10. 确定性尺寸与安全留边

### 10.1 同比例多尺寸

1. 以已批准 `master.png` 为唯一像素来源。
2. 按 output 尺寸等比 resize。
3. 因同组比例完全相同，不产生二次构图裁切。
4. 记录 `scale_x` 与 `scale_y`，两者必须相等。
5. 输出 PNG 必须精确等于用户指定宽高。

### 10.2 不同比例

不允许把某一组 master 直接 `cover` 裁切成另一组最终封面。必须为新组调用 `image_gen` 重新构图，并单独经过 `full-cover-review`。

### 10.3 `evidence-safe-padding`

1. 先得到与 output 同尺寸、同宽高比的完整普通封面。
2. 从已批准 calibration 计算该 output 的像素 `visible_crop`。
3. 使用 `fit: inside` 把完整普通封面等比缩进 `visible_crop`，居中放置。
4. 最终画布仍为 output 的精确宽高。
5. 外围只使用 `naiyue-whiteboard` profile 的暖米白纸张纹理。
6. 不在外围绘制边框、胶带、装饰线、标题、人物、图标或任何语义内容。
7. 内层原封面的单一边框可以保留。
8. 生成：
   - 最终上传图；
   - 标示真实可见框的 crop overlay；
   - 平台裁切后的 simulated-visible 图片。

## 11. 运行产物

除第 8 节的 aspect-group artifact 和第 7 节的可选 calibration 外，每个 run 保存 `article.md`、内容规划 prompt、`content-card.md`、`cover-spec.json`、内容与最终输出 Review、每个 output 的 PNG/artifact/crop overlay/visible preview、聚合 `references.json`、`validation.json` 和 `contact-sheet.png`。没有 calibration 时不创建空目录；预览辅助线绝不进入最终输出。

## 12. CLI 与兼容策略

### 12.1 保留的 V2 公开能力

以下入口和 V2 测试保持不变：

```bash
node skills/naiyue-cover/scripts/render.mjs --spec runs/<run-id>/cover-spec.json
node skills/naiyue-cover/scripts/validate-run.mjs --run <run-id>
node skills/naiyue-cover/scripts/validate-character.mjs --candidate <path>
```

V2 的确定性 renderer、透明 pose manifest 和已批准姿势资产不删除。V3 Skill 默认不再走该链路。

### 12.2 新增的 V3 能力

```bash
node skills/naiyue-cover/scripts/guard-cover-attempt.mjs --run <run-id> --issue <group-id>
node skills/naiyue-cover/scripts/register-master.mjs --spec runs/<run-id>/cover-spec.json --aspect-group <group-id> --source <image-gen-artifact>
node skills/naiyue-cover/scripts/render-v3.mjs --spec runs/<run-id>/cover-spec.json
node skills/naiyue-cover/scripts/validate-v3-run.mjs --run <run-id>
```

`register-master.mjs` 不调用远程 API；它只登记宿主 `image_gen` 已返回的 artifact。`render-v3.mjs` 不生成图片内容，只派生尺寸、应用 calibration 并输出验证材料。

## 13. 文件修改范围

### 13.1 新增

- 文档与模板：`docs/specs/naiyue-cover-v3.md`、`references/prompt-templates/content-plan.md`。
- CLI：`guard-cover-attempt.mjs`、`register-master.mjs`、`render-v3.mjs`、`validate-v3-run.mjs`。
- 库：`lib/v3-spec-validator.mjs`、`lib/master-artifact.mjs`、`lib/platform-adapter.mjs`。
- 测试：`v3-helpers.mjs`、`cover-attempt.test.mjs`、`v3-spec-validator.test.mjs`、`v3-platform-adapter.test.mjs`、`v3-cli-integration.test.mjs`。

除文档外，以上路径分别位于 `skills/naiyue-cover/scripts/`、`skills/naiyue-cover/scripts/lib/` 或项目 `tests/`。

### 13.2 修改

- Skill 与文档：`SKILL.md`、`agents/openai.yaml`、`references/workflow.md`、`references/formats.md`、`references/prompt-templates/cover.md`、`references/quality-rubric.md`。
- 配置：`references/visual-profiles/naiyue-whiteboard.yaml`、`references/platform-presets.yaml`、`assets/renderer.json`。
- 建设检查：`scripts/check-project.mjs`。

### 13.3 明确保留不改

- V2 CLI：`render.mjs`、`validate-run.mjs`、`validate-character.mjs`。
- V2 渲染库：`renderer.mjs`、`text-layer.mjs`、`layout.mjs`、`output-validator.mjs`。
- `character-pose.md`、IP manifest 与已批准透明 pose、全部现有 V2 测试。
- `package.json` 和 `package-lock.json` 的依赖集合。

如果实现中发现必须超出本列表，先更新本 Spec 并重新请求范围确认。

## 14. 测试与机械验证

### 14.1 V3 spec

- 接受合法 V3 shape。
- 拒绝未知字段、错误枚举、尺寸越界、路径逃逸和 hash 错误。
- 拒绝同一 `aspect_group` 中比例不完全相同的 outputs。
- 拒绝跨组或不存在的 `master_output_id`。
- 拒绝没有 calibration 的 `evidence-safe-padding`。

### 14.2 master artifact

- raw 必须是真实存在的 PNG。
- prompt 与 references 必须存在且非空。
- identity 和 style reference hash 必须匹配正式资产。
- `master.png` 尺寸必须等于 master output。
- raw 到 master 的 `scale_x === scale_y`。
- artifact manifest 必须与实际文件 hash 接线。
- 未批准或 review hash 过期的 master 不能派生最终输出。

### 14.3 尺寸与平台适配

- 同比例多个 output 均精确匹配宽高。
- 连续运行两次得到相同派生 PNG hash。
- 不发生横向或纵向拉伸。
- calibration 的 normalized box 转换为正确像素框。
- 完整封面全部位于 `visible_crop`。
- crop overlay 和 simulated-visible 尺寸正确。
- 安全留边外围只来自 `backgroundSvg` 纸张层，不调用边框或内容 SVG。

### 14.4 端到端 CLI

使用测试中生成的本地 PNG fixture，不调用网络或 `image_gen`，验证：

- register → master artifact；
- 已批准 review → render-v3；
- outputs、previews、artifacts、references、validation 和 contact sheet 全部存在；
- validate-v3-run 检测 hash、尺寸、review 和接线；
- 缺失人工 review 时明确停在对应 checkpoint，而不是伪造完成。

### 14.5 回归

- 当前 16 个 V2 测试继续全部通过。
- `npm run build` 检查所有新增脚本语法、单文件不超过 500 行、必需文件、配置、正式资产与发现软链接。

## 15. 质量验收

机械门禁只证明文件、hash、尺寸、比例、无直接拉伸、同组比例、calibration/review/artifact 接线、安全留边几何和交付文件齐全。

AI 与人工门禁继续判断标题及额外文字、标题层级与手绘质感、奈月核心身份、手与姿势互动、3～4 步流程语义、个人知识笔记感，以及安全留边后的传播效果。

同一篇文章的独立质量验收保留两次真实生成。两次都必须分别通过固定 rubric 和人工 Review，不能生成多张后只挑最好的一张。机械检查不能替代最终视觉与身份接受。

## 16. 完成条件

实现阶段结束前必须展示真实命令和结果：

```bash
npm run build
npm test
python3 /Users/zmw/naiyue-skills/skills/naiyue-skill-builder/scripts/quick_validate.py skills/naiyue-cover
python3 /Users/zmw/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/naiyue-cover
rg -n "\\[TODO:|Complete and informative|Structuring This Skill|Replace with the first main section|TODO|TBD" skills/naiyue-cover
```

并满足：

- L1：本 Spec 声明的文件存在。
- L2：没有占位函数、假 artifact、TODO 或空实现。
- L3：Skill 能实际到达内容规划、image_gen prompt、attempt guard、master 登记、平台适配、验证和全部人工门禁。
- 现有 V2 构建和测试无回归。
- 至少一个同比例双尺寸 fixture 和一个安全留边 fixture 通过。
- 真实封面的标题、奈月身份、风格和平台适配由用户最终确认。

## 17. 非目标

不做 ASCII replace、Markdown 扫描/写回、多模式路由、自动发布、平台账号操作、品牌搜索、无人值守批量生成、Web UI、数据库、服务端、队列或布局编辑器。

不支持方图、竖图或比例范围外画布；不引入 OCR、Canvas、浏览器或新依赖；不泛化未审核的截图结论；不删除 V2、旧资产或实验产物；不修改 `.env`、提交、推送或发布。
