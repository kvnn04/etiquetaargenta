/* ============================================================================
 * not-found del visor público — enlace INEXISTENTE (posición 10A, §6)
 * "No encontramos esta propuesta": amable y limpia, jamás un 404 técnico
 * pelado. CTA de contacto NO hay: un linkId inexistente no sabe de qué taller
 * es — el texto invita a pedir el enlace correcto.
 * ============================================================================ */

export default function PublicLinkNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-10 text-center">
      <div className="max-w-sm space-y-4">
        <span className="mx-auto flex size-12 items-center justify-center rounded-lg bg-accent/20 text-sm font-bold text-accent">
          MO
        </span>
        <h1 className="text-sm font-bold text-foreground">No encontramos esta propuesta</h1>
        <p className="text-xs leading-relaxed text-muted">
          El enlace puede estar mal escrito o la propuesta fue quitada. Pedile al taller el enlace
          correcto de tu mate personalizado.
        </p>
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-soft">
          YunqueDeIdeas · Mate Personalizado
        </p>
      </div>
    </main>
  );
}
