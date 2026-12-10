# CommandHub — Windows 客户端产品研发任务书

> 版本：v1.0｜阶段：MVP / 可安装交付｜用途：直接作为研发 Agent 的项目主提示词

## 0. 你的角色与任务

你是一名资深桌面端产品架构师、UI/UX 设计师和全栈研发工程师。请从零开始设计并实现 CommandHub，一款面向 Windows 开发人员的本地命令管理与执行工作台。

本任务不是输出概念方案、静态原型或演示页面，而是交付一个真实可运行、可打包安装、可持久化存储、可执行 PowerShell 命令的 Windows 桌面应用。优先打通核心闭环，再完善其他功能。不要未经授权访问现有其他项目、生产环境、远程主机或修改用户的 PowerShell Profile。

如果当前仓库已有代码，先检查目录结构、技术栈、README、Git 状态和项目级约束，不覆盖用户已有修改。项目路径、真实命令、设备环境以实际配置为准，不硬编码开发者的用户名、盘符或其他业务项目名称。

## 1. 产品定义

- 英文名：CommandHub
- 中文描述：开发命令工作台
- 产品定位：以项目为组织单位，将命令知识库、历史命令检索和真实交互式 PowerShell 终端整合为一个桌面应用。
- Slogan：让每条开发命令都能被找到、复用和执行。
- 目标用户：同时维护多个项目、经常使用 PowerShell、Git、Docker、ADB、Gradle、Node.js、Python、SSH 等工具的开发者。
- 一期平台：Windows 11 x64；预留 macOS 和 ARM64 扩展能力，但不作为一期验收条件。
- 产品原则：本地优先、快速检索、真实终端、显式执行、无需账号和服务端、可迁移与备份。

### 1.1 痛点

1. PowerShell 原生历史记录按执行时间保存，项目越多越难定位目标命令。
2. 同类命令在不同项目下执行，容易选错目录、环境或终端。
3. Obsidian 等笔记工具虽能分类保存命令，但调用真实终端、继续交互和复用会话的体验不理想。
4. 复杂多行命令、启动脚本、参数化命令需要反复复制、修改和执行。
5. 已验证的命令不应仅存在于不可维护的历史记录中，应沉淀为可编辑的项目命令资产。

### 1.2 核心使用流程

选择项目 → 搜索中文名称/标签/命令正文 → 预览命令和目标终端 → 填入 PowerShell → 确认并执行 → 查看输出并继续交互 → 将历史命令收藏到项目。

产品成功标准：常用命令无需打开其他软件、不需要手动复制粘贴，在 CommandHub 内即可搜索、定位并执行。已有 PowerShell 历史文件能够导入并检索。

## 2. 产品范围与优先级

| 模块 | P0：一期必须交付 | P1：核心稳定后实现 | P2：后续规划 |
|---|---|---|---|
| 项目空间 | 新建、编辑、归档、工作目录、默认 Shell | 项目分组、Git 根目录识别 | 团队共享 |
| 命令库 | CRUD、分类、标签、收藏、复制、多行脚本 | 参数模板、批量编辑 | Git 同步 |
| 搜索 | 全局/项目内检索、中文和命令正文、键盘选择 | 模糊排序、使用频率排序优化 | AI 语义检索 |
| 终端 | 内嵌真实 PowerShell、标签页、输入输出、取消、调整尺寸 | 分屏、Windows Terminal 外部启动 | macOS/Bash/WSL 专项适配 |
| 历史 | 导入 PSReadLine 文件、应用内显式执行记录、转为命令 | 可选 Shell 集成、外部历史增量读取 | 跨设备历史同步 |
| 快捷入口 | 应用内 Ctrl+K、项目切换、快速运行 | 可配置全局快捷键、系统托盘 | IDE 插件 |
| 数据 | SQLite、迁移、JSON 导入导出、本地备份 | 定时备份、加密备份 | NAS 同步 |
| 安全 | 默认仅填入、危险操作确认、IPC 白名单、敏感信息保护 | 可选凭据引用、运行审计增强 | 企业权限 |

P0 未完成不得用 AI、云服务或其他扩展功能替代核心能力。不建设 Web 后端、不要求登录、不引入遥测、不自动上传命令和输出。

