export const THEME_KEY = 'azukita-theme'

// Выполняется до отрисовки, чтобы светлая тема не мигала тёмной при загрузке
export const THEME_SCRIPT = `try{if(localStorage.getItem('${THEME_KEY}')==='light')document.documentElement.classList.add('light')}catch(e){}`
