# CommandHub

[English](README.en.md)

让每条开发命令都能被找到、复用和执行。

CommandHub 是一款桌面应用，支持 Windows 和 Apple 芯片的 macOS。它把项目命令库、历史检索和本应用自己打开的终端放在一起：按项目整理常用命令，用中文名称或命令正文搜出来，再送进终端里执行。Windows 使用 PowerShell，macOS 使用系统自带的 zsh。命令正文不会从一种 Shell 翻译成另一种。

数据只保存在本机。不需要账号，没有服务端，也不会上传命令或终端输出。

适合同时维护多个项目、经常在终端里使用 Git、Docker、Node.js、Python 等工具的开发者。

## 能做什么

- **按项目整理命令。** 每个项目有自己的说明、工作目录和默认 Shell。另外有一个不绑定目录的「通用命令」。
- **中文搜索。** 按 `Ctrl+K` 或点顶部搜索，匹配标题、说明、标签、项目名和命令正文。
- **真实终端。** Windows 内嵌 PowerShell 7，没安装时可以使用 Windows PowerShell 5.1。macOS 使用 `/bin/zsh`。支持多标签、重命名和关闭。
- **可控地执行。** 默认只把单行命令填进终端，不按回车。也可以确认后立即执行、新建终端运行，或在独立进程里运行并查看退出码。
- **导入已有历史。** Windows 读取 PSReadLine 历史，macOS 读取 `~/.zsh_history`，并保留多行命令。导入前可以预览，并选择跳过或脱敏可能的密钥。原文件不会被修改。
- **本地备份。** 设置里可以备份和恢复数据库，也可以用 JSON 导入、导出项目和命令。

## 安装

### Windows

需要 Windows 11 x64。

1. 从 [Releases](https://github.com/lei-happy/commandhub/releases) 下载 `CommandHub-Setup-<version>-x64.exe`。
2. 运行安装程序。它安装到当前用户，不需要管理员权限。
3. 打开 CommandHub。

安装包目前未签名。Windows SmartScreen 可能提示未知发布者，这不代表需要关闭系统保护。

### macOS

需要 Apple 芯片（arm64）。不提供 Intel 版本。

1. 从 [Releases](https://github.com/lei-happy/commandhub/releases) 下载 `CommandHub-<version>-arm64.dmg`。
2. 打开磁盘映像，把 CommandHub 拖到「应用程序」。
3. 打开 CommandHub。终端使用系统自带的 `/bin/zsh`。

安装包目前未签名。第一次打开时，系统可能提示来自身份不明的开发者。

如果还没有发布安装包，可以用下面的方式从源码运行。

## 使用

1. **新建项目。** 填写名称和说明，并选择工作目录。左侧点项目名称进入项目主页，可以查看说明和目录。
2. **保存命令。** 点「新建命令」。标题可以用中文。Windows 上正文是 PowerShell，macOS 上正文是 zsh。保存时不会改写命令原文，也不会把一种 Shell 的命令翻译成另一种。
3. **搜索。** Windows 用 `Ctrl+K`，macOS 用 `Cmd+K`。打开搜索后可以直接输入。在搜索结果里按 Enter，只把命令填进终端；`Ctrl+Enter` 或 `Cmd+Enter` 会先请你确认再执行。
4. **执行。**
   - **填入终端：** 写到当前终端，不按回车，方便你再改一改。
   - **立即执行：** 确认命令、目录和 Shell 之后，在当前终端执行。
   - **新建终端运行：** 在项目目录打开一个新的终端，再执行。
   - **独立进程：** 能看到真实退出码，但环境变化不会回到交互式终端。
5. **导入历史。** Windows 选择 PSReadLine 的 `*_history.txt`，常见位置是 `%APPDATA%\Microsoft\Windows\PowerShell\PSReadLine\`。也可以在 PowerShell 里运行 `(Get-PSReadLineOption).HistorySavePath`。macOS 选择 `~/.zsh_history`。
6. **关闭窗口。** 应用会留在系统托盘。双击托盘图标可以再次打开；从托盘菜单选择「退出」才会结束程序。

### 快捷键

| 快捷键 | 作用 |
|---|---|
| `Ctrl+K` / `Cmd+K` | 打开搜索，光标直接进入输入框 |
| `Enter` | 在搜索里填入终端，不执行 |
| `Ctrl+Enter` / `Cmd+Enter` | 请求执行，仍需确认 |
| `Ctrl+Shift+T` / `Cmd+Shift+T` | 新建终端标签 |
| 双击终端标签 | 重命名 |
| 终端里的 `Ctrl+C` | 中断当前命令。macOS 上复制是 `Cmd+C`，粘贴是 `Cmd+V` |

## 数据放在哪里

数据库文件：

Windows：

```text
%APPDATA%\commandhub\commandhub.db
```

macOS：

```text
~/Library/Application Support/commandhub/commandhub.db
```

设置页也能看到完整路径，并提供备份、恢复、JSON 导入和导出。

默认导出只包含项目和命令，不包含历史和执行记录。SQLite 文件没有加密，同一台电脑上能读取该用户文件的程序或账户都可以打开它。

## 它不会做什么

CommandHub 只能控制自己创建的终端。它不会把命令打进已经打开的 Windows Terminal、Terminal.app、IDE 或其他终端窗口。

终端正在运行、状态无法确认，或当前目录和命令要求的目录不一致时，不会自动发送命令。危险命令会额外确认，但这不是沙箱，也不能拦住你直接在终端里手打的内容。

应用不会修改 PowerShell 配置文件、执行策略、UAC，也不会改写 `~/.zshrc`。

## 从源码构建

需要 Node.js 22 和 npm。Windows 上还需要 PowerShell 7 或 Windows PowerShell 5.1。macOS 上使用系统自带的 zsh。`npm run dist:mac` 需要在 Apple 芯片的 Mac 上执行，这台 Windows 机器不能产出可运行的 dmg。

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
npm run dist:mac
```

`npm run dist:win` 会在 `release/` 生成 `CommandHub-Setup-<version>-x64.exe`。`npm run dist:mac` 会生成 `CommandHub-<version>-arm64.dmg`。

## 技术栈

Electron、Vue 3、TypeScript、Vite、xterm.js、node-pty、SQLite（better-sqlite3）。

## 参与

欢迎提交 Issue 和 Pull Request。报告问题时，请写上操作系统、Windows 上用的是 PowerShell 7 还是 5.1，以及复现步骤。不要在 Issue 里粘贴含有密码、Token 或连接串的命令。
