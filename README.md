# Lychee-Chat

<p align="center">
  <img src="assets/icon-128.png" width="96" height="96" alt="Lychee-Chat">
</p>

Lychee-Chat 是一个面向网页阅读与设计评审的浏览器 AI 助手。点击工具栏图标后，它会在当前网页右上角打开一个可拖动的聊天窗，让你与支持视觉能力的模型讨论当前页面，并可选择在每轮对话中附带页面截图。

- 当前版本：`0.7.1`
- 运行环境：Chrome 116 及以上；Firefox 142 及以上（本地临时加载或 AMO）
- 模型模式：自带 API Key（BYOK）或本地模型
- 许可证：[MIT](LICENSE)

> 第一次安装？查看完整的[本地加载指南](INSTALL.md)，包含 Chrome 和 Firefox 的加载步骤。

## 功能

### 会看页面的聊天窗口

- 发送消息时按需截取当前可见标签页，并在截图前隐藏聊天浮窗
- 也可手动附上最多 4 张图片，与截图一起发送
- 流式输出，带生成光标、流光和头像呼吸动画，生成过程中可随时停止
- 消息入场、会话切换、思考区展开/收起与会话抽屉都有短促过渡，并遵循系统的减少动态效果设置
- Markdown 渲染：标题、列表、引用、表格、链接与代码块，代码可一键复制
- 支持浅色、深色和跟随系统三种主题

### 只使用视觉模型

- 每个模型都需要明确勾选“支持视觉”后才能参与对话
- 设置页与后台请求会双重检查模型视觉能力
- 可预置模型、手动添加模型 ID，或从提供商接口获取模型列表

### 联网搜索与 DeepSeek 深度思考

- 所有非演示提供商下都会显示“联网搜索”开关，但搜索后端取决于当前模型
- 使用 DeepSeek 模型时，请求声明服务端工具 `deepseek_web_search`，是否搜索由模型判断，搜索和网页拼接由 DeepSeek 服务端完成
- 使用其他模型时，手动开启搜索会让扩展使用你在设置中配置的 DeepSeek API Key 调用 DeepSeek Search API，把结果交给当前模型并展示来源
- 其他模型使用 DeepSeek 搜索时，检索词来自当前问题（追问会沿用上一条有效问题），可能产生 DeepSeek 搜索接口费用
- DeepSeek 模型的多轮继续会保留服务端工具上下文；联网搜索的来源会随会话保存在本机
- DeepSeek 模型下还会显示“深度思考”开关；思考过程会实时展开，完成后保留为可折叠的“思考过程”块
- 深度思考默认关闭，开启后速度更慢且会消耗更多 Token

