import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { SessionLaunch, SubprocessLaunch, WrittenScript } from '../types'

const ZSH_INTEGRATION = String.raw`
emulate -L zsh
setopt PROMPT_SUBST
typeset -g CH_PROMPTS=0

ch_osc() {
  print -rn -- $'\e]7771;'"$1"$'\a'
}

ch_urlencode() {
  emulate -L zsh
  setopt localoptions shwordsplit
  local out="" b char
  local bytes
  bytes=$(printf '%s' "$1" | od -An -tu1)
  for b in $bytes; do
    if (( b == 45 || b == 46 || b == 95 || b == 126 || (b >= 48 && b <= 57) || (b >= 65 && b <= 90) || (b >= 97 && b <= 122) )); then
      printf -v char '%b' "\\$(printf '%03o' "$b")"
      out="$out$char"
    else
      printf -v char '%%%02X' "$b"
      out="$out$char"
    fi
  done
  print -rn -- "$out"
}

ch_prompt_end() {
  local enc
  enc=$(ch_urlencode "$PWD")
  print -rn -- $'\e]7771;B;'"$enc"$'\a'
}

ch_precmd() {
  local code=$?
  local flag=True
  CH_PROMPTS=$((CH_PROMPTS + 1))
  if (( CH_PROMPTS > 1 )); then
    if (( code != 0 )); then
      flag=False
    fi
    ch_osc "D;$code;$flag"
  fi
  ch_osc "A"
}

ch_install() {
  autoload -Uz add-zsh-hook
  add-zsh-hook precmd ch_precmd
  case $PROMPT in
    *'$(ch_prompt_end)'*) ;;
    *) PROMPT="$PROMPT"$'$(ch_prompt_end)' ;;
  esac
}

ch_install
if [[ $CH_LOAD_USER_RC == 1 && -f $HOME/.zshrc ]]; then
  source $HOME/.zshrc
  ch_install
fi
ch_osc "I"
`.trim()

export function quoteZsh(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`
}

export function prepareZshLaunch(input: {
  cwd: string
  noProfile: boolean
  userData: string
}): SessionLaunch {
  const dir = path.join(input.userData, 'tmp', `zsh-${randomUUID()}`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, '.zshrc'), `${ZSH_INTEGRATION}\n`, 'utf8')
  return {
    args: ['-i'],
    cwd: input.cwd,
    env: {
      ZDOTDIR: dir,
      CH_LOAD_USER_RC: input.noProfile ? '0' : '1'
    },
    useConpty: false,
    cleanupPath: dir
  }
}

export function writeZshScript(dir: string, body: string): WrittenScript {
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${randomUUID()}.zsh`)
  fs.writeFileSync(file, body, 'utf8')
  return { path: file, sourceLine: `source ${quoteZsh(file)}` }
}

export function zshSubprocess(scriptPath: string): SubprocessLaunch {
  return { args: [scriptPath], windowsHide: false }
}

export function zshDirectory(cwd: string, line: string): string {
  return `cd -- ${quoteZsh(cwd)} && ${line}`
}