## 3. UI/UX 设计要求

### 3.1 主界面

采用成熟开发工具的三段式工作台布局，参考 IDE 和 Windows Terminal 的交互习惯，不照搬其品牌视觉。

```text
┌────────────────────────────────────────────────────────────────────┐
│ CommandHub   项目切换器       搜索命令 Ctrl+K        设置  ─ □ ×   │
├─────────────┬────────────────────────────┬─────────────────────────┤
│ 工作台      │ 当前项目 / 命令库           │ 命令详情 / 编辑         │
│  全部命令   │ 搜索 / 分类 / 标签 / 排序   │ 名称、项目、工作目录    │
│  收藏       │                            │ Shell、标签、风险提示   │
│  最近使用   │ 启动开发环境    ★           │                         │
│  历史记录   │ 构建发布版本                │ PowerShell 代码编辑器   │
│             │ 查看服务状态                │                         │
│ 项目空间    │                            │ [填入终端] [立即执行]   │
│  项目 A     │                            │ [新建终端运行] [复制]   │
│  项目 B     │                            │                         │
│  通用命令   │                            │                         │
├─────────────┴────────────────────────────┴─────────────────────────┤
│ PowerShell 7 · 项目 A  | Windows PowerShell · 项目 B  | +     □ × │
│ PS D:\Projects\ProjectA> _                                         │
│ 真实终端输出、交互式输入、滚动、选择、复制、粘贴                     │
├────────────────────────────────────────────────────────────────────┤
│ 本地存储 · 当前 Shell · 当前终端状态 · 版本号                       │
└────────────────────────────────────────────────────────────────────┘
```

- 左侧项目导航约 220px，可收起；中间命令列表自适应；右侧详情约 380px，可收起；底部终端支持拖拽调整高度、最大化和折叠。
- 默认简体中文，保留英文术语和命令原文；预留 i18n。
- 支持浅色、深色、跟随系统；终端配色可独立设置。
- 视觉简洁、专业、紧凑，减少大面积渐变、彩色边框和无意义卡片；使用统一线性图标、清晰的悬停与选中状态。
- 命令代码使用等宽字体，中文显示正常，支持语法高亮、折行切换、行号及完整复制。
- 命令列表优先采用高密度列表而不是大卡片，支持至少 10,000 条记录下的虚拟滚动。
- 适配 1366×768、1920×1080、2K/4K 和 125%/150% DPI；窗口缩小时优先收起详情，而不是挤压终端。
- 包含完整的空状态、错误状态、搜索无结果状态和危险操作确认对话框。

### 3.2 应用内命令面板

按 Ctrl+K 打开搜索面板，支持跨项目检索。输入“打包”“adb”“docker logs”“项目名称”等关键词时实时显示匹配项，标明项目、命令标题、正文摘要、工作目录。

快捷键建议：

| 快捷键 | 行为 |
|---|---|
| Ctrl+K | 打开命令搜索面板 |
| ↑ / ↓ | 选择搜索结果 |
| Enter（搜索面板内） | 填入目标终端，不直接执行 |
| Esc | 关闭面板 |
| Ctrl+Enter（命令详情或搜索面板内） | 请求立即执行，仍经过安全校验 |
| Ctrl+Shift+T（工作台内） | 新建终端标签页 |
| Ctrl+Shift+C / V（终端内） | 复制 / 粘贴 |
| Ctrl+C（终端内） | 原生中断行为，不作为全局复制快捷键 |

全局快捷键属于 P1，提供开关、冲突检测与自定义配置。不要拦截终端原生按键，不要在其他软件中模拟键盘输入。

## 4. 功能需求

### 4.1 项目空间

每个项目包含：名称、描述、图标或颜色标识、默认工作目录、默认 Shell、排序、归档状态。项目目录通过系统文件夹选择器配置，允许含空格及中文路径。支持通用命令空间（不强制绑定目录）。

选择项目时展示其命令；不自动向已有终端发送 `cd`，不自动运行任何命令。切换项目不应关闭其他项目正在运行的终端。新建终端时默认继承项目配置。目录不存在时提示重新选择，不静默回退到其他目录。

