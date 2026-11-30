// Pone el modo claro u oscuro elegido antes de pintar la página (evita un parpadeo). Lo mismo hace src/core/theme.ts.
try {
  var t = localStorage.getItem('econom:theme')
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t
} catch (e) {
  /* sin almacenamiento: se sigue el modo del sistema */
}
