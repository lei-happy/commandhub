import type { RiskLevel } from './types'

export interface RiskFinding {
  level: RiskLevel
  reasons: string[]
}

interface RiskRule {
  re: RegExp
  reason: string
  level: Exclude<RiskLevel, 'normal'>
}

const RULES: readonly RiskRule[] = [
  {
    re: /\bremove-item\b[\s\S]{0,240}-recurse|\brm\s+-[^\n]*r|\bdel\s+\/s|\brmdir\s+\/s/i,
    reason: 'risk.recursiveDelete',
    level: 'danger'
  },
  {
    re: /\bformat-volume\b|\bclear-disk\b|\bclear-partition\b|\bdiskpart\b|\bdiskutil\s+erase\b|\bdd\b[^\n]{0,160}\bof=\/dev\//i,
    reason: 'risk.disk',
    level: 'danger'
  },
  {
    re: /\b(stop-computer|restart-computer)\b|\bshutdown(\.exe)?\b|\b(reboot|halt|poweroff)\b/i,
    reason: 'risk.shutdown',
    level: 'danger'
  },
  {
    re: /\bgit\s+push\b[\s\S]{0,160}--force|\bgit\s+reset\s+--hard\b|\bgit\s+clean\b[^\n]*-[a-z]*f/i,
    reason: 'risk.gitDestructive',
    level: 'danger'
  },
  {
    re: /\bdrop\s+(database|table)\b|\btruncate\s+table\b/i,
    reason: 'risk.database',
    level: 'danger'
  },
  {
    re: /\binvoke-expression\b|\biex\b|\bdownloadstring\b|\biwr\b[^\n]{0,120}\|\s*iex\b|\b(curl|wget)\b[^\n]{0,240}\|\s*(sudo\s+)?(ba)?sh\b/i,
    reason: 'risk.dynamicExec',
    level: 'danger'
  },
  {
    re: /\bset-executionpolicy\b/i,
    reason: 'risk.executionPolicy',
    level: 'caution'
  },
  {
    re: /\bsudo\b/i,
    reason: 'risk.sudo',
    level: 'caution'
  },
  {
    re: /\bgit\s+push\b/i,
    reason: 'risk.gitPush',
    level: 'caution'
  }
]

function rank(level: RiskLevel): number {
  switch (level) {
    case 'normal':
      return 0
    case 'caution':
      return 1
    case 'danger':
      return 2
    default: {
      const neverLevel: never = level
      return neverLevel
    }
  }
}

export function assessRisk(body: string, marked: RiskLevel): RiskFinding {
  const reasons: string[] = []
  let level: RiskLevel = marked
  if (marked === 'caution') {
    reasons.push('risk.markedCaution')
  } else if (marked === 'danger') {
    reasons.push('risk.markedDanger')
  }
  for (const rule of RULES) {
    if (!rule.re.test(body)) {
      continue
    }
    reasons.push(rule.reason)
    if (rank(rule.level) > rank(level)) {
      level = rule.level
    }
  }
  return { level, reasons }
}
