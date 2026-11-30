import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Fecha de la última versión de esta política: cámbiala cada vez que cambie el texto */
export const PRIVACY_UPDATED = '25 de noviembre de 2026'

const contact = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim()

/**
 * Política de privacidad pública (sin iniciar sesión), en /privacidad.
 * Google la pide para publicar el inicio de sesión con Google.
 */
export function Privacy() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link to="/" className="mb-6 inline-flex items-center gap-2 font-semibold">
        <img src="/icons/favicon-64.png" alt="" width={32} height={32} className="h-8 w-8" /> Vitalia
      </Link>
      <h1 className="text-3xl font-bold tracking-tight">Política de privacidad</h1>
      <p className="mt-1 text-sm muted">Última actualización: {PRIVACY_UPDATED}</p>

      <div className="mt-6 space-y-6 leading-relaxed">
        <Section title="Qué es Vitalia">
          <p>
            Vitalia es una aplicación gratuita para llevar tu economía personal (ingresos y gastos, varias economías separadas, metas de ahorro e
            inversión y tu patrimonio) y tus entrenos del gimnasio. Es un proyecto personal, sin publicidad y sin ánimo de lucro.
          </p>
        </Section>

        <Section title="Qué datos se guardan">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>Tu cuenta:</b> tu email y, si entras con Google, el nombre, el email y la dirección de la foto de perfil que Google comparte. La app
              solo usa el nombre y el email. Si usas contraseña, se guarda cifrada (nunca en texto).
            </li>
            <li>
              <b>Lo que tú escribes:</b> movimientos, categorías, economías, metas, entidades, saldos y su historial. En el módulo Salud: tus
              ejercicios y series, tu peso corporal, si has tomado la pastilla de la mañana, la insulina lenta de la noche y la creatina, y los vasos de agua. Son datos de salud: solo se guardan porque tú
              los apuntas y solo los ves tú.
            </li>
            <li>
              <b>Datos técnicos:</b> los proveedores que alojan la app guardan registros de acceso (por ejemplo, dirección IP y fecha) durante un
              tiempo limitado, por seguridad. La tipografía de la app se descarga de Google Fonts, así que al abrirla Google recibe tu dirección
              IP.
            </li>
            <li>
              <b>En tu navegador:</b> la sesión iniciada y la hora de tu última actividad, para cerrar la sesión si dejas de usar la app. No se usan
              cookies de publicidad ni herramientas de analítica.
            </li>
          </ul>
        </Section>

        <Section title="Para qué se usan">
          <p>
            Solo para que la app funcione: iniciar sesión y guardar y mostrarte tus datos. No se venden, no se ceden a terceros y no se usan para
            publicidad ni para crear perfiles.
          </p>
        </Section>

        <Section title="Dónde están y quién los ve">
          <ul className="list-disc space-y-1 pl-5">
            <li>Los datos se guardan en Supabase, en servidores de la Unión Europea (París). La web la sirve Cloudflare.</li>
            <li>
              Si activas la copia a Google Sheets (Salud → Ajustes), tus datos de Salud se copian cada hora a tu propio Google Sheet, que guarda
              Google en tu cuenta. Puedes desactivarla cuando quieras.
            </li>
            <li>
              La base de datos solo deja que cada usuario lea y cambie sus propios datos. Si activas la verificación en dos pasos, sin el código
              no se puede acceder a ellos.
            </li>
            <li>
              Quien administra el proyecto tiene acceso técnico a la base de datos, pero no la consulta salvo para resolver un problema que tú
              pidas.
            </li>
          </ul>
        </Section>

        <Section title="Cuánto tiempo se guardan">
          <p>Mientras tengas la cuenta. Al borrarla se eliminan tu cuenta y todos tus datos.</p>
        </Section>

        <Section title="Tus derechos">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>Descargar tus datos:</b> en la app, <i>Ajustes → Exportar</i> (en Economía y en Salud).
            </li>
            <li>
              <b>Corregirlos:</b> desde la propia app.
            </li>
            <li>
              <b>Borrar tu cuenta y todos tus datos:</b> en el menú de tu cuenta, <i>Borrar mi cuenta</i>.
            </li>
            <li>
              Si crees que no se están tratando bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos (
              <a className="text-indigo-600 underline dark:text-indigo-400" href="https://www.aepd.es" target="_blank" rel="noreferrer">
                aepd.es
              </a>
              ).
            </li>
          </ul>
        </Section>

        {contact && (
          <Section title="Contacto">
            <p>
              Para cualquier duda sobre tus datos, escribe a{' '}
              <a className="text-indigo-600 underline dark:text-indigo-400" href={`mailto:${contact}`}>
                {contact}
              </a>
              .
            </p>
          </Section>
        )}
      </div>

      <Link to="/" className="btn-ghost mt-8">
        Volver a la app
      </Link>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}
