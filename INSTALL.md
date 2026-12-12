# 加载 Lychee-Chat 到自己的浏览器

本指南介绍如何在没有 Chrome Web Store 或 AMO 版本的情况下，把 Lychee-Chat 作为本地扩展加载使用。

## 环境要求

- Chrome 116 或更高版本，或 Firefox 142 或更高版本
- 能保留本项目文件夹，不要把加载目录删除或移动

## Chrome

### 方式一：使用 GitHub Release（推荐）

1. 打开最新版本页面：

   https://github.com/hwc-cell/lychee-chat/releases/latest

2. 下载 `lychee-chat-0.6.10.zip`。
3. 解压 ZIP 到一个长期保留的文件夹。
4. 确认解压后能直接看到 `manifest.json`。如果 ZIP 解压后还有一层同名文件夹，请进入该文件夹。
5. 打开 Chrome，在地址栏输入：

   ```text
   chrome://extensions
   ```

6. 打开页面右上角的 **开发者模式**。
7. 点击 **加载已解压的扩展程序**。
8. 选择包含 `manifest.json` 的文件夹。
9. 加载成功后，把 Lychee-Chat 固定到浏览器工具栏。

## 方式二：直接使用本仓库

1. 克隆或下载本仓库：

   ```bash
   git clone https://github.com/hwc-cell/lychee-chat.git
   ```

2. 打开 `chrome://extensions`。
3. 打开 **开发者模式**。
4. 点击 **加载已解压的扩展程序**。
5. 选择仓库根目录，也就是直接包含 `manifest.json` 的目录。

## Firefox 本地临时加载

Firefox 可以直接加载未签名的本地扩展，不需要发布到 AMO。临时扩展在 Firefox 完全退出后会被移除，下次启动需要重新加载。

1. 打开 Firefox，地址栏输入：

   ```text
   about:debugging#/runtime/this-firefox
   ```

2. 点击 **临时载入附加组件**（Load Temporary Add-on）。
3. 选择项目根目录中的 `manifest.json`。
4. 加载成功后，在 Firefox 的扩展菜单中把 Lychee-Chat 固定到工具栏。
5. 首次加载会打开设置页；选择 **Lychee Demo** 即可离线测试。
6. 打开普通网页，点击工具栏中的 Lychee-Chat 图标，即可显示聊天浮窗。

Firefox 重启后需要回到 `about:debugging` 重新加载。修改代码后，在已加载的附加组件卡片上点击“重新载入”。

如果你需要重启后仍然保留扩展，需要将 XPI 提交到 AMO；通过审核的签名版本可以持久安装，公开上架情况以 AMO 页面为准。

## 第一次启动

1. 安装或重新加载扩展后，设置页通常会自动打开。
2. 如果设置页没有自动打开，点击工具栏中的 Lychee-Chat 图标，再进入“设置”。
3. 选择 **Lychee Demo**，无需 API Key。
4. 确认模型带有“视觉”标记，点击 **保存更改**。
5. 打开一个普通网页，例如 `https://example.com`。
6. 点击工具栏中的 Lychee-Chat 图标，页面右上角会出现聊天窗。
7. 输入问题并发送，即可看到演示回复。

## 连接真实模型

1. 在设置页选择需要的提供商。
2. 填入对应 API Key。
3. 需要时修改 Base URL。
4. 点击“获取列表”同步模型，或手动添加模型 ID。
5. 勾选确认模型支持视觉能力。
6. 需要先检查接口网络时，可以点“测试连接”；未填 API Key 时会只检测端点是否可达，填写 Key 后会验证模型响应。
7. 保存设置。

使用自定义提供商时，Chrome 会提示允许访问对应接口域名。API Key 只保存在本机浏览器扩展存储中。

## 更新扩展

### 使用本仓库

1. 拉取最新代码：

   ```bash
   git pull
   ```

2. 打开 `chrome://extensions`。
3. 找到 Lychee-Chat，点击扩展卡片上的刷新按钮。
4. 回到网页并刷新页面。

### 使用 Release ZIP

1. 下载新版 ZIP 并解压。
2. 建议把新文件覆盖到原来加载的文件夹，保持文件夹路径不变；这样扩展设置和本地会话通常会保留。
3. 打开 `chrome://extensions`，点击 Lychee-Chat 卡片上的刷新按钮。
4. 刷新当前网页。

如果新版本必须放在另一个目录，请先移除旧版本，再加载新目录。重新加载不同路径可能丢失原扩展的本地设置和会话，操作前请确认不需要保留旧数据。不要同时启用两个副本，否则页面上可能出现两个聊天入口。

## 固定到工具栏

1. 点击 Chrome 工具栏中的拼图图标（扩展程序）。
2. 找到 Lychee-Chat。
3. 点击旁边的图钉图标。

之后就可以直接点击 Lychee-Chat 图标打开聊天窗。

## 常见问题

### 提示“清单文件缺失或不可读取”

选择错了目录。必须选择直接包含 `manifest.json` 的那一层，而不是它的上级目录，也不是 ZIP 文件本身。

### Chrome 不允许直接加载 ZIP

“加载已解压的扩展程序”只接受文件夹。请先解压 ZIP。

### 点击图标后出现感叹号或错误窗口

如果当前是 `chrome://`、Chrome Web Store、PDF 内置查看器等受保护页面，Chrome 不允许扩展注入界面，这是浏览器限制。请切换到普通 `http://` 或 `https://` 页面。

### 聊天窗打不开

1. 确认 Lychee-Chat 在 `chrome://extensions` 中是启用状态。
2. 点击扩展卡片上的刷新按钮。
3. 刷新当前网页后再次点击工具栏图标。
4. 在 `chrome://extensions` 点击“错误”或打开 Service Worker 检查日志。

### 修改代码后没有生效

扩展加载的是本地文件夹，不会自动热更新。修改后需要在 `chrome://extensions` 中点击 Lychee-Chat 的刷新按钮，并刷新当前网页。

### 设置页没有模型

首次使用请选择 **Lychee Demo**，或在真实提供商中填写配置、获取模型列表并确认视觉能力后保存。

### 自定义提供商连接失败

确认 Base URL 格式正确，并在保存时允许 Chrome 访问该接口域名。部分提供商还需要检查模型 ID、部署 ID 或账号额度。

## 注意事项

- 开发者模式加载扩展时，Chrome 可能显示安全提醒，这是使用未上架扩展的正常提示。
- 只加载你信任的源码，不要安装来源不明的 `.crx` 文件。
- 不要删除或移动加载目录，否则扩展会在下次启动时失效。
- 页面截图会发送给你选择的模型提供商。处理敏感页面时请关闭截图。
- 更多说明见 [README.md](README.md)、[隐私政策](privacy.html) 和 [免责声明](DISCLAIMER.md)。
