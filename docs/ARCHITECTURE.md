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
                    pwsh 或 powershell
```

界面在 `src/renderer`，预加载在 `src/preload`，主进程在 `src/main`，两边共用的类型和纯函数在 `src/shared`。

终端只管理本进程创建的 ConPTY。新建会话时用 `-NoExit` 和仅本次有效的集成脚本包装现有 Prompt，用来识别空闲、当前目录和上一条命令是否成功。脚本加载失败时，状态保持“未知”，并且拒绝自动填入。

单行命令在确认空闲后可以不带回车地写入。多行内容写成 UTF-8 BOM 临时脚本，再在会话里点源，或交给不加载 Profile 的独立进程。独立进程的退出码是真实的，环境不会回到交互式终端。PTY 进程自己的退出码不会被当成某条命令的退出码。

数据库文件是 `userData/commandhub.db`。备份使用 SQLite backup API。恢复前会先备份当前库。