接口说明：[DeepSeek 联网工具](https://api-docs.deepseek.com/zh-cn/guides/web_tools/)

### 模型与提供商

内置 15 家真实提供商：

- 月之暗面、DeepSeek、通义千问、智谱、豆包、MiniMax、MiMo、硅基流动
- Claude、GPT、Gemini、Grok、OpenRouter
- Ollama、LM Studio

适配器会处理不同厂商常见的接口差异：

- OpenAI 推理模型自动使用 `max_completion_tokens` 和 `developer` 角色；其他兼容接口使用标准的 `max_tokens`
- 自定义 OpenAI 兼容服务可以填写到 `/v1`，也可以直接粘贴完整的 `/chat/completions` 地址
- 自动识别并展示 `reasoning`、`reasoning_content`、`reasoning_details`、Gemini `thought` 和 Anthropic thinking 内容
- Gemini 思考片段不会混入正文，安全拦截和内容过滤会给出明确停止原因
- 网关拒绝 `max_tokens` 等额度参数时会自动去掉该参数重试一次
- 401/403、404、429 和 5xx 错误会附带 API Key、Base URL、模型 ID 或额度相关的检查建议

另有无需 API Key 的 **Lychee Demo** 离线演示模式，以及可配置的 OpenAI、Anthropic、Gemini、Ollama 兼容自定义接口。设置页使用各厂商官方品牌标识，仅用于识别对应提供商；来源与商标声明见 [`assets/providers/SOURCES.md`](assets/providers/SOURCES.md)。

未填写 API Key 时可以先测试接口是否可达；填写 Key 并选择模型后会发送一条极短消息，验证模型响应。

每个模型都有预设上下文窗口，也可以在设置页按模型调整，用于本地用量估算和自动压缩。

获取模型列表时，如果已填写 API Key，扩展会向新发现或待确认的模型发送一张固定的测试图片，自动判断是否支持图片输入。测试只更新本机的模型能力状态，不会写入聊天记录；部分提供商可能因此产生少量 Token 费用。

### 会话与上下文

- 新建、搜索、置顶、重命名和删除会话
- 每个新会话完成首轮回答后，使用同一提供商和模型根据首轮问答生成标题；可点击标题旁的铅笔直接重命名，手动标题不会被自动覆盖
- 标题生成会额外发送一次首轮问答文本（不含截图或附件），可能产生少量 Token
- 会话与配置仅保存在本机
- 本地估算上下文用量
- 达到阈值后自动摘要较早消息，也可手动压缩
- 支持“摘要较早消息”“只保留最近 10 轮”“摘要 + 保留关键代码”三种策略

### 导入 DeepSeek 对话

- 读取 DeepSeek 官方导出的 ZIP 或单个会话 JSON，文件只在浏览器本机解析
- 默认不勾选；可以按标题搜索、逐个选择，或使用“全选”导入全部对话
- 按 DeepSeek 当前选中的分支导入，思考过程和工具调用不会进入聊天记录
- 附件只保留文件名，不提取、不保存原始图片文件
- 已导入的对话会自动标记并跳过；删除后可以重新导入
- 使用 `unlimitedStorage` 保存较大的完整会话库，数据仍仅保存在本机

### 界面与交互

- Material 3 风格界面：白色表面、蓝色强调、圆角卡片与胶囊控件，设置页与聊天窗统一
- 桌面侧边导航与移动端顶部导航，保留浅色、深色和跟随系统主题
- 受限页面提示页和隐私政策页同步 Material 风格
- 界面字体使用本地打包的 Roboto（Apache-2.0，见 `assets/fonts/LICENSE.txt`），不请求外部字体服务
- 聊天窗固定在页面右上角，可按住标题栏拖动
- 从页面关闭聊天后会显示浮动入口，重新打开带轻量入场动画
- 窗口位置会保存，并在不同页面间恢复
- 可隐藏页面上的荔枝悬浮按钮，之后仍可通过工具栏图标打开聊天
- 设置页与聊天窗保持主题同步

## 安装

### Chrome

完整步骤与常见问题请见 [INSTALL.md](INSTALL.md)。

1. 克隆或下载本仓库：

   ```bash
   git clone https://github.com/hwc-cell/lychee-chat.git
   ```

2. 打开 Chrome 的 `chrome://extensions`。
3. 打开右上角的“开发者模式”。
4. 点击“加载已解压的扩展程序”，选择包含 `manifest.json` 的仓库目录。
5. 首次安装会自动打开设置页；也可以点击工具栏中的 Lychee-Chat 图标，再进入“设置”。

### Firefox

Firefox 可以直接临时加载本地扩展，不需要发布到 AMO：

1. 打开 `about:debugging#/runtime/this-firefox`。
2. 点击“临时载入附加组件”，选择仓库根目录的 `manifest.json`。
3. 首次加载会打开设置页，选择 **Lychee Demo** 即可试用。
4. Firefox 退出后临时扩展会被移除，重新载入即可。

完整说明见 [INSTALL.md](INSTALL.md#firefox-本地临时加载)。

### 快速试用

1. 在设置页选择 **Lychee Demo**，无需 API Key。
2. 确认模型带有“视觉”标记，点击“保存更改”。
3. 打开任意普通网页，点击工具栏中的 Lychee-Chat 图标。
4. 输入问题并发送，即可看到演示回复。

Demo 模式只返回本地预设内容，不会请求外部接口。

### 连接真实模型

1. 在设置页选择一个提供商。
2. 填写 API Key；本地 Ollama / LM Studio 通常无需 Key。
3. 如有需要，修改 Base URL。
4. 点击“获取列表”同步模型，或手动填写模型 ID。
5. 确认模型的视觉能力，选择当前模型并保存。
6. 使用自定义接口时，Chrome 会请求对应接口域名的访问权限。

不同提供商的模型 ID、Base URL、图片格式与计费方式可能变化，请以对应官方文档为准。

## 使用

- **截图**：默认每轮附带当前标签页截图，可在输入框下方关闭。
- **附件**：点击输入框右侧的回形针添加图片。
- **Markdown**：模型返回的标题、表格、列表、链接和代码块会自动渲染；代码块右上角可复制。
- **上下文**：点击聊天窗顶部的“上下文”条查看用量、调整压缩设置。
- **上下文窗口**：在设置页右侧“视觉能力确认”卡片中修改当前模型的窗口大小。
- **移动窗口**：按住聊天窗标题栏或六点拖柄拖动。
- **隐藏页面入口**：设置页 →“页面入口”→关闭“在页面上显示荔枝按钮”。隐藏后仍可通过 Chrome 工具栏图标打开聊天。
- **导入对话**：打开会话列表 →“导入”，选择 DeepSeek 官方导出的 ZIP 或单个会话 JSON，搜索并勾选需要的对话；也可以直接全选。
- **联网搜索**：选择 DeepSeek 模型后，点击输入框下方的“联网搜索”。是否实际搜索由模型根据提问决定。
- **发送**：`Enter` 发送，`Shift + Enter` 换行。

## 隐私与数据

Lychee-Chat 不运营中转服务器，也不包含分析或广告 SDK。

- API Key、模型配置、界面偏好和会话记录保存在 `chrome.storage.local`
- DeepSeek 导出文件只在内存中解析；导入的文字保存在本机会话记录中，原始导出包和图片附件不会被复制或上传
- 开启联网搜索时，DeepSeek 模型通过服务端工具处理搜索；其他模型会把由当前问题生成的检索词发送到 DeepSeek Search API，再把结果交给当前模型。开发者不接收检索词或结果
- 获取模型列表时，扩展会把内置的固定测试图片发送给你选择的提供商，用于判断新模型是否支持图片输入；测试图片不包含你的页面内容
- 页面截图和上传图片仅在发送请求时短暂存在，并直接发送给你选择的模型提供商
- 聊天内容直接发送给对应提供商 API，不经过 Lychee 的服务器
- 扩展的全部运行代码都打包在安装包内，不使用远程代码

发送截图前请确认页面不包含不希望交给第三方的敏感信息。第三方提供商的数据处理受其各自隐私政策约束。

完整说明：[隐私政策](privacy.html) · [在线版](https://lycheeledger.cn/web/lychee-chat-privacy)

## 项目结构

```text
manifest.json          Chrome Manifest V3 配置
background.js          Service Worker、截图、提供商请求与流式转发
content.js             页面内的 Shadow DOM 浮窗、截图桥接与窗口拖动
chat.html / chat.js    聊天界面、会话、Markdown 与上下文管理
deepseek-import.js     DeepSeek 导出 ZIP / JSON 的本机解析器
vision-test.js         固定测试图片与模型视觉能力判定
lychee.css             中性产品配色、连续圆角与聊天界面
provider-icons.js      提供商官方图标路径映射
assets/providers/      提供商官方图标与来源说明
markdown.js            无远程依赖的安全 Markdown 渲染器
model-context.js       模型上下文窗口预设与格式化
providers.js           OpenAI / Anthropic / Gemini / Ollama 适配器
options.html / options.js  提供商、模型与页面入口设置
theme.js / themes.css  主题与共享样式
privacy.html           隐私政策
PUBLISHING.md          Chrome Web Store 发布指南
PUBLISHING-FIREFOX.md  Firefox AMO 发布指南
DISCLAIMER.md          免责声明
LICENSE                MIT 许可证
```

项目不需要构建步骤，所有代码均为原生 HTML、CSS 与 JavaScript 模块。

## 已知限制

- 浏览器内部页面（如 `chrome://`、`about:`、Chrome Web Store）不允许扩展注入界面。
- Firefox 本地未签名扩展为临时加载，重启后需要重新载入；安装 AMO 签名版本后可持久保留。
- 部分站点的安全策略可能影响扩展界面或截图流程。
- 未连接的提供商、失效的模型 ID、网络问题和额度限制都会导致请求失败，错误会显示在聊天窗中。
- 会话目前仅保存在当前浏览器配置中，不会跨设备同步。
- DeepSeek 导入只保留文字和附件名称，不包含导出包中的原始图片；完整导入大量对话会占用较多本机存储空间，数量特别大时打开列表或保存可能稍慢。
- DeepSeek 模型依赖服务端联网工具；其他模型依赖本机已配置的 DeepSeek API Key 和 Search API。搜索是否触发、结果质量和费用由对应接口决定。
- AI 输出可能有误，请自行核验重要信息。

## 反馈

- 邮箱：help@lycheeledger.cn
- 问题反馈：https://github.com/hwc-cell/lychee-chat/issues

## 免责声明

本项目按“现状”提供，不对模型输出、第三方服务可用性或数据准确性作保证。页面截图可能包含敏感信息，使用前请阅读完整[免责声明](DISCLAIMER.md)，或查看[在线版](https://lycheeledger.cn/web/lychee-chat-disclaimer)。

## 许可证

[MIT License](LICENSE) © 2026 Lychee
