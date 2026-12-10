# M0 技术验证报告

验证时间：2026-12-10。机器：Windows 11 专业版 64 位（10.0.26300），Node.js v22.14.0，npm 10.9.2，Git 2.47.1。PowerShell 7.6.11 与 Windows PowerShell 5.1.26100 都可用。已安装 Visual Studio 2022 Build Tools 17.14 和 Windows SDK 10.0.26100。

## 锁定的版本

官方 electron-vite Vue + TypeScript 模板解析出 Electron 44.12.2，没有改去追 Electron 45。其余为：

- electron-vite 6.0.0，Vite 8.4.2，Vue 3.5
- node-pty 1.1.0（自带 win32-x64 N-API 预编译包）
- better-sqlite3 13.2.0（自带 win32-x64 N-API 预编译包）
- @xterm/xterm 6，@xterm/addon-fit 0.11
- 打包：electron-builder 26，NSIS，当前用户安装

`electron-builder install-app-deps` 会调用 node-gyp 从源码重编 better-sqlite3，当时没有找到 Visual Studio 安装信息。两种原生模块的 N-API 预编译包已经能在 Electron 44 里直接加载，因此打包配置改为 `npmRebuild: false`，并在 asar 中解包这两个包。没有为了通过验证去改系统编译环境。

## 实际跑过的检查

在 Electron 进程里执行 `out/main/index.js --smoke`，使用临时 userData。结果：

- SQLite 建库、migration、读写：通过
- PowerShell 7：`Get-Location` 返回启动目录，`$chTest` 在后续命令中仍是 `ok`，中文输出正常，Ctrl+C 能打断 `Start-Sleep -Seconds 30`
- Windows PowerShell 5.1：`Get-Location` 返回启动目录
- 集成脚本只在本次进程里包装 Prompt，没有改用户 Profile，也没有使用 `-ExecutionPolicy Bypass`

node-pty 在进程退出时会打印一次 `AttachConsole failed`。会话本身仍能完成输入、输出和中断，这条日志记为已知噪声，不作为功能失败。

## 未在 M0 单独验证的事项

安装包启动放在 M4 验收。界面、历史导入和备份恢复由后续测试覆盖。