### 4.2 命令库

命令字段：标题（支持中文）、项目、分类、标签、描述、命令正文、命令类型（单行/多行脚本）、可选工作目录覆盖、Shell 类型（继承项目/PowerShell 7/Windows PowerShell 5.1）、收藏标志、风险级别、创建时间、更新时间、最近使用时间及执行次数。

功能：新增、编辑、复制为新命令、移动项目、收藏、取消收藏、删除确认；支持多行 PowerShell、管道、引号、here-string、中文及 Unicode 字符；保存时保留原始格式，不擅自改写命令；允许从当前历史记录一键转为命令，要求用户确认名称及项目。提供少量无害示例命令，标注示例且默认不执行，例如 `Get-Location`、`Get-Date`、`git status`（仅适用于 Git 仓库）。

### 4.3 检索与排序

- 查询范围：全部命令、当前项目、收藏、历史记录。
- 匹配字段：中文标题、描述、标签、项目名称、命令正文。
- 多关键词 AND 匹配，大小写不敏感；空格、引号、路径、反斜杠等字符不能导致查询错误。
- 一期使用参数化 SQL + 规范化字符串的子串查询；若引入 SQLite FTS5，应验证中文子串、短关键词及路径搜索，保留 LIKE/其他可靠回退。不得依赖 FTS5 默认英文分词实现中文搜索。
- 优先排序：精确标题、标题子串、标签/项目、命令正文，随后参考收藏、最近使用、频率等；显示排序方式。
- 输入防抖、查询分页、虚拟列表；10,000 条命令本机热查询 P95 目标 ≤200ms（记录测试硬件、样本与测试方法）。

### 4.4 PowerShell 终端（产品最核心模块）

必须是真实 PTY 终端，而不是通过 `exec()` 执行命令后把 stdout 输出到文本框。

支持 PowerShell 7（`pwsh.exe`）与 Windows PowerShell 5.1（`powershell.exe`），启动时检测实际可用的可执行文件，优先 PowerShell 7，未安装则提示并允许选择 5.1。保留用户既有的 Shell 初始化体验；提供可选 `-NoProfile` 模式用于排障，不修改系统执行策略，不默认使用 `-ExecutionPolicy Bypass`。

终端要求：

- 使用持久的交互式 PTY 会话，键盘输入、ANSI/VT 序列、中文、换行、滚动、进度条、交互式输入及 Ctrl+C 正常工作。
- 多标签会话；每个终端拥有独立 ID、Shell 类型、所属项目、初始目录和进程生命周期。切换标签不重启进程；同项目也可新建多个终端。
- 同一会话中执行 `Set-Location`、修改环境变量或激活 Python 虚拟环境后，后续命令应延续会话上下文。
- 支持调整大小时同步 PTY rows/cols；处理后台输出、渲染背压、滚动缓冲区上限及窗口关闭。
- 终端运行状态区分：初始化、交互中/空闲（仅可靠识别时）、未知、已退出、启动失败。不得通过固定等待时间或简单匹配 `PS ...>` 假装可靠检测命令完成。
- 启动长时任务后允许继续浏览命令库、切换项目及打开新终端。关闭运行中的终端应确认；退出应用应提示仍在运行的会话。不能保证外部或脱离会话的子进程一定随 PTY 退出，需测试并明确提示残留进程边界。
- 允许输入 `ssh` 并继续使用交互式远程会话，但 CommandHub 不管理远程凭据、不判断远程 Shell 的真实目录，不向 SSH/未知上下文自动注入命令。

#### 执行模式

| 模式 | 具体行为 |
|---|---|
| 填入终端（默认） | 选定目标、检查上下文，单行命令无末尾回车地填入已确认的空闲提示符，用户可编辑再回车；多行内容使用安全的编辑/确认流程 |
| 立即执行 | 显示实际命令、工作目录、Shell 和会话；用户显式确认后执行，不默认开启 |
| 新建终端运行 | 在指定项目/命令工作目录创建独立会话，再执行经过确认的内容；保留窗口以继续操作 |
| 复制 | 仅写入剪贴板，不执行 |
| 外部终端打开（P1） | 使用 Windows Terminal 或独立 PowerShell 新建窗口/标签；不承诺读取其输出或控制任意现有外部标签 |

