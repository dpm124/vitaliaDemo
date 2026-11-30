import { BackendError, type BackendErrorCode } from './backend/types'

const MESSAGES: Record<BackendErrorCode, string> = {
  invalid_credentials: 'Email o contraseña incorrectos',
  email_not_confirmed: 'Confirma tu email antes de entrar (revisa tu correo)',
  rate_limited: 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
  invalid_code: 'Código incorrecto o caducado',
  weak_password: 'Esa contraseña no es válida: usa 12 caracteres o más, con minúsculas, mayúsculas, números y un símbolo, y que no sea común',
  same_password: 'La nueva contraseña debe ser distinta de la actual',
  reauthentication_needed: 'Por seguridad, cierra sesión y vuelve a entrar antes de hacer este cambio',
  network: 'No hay conexión con el servidor. Inténtalo de nuevo.',
  unknown: 'No se ha podido completar. Inténtalo de nuevo.',
}

/**
 * Mensaje claro para el usuario a partir de un error de cuentas.
 * Nunca muestra el texto interno del proveedor: solo el código normalizado por el adaptador.
 */
export function authError(e: unknown): string {
  return MESSAGES[e instanceof BackendError ? e.code : 'unknown']
}
