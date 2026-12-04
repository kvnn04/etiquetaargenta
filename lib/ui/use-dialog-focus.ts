'use client';

import { useEffect, useRef } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Pila de diálogos abiertos: solo el último captura teclado y scroll. */
const dialogStack: HTMLElement[] = [];

/**
 * Encierra el foco dentro de un diálogo abierto.
 *
 * - Al abrir, enfoca el primer control disponible (o el contenedor).
 * - Tab y Shift+Tab circulan solo por los controles del diálogo.
 * - Escape cierra si se pasa `onClose`.
 * - Al cerrar, devuelve el foco al elemento que abrió el diálogo.
 * - Bloquea el scroll del fondo mientras haya diálogos abiertos.
 * - Si se apilan diálogos, solo el superior responde al teclado.
 */
export function useDialogFocus<T extends HTMLElement>(
  open: boolean,
  onClose?: () => void,
) {
  const ref = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const wasEmpty = dialogStack.length === 0;
    const previousOverflow = document.body.style.overflow;
    dialogStack.push(dialog);
    if (wasEmpty) document.body.style.overflow = 'hidden';

    const focusables = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
      );

    const first = focusables()[0];
    (first ?? dialog).focus({ preventScroll: true });

    function handleKeyDown(event: KeyboardEvent) {
      if (dialogStack[dialogStack.length - 1] !== dialog) return;

      if (event.key === 'Escape' && onCloseRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }

      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === firstItem || active === dialog)) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && active === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const index = dialogStack.indexOf(dialog);
      if (index >= 0) dialogStack.splice(index, 1);
      if (dialogStack.length === 0) {
        document.body.style.overflow = previousOverflow;
      }
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open]);

  return ref;
}