重要约束：

1. CommandHub 能可靠控制的是它自己创建并持有的 PTY 会话。不能将任意已打开的 PowerShell/Windows Terminal/IDE 终端当作可直接控制的会话。外部已有会话的接入属于后续显式 Shell 集成方案，不通过 SendKeys、焦点切换、模拟键盘或注入其他进程实现。
2. 禁止向正在运行程序、密码提示、SSH 或状态未知的会话盲目发送命令。对无法可靠确认的上下文，默认提供复制、在独立编辑区预览或新建本地终端运行；若提供手动发送，要求用户主动确认空闲本地提示符与目标会话，不自动回车。
3. 不能用简单 `pty.write(command + '\r')` 处理所有情况。多行脚本即使未附加末尾回车，也可能因内部换行被 Shell 执行。默认在编辑区暂存多行脚本，不逐行注入；显式执行时使用经过验证的脚本文件方式或可靠的 Shell 集成机制，处理 quoting、编码、清理及作用域语义。必须明确脚本作用域与交互式会话的差异。
4. 工作目录优先级：命令显式覆盖 > 项目默认目录 > 用户明确选定的会话目录。实际会话目录未知、与预期目录不一致时，不静默发送；显示差异并提供新建正确目录终端或用户确认继续。不能把会话初始目录误称为当前目录。
5. 已确认的“立即执行”可以先通过专用受控子进程运行脚本并展示真实退出码，或通过可靠的 Shell 集成在目标会话执行。不得将 PTY 进程退出码冒充每条命令的退出码。若使用独立子进程，明确其环境变化不会传回交互式终端。

#### Shell 集成策略

P0 可仅实现受控新会话运行和明确确认后的交互式填入；不得因无法可靠获取逐命令状态而伪造结果。若实现 CommandHub 专属 PowerShell 会话的可选集成脚本，使用仅本次启动有效的初始化方式，提供明确的提示符边界、当前目录和执行状态事件；不要覆盖或破坏用户已有 prompt/PSReadLine 配置。集成失败时可退回标准终端，状态标为未知。远程 Shell、嵌套 Shell、全屏程序等场景仍需保守处理。来自终端输出的标记只用于状态提示，不作为安全授权依据。

### 4.5 历史记录

一期包含两个来源，必须在 UI 中明确区分。

A. 导入已有 PowerShell 历史：

