import { writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outFile = resolve(root, 'public', 'release.json')
const api = 'https://api.github.com/repos/lei-happy/commandhub/releases/latest'
const winPattern = /^CommandHub-Setup-.+-x64\.exe$/i
const macPattern = /^CommandHub-.+-arm64\.dmg$/i

function pick(assets, pattern) {
  const asset = assets.find((item) => pattern.test(item.name))
  if (!asset) {
    return null
  }
  return {
    name: asset.name,
    browser_download_url: asset.browser_download_url
  }
}

try {
  const response = await fetch(api, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'CommandHubSite'
    }
  })
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}`)
  }
  const data = await response.json()
  const assets = Array.isArray(data.assets) ? data.assets : []
  const payload = {
    version: typeof data.tag_name === 'string' ? data.tag_name.replace(/^v/, '') : '',
    htmlUrl:
      typeof data.html_url === 'string'
        ? data.html_url
        : 'https://github.com/lei-happy/commandhub/releases',
    windows: pick(assets, winPattern),
    mac: pick(assets, macPattern)
  }
  await writeFile(outFile, `${JSON.stringify(payload, null, 2)}\n`)
  console.log(`updated ${outFile} to ${payload.version || 'unknown'}`)
} catch (error) {
  console.warn(`keeping existing release.json: ${error instanceof Error ? error.message : error}`)
}
