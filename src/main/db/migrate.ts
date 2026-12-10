import type { AppDatabase } from './connection'

const MIGRATIONS: readonly { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        root_path TEXT,
        default_shell TEXT NOT NULL,
        color TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        archived_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (kind IN ('project', 'general')),
        CHECK (default_shell IN ('pwsh', 'powershell'))
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        UNIQUE (project_id, name)
      );

      CREATE TABLE IF NOT EXISTS commands (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
        category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL,
        command_type TEXT NOT NULL,
        shell_type TEXT NOT NULL,
        cwd_override TEXT,
        risk_level TEXT NOT NULL,
        favorite INTEGER NOT NULL DEFAULT 0,
        is_sample INTEGER NOT NULL DEFAULT 0,
        use_count INTEGER NOT NULL DEFAULT 0,
        last_used_at TEXT,
        title_norm TEXT NOT NULL,
        meta_norm TEXT NOT NULL,
        body_norm TEXT NOT NULL,
        search_norm TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (command_type IN ('single', 'script')),
        CHECK (shell_type IN ('inherit', 'pwsh', 'powershell')),
        CHECK (risk_level IN ('normal', 'caution', 'danger'))
      );

      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE
      );

      CREATE TABLE IF NOT EXISTS command_tags (
        command_id TEXT NOT NULL REFERENCES commands(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY (command_id, tag_id)
      );

      CREATE TABLE IF NOT EXISTS history_entries (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        source_id TEXT,
        fingerprint TEXT NOT NULL,
        body TEXT NOT NULL,
        project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
        cwd TEXT,
        occurred_at TEXT,
        imported_at TEXT NOT NULL,
        sensitive_flag INTEGER NOT NULL DEFAULT 0,
        collapsed_count INTEGER NOT NULL DEFAULT 1,
        CHECK (source IN ('psreadline', 'execution'))
      );

      CREATE UNIQUE INDEX IF NOT EXISTS history_source_fingerprint
        ON history_entries (source, ifnull(source_id, ''), fingerprint);

      CREATE TABLE IF NOT EXISTS execution_runs (
        id TEXT PRIMARY KEY,
        command_id TEXT REFERENCES commands(id) ON DELETE SET NULL,
        project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
        session_id TEXT,
        redacted_snapshot TEXT NOT NULL,
        cwd TEXT,
        shell_type TEXT NOT NULL,
        requested_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT,
        status TEXT NOT NULL,
        exit_code INTEGER,
        duration_ms INTEGER
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS commands_project_idx ON commands (project_id);
      CREATE INDEX IF NOT EXISTS commands_favorite_idx ON commands (favorite);
      CREATE INDEX IF NOT EXISTS history_project_idx ON history_entries (project_id);
    `
  }
]

export function migrate(db: AppDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `)
  const current = db
    .prepare('SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations')
    .get() as {
    version: number
  }
  for (const migration of MIGRATIONS) {
    if (migration.version <= current.version) {
      continue
    }
    const apply = db.transaction(() => {
      db.exec(migration.sql)
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        migration.version,
        new Date().toISOString()
      )
    })
    apply()
  }
}
