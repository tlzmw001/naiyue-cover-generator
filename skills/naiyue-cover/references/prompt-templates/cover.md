# V3 完整封面 Imagegen Prompt 模板

本模板用于填充每个 `aspect_group` 的真实 `prompt.md`。不得把尖括号占位符原样传给图片模型。

## 任务

Use case: `infographic-diagram`

Create one complete Chinese article-cover master for the exact target aspect ratio `<TARGET_WIDTH>:<TARGET_HEIGHT>`. Generate a newly composed cover for this ratio. Do not stretch, mechanically crop, or merely extend a cover made for another ratio.

## 输入图片角色

- `primary-style-authority`：主参考图。它是暖米白纸张、粗糙马克笔标题、不规则边框、箭头、圆圈、涂抹和信息密度的权威。
- `mandatory-identity-reference`：奈月原始 IP。它是脸、眼睛、头发、双马尾、蝴蝶结、`AI` 发夹、耳麦、麦克风、制服和领巾的权威。
- `approved-master-cover-reference`（可选）：同一文章已经人工批准的另一比例母图。只继承内容关系和视觉语言，不直接裁切或拉伸。

## 标题事实源

把批准后的标题逐行原样写入：

```text
<TITLE_VERBATIM>
```

- 只出现这一组标题。
- 每个汉字、英文单词、大小写和行序必须完全一致。
- `<EMPHASIS_TEXT>` 使用珊瑚粉粗糙马克笔强调，其余使用炭黑。
- 使用不规则、多笔触、可见纸面摩擦的手绘字；不要使用干净无衬线字、代码排版、描边、投影或 3D 字。
- 标题位于左上或中左，保持一个明确层级，并与边框留出自然内边距。

## 内容事实源

- 核心概念：`<CORE_CONCEPT>`
- 视觉隐喻：`<METAPHOR_DESCRIPTION>`
- 流程顺序：

  1. `<FLOW_1>`
  2. `<FLOW_2>`
  3. `<FLOW_3>`
  4. `<FLOW_4_OPTIONAL>`

流程使用 3～4 个简单手绘圆形图形和明确箭头表达，不画长标签、步骤编号、矩形卡片或第二组标题。图形语义必须按批准顺序出现。

## 奈月

- `pose_id`：`<POSE_ID>`
- 姿势意图：`<POSE_INTENT>`
- 奈月位于右侧，约占画面 25%～32%，面向并参与左侧内容。
- 手势必须可观察地完成姿势意图，手部自然、清楚，无额外手指、肢体或融合。
- 保持银灰偏粉双马尾、粉色蝴蝶结、粉色 `AI` 发夹、青黑耳麦和麦克风、绿色眼睛、白色水手服、黑色领口和粉色领巾。
- 不得为了配色改变头发、蝴蝶结、服装、领巾、耳麦或发夹颜色。

## 风格与构图

- 暖米白纤维纸张、炭黑粗糙马克笔线、珊瑚粉主强调、极少量青色辅助。
- 中等信息密度，约 75%～85% 的视觉填充。
- 使用不规则重复线、手绘箭头、圆圈、胶带、涂抹和少量笔记装饰。
- 允许内层封面的单一不规则边框。
- 标题、奈月完整脸部与关键手势、全部流程图形和核心隐喻尽量位于中央构图区域；这只是生成提示，不能替代生成后平台校验。

## 文字与负面约束

- 除逐字标题和奈月发夹固有的 `AI` 外，不出现任何汉字、英文、数字、步骤标签、伪文字、签名、Logo 或水印。
- 禁止企业蓝渐变、白黄大标题、PPT 流程框、Dashboard 卡片、重阴影、玻璃拟态、发光粒子、光滑 3D、糖果色、石油绿/橙棕主色、随机几何背景、复杂 AI 大脑/机器人/未来城市场景和大面积空白。

## 定向修正

初次生成后如果存在明确缺陷，只允许再生成一次。修正 prompt 必须写明一个具体缺陷、需要改变的内容和全部必须保持不变的已接受部分。不得用第二次生成顺便重做未被指出的内容。
