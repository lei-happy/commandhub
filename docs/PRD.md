# CommandHub 产品说明

CommandHub 是本地命令工作台，支持 Windows 11 x64 和 Apple 芯片 macOS。命令按项目整理，可以按中文名称、标签或命令正文搜索，再送进应用自己创建的终端。Windows 使用 PowerShell，macOS 使用 zsh。

不登录，不建服务端，不上传命令和输出。不提供 Intel 版 macOS。

## 一期范围

- 项目：新建、编辑、归档、工作目录、默认 Shell。另有一个不绑定目录的通用命令区。
- 命令：增删改、分类、标签、收藏、复制、多行脚本。保存时不改写命令原文。
- 搜索：项目内和全部命令，多关键词同时匹配，大小写不敏感。排序说明显示在列表上方。
- 终端：Windows 上是 PowerShell 7 和 Windows PowerShell 5.1，macOS 上是 `/bin/zsh`。多标签，真实 PTY。默认只填入，不自动回车。
- 执行：填入、当前终端执行、新建终端执行、独立进程执行。危险命令和目录不一致时要再次确认。
- 历史：Windows 导入 PSReadLine，macOS 导入 zsh 历史。保留多行，重复导入不制造重复记录。未知时间、目录和退出码显示“未知”。
- 数据：SQLite、JSON 导入导出、一致性备份和恢复。

参数模板、全局热键、外部 Windows Terminal 或 Terminal.app、加密备份不在这一期。托盘已经提供。Intel 版 macOS 不提供。

## 成功标准

用户可以安装应用，建立多个项目，搜索并执行命令，导入本机 Shell 的历史，重启后数据还在。常用命令不必再复制到另一个窗口。
