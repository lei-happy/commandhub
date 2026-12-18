# CommandHub 开发约束

CommandHub 是本地命令工作台，支持 Windows 和 Apple 芯片 macOS。主进程拥有 SQLite、执行策略和 node-pty 会话。渲染进程只通过 preload 里的窄 API 访问能力，不能拿到 `ipcRenderer`、`fs` 或 `child_process`。Windows 终端是 PowerShell，macOS 终端是 `/bin/zsh`。命令正文不跨 Shell 翻译。

## 命令

- `npm run dev`：开发
- `npm run typecheck`：主进程和界面类型检查
- `npm run lint`：ESLint
- `npm test`：Vitest，包含 SQLite 和 1 万条搜索
- `npm run test:e2e`：需要先 `npm run build`
- `npm run dist:win`：Windows x64 NSIS 安装包
- `npm run dist:mac`：Apple 芯片 dmg。需要在 Mac 上构建，Windows 上不能把产物当成已验证

## 安全边界

- 保持 `contextIsolation`，关闭 `nodeIntegration`，渲染进程启用 sandbox。
- 不修改用户的 PowerShell Profile、执行策略、UAC 或 `~/.zshrc`。
- 不使用 `-ExecutionPolicy Bypass`。
- 不把命令注入非本应用创建的终端，不使用 SendKeys 或 osascript 向 Terminal.app 注入按键。
- 多行脚本不能逐行填进终端。显式执行时写成临时脚本再点源，或放到独立进程。
- 填入终端不计执行次数。看不到退出标记时，不能把命令标成成功。
- 日志不写命令正文、终端输出、环境变量或凭据。
- 不默认上传数据，不引入遥测。

## 测试

危险命令只在临时目录和假 Token 上验证。不要对真实仓库执行删除、强制推送或关机类命令。验收做不到的项要写成未验证，并说明原因。