- 支持选择 PSReadLine 历史文件；辅助检测常见目录 `%APPDATA%\Microsoft\Windows\PowerShell\PSReadLine\` 下的 `*_history.txt`；允许通过用户在目标 PowerShell 执行 `(Get-PSReadLineOption).HistorySavePath` 获得实际路径。
- 导入前预览条数、来源及可能含敏感值的风险；用户确认后读取，不修改、不删除原文件。
- 正确处理 PSReadLine 多行历史格式、UTF-8/BOM、CRLF 和异常行；通过真实样本验证，不简单按每个物理换行拆分。
- 支持重复导入幂等；保留不同来源的可追溯信息；允许按精确命令折叠重复项，不擅自修改命令原文。
- 原历史文件通常不包含逐条执行时间、目录、项目和退出码。未知字段使用 null 并显示“未知”，文件修改时间不得伪装成逐条执行时间。历史默认归入未分类，可批量分配项目。

B. CommandHub 本地执行记录：

- 记录由工作台发起的显式执行事件，包括命令快照（经过脱敏策略）、项目、终端 ID、已知工作目录、来源、请求时间、状态、可确认的退出码与耗时。
- 仅填入不等于执行，点击填入不得增加已执行次数；未能观测到用户手动回车的执行不虚构日志。终端直接手输命令的自动采集属于 P1 的可选 Shell 集成，不通过键盘记录器实现，不记录密码输入。
- 支持搜索、筛选、收藏为常用命令、复制、再次运行（重新确认上下文）、删除和清空。
- 默认不持久化完整终端输出。执行输出持久化属于用户主动启用的功能，须有保留期限、容量上限和清除入口。

### 4.6 参数化命令（P1）

支持参数名称、类型（文本、整数、枚举、目录、文件、布尔）、默认值、必填与校验。示例：环境参数 dev/test、版本号、构建目录。参数通过结构化字段传递，使用 PowerShell 适用的参数绑定/转义策略；不能将用户输入直接进行不安全的字符串拼接。不允许参数注入额外命令。执行前展示最终命令或参数清单；敏感参数通过凭据引用或临时输入使用，不写入历史、导出或日志。

## 5. 技术架构

### 5.1 建议技术选型

| 层 | 技术 | 要求 |
|---|---|---|
| 桌面容器 | Electron | 支持原生 PTY 与 Windows 安装包 |
| 前端 | Vue 3 + TypeScript + Vite | Composition API，严格类型检查 |
| UI | Element Plus | 统一主题 token、简体中文 |
| 状态管理 | Pinia | 项目、搜索、设置、会话视图状态 |
| 命令编辑器 | CodeMirror 6 或 Monaco | 选择一种；支持多行与代码高亮，优先轻量 |
| 终端渲染 | @xterm/xterm + @xterm/addon-fit | 真实交互式终端 |
| 终端进程 | node-pty + Windows ConPTY | 主进程或专用本地进程维护 PTY |
| 数据库 | SQLite（建议 better-sqlite3） | 参数化 SQL、迁移、备份；验证原生模块兼容性 |
| 数据校验 | Zod 或等价方案 | IPC 输入及导入格式运行时校验 |
| 测试 | Vitest + Playwright/Electron 或等价 | 单元、集成、真实 Windows E2E |
| 打包 | electron-builder（NSIS） | Windows x64 安装包、卸载流程 |

版本选择由研发 Agent 在真实开发环境中验证：选用相互兼容的稳定版本，锁定 lockfile；不要盲目追求最新版本。先验证 Electron ABI、node-pty、SQLite 原生模块、Windows SDK/编译工具及安装包环境，再开展完整界面开发。打包阶段必须包含原生模块重建和必要的 asar unpack 配置。

不建设 FastAPI、MySQL 或任何远程服务；这是一款独立桌面客户端。macOS 适配通过 ShellAdapter、路径处理与打包配置隔离预留，不提前实现双平台功能。

### 5.2 进程与模块设计

```text
Renderer (Vue 3)
  ├─ Project / Command / History / Search views
  ├─ Command Palette / Editor
  └─ Terminal View (xterm.js)
            │ typed, validated IPC
Preload (contextBridge, narrow API)
            │
Main Process
  ├─ ProjectService / CommandService / HistoryService
  ├─ SearchService / ImportExportService / SettingsService
  ├─ ExecutionPolicy / ExecutionService
  ├─ TerminalSessionManager / ShellAdapter
  ├─ LocalRepository / SQLite Migrations
  └─ Window / Shortcut / Lifecycle Manager
            │                      │
     SQLite + backups       node-pty / ConPTY
                                  │
                          pwsh.exe / powershell.exe
```

主进程负责数据访问、执行策略和会话生命周期；渲染进程只通过明确类型和白名单 API 访问能力。每个 PTY 输出事件携带 sessionId；视图关闭时注销监听。禁止将 `ipcRenderer`、`fs`、`child_process` 或任意 RPC 执行接口完整暴露给渲染层。

IPC 示例（以实际架构定义并测试）：

```text
projects.list / create / update / archive
commands.list / get / create / update / delete / search
history.previewImport / import / list / saveAsCommand / delete
terminals.list / create / resize / input / close
execution.prepare / execute / cancel
settings.get / update
backup.export / previewImport / restore
```

`execution.prepare` 生成明确的执行计划（命令快照、项目、目录、目标会话、风险状态）；`execute` 验证计划未过期且上下文未改变。人工直接在内嵌终端输入本身具有普通 Shell 权限，不能宣称所有用户输入均可被命令库的危险操作规则拦截。

### 5.3 建议目录

```text
commandhub/
  src/
    main/
      db/                 # migration, repositories
      services/           # project, command, history, search, backup
      terminal/           # PTY session, shell adapters
      execution/          # plan, policy, execution
      ipc/                # validated handlers
    preload/
    renderer/
      components/
      views/
      stores/
      composables/
      styles/
    shared/               # types, DTOs, validators
  resources/
  tests/
    unit/
    integration/
    e2e/
  docs/
  package.json
  README.md
  AGENTS.md
