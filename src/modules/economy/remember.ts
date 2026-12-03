/** Preferencias de vista guardadas solo en este navegador (si no se puede, se usa el valor por defecto) */
export function remembered(k: string, def: string) {
  try {
    return localStorage.getItem('econom:view:' + k) ?? def
  } catch {
    return def
  }
}
export function remember(k: string, v: string) {
  try {
    localStorage.setItem('econom:view:' + k, v)
  } catch {
    /* sin almacenamiento */
  }
}
