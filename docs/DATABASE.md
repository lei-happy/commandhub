# 数据库

文件位置：Electron `app.getPath('userData')/commandhub.db`。使用 WAL，开启外键。时间用 UTC ISO 字符串保存。

`schema_migrations` 记录已应用的版本。当前版本是 2。版本 2 放宽了 Shell 和历史来源的检查约束：`default_shell` 与 `shell_type` 可以是 `zsh`，历史 `source` 可以是 `zsh_history`。

| 表 | 用途 |
|---|---|
| projects | 项目。`kind = general` 是通用命令区，和未归类历史的空项目不同 |
| categories | 项目内分类 |
| commands | 命令正文、风险、收藏、搜索用的规范化列、执行次数 |
| tags / command_tags | 标签 |
| history_entries | PSReadLine、zsh 历史导入或工作台显式执行。`occurred_at` 和 `cwd` 可以为空 |
| execution_runs | 显式执行。快照经过脱敏。退出码可以为空 |
| settings | JSON 配置 |

执行次数只在确认执行后增加，填入终端不增加。删除命令不会删除历史快照。删除项目在界面上是归档。

JSON 导出包含 `schemaVersion`、项目、分类、命令和标签。历史与执行记录默认不导出。导入先做格式校验，冲突可以跳过、复制或覆盖，并在一个事务里写入。
