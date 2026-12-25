import { applyLocale, detectLocale, persistLocale } from './i18n.js'
import { initDownloads, refreshDownloadLabels } from './download.js'
import './styles.css'

let locale = detectLocale()
let dict = applyLocale(locale)

document.querySelectorAll('[data-lang]').forEach((button) => {
  button.addEventListener('click', () => {
    const next = button.getAttribute('data-lang')
    if (next !== 'zh' && next !== 'en') {
      return
    }
    locale = next
    persistLocale(locale)
    dict = applyLocale(locale)
    refreshDownloadLabels(dict)
  })
})

initDownloads(dict).then(() => {
  refreshDownloadLabels(dict)
})

const navShell = document.querySelector('.nav-shell')
const navLinks = [...document.querySelectorAll('.nav-links a[href^="#"]')]
const sections = navLinks
  .map((link) => document.querySelector(link.getAttribute('href')))
  .filter(Boolean)

function syncNav() {
  const scrolled = window.scrollY > 16
  navShell?.classList.toggle('is-scrolled', scrolled)

  const mark = Math.max(140, window.innerHeight * 0.32)
  let current = ''
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= mark) {
      current = `#${section.id}`
    }
  }
  navLinks.forEach((link) => {
    const active = link.getAttribute('href') === current
    link.classList.toggle('is-active', active)
    if (active) {
      link.setAttribute('aria-current', 'true')
    } else {
      link.removeAttribute('aria-current')
    }
  })
}

syncNav()
window.addEventListener('scroll', syncNav, { passive: true })
window.addEventListener('resize', syncNav)
