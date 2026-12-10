import type { CommandType } from './types'

export function normalizeText(value: string): string {
  return value.normalize('NFKC').toLowerCase()
}

export function tokenizeQuery(query: string): string[] {
  return normalizeText(query)
    .split(/\s+/)
    .filter((token) => token.length > 0)
}

export function likePattern(token: string): string {
  const escaped = token.replace(/[\\%_]/g, (char) => `\\${char}`)
  return `%${escaped}%`
}

export function detectCommandType(body: string): CommandType {
  const withoutTrailingBreaks = body.replace(/(?:\r?\n)+$/, '')
  return /[\r\n]/.test(withoutTrailingBreaks) ? 'script' : 'single'
}

export function rankMatch(
  titleNorm: string,
  metaNorm: string,
  bodyNorm: string,
  tokens: string[]
): number {
  if (tokens.length === 0) {
    return 0
  }
  let worst = 0
  for (const token of tokens) {
    let score = 3
    if (titleNorm === token) {
      score = 0
    } else if (titleNorm.includes(token)) {
      score = 1
    } else if (metaNorm.includes(token)) {
      score = 2
    } else if (bodyNorm.includes(token)) {
      score = 3
    }
    if (score > worst) {
      worst = score
    }
  }
  return worst
}

export function sortLabel(sort: string, hasQuery: boolean): string {
  if (hasQuery && sort === 'relevance') {
    return '相关度（标题优先，其次标签和项目，然后命令正文）'
  }
  switch (sort) {
    case 'updated':
      return '最近更新'
    case 'lastUsed':
      return '最近使用'
    case 'useCount':
      return '使用次数'
    case 'title':
      return '标题'
    case 'relevance':
      return '相关度（标题优先，其次标签和项目，然后命令正文）'
    default: {
      const neverSort: never = sort as never
      return neverSort
    }
  }
}
