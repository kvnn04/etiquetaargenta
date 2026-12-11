'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, type InputProps } from '@/components/ui/input';
import { cn } from '@/lib/cn';

/**
 * Campo de contraseña con etiqueta visible, mensaje de error y botón para
 * mostrar/ocultar lo escrito. Se usa en registro, recuperación y perfil.
 */
export default function PasswordField({
  id,
  label,
  error,
  hint,
  className,
  ...props
}: Omit<InputProps, 'id' | 'type'> & {
  id: string;
  label: string;
  error?: string | null;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-muted-strong">
        {label}
      </label>
      <div className="relative">
        <Input
          {...props}
          id={id}
          type={visible ? 'text' : 'password'}
          className={cn('pr-11', className)}
          invalid={Boolean(error) || props.invalid}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-soft transition hover:bg-foreground/[.06] hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden />
          ) : (
            <Eye className="h-4 w-4" aria-hidden />
          )}
        </button>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-sm leading-relaxed text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-sm leading-relaxed text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
