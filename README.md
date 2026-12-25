# Axolotl Skin

给 Windows 版 ChatGPT 和 Codex 的输入框养一只像素蝾螈。它沿上沿来回爬，鼠标悬停时停下，点一下就抬头摇尾，点亮身后的神经网。

**Windows 10 / 11 x64** · **MIT** · 独立社区项目，与 OpenAI 无隶属关系

[下载 Windows 安装程序](https://github.com/Aragaki-Makoto/Axolotl-Skin/releases/latest/download/AxolotlSkin-Setup.exe) · [一键安装](#一键安装) · [自定义爬宠](#自定义爬宠) · [用量统计](#用量统计) · [恢复与卸载](#恢复与卸载) · [查看新聊天页实机截图](docs/screenshots/home.png)

![Windows 桌面客户端实机截图，暖橙色蝾螈沿原生输入框上沿爬行](docs/screenshots/composer.png)

## 一键安装

需要已安装的 Microsoft Store 桌面客户端（包名 `OpenAI.Codex`），并启用应用执行别名 `chatgpt-desktop.exe`。启动器使用 Windows PowerShell 5.1 和 .NET Framework 4.8，无需另装 Node.js。

> [!IMPORTANT]
> 安装包未签名。美化启动器会打开本机调试端口 `127.0.0.1:9222`，本机其他程序也可能通过它控制客户端。请只在可信设备上使用。完全退出客户端即可关闭端口。

1. **下载并双击安装。** 在 [GitHub Releases](https://github.com/Aragaki-Makoto/Axolotl-Skin/releases/latest) 的 **Assets** 中选择 `AxolotlSkin-Setup.exe`。如果拿到的是 `Windows-x64.zip`，先解压，再双击里面的同名程序。
2. **先保存已打开的 ChatGPT 中的工作。** 若客户端已在运行但未开启调试端口，启动器会自动重启它并重新打开主窗口。
3. **从桌面或开始菜单打开 Axolotl Skin。** 这是单独的快捷方式，以后想用美化版就从这里启动。打开聊天，看到输入框上沿的橙色蝾螈即安装成功。

**拿到的是源码包？** 通过 **Code → Download ZIP** 下载后，先解压整个目录，双击根目录的 `Install.cmd`。它会调用系统自带的 C# 编译器生成并运行安装包，然后按上面第 2、3 步启动。

## 自定义爬宠

按 **Win + R**，粘贴以下路径并回车。每个 Windows 用户都有独立的爬宠目录。

```text
%LOCALAPPDATA%\AxolotlSkin\Pet
```

用 **Axolotl Skin** 启动后，保存修改通常 **1–2 秒**就能看到效果，无需重启或重新编译。

| 默认蝾螈 | 示例爬宠「青豆」 |
| :---: | :---: |
| ![橙色像素蝾螈](docs/screenshots/axolotl.png) | ![绿色像素小虫青豆](docs/screenshots/pea.png) |

### 换一张图片

把透明背景、朝右的图片命名为 `pet.png` 或 `pet.gif`，放进上面的目录。只放一个文件就能移动和转身。

| 想换的动作 | 文件名 |
| --- | --- |
| 日常爬行 | `pet.png` 或 `pet.gif` |
| 停下休息（可选） | `idle.png` 或 `idle.gif` |
| 被点击时（可选） | `click.png` 或 `click.gif` |

每个图片文件最大 2 MiB，建议不超过 128 × 96 像素。相同动作优先使用 GIF，其次是 PNG，最后是字符画。原图朝左时，在 `pet.json` 中把 `"facing": "right"` 改为 `"facing": "left"`。

### 自己改像素和动作

1. 把原来的 `pet.json` 复制到别处备份，先移走上表里的同名图片。
2. 试试 [青豆示例](docs/examples/pea.json)。把文件内容复制进 `pet.json`，用 UTF-8 保存。也可以直接编辑 [默认蝾螈](src/pet.json)。
3. 改 `speed` 调爬速，设为 `0` 就停下。改 `height` 调大小，范围是 12–72 像素。`palette` 定义颜色，`frames` 定义每一帧的像素。

也可以直接把下面这段话发给本机 Codex。

> 请先备份 `%LOCALAPPDATA%\AxolotlSkin\Pet\pet.json`，参考同目录的 PET.md，把爬宠改成薄荷绿的小蜥蜴。保留点击动作，爬速调到每秒 40 像素。

[完整字段和动画示例](src/PET.md) · **恢复默认**时移走自定义图片，再用备份或 [原版 pet.json](src/pet.json) 替换当前配置。安装更新会保留已有配置。

## 用量统计

进入 **新聊天**，就能看最近 30 天的本机 Codex 使用情况。下面是 Windows 客户端实机截图，统计数字和模型名称使用示例数据。

| 概览 | 模型 |
| :---: | :---: |
| ![六项统计与 30 天使用强度热力图](docs/screenshots/overview.png) | ![按天堆叠的模型用量和输入输出占比](docs/screenshots/models.png) |

- **30 天**每列一天，从上到下每格 4 小时。**7 天**每格 1 小时。悬停可看具体时段和 Token 数。
- **全部**汇总本机历史，热力图显示最近 27 周。模型图只展示活跃日，超过 36 天时分组合并。
- **模型**按用量列出输入、输出和占比。悬停柱子可看日期和用量。

<details>
<summary>数据来源、自动刷新和隐私</summary>

每次启动会读取 `CODEX_HOME`（默认 `%USERPROFILE%\.codex`）内的 `sessions` 和 `archived_sessions`，按本机时区建立内存索引。每次进入新聊天页，启动器只读取新增记录。新建、截断或替换的文件单独读取。停留在页面时不会持续扫描日志，重新启动美化快捷方式会重建索引。

统计不含普通 ChatGPT 云端对话。消息数估算用户发言条数，会话数按日志文件计算，Token 包含缓存输入。高峰时段和最常用模型按 Token 计算。缺失记录、会话分支和旧日志格式可能影响结果，不能据此核算费用或剩余额度。

中文界面底部会把 Token 折算成名著册数，仅供趣味比较。英文版书籍的近似词数参考 [Feldar](https://feldar.com/guides/how-many-words-in-a-novel) 和 [TexFaber](https://texfaber.com/tools/novel-word-count/)，按每个 Token 约 0.75 个英文词估算。《西游记》按每本约 78 万 Token 估算。

启动器把汇总数字、模型名称和爬宠素材交给本机窗口，不传递聊天正文，不上传日志。统计按 Windows 用户的日志目录汇总，同一目录内切换账号不会隔离历史。共用电脑时建议使用独立 Windows 用户。

</details>

## 恢复与卸载

| 操作 | 方法 |
| --- | --- |
| 暂时关闭主题 | 开始菜单打开 **Axolotl Skin - Restore**。要同时关闭调试端口，请完全退出客户端，再从原版入口启动。 |
| 更新或修复 | 运行新安装包，选择 **是**，再打开 **Axolotl Skin**。 |
| 卸载 | 再次运行安装包，选择 **否** 并确认。工具和它创建的快捷方式会被移除，个人爬宠文件保留。 |

## 常见问题

**装好了却看不到蝾螈？** 先保存工作，再使用独立快捷方式重新启动；启动器会自动重启未开启调试端口的客户端。刷新页面或打开新窗口后，可再次打开 Axolotl Skin。遇到 9222 端口冲突时，启动器会停止连接，不会关闭其他程序。

**有蝾螈但没有统计卡？** 统计仅在新聊天页显示。没有可用日志、空间不足或无法识别问候区时会保留原生首页。试着放大窗口，检查自定义 `CODEX_HOME` 是否对启动器可见。

**修改后仍是旧爬宠？** 检查 Windows 是否隐藏了扩展名，避免文件被保存为 `pet.json.txt` 或 `pet.png.png`。改字符画时移走同名图片。确认 `AxolotlSkin.exe` 正在运行，它负责在后台检查文件变化。恢复原界面或关闭所有已连接窗口后，后台进程会退出。

**支持其他平台吗？** 当前针对 Windows 商店版开发。网页版、macOS 和其他客户端包尚未验证。客户端升级也可能改变界面结构。反馈问题时请提供系统版本、客户端版本和错误文字，避免附带聊天记录。

<details>
<summary>从源码构建与测试</summary>

在源码根目录打开 Windows PowerShell，运行以下命令。

```powershell
.\Build.cmd
.\Test.ps1
```

生成的安装包位于 `dist\AxolotlSkin-Setup.exe`。测试会在临时目录验证增量统计、安装、更新、冲突保护和卸载，并检查本机桌面包。可用浏览器打开 `Test-UI.html`，使用合成数据检查布局。可选的 `.\Test.ps1 -Live` 要求当前客户端已经开启本机主题端口，会移除并重新加载主题，测试后重新打开 Axolotl Skin 即可恢复后台刷新。

</details>

## 许可与致谢

Axolotl Skin 由项目作者与 ChatGPT 协作完成。ChatGPT 参与了界面设计、代码实现、测试和文档编写。

Axolotl Skin 采用 [MIT 许可证](LICENSE)。分发软件副本或实质性部分时，请保留版权和许可声明。

新聊天页统计布局、名著换算和输入框上沿宠物交互参考了 0DNANCY 的 [AGY Claude Style v2.1.0](https://github.com/0DNANCY/agy-claude-style/tree/v2.1.0)。感谢作者和贡献者。该项目采用 [MIT 许可](https://github.com/0DNANCY/agy-claude-style/blob/v2.1.0/LICENSE)，详见 [第三方声明](THIRD_PARTY_NOTICES.txt)。Codex 标题图标来自用户本机客户端，安装程序不包含该图标。

单独下载 EXE 时，运行 `AxolotlSkin-Setup.exe /license` 或 `AxolotlSkin-Setup.exe /notices` 可分别查看项目许可及第三方声明。
