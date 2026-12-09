'use client';

import { useState } from 'react';
import { AlertTriangle, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDialogFocus } from '@/lib/ui/use-dialog-focus';

/**
 * Doble confirmación para eliminar cuenta (R8).
 * Con el mailer de posición 8–10 se suma el "link por email"; hoy la confirmación
 * es en pantalla (palabra clave + botón final), decisión 04-nov.
 */
export default function DangerConfirm({
  open,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [keyword, setKeyword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const dialogRef = useDialogFocus<HTMLDivElement>(open, onCancel);

  if (!open) return null;

  const keywordOk = keyword.trim().toUpperCase() === 'ELIMINAR';

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm outline-none"
      role="dialog"
      aria-modal
      aria-labelledby="danger-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-danger/30 bg-panel shadow-2xl shadow-black/50">
        <div className="flex items-center gap-2 border-b border-danger/20 bg-danger/10 px-4 py-3">
          <TriangleAlert className="h-4 w-4 text-danger" />
          <h2 id="danger-title" className="text-base font-semibold tracking-wide text-danger">
            Eliminar cuenta · irreversible
          </h2>
        </div>

        <div className="space-y-3 px-4 py-4">
          {!confirmed ? (
            <>
              <ul className="space-y-2 text-base leading-relaxed text-foreground/90">
                <li>· Se borran <b className="text-foreground">inmediatamente</b> tus proyectos y diseños cargados.</li>
                <li>· Tu cuenta queda inhabilitada: nadie podrá entrar con este email.</li>
                <li>· Tus datos se purgan a los <b className="text-foreground">30 días</b>. Hasta ahí el soporte puede restaurarla si vos lo pedís desde este mismo email.</li>
              </ul>
              <p className="text-base text-muted-strong">Escribí <span className="font-mono font-bold text-danger">ELIMINAR</span> para habilitar el botón:</p>
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="ELIMINAR"
                invalid={keyword.length > 0 && !keywordOk}
                autoFocus
              />
              <div className="flex items-center justify-between pt-1">
                <Button variant="ghost" size="md" onClick={onCancel}>
                  Cancelar
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  disabled={!keywordOk}
                  onClick={() => setConfirmed(true)}
                  className="border-danger/40 text-danger hover:border-danger hover:text-danger"
                >
                  Continuar
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-base leading-relaxed text-foreground/90">
                Última confirmación: la eliminación <b>no se puede deshacer desde la app</b> y
                tus datos se purgan a los 30 días.
              </p>
              <div className="flex items-center justify-between pt-1">
                <Button variant="ghost" size="md" onClick={onCancel}>
                  Salir
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  onClick={onConfirm}
                  disabled={busy}
                  className="border-danger/50 bg-danger/10 text-danger hover:bg-danger/20"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {busy ? 'Eliminando…' : 'Eliminar definitivamente'}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
