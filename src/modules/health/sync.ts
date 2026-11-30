/**
 * Copia de los datos de Salud a Google Sheets (para seguir usándolos en el Sheet y en Gemini).
 *
 * Cómo funciona: un script de Apps Script dentro del Sheet del usuario llama cada hora a la función
 * health_export de la base de datos con una clave personal. La clave la genera la app, se enseña
 * una sola vez y en la base de datos solo se guarda su huella SHA-256. Con la clave solo se puede
 * leer (nunca cambiar) y se puede revocar o cambiar en cualquier momento.
 */

/** Clave nueva: 32 bytes aleatorios (256 bits) en base64url → 43 caracteres */
export function newToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/** Huella SHA-256 en hexadecimal (la misma que calcula la base de datos) */
export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** Código para pegar en Extensiones → Apps Script del Google Sheet. No lleva la clave personal. */
export function appsScript(call: { url: (fn: string) => string; headers: Record<string, string> }): string {
  return `// Vitalia → Google Sheets (módulo Salud)
// Copia tus entrenos, peso, creatina, pastilla, insulina y agua a las pestañas SALUD_SERIES y SALUD_DIARIO.
// Solo lee: con la clave no se puede cambiar nada en Vitalia. Guía: docs/salud-google-sheets.md
const ECONOM_URL = ${JSON.stringify(call.url('health_export'))};
const ECONOM_HEADERS = ${JSON.stringify(call.headers)}; // clave pública de la app, no da acceso a datos por sí sola
const TIPOS = { weight: 'Peso', assisted: 'Asistida (el peso es la ayuda: menos es mejor)', reps: 'Solo repeticiones' };

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Vitalia')
    .addItem('1. Poner mi clave', 'configurarClave')
    .addItem('2. Copiar cada hora', 'instalarActivador')
    .addItem('Copiar ahora', 'sincronizar')
    .addSeparator()
    .addItem('Dejar de copiar', 'quitarActivador')
    .addToUi();
}

function configurarClave() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Clave de Vitalia', 'Pega la clave de Vitalia (Salud → Ajustes → Google Sheets):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const clave = r.getResponseText().trim();
  if (clave.length < 40) return ui.alert('Esa clave no está completa. Cópiala otra vez desde la app.');
  // Propiedades de usuario: solo tu cuenta de Google puede leerla, aunque compartas el Sheet
  PropertiesService.getUserProperties().setProperty('ECONOM_CLAVE', clave);
  sincronizar();
  ui.alert('Listo. Tus datos están en SALUD_SERIES y SALUD_DIARIO. Ahora usa "2. Copiar cada hora".');
}

function sincronizar() {
  const clave = PropertiesService.getUserProperties().getProperty('ECONOM_CLAVE');
  if (!clave) throw new Error('Falta la clave: menú Vitalia → 1. Poner mi clave');
  const res = UrlFetchApp.fetch(ECONOM_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: ECONOM_HEADERS,
    payload: JSON.stringify({ p_token: clave }),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error('Vitalia no ha dado los datos (' + res.getResponseCode() + '). Si cambiaste la clave en la app, ponla otra vez.');
  }
  const d = JSON.parse(res.getContentText());
  const zona = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  const fecha = (s) => Utilities.parseDate(s, zona, 'yyyy-MM-dd');
  const vacio = (v) => (v === null || v === undefined ? '' : v);
  const vaso = d.settings ? d.settings.water_glass_ml : 600;
  escribir('SALUD_SERIES',
    ['FECHA', 'EJERCICIO', 'GRUPO', 'TIPO', 'SERIE', 'REPS', 'PESO (kg)', 'NOTA', 'NOTA DEL ENTRENO'],
    d.sets.map((s) => [fecha(s.date), s.exercise, s.muscle, TIPOS[s.mode] || s.mode, s.set, s.reps, vacio(s.weight), s.note, s.session_note]),
    d.generated_at);
  escribir('SALUD_DIARIO',
    ['FECHA', 'PESO (kg)', 'NOTA DEL PESO', 'CREATINA', 'PASTILLA (MAÑANA)', 'INSULINA LENTA (NOCHE)', 'VASOS DE AGUA', 'AGUA (L)'],
    d.days.map((x) => [fecha(x.date), vacio(x.weight), x.weight_note || '', x.creatine === true, x.pill === true, x.insulin === true, vacio(x.water),
      x.water === null || x.water === undefined ? '' : Math.round(x.water * vaso) / 1000]),
    d.generated_at);
}

function escribir(nombre, cabecera, filas, cuando) {
  const ss = SpreadsheetApp.getActive();
  const hoja = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  hoja.clearContents();
  const datos = [cabecera].concat(filas);
  hoja.getRange(1, 1, datos.length, cabecera.length).setValues(datos);
  hoja.getRange(2, 1, Math.max(1, filas.length), 1).setNumberFormat('dd/mm/yyyy');
  hoja.setFrozenRows(1);
  hoja.getRange('A1').setNote('Copiado de Vitalia: ' + cuando + '. No edites esta pestaña: se reescribe en cada copia.');
}

function instalarActivador() {
  quitarActivador();
  ScriptApp.newTrigger('sincronizar').timeBased().everyHours(1).create();
  SpreadsheetApp.getUi().alert('Hecho: se copiará cada hora.');
}

function quitarActivador() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'sincronizar')
    .forEach((t) => ScriptApp.deleteTrigger(t));
}
`
}
