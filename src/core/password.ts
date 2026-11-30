/**
 * Política de contraseñas (se comprueba aquí para avisar al momento; Supabase la vuelve a exigir en el servidor
 * con la longitud mínima y los caracteres obligatorios configurados en Authentication > Sign In / Providers > Email:
 * "Lowercase, uppercase letters, digits and symbols").
 */
export const MIN_PASSWORD = 12

/** Los mismos símbolos que cuenta Supabase Auth: otros (€, ¿, ¡...) se aceptan pero no cuentan como símbolo. */
export const PASSWORD_SYMBOLS = '!@#$%^&*()_+-=[]{};\'\\:"|<>?,./`~'

export const PASSWORD_HINT = `Mínimo ${MIN_PASSWORD} caracteres, con minúsculas, mayúsculas, números y algún símbolo (! ? # $ % - …).`

/** Tipos de carácter que faltan, en el orden en que se piden */
export function missingKinds(pw: string): string[] {
  const missing: string[] = []
  if (!/[a-z]/.test(pw)) missing.push('una minúscula')
  if (!/[A-Z]/.test(pw)) missing.push('una mayúscula')
  if (!/[0-9]/.test(pw)) missing.push('un número')
  if (![...pw].some((c) => PASSWORD_SYMBOLS.includes(c))) missing.push('un símbolo')
  return missing
}

function joinEs(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`
}

// Contraseñas más usadas (listas públicas de filtraciones) y variantes típicas en español
const COMMON = new Set(
  `123456 123456789 12345678 12345 1234567 1234567890 123123 111111 000000 qwerty qwerty123 qwertyuiop abc123 password
  password1 password123 contraseña contrasena contraseña123 contrasena123 iloveyou admin admin123 administrador welcome
  bienvenido letmein monkey dragon football futbol barcelona realmadrid madrid sevilla betis atletico valencia
  princesa princess sunshine superman batman starwars pokemon master hello hola holahola tequiero teamo amor
  amorcito corazon mariposa estrella chocolate familia carlos alejandro daniel david diego javier sergio pablo
  maria laura andrea lucia paula marta cristina 1q2w3e4r 1q2w3e4r5t zaq12wsx asdfghjkl asdfgh zxcvbnm qazwsx
  passw0rd p@ssw0rd p@ssword trustno1 whatever secret secreto changeme cambiame cambiar test test123 prueba
  prueba123 usuario user user123 root toor guest invitado 654321 987654321 112233 121212 159753 147258369
  789456123 aaaaaa abcdef abcdefgh abcd1234 1234abcd 11111111 00000000 88888888 99999999 12341234 123qwe
  qwe123 q1w2e3r4 econom economia economia123 dinero ahorro`.split(/\s+/),
)

export function checkPassword(pw: string, email = ''): string | null {
  if (pw.length < MIN_PASSWORD) return `Usa al menos ${MIN_PASSWORD} caracteres`
  if (pw.length > 72) return 'Usa como máximo 72 caracteres'
  const missing = missingKinds(pw)
  if (missing.length) return `Añade ${joinEs(missing)}`
  const lower = pw.toLowerCase()
  const base = lower.replace(/[^a-zñ0-9@]/g, '')
  const local = email.split('@')[0]?.toLowerCase() ?? ''
  if (local.length >= 3 && lower.includes(local)) return 'No uses tu email dentro de la contraseña'
  if (COMMON.has(lower) || COMMON.has(base) || COMMON.has(base.replace(/\d+$/, ''))) return 'Es una contraseña demasiado común'
  if (/^(.)\1+$/.test(pw)) return 'No repitas el mismo carácter'
  return null
}
