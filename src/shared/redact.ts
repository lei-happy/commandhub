interface SecretRule {
  name: string
  create: () => RegExp
  replace: (match: string, groups: string[]) => string
}

const RULES: readonly SecretRule[] = [
  {
    name: 'private-key',
    create: () => /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    replace: () => '***'
  },
  {
    name: 'github-token',
    create: () => /\bgh[pousr]_[A-Za-z0-9_]{16,}\b/g,
    replace: () => '***'
  },
  {
    name: 'aws-key',
    create: () => /\bAKIA[0-9A-Z]{16}\b/g,
    replace: () => '***'
  },
  {
    name: 'bearer',
    create: () => /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
    replace: () => 'Bearer ***'
  },
  {
    name: 'assignment',
    create: () =>
      /\b(password|passwd|pwd|secret|token|api[_-]?key|connectionstring)\b(\s*[=:]\s*)([^\s;,'"]+)/gi,
    replace: (_match, groups) => `${groups[0] ?? 'secret'}${groups[1] ?? '='}***`
  }
]

export function findSecrets(text: string): string[] {
  const found: string[] = []
  for (const rule of RULES) {
    if (rule.create().test(text)) {
      found.push(rule.name)
    }
  }
  return found
}

export function redactSecrets(text: string): { text: string; redacted: boolean } {
  let next = text
  let redacted = false
  for (const rule of RULES) {
    next = next.replace(rule.create(), (...args: string[]) => {
      redacted = true
      const groups = args.slice(1, -2)
      return rule.replace(args[0] ?? '', groups)
    })
  }
  return { text: next, redacted }
}
