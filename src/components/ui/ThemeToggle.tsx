'use client'

// Переключатель тёмной и светлой темы. По умолчанию тёмная, выбор запоминается в браузере.
import Icon from './Icon'
import { THEME_KEY } from './theme'

export default function ThemeToggle() {
  const toggle = () => {
    const light = document.documentElement.classList.toggle('light')
    try {
      localStorage.setItem(THEME_KEY, light ? 'light' : 'dark')
    } catch {}
  }
  return (
    <button type="button" onClick={toggle} className="az-ib" aria-label="Переключить светлую и тёмную тему">
      <span className="az-when-dark"><Icon name="sun" /></span>
      <span className="az-when-light"><Icon name="moon" /></span>
    </button>
  )
}
