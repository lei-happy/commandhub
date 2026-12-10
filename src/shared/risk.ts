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
    reason: '可能递归删除文件',
    level: 'danger'
  },
  {
    re: /\bformat-volume\b|\bclear-disk\b|\bclear-partition\b|\bdiskpart\b/i,
    reason: '可能清除或格式化磁盘',
    level: 'danger'
  },
  {
    re: /\b(stop-computer|restart-computer)\b|\bshutdown(\.exe)?\b/i,
    reason: '可能关机或重启',
    level: 'danger'
  },
  {
    re: /\bgit\s+push\b[\s\S]{0,160}--force|\bgit\s+reset\s+--hard\b|\bgit\s+clean\b[^\n]*-[a-z]*f/i,
    reason: '可能破坏 Git 历史或未提交文件',
    level: 'danger'
  },
  {
    re: /\bdrop\s+(database|table)\b|\btruncate\s+table\b/i,
    reason: '可能破坏数据库',
    level: 'danger'
  },
  {
    re: /\binvoke-expression\b|\biex\b|\bdownloadstring\b|\biwr\b[^\n]{0,120}\|\s*iex\b/i,
    reason: '会动态执行字符串或远程内容',
    level: 'danger'
  },
  {
    re: /\bset-executionpolicy\b/i,
    reason: '会修改 PowerShell 执行策略',
    level: 'caution'
  },
  {
    re: /\bgit\s+push\b/i,
    reason: '会向远程仓库推送',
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
    reasons.push('这条命令被标记为需要留意')
  } else if (marked === 'danger') {
    reasons.push('这条命令被标记为高风险')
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
