# CommandHub

Windows 上的本地命令工作台。按项目保存命令，搜索中文名称或命令正文，再把命令送进真实的 PowerShell 终端。数据只在本机，不需要账号，也不会上传命令或输出。

## 环境

- Windows 11 x64
- Node.js 22 和 npm
- PowerShell 7（`pwsh.exe`）。没有的话可以选择 Windows PowerShell 5.1
- 打包安装包时需要能访问 npm 和 Electron 下载地址

## 安装

运行 `CommandHub-Setup-<version>-x64.exe`。安装器是当前用户安装，不要求管理员。安装包未签名，Windows SmartScreen 可能提示未知发布者。不需要关闭系统保护。

## 开发

```text
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run dist:win
```

`npm run dev` 启动带热更新的 Electron 窗口。`npm run dist:win` 生成 `release/CommandHub-Setup-<version>-x64.exe`。

## 使用

1. 新建项目并选择工作目录。通用命令不绑定目录。
2. 保存命令。多行脚本会原样保存。
3. 搜索后，Enter 只把单行命令填进终端，不按回车。Ctrl+Enter 会先弹出确认。
4. 立即执行、新建终端运行、独立进程是三种不同动作。独立进程能拿到退出码，但环境不会回到当前终端。
5. 历史记录可以导入 PSReadLine 的 `*_history.txt`。导入前会预览，可以选择跳过或脱敏。原文件不会被修改。

数据库在 Electron `userData` 目录的 `commandhub.db`。设置页可以备份、恢复，以及导出或导入 JSON。默认导出不含历史和执行记录。

## 边界

CommandHub 只能控制自己创建的终端。它不会把命令注入已经打开的 Windows Terminal、IDE 或其他 PowerShell 窗口。终端状态未知、正在运行，或目录和命令不一致时，不会自动发送命令。规则只能提示明显危险的命令，不能当作沙箱。
