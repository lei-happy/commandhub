# 架构

```text
渲染进程 Vue 3
  工作台、命令编辑器、xterm
        │ contextBridge
预加载脚本
        │ 已校验的 IPC
主进程
  项目 / 命令 / 搜索 / 历史 / 备份
  执行计划
  终端会话
        │                 │
     SQLite            node-pty
                         │
                    本机 Shell
```

界面在 `src/renderer`，预加载在 `src/preload`，主进程在 `src/main`，两边共用的类型和纯函数在 `src/shared`。平台差异在 `src/main/platform/win32` 和 `src/main/platform/darwin`。

Windows 终端是 PowerShell，会话走 ConPTY。macOS 终端是 `/bin/zsh`，会话走 Unix PTY，并用临时 `ZDOTDIR` 注入本次有效的提示符钩子。两边都用 OSC `7771` 识别空闲、当前目录和上一条命令是否成功。钩子加载失败时，状态保持“未知”，并且拒绝自动填入。不会改用户的 PowerShell Profile 或 `~/.zshrc`。

单行命令在确认空闲后可以不带回车地写入。多行内容写成临时脚本，再在会话里加载，或交给独立进程。Windows 脚本是带 UTF-8 BOM 的 `.ps1`，macOS 脚本是 `.zsh`。独立进程的退出码是真实的，环境不会回到交互式终端。PTY 进程自己的退出码不会被当成某条命令的退出码。

`pwsh` 或 `powershell` 命令不能在 macOS 上执行，`zsh` 命令不能在 Windows 上执行。`inherit` 使用本机 Shell，正文仍须是该 Shell 的语法。

数据库文件是 `userData/commandhub.db`。备份使用 SQLite backup API。恢复前会先备份当前库。
