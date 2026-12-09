import Link from 'next/link';

/**
 * Página amable cuando falta configuración: el middleware redirige acá en vez
 * de mostrar un error crudo. En producción solo se ve el mensaje para el
 * usuario; el detalle técnico queda disponible en desarrollo.
 */

function envStatus(key: string): boolean {
  return Boolean(process.env[key]);
}

const row = (ok: boolean, name: string) => (
  <tr key={name} className="border-b border-line/50">
    <td className="py-2 pr-3 font-mono text-xs text-muted-strong">{name}</td>
    <td className={`py-2 text-xs font-semibold ${ok ? 'text-success' : 'text-danger'}`}>
      {ok ? 'configurada ✓' : 'falta'}
    </td>
  </tr>
);

export default function SetupPage() {
  const publicOk = envStatus('NEXT_PUBLIC_SUPABASE_URL') && envStatus('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  const serviceOk = envStatus('SUPABASE_SERVICE_ROLE_KEY');
  const pagosOk = envStatus('MP_ACCESS_TOKEN') && envStatus('MP_WEBHOOK_SECRET');
  const isDev = process.env.NODE_ENV !== 'production';

  if (!isDev) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 py-14 text-center">
        <div className="max-w-sm space-y-4">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl border border-accent/30 bg-foreground/[.04] text-sm font-bold text-accent">
            M
          </span>
          <h1 className="font-display text-lg font-semibold tracking-tight text-foreground">
            Estamos poniendo a punto el simulador
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Volvé en unos minutos. Si el problema sigue, escribinos desde el canal de soporte de tu
            taller.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-14">
      <p className="text-[11px] font-semibold uppercase tracking-[.24em] text-accent">
        Solo desarrollo
      </p>
      <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-foreground">
        Falta configuración del entorno
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        El simulador necesita la conexión con Supabase para arrancar. Copiá{' '}
        <code className="rounded bg-foreground/[.04] px-1.5 py-0.5 font-mono text-xs">.env.local.example</code>{' '}
        a <code className="rounded bg-foreground/[.04] px-1.5 py-0.5 font-mono text-xs">.env.local</code> y
        completá:
      </p>

      <table className="mt-6 w-full rounded-xl border border-line bg-panel p-4 text-left">
        <thead className="px-4 text-[11px] uppercase tracking-[.24em] text-muted-soft">
          <tr>
            <th className="pb-2 pr-3 font-medium">Variable</th>
            <th className="pb-2 font-medium">Estado</th>
          </tr>
        </thead>
        <tbody className="px-4">
          <tr className="border-b border-line/50">
            <td className="py-2 pr-3 text-[11px] uppercase tracking-[.24em] text-accent" colSpan={2}>
              Conexión y autenticación (obligatorias)
            </td>
          </tr>
          {row(envStatus('NEXT_PUBLIC_SUPABASE_URL'), 'NEXT_PUBLIC_SUPABASE_URL')}
          {row(envStatus('NEXT_PUBLIC_SUPABASE_ANON_KEY'), 'NEXT_PUBLIC_SUPABASE_ANON_KEY')}
          {row(serviceOk, 'SUPABASE_SERVICE_ROLE_KEY (solo servidor)')}
          <tr className="border-b border-line/50">
            <td className="py-2 pr-3 text-[11px] uppercase tracking-[.24em] text-accent" colSpan={2}>
              Pagos y notificaciones (opcionales)
            </td>
          </tr>
          {row(pagosOk, 'MP_ACCESS_TOKEN + MP_WEBHOOK_SECRET')}
          {row(envStatus('NEXT_PUBLIC_MP_PUBLIC_KEY'), 'NEXT_PUBLIC_MP_PUBLIC_KEY')}
          {row(envStatus('RESEND_API_KEY'), 'RESEND_API_KEY (emails transaccionales)')}
          {row(envStatus('EMAIL_FROM'), 'EMAIL_FROM (remitente verificado)')}
          {row(envStatus('NEXT_PUBLIC_SUPPORT_EMAIL'), 'NEXT_PUBLIC_SUPPORT_EMAIL (soporte)')}
          {row(envStatus('NEXT_PUBLIC_SUPPORT_WHATSAPP'), 'NEXT_PUBLIC_SUPPORT_WHATSAPP (soporte)')}
        </tbody>
      </table>

      <ol className="mt-6 space-y-2 text-sm text-muted-strong">
        <li className="rounded-lg bg-panel px-4 py-3">
          1. Crear el proyecto de Supabase (región recomendada:{' '}
          <span className="text-accent">sa-east-1</span>).
        </li>
        <li className="rounded-lg bg-panel px-4 py-3">
          2. Aplicar la migración{' '}
          <code className="font-mono text-xs">supabase/migrations/0001_auth_skeleton.sql</code> en
          el SQL Editor.
        </li>
        <li className="rounded-lg bg-panel px-4 py-3">
          3. Reiniciar <code className="font-mono text-xs">npm run dev</code> y recargar.
        </li>
        <li className="rounded-lg bg-panel px-4 py-3">
          4. Para pagos, aplicar también{' '}
          <code className="font-mono text-xs">supabase/migrations/0005_subscriptions.sql</code> y
          completar las llaves de Mercado Pago / Resend.
        </li>
      </ol>

      <p className="mt-8 text-xs text-muted-soft">
        El detalle completo está en el README del repo.{' '}
        {publicOk && (
          <>
            Las variables públicas están presentes —{' '}
            <Link href="/auth" className="mx-1 text-accent underline">
              ir al inicio de sesión
            </Link>
            . La API de precios requiere además la service role key.
          </>
        )}
      </p>
    </main>
  );
}
