---
description: "dsh web 客户端的助手页面：在代码页面旁列出具名助手，每个助手都有自己的角色、对话和状态。"
kind: "package-reference"
---
# @nexcorecode/harness-client-ui-assistants

[English](README.md) | 中文

## 概述

把 web 客户端的主区域分成两个侧边栏页面：代码和助手。代码即现有的对话页面。助手页面列出具名助手，每个助手都有头像、角色、在所选工作区中的独立 Session 以及实时状态，并在列表旁显示所选助手的对话。适合同时保留多个常驻助手，例如营销策划和内容创作，各自在自己的对话中工作。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [模型体验](#model-experience)
- [已知限制与暂缓事项](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

插件在侧边栏页面列表顶部添加两行。**代码**选择现有的 `conversation` 主面板，因此编码体验保持不变。**助手**选择本包的主面板。名单通过 settings Remote 保存，所以只有当前 Peer 可以调用 `settings/update` 时才会显示这两行。

助手页面左侧是列表，右侧是所选助手：

- **列表：**每行显示头像、名称和一行状态。助手的 Session 正在运行、等待回复、有未读回复或运行失败时，这一行说明该状态，并在后面显示状态点；否则显示角色的第一行。
- **空页面：**没有助手时，页面提供三个模板（营销策划、广告投放、内容创作）和从空白开始。模板只填写编辑器；用户创建之前不会保存任何内容。
- **创建和编辑：**编辑器包括名称、可选头像（表情或字母，未填写时使用名称的第一个字符）、颜色、角色和工作区。默认选择最近更新的工作区。
- **对话：**所选助手的 Session 在共享的嵌入式对话中显示，只有聊天视图。“在代码中打开”会在代码页面显示同一个 Session。
- **删除：**只从列表中移除助手。它的 Session 保留，仍可从代码页面访问。

创建助手会先保存，再启动：插件在所选工作区中创建 Session，以助手名称命名，并把角色排队为第一条消息。启动失败的助手保留“开始对话”按钮。修改名称会重命名 Session；修改角色会把新角色排队为一条消息。

-----

<a id="understand-the-implementation"></a>
## 理解实现

名单是本插件同步 Config 中的 `roster` 字段，在 `src/index.ts` 中声明为 `.volatile()`，因此同一 Host 的每个浏览器看到相同的列表。页面通过注入的 `config.roster` observable 读取它，并以插件的 profile entry id 作为命名空间，通过 `ctx.remote.settings.update('ui-assistants', { roster }, revision)` 写入。`src/client/actions.ts` 串行执行写入，每次写入前读取最新 revision，并对以 `settings/conflict` 拒绝的写入最多重试三次。

每个助手的对话都是普通 Session。页面通过 `ctx.sessions.create` 创建它，通过 `ctx.sessions.using` 调用 `rename` 和排队的 `prompt` 进行设定，并以 `assistants` 引用来源通过 `ctx.sessions.retain` 持有当前显示的 Session。右侧面板把该 Session 提供给 `assistants.conversation` 单槽位，其占用者以嵌入形式渲染 `conversation.content`，在第一条消息到达前显示新会话首屏。在该首屏中选择其他工作区不会产生变化，助手始终留在自己的工作区。

状态来自 `useSessionStatus`，与工作区列表读取的是同一张表。

-----

<a id="model-experience"></a>
## 模型体验

间接影响，通过助手的 Session：角色作为普通的排队用户消息到达模型，其余模型上下文由 Session 的预设负责。

#### KV Cache 影响

除该消息外没有影响；页面本身不向模型请求添加任何内容。

## 已知限制与暂缓事项

<a id="known-limitations-and-deferred-work"></a>

- 助手的角色是一条用户消息而非系统提示，长对话可能偏离角色；修改角色会重新发送。助手的 Session 也会出现在代码页面的 Session 列表中，通用设置页面可能显示原始的 `roster` 字段。两个浏览器同时编辑依赖 revision 重试，页面尚不支持排序、搜索或为每个助手选择模型。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>
