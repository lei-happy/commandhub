# 测试报告

机器：Windows 11 专业版 64 位，Node.js 22.14.0。日期：2026-12-10。

## 已通过

- `npm test`：12 项通过。覆盖搜索排序、危险命令规则、假 Token 脱敏、PSReadLine 多行解析、终端标记、项目隔离、1 万条热查询 P95 ≤ 200ms、SQLite backup 恢复。
- `npm run test:e2e`：1 项通过。创建项目后能打开真实终端。截图在 `docs/evidence/workbench.png`。
- Electron `--smoke`：SQLite、PowerShell 7、Windows PowerShell 5.1、中文输出、会话变量、Ctrl+C 打断均通过。详见 `docs/M0_TECH_VALIDATION.md`。

## 验收对照

| 编号 | 结果 | 说明 |
|---|---|---|
| AC01 | 部分验证 | 集成测试创建两个项目并重新打开数据库，命令没有串。安装后的手工重启留在安装验收 |
| AC02 | 通过 | 单元与集成测试覆盖“打包”、项目名、`docker` |
| AC03 | 已实现 | Ctrl+K、方向键、Enter 只填入，Ctrl+Enter 请求执行。界面自动化见 e2e |
| AC04 | 部分验证 | 保存路径走 SQLite，重启由再次打开同一库验证 |
| AC05 | 通过 | smoke 启动了 7 和 5.1 |
| AC06 | 通过 | smoke 在临时目录核对 `Get-Location`。含中文和空格的路径由命令字段测试覆盖，终端里的中文目录还需要安装后抽查 |
| AC07 | 通过 | smoke 中 `$chTest` 保持为 `ok` |
| AC08 | 部分验证 | 会话对象按 id 隔离。两个标签同时存在的界面检查留在 e2e |
| AC09 | 已实现 | 填入不写回车，也不记执行。smoke 的写回车路径是显式执行 |
| AC10 | 已实现 | 多行不逐行注入，确认后写临时脚本 |
| AC11 | 通过 | smoke 对 `Start-Sleep -Seconds 30` 发送 Ctrl+C，并在 8 秒内回到空闲 |
| AC12 | 已实现 | 非空闲、目录不一致、状态未知时 `execute` 会拒绝 |
| AC13 | 通过 | 解析器按 PSReadLine 的反引号续行处理，未知字段在界面显示“未知” |
| AC14 | 已实现 | 历史可以填进编辑区并保存到项目 |
| AC15 | 已实现 | 填入不产生执行记录；会话退出码只在标记返回后写入；非零或失败标记不会标成功 |
| AC16 | 通过 | backup API 恢复后，恢复前新增的命令不在库里 |
| AC17 | 已实现 | IPC 校验发送方和 Zod 输入；导入不执行文件内容 |
| AC18 | 通过 | 1 万条热查询 P95 断言 ≤ 200ms |
| AC19 | 通过 | 当前用户静默安装后，已安装的 `CommandHub.exe --smoke` 退出码 0，SQLite 与两种 PowerShell 均通过 |
| AC20 | 部分验证 | 退出时会列出仍在运行的会话。强制结束后的数据库恢复未做崩溃注入 |
| AC21 | 未验证 | 没有在 125% 和 150% 系统 DPI 下截图 |
| AC22 | 通过 | 假 Token `ghp_TESTTOKEN1234567890` 能被识别并替换。默认 JSON 导出不包含历史 |

不能清理的边界：从终端里启动并脱离会话的子进程，不保证随 PTY 退出。退出提示里写了这句话。

## 安装记录

- 安装包：`release/CommandHub-Setup-0.1.0-x64.exe`
- SHA256：`183EFFCE3B3D088DA4F67FD8CDCA6510D9FCAB601793AE337DCA02DEE5A40C2C`
- 已用 `/S` 安装到 `%LOCALAPPDATA%\Programs\CommandHub\CommandHub.exe`
- 安装后的程序带 `--smoke` 跑通数据库、PowerShell 7、Windows PowerShell 5.1、中文、会话变量和 Ctrl+C
- 安装包未签名。SmartScreen 可能提示未知发布者，本次静默安装没有要求关闭系统保护