```

## 6. 数据设计

SQLite 存放在 Electron `app.getPath('userData')` 下，例如 `commandhub.db`。数据库结构需使用版本化 migration；启用外键与合适的 WAL/事务策略。所有 ID 使用 UUID 或一致的稳定标识，时间存储 UTC，展示按本地时区。

| 表 | 核心字段 |
|---|---|
| projects | id, name, description, root_path, default_shell, sort_order, archived_at, created_at, updated_at |
| categories | id, project_id, name, sort_order |
| commands | id, project_id, category_id, title, description, body, command_type, shell_type, cwd_override, risk_level, favorite, created_at, updated_at |
| tags | id, name |
| command_tags | command_id, tag_id（联合唯一） |
| history_entries | id, source, source_id, fingerprint, body, project_id（可空）, cwd（可空）, occurred_at（可空）, imported_at, sensitive_flag |
| execution_runs | id, command_id（可空）, project_id（可空）, session_id, redacted_snapshot, cwd（可空）, shell_type, requested_at, started_at（可空）, finished_at（可空）, status, exit_code（可空） |
| settings | key, value, updated_at |
| schema_migrations | version, applied_at |

- 通用空间通过明确的项目记录或统一的 nullable 约定实现，不混用；未知项目与通用命令区应能区分。
- 执行次数、最近使用时间可由真实执行记录聚合或事务维护，不能由点击填入推断。
- 删除项目默认建议归档；删除命令不应导致历史快照意外丢失。
- JSON 导出包含 schemaVersion、导出时间、项目、命令、分类、标签；历史和执行记录默认不导出，需显式勾选。导入先校验、预览冲突、选择跳过/复制/覆盖，事务执行。
- 数据库备份使用 SQLite backup API 或等效一致性方案，不直接复制正在写入的 WAL 数据库主文件当作完整备份。恢复前自动备份当前库，校验格式及版本，失败可回滚。

## 7. 安全、权限与可靠性

CommandHub 是能够执行本地代码的桌面工具，安全要求属于 P0。

- Electron 开启 `contextIsolation`、关闭 `nodeIntegration`、开启适用的 renderer sandbox；配置 CSP；只加载本地可信应用资源，限制导航、窗口创建与 IPC sender；不允许远程网页获得终端权限。
- 命令库导入、项目切换、应用启动、搜索选中均不得自动执行命令；自动化任务调度不属于一期。
- 对明显危险命令（删除目录、格式化磁盘、强制推送、数据库破坏性操作、关机、远程部署等）显示完整预览并额外确认。使用保守的规则与可编辑风险标记，明确规则检测无法覆盖所有 PowerShell 动态行为，不能声称形成沙箱或全面防护。
- 默认以普通用户权限运行。不要修改 UAC、执行策略、系统环境或 PowerShell Profile；管理员操作由用户在系统授权下自行选择，不自动提权。
- 本地命令正文可能包含 Token、密码、连接串、私钥等秘密。对历史导入及保存操作提供敏感值检测、提示、跳过/脱敏选项；检测为尽力而为，不能保证识别所有秘密。不要在调试日志中输出命令正文、终端内容、环境变量或凭据。
- SQLite 默认不是加密数据库，明确本机文件访问风险；使用当前用户的本地目录与正常 OS 权限，不承诺阻止同用户或管理员访问。不得默认同步到云端、Git 仓库、个人知识库或第三方。
- 参数化 SQL、运行时输入校验、导入大小限制；不执行导入文件中的代码。终端输出视为不可信数据，不能转为 HTML 或触发应用特权操作；外部链接需确认，禁用或限制 OSC 剪贴板等高风险终端能力。
- 使用结构化诊断日志、错误处理和崩溃恢复；日志仅记录必要元数据。关闭应用前进行数据库安全收尾，不能声称强制退出后可恢复正在运行的 PTY。

## 8. 开发实施计划（按阶段验收）

### M0：技术验证

1. 检查 Windows、Node.js、npm、Git、PowerShell 版本与原生编译环境。
2. 构建最小 Electron + Vue + xterm.js + node-pty 程序。
3. 验证两种 PowerShell（按实际可用情况）、真实交互、中文、Ctrl+C、目录、会话持续性。
4. 验证 SQLite 读写和 migration；生成一次 NSIS 测试包，并在 Windows 上实际启动安装后的程序，验证 node-pty 与 SQLite 模块未丢失。
5. 输出技术验证报告，记录实际版本、问题、解决方式和未验证事项。M0 未通过前不要大规模构建 UI。

### M1：产品基础

完成主界面、项目管理、命令库、分类标签、收藏、SQLite、搜索及命令编辑器，编写单元测试。不得使用仅存在 Pinia 或 localStorage 的假持久化数据替代数据库。

### M2：终端执行闭环

接入真实终端管理器、标签会话、项目工作目录、执行计划、默认填入、立即执行、新会话执行、上下文防误操作、取消与关闭生命周期。完成真实交互 E2E。

### M3：历史与备份

完成 PSReadLine 导入、历史检索、转为常用命令、已确认的执行记录、JSON 导入导出及一致性备份/恢复。处理敏感信息和旧记录未知字段。

### M4：交付

完成键盘体验、浅深色、错误提示、DPI 适配、性能测试、异常测试、安全检查、README、安装包。P1 仅在所有 P0 验收通过后逐步实施。

## 9. 验收标准（必须逐项测试并提供证据）

| 编号 | 场景 | 通过条件 |
|---|---|---|
| AC01 | 创建项目 A/B | 分别配置实际目录，重启后保留，项目命令互不混淆 |
| AC02 | 中文及代码搜索 | 输入“打包”、项目名、`docker`、路径等均正确找到匹配项 |
| AC03 | 键盘操作 | Ctrl+K、方向键、Enter 可完成查找与填入；未确认不执行 |
| AC04 | 命令 CRUD | 标题、标签、收藏、多行及中文内容重启后完整保存 |
| AC05 | Shell 启动 | 能启动真实 PowerShell；无 pwsh 时正常提示/回退到 5.1 |
| AC06 | 项目目录 | 在含中文和空格的目录创建终端，`Get-Location` 返回预期路径 |
| AC07 | 会话持续性 | 设置变量 `$chTest = 'ok'` 后执行 `$chTest` 可得到 `ok`；切换标签后仍保留 |
| AC08 | 会话隔离 | A/B 标签中的变量和目录不串用，切项目不关闭其他会话 |
| AC09 | 默认填入 | 在确认空闲的本地提示符填入 `Write-Output 'CH_TEST'`，未按 Enter 前不产生该命令的执行输出 |
| AC10 | 多行安全 | 含换行/引号/here-string 的脚本仅预览时不会执行；确认运行后得到预期输出 |
| AC11 | 长时与交互任务 | `Start-Sleep -Seconds 30` 或 `Read-Host` 可交互，UI 不冻结，Ctrl+C 正常中断 |
| AC12 | 上下文防误操作 | 运行中、目录不一致、未知状态、交互输入场景不会被自动注入命令 |
| AC13 | 历史导入 | 从真实样本导入、多行保留、重复导入不产生重复资产，未知字段显示未知 |
| AC14 | 历史转命令 | 搜索导入历史，一键保存至指定项目并可编辑、执行 |
| AC15 | 执行状态真实 | 区分填入/执行请求/未知/可确认完成；失败命令不会被虚假标为成功 |
| AC16 | 备份恢复 | 导出、导入预览、冲突处理、恢复后命令及关联数据一致 |
| AC17 | 安全边界 | 未授权 IPC、非法 ID、恶意导入、路径异常被拒绝；打开文件不会自动运行 |
| AC18 | 性能 | 10,000 条样本下热查询 P95 ≤200ms 目标；多终端输出时界面仍可交互 |
| AC19 | 安装包 | 干净 Windows 环境安装后，无需手动启动 Node 服务即可使用终端与数据库 |
| AC20 | 退出与异常 | 退出时确认运行会话，数据库无损坏，重启后数据恢复；记录不能清理的脱离进程边界 |
| AC21 | 高 DPI 与中文 | 125%/150% DPI 下无关键控件截断，终端中文、光标和选择正常 |
| AC22 | 敏感信息 | 含测试 Token 的历史样本能提示/跳过/脱敏；普通日志和默认导出不泄漏测试秘密 |

涉及危险操作的测试仅使用临时目录、模拟输入和无害测试脚本，禁止对真实业务仓库、生产环境或个人文件执行破坏性命令。对于没有测试环境的验收项，标注“未验证”并说明具体阻塞，不能宣称通过。

## 10. 最终交付清单

- 完整可维护的源代码及依赖锁文件。
- Windows x64 NSIS 安装包 `CommandHub-Setup-<version>-x64.exe`（实际名称与版本以构建配置为准）；建议同时提供便携版但非 P0。
- 简体中文 `README.md`：环境准备、安装、开发运行、构建、使用、数据库位置、备份恢复、常见问题。
- `AGENTS.md`：项目目标、架构约束、开发命令、安全边界、测试要求。
- `docs/PRD.md`、`docs/ARCHITECTURE.md`、`docs/DATABASE.md`、`docs/TEST_REPORT.md`、`CHANGELOG.md`。
- 测试代码、Windows 验收记录、核心页面截图及安装包 SHA256 校验值。
- 明确是否完成实际 Windows 安装验证，未签名安装包可能触发 SmartScreen 提示；不伪造签名，不要求用户关闭系统保护。

推荐统一脚本入口（由实际 package.json 实现并文档化）：`npm ci`、`npm run dev`、`npm run typecheck`、`npm run lint`、`npm test`、`npm run build`、`npm run dist:win`。不要在未安装依赖时假称可以运行；不得将数据库、日志、敏感命令、测试密钥或构建产物误提交到 Git。按现有仓库规范提交，不擅自创建公共仓库或推送到未经授权的远程。

## 11. Agent 工作方式与完成定义

1. 首先检查实际仓库和环境，建立简明实施计划；记录所有技术选型及未明确的默认决策。
2. 按 M0→M4 实际修改代码、运行命令、执行测试和修复问题；不只给用户建议或代码片段。
3. 重大调整（改变核心技术栈、引入联网服务、需要管理员权限、覆盖现有用户数据）须说明并取得授权。其余非关键 UI 细节按本文默认值推进。
4. 每阶段给出已完成、验证证据、剩余事项、风险/阻塞；区分实际执行结果与计划。
5. 在最终报告中逐条对应 AC01–AC22，并给出实际安装包路径、启动方式、测试命令、已知限制及下一阶段建议。
6. 一期完成定义：用户可以安装 CommandHub，导入既有 PowerShell 历史，创建多个项目，按中文或命令内容快速检索，把命令安全地送入真实内嵌 PowerShell 或新建正确目录的终端执行，保存并复用命令，重启后数据仍然存在。

## 12. 官方技术参考（实现时核对）

- node-pty / Windows ConPTY：https://github.com/microsoft/node-pty
- node-pty Electron 示例：https://github.com/microsoft/node-pty/tree/main/examples/electron
- xterm.js：https://xtermjs.org/
- Electron 安全指南：https://www.electronjs.org/docs/latest/tutorial/security
- Electron Context Isolation：https://www.electronjs.org/docs/latest/tutorial/context-isolation
- PSReadLine 历史配置：https://learn.microsoft.com/en-us/powershell/module/psreadline/set-psreadlineoption
- Windows Terminal 外部启动参数：https://learn.microsoft.com/en-us/windows/terminal/command-line-arguments
- Electron Builder：https://www.electron.build/

以上选型是研发起点，不是已完成的本机兼容性测试结论；原生依赖兼容性、终端多行输入与状态识别、安装包均须通过 M0 和后续 Windows 验收确认。

---

**立即开始：先完成 M0 技术验证，并在通过后按照优先级实现可安装的 CommandHub MVP。核心原则是命令资产管理与真实 PowerShell 联动，不要把产品做成另一个只能复制文本的笔记工具。**
