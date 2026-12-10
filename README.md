# CommandHub

[English](README.en.md)

让每条开发命令都能被找到、复用和执行。

CommandHub 是一款 Windows 桌面应用。它把项目命令库、历史检索和真实的 PowerShell 终端放在一起：按项目整理常用命令，用中文名称或命令正文搜出来，再送进应用自己打开的终端里执行。

数据只保存在本机。不需要账号，没有服务端，也不会上传命令或终端输出。

适合同时维护多个项目、经常在 PowerShell 里使用 Git、Docker、Node.js、Python 等工具的开发者。

## 能做什么

- **按项目整理命令。** 每个项目有自己的说明、工作目录和默认 Shell。另外有一个不绑定目录的「通用命令」。
- **中文搜索。** 按 `Ctrl+K` 或点顶部搜索，匹配标题、说明、标签、项目名和命令正文。
- **真实终端。** 内嵌 PowerShell 7；没安装时可以使用 Windows PowerShell 5.1。支持多标签、重命名和关闭。
- **可控地执行。** 默认只把单行命令填进终端，不按回车。也可以确认后立即执行、新建终端运行，或在独立进程里运行并查看退出码。
- **导入已有历史。** 读取 PSReadLine 历史文件，保留多行命令。导入前可以预览，并选择跳过或脱敏可能的密钥。原文件不会被修改。
- **本地备份。** 设置里可以备份和恢复数据库，也可以用 JSON 导入、导出项目和命令。

## 安装

需要 Windows 11 x64。

1. 从 [Releases](https://github.com/lei-happy/commandhub/releases) 下载 `CommandHub-Setup-<version>-x64.exe`。
2. 运行安装程序。它安装到当前用户，不需要管理员权限。
3. 打开 CommandHub。

安装包目前未签名。Windows SmartScreen 可能提示未知发布者，这不代表需要关闭系统保护。

如果还没有发布安装包，可以用下面的方式从源码运行。

## 使用

1. **新建项目。** 填写名称和说明，并选择工作目录。左侧点项目名称进入项目主页，可以查看说明和目录。
2. **保存命令。** 点「新建命令」。标题可以用中文，正文支持多行 PowerShell。保存时不会改写命令原文。
3. **搜索。** `Ctrl+K` 打开搜索后可以直接输入。在搜索结果里按 Enter，只把命令填进终端；`Ctrl+Enter` 会先请你确认再执行。
4. **执行。**
   - **填入终端：** 写到当前终端，不按回车，方便你再改一改。
   - **立即执行：** 确认命令、目录和 Shell 之后，在当前终端执行。
   - **新建终端运行：** 在项目目录打开一个新的 PowerShell，再执行。
   - **独立进程：** 能看到真实退出码，但环境变化不会回到交互式终端。
5. **导入历史。** 在「历史记录」里选择 PSReadLine 的 `*_history.txt`。常见位置是 `%APPDATA%\Microsoft\Windows\PowerShell\PSReadLine\`。也可以在 PowerShell 里运行 `(Get-PSReadLineOption).HistorySavePath` 查看实际路径。
6. **关闭窗口。** 应用会留在系统托盘。双击托盘图标可以再次打开；从托盘菜单选择「退出」才会结束程序。

### 快捷键

| 快捷键 | 作用 |
|---|---|
| `Ctrl+K` | 打开搜索，光标直接进入输入框 |
| `Enter` | 在搜索里填入终端，不执行 |
| `Ctrl+Enter` | 请求执行，仍需确认 |
| `Ctrl+Shift+T` | 新建终端标签 |
| 双击终端标签 | 重命名 |
| 终端里的 `Ctrl+C` | 中断当前命令，不是复制 |

## 数据放在哪里

数据库文件：

```text
%APPDATA%\commandhub\commandhub.db
```

在资源管理器地址栏粘贴 `%APPDATA%\commandhub` 即可打开。设置页也能看到完整路径，并提供备份、恢复、JSON 导入和导出。

默认导出只包含项目和命令，不包含历史和执行记录。SQLite 文件没有加密，同一台电脑上能读取该用户文件的程序或账户都可以打开它。

## 它不会做什么

CommandHub 只能控制自己创建的终端。它不会把命令打进已经打开的 Windows Terminal、IDE 或其他 PowerShell 窗口。

终端正在运行、状态无法确认，或当前目录和命令要求的目录不一致时，不会自动发送命令。危险命令会额外确认，但这不是沙箱，也不能拦住你直接在终端里手打的内容。

应用不会修改 PowerShell 配置文件、执行策略或 UAC。

## 从源码构建

需要 Node.js 22、npm，以及 PowerShell 7 或 Windows PowerShell 5.1。

```text
npm ci
npm run dev
```

常用命令：

```text
npm run typecheck
npm run lint
npm test
npm run build
npm run dist:win
```

`npm run dist:win` 会在 `release/` 生成 `CommandHub-Setup-<version>-x64.exe`。

## 技术栈

Electron、Vue 3、TypeScript、Vite、xterm.js、node-pty、SQLite（better-sqlite3）。

## 参与

欢迎提交 Issue 和 Pull Request。报告问题时，请写上 Windows 版本、用的是 PowerShell 7 还是 5.1，以及复现步骤。不要在 Issue 里粘贴含有密码、Token 或连接串的命令。
