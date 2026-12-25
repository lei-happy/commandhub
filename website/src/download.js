const RELEASES_URL = 'https://github.com/lei-happy/commandhub/releases'
const LATEST_API = 'https://api.github.com/repos/lei-happy/commandhub/releases/latest'
const WIN_PATTERN = /^CommandHub-Setup-.+-x64\.exe$/i
const MAC_PATTERN = /^CommandHub-.+-arm64\.dmg$/i

export function detectPlatform() {
  const ua = navigator.userAgent
  if (/Windows/i.test(ua)) {
    return 'windows'
  }
  if (/Mac OS X|Macintosh/i.test(ua) && !/iPhone|iPad|iPod/i.test(ua)) {
    return 'mac'
  }
  return 'other'
}

function pickAsset(assets, pattern) {
  return assets.find((asset) => pattern.test(asset.name)) ?? null
}

function normalizeRelease(data) {
  if (!data || typeof data !== 'object') {
    return null
  }
  if (Array.isArray(data.assets)) {
    return {
      version: typeof data.tag_name === 'string' ? data.tag_name.replace(/^v/, '') : '',
      htmlUrl: typeof data.html_url === 'string' ? data.html_url : RELEASES_URL,
      windows: pickAsset(data.assets, WIN_PATTERN),
      mac: pickAsset(data.assets, MAC_PATTERN)
    }
  }
  return {
    version: typeof data.version === 'string' ? data.version : '',
    htmlUrl: typeof data.htmlUrl === 'string' ? data.htmlUrl : RELEASES_URL,
    windows: data.windows ?? null,
    mac: data.mac ?? null
  }
}

export async function fetchBundledRelease() {
  const response = await fetch('./release.json', { cache: 'no-cache' })
  if (!response.ok) {
    throw new Error('bundled release missing')
  }
  return normalizeRelease(await response.json())
}

export async function fetchLatestRelease() {
  const response = await fetch(LATEST_API, {
    headers: { Accept: 'application/vnd.github+json' }
  })
  if (!response.ok) {
    throw new Error('release lookup failed')
  }
  return normalizeRelease(await response.json())
}

function setLink(anchor, href, downloadName) {
  if (!anchor) {
    return
  }
  anchor.href = href
  if (downloadName) {
    anchor.setAttribute('download', downloadName)
  } else {
    anchor.removeAttribute('download')
  }
}

export async function initDownloads(dict) {
  const platform = detectPlatform()
  const versionNodes = document.querySelectorAll('[data-release-version]')
  const winLink = document.querySelector('[data-download="windows"]')
  const macLink = document.querySelector('[data-download="mac"]')
  const heroLink = document.querySelector('[data-download="hero"]')
  const macPending = document.querySelector('[data-mac-pending]')

  const fallback = {
    version: '',
    htmlUrl: RELEASES_URL,
    windows: null,
    mac: null
  }

  let release = fallback
  try {
    release = (await fetchBundledRelease()) ?? fallback
  } catch {
    release = fallback
  }
  try {
    release = (await fetchLatestRelease()) ?? release
  } catch {
    // Keep the bundled release when the GitHub API is unavailable or rate-limited.
  }

  const versionText = release.version || dict.versionUnknown
  versionNodes.forEach((node) => {
    node.textContent = versionText
  })

  if (release.windows) {
    setLink(winLink, release.windows.browser_download_url, release.windows.name)
    winLink?.removeAttribute('data-fallback')
  } else {
    setLink(winLink, RELEASES_URL)
    winLink?.setAttribute('data-fallback', 'true')
  }

  if (release.mac) {
    setLink(macLink, release.mac.browser_download_url, release.mac.name)
    macLink?.removeAttribute('data-fallback')
    macPending?.setAttribute('hidden', '')
  } else {
    setLink(macLink, RELEASES_URL)
    macLink?.setAttribute('data-fallback', 'true')
    macPending?.removeAttribute('hidden')
  }

  if (heroLink) {
    if (platform === 'windows' && release.windows) {
      setLink(heroLink, release.windows.browser_download_url, release.windows.name)
      heroLink.dataset.heroMode = 'windows'
    } else if (platform === 'mac' && release.mac) {
      setLink(heroLink, release.mac.browser_download_url, release.mac.name)
      heroLink.dataset.heroMode = 'mac'
    } else {
      setLink(heroLink, '#download')
      heroLink.dataset.heroMode = 'section'
    }
  }

  return { platform, release }
}

export function refreshDownloadLabels(dict) {
  const winLink = document.querySelector('[data-download="windows"]')
  const macLink = document.querySelector('[data-download="mac"]')
  const heroLink = document.querySelector('[data-download="hero"]')
  if (winLink) {
    winLink.textContent =
      winLink.getAttribute('data-fallback') === 'true' ? dict.downloadPending : dict.downloadWin
  }
  if (macLink) {
    macLink.textContent =
      macLink.getAttribute('data-fallback') === 'true' ? dict.downloadPending : dict.downloadMac
  }
  if (heroLink) {
    const mode = heroLink.dataset.heroMode
    if (mode === 'windows') {
      heroLink.textContent = dict.heroDownloadWin
    } else if (mode === 'mac') {
      heroLink.textContent = dict.heroDownloadMac
    } else {
      heroLink.textContent = dict.heroDownload
    }
  }
}
