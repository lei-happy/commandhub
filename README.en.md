# CommandHub

[中文](README.md)

Find, reuse, and run the commands you actually use.

CommandHub is a desktop app for Windows and Apple silicon Macs. It keeps a project command library, history search, and a terminal the app opened itself: organize commands by project, search by name or command text, then send them into that terminal. Windows uses PowerShell. macOS uses the system zsh. Command text is not translated from one shell to the other.

Data stays on this computer. There is no account, no server, and no upload of commands or terminal output.

It is for people who maintain several projects and regularly use Git, Docker, Node.js, Python, and similar tools from a terminal.

## What it does

- **Commands by project.** Each project has a description, a working folder, and a default shell. There is also a General space that is not tied to a folder.
- **Search.** Press `Ctrl+K` or use the search box. Matches titles, descriptions, tags, project names, and command text.
- **A real terminal.** Windows embeds PowerShell 7, or Windows PowerShell 5.1 when 7 is not installed. macOS uses `/bin/zsh`. Multiple tabs, rename, and close.
- **Execution you control.** By default a single-line command is inserted and Enter is not pressed. You can also confirm and run it, open a new terminal and run it, or run it in a separate process and see the exit code.
- **Import history you already have.** Windows reads a PSReadLine history file. macOS reads `~/.zsh_history`. Multiline commands are kept. Preview first, then skip or redact possible secrets. The original file is not modified.
- **Local backup.** Settings can back up and restore the database, and import or export projects and commands as JSON.

## Install

### Windows

Windows 11 x64.

1. Download `CommandHub-Setup-<version>-x64.exe` from [Releases](https://github.com/lei-happy/commandhub/releases).
2. Run the installer. It installs for the current user and does not need administrator rights.
3. Open CommandHub.

The package is not signed yet. Windows SmartScreen may say the publisher is unknown. That is not a reason to turn off system protection.

### macOS

Apple silicon (arm64) only. There is no Intel build.

1. Download `CommandHub-<version>-arm64.dmg` from [Releases](https://github.com/lei-happy/commandhub/releases).
2. Open the disk image and drag CommandHub to Applications.
3. Open CommandHub. The terminal is the system `/bin/zsh`.

The package is not signed yet. macOS may say the developer cannot be verified the first time you open it.

If a release package is not available yet, run it from source as described below.

## Use

1. **Create a project.** Enter a name and description, and choose a working folder. Click the project in the sidebar to open its home page.
2. **Save a command.** Click New command. The title can be in any language. On Windows the body is PowerShell. On macOS it is zsh. Saving does not rewrite the command text, and it does not translate one shell into the other.
3. **Search.** `Ctrl+K` on Windows, `Cmd+K` on macOS. Enter inserts the command into the terminal. `Ctrl+Enter` or `Cmd+Enter` asks to run it, and still asks you to confirm.
4. **Run.**
   - **Insert:** writes into the current terminal and does not press Enter, so you can edit it.
   - **Run now:** after you confirm the command, folder, and shell, runs it in the current terminal.
   - **Run in a new terminal:** opens a terminal in the project folder, then runs it.
   - **Separate process:** shows a real exit code. Environment changes do not return to the interactive terminal.
5. **Import history.** On Windows, choose a PSReadLine `*_history.txt`. A common location is `%APPDATA%\Microsoft\Windows\PowerShell\PSReadLine\`. In PowerShell, `(Get-PSReadLineOption).HistorySavePath` prints the real path. On macOS, choose `~/.zsh_history`.
6. **Close the window.** The app stays available from the tray on Windows, or the menu bar and Dock on macOS. Quit from that menu to exit.

### Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+K` / `Cmd+K` | Open search, with the cursor in the box |
| `Enter` | In search, insert into the terminal without running |
| `Ctrl+Enter` / `Cmd+Enter` | Ask to run. Confirmation is still required |
| `Ctrl+Shift+T` / `Cmd+Shift+T` | New terminal tab |
| Double-click a terminal tab | Rename |
| `Ctrl+C` in the terminal | Interrupt the current command. On macOS, copy is `Cmd+C` and paste is `Cmd+V` |

## Where the data lives

Database file:

Windows:

```text
%APPDATA%\commandhub\commandhub.db
```

macOS:

```text
~/Library/Application Support/commandhub/commandhub.db
```

Settings also shows the full path, and offers backup, restore, and JSON import and export.

The default export includes projects and commands only, not history or run records. The SQLite file is not encrypted. Any program or account on this computer that can read that user's files can open it.

## What it will not do

CommandHub can control only terminals it created. It will not type into an already open Windows Terminal, Terminal.app, IDE, or other terminal window.

It will not send a command when the terminal is busy, when its state cannot be confirmed, or when the current folder does not match the folder the command requires. Dangerous commands ask for an extra confirmation. That is not a sandbox, and it cannot stop you from typing the same command yourself.

The app does not change the PowerShell profile, the execution policy, UAC, or `~/.zshrc`.

## Build from source

Node.js 22 and npm. Windows also needs PowerShell 7 or Windows PowerShell 5.1. macOS uses the system zsh. `npm run dist:mac` has to run on an Apple silicon Mac. A Windows machine cannot produce a runnable dmg.

```text
npm ci
npm run dev
```

Common commands:

```text
npm run typecheck
npm run lint
npm test
npm run build
npm run dist:win
npm run dist:mac
```

`npm run dist:win` writes `CommandHub-Setup-<version>-x64.exe` under `release/`. `npm run dist:mac` writes `CommandHub-<version>-arm64.dmg`.

## Stack

Electron, Vue 3, TypeScript, Vite, xterm.js, node-pty, SQLite (better-sqlite3).

## Contributing

Issues and pull requests are welcome. Include the operating system, whether Windows is using PowerShell 7 or 5.1, and the steps to reproduce. Do not paste commands that contain passwords, tokens, or connection strings.
