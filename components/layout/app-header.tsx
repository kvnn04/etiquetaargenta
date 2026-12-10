'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Box,
  ChevronDown,
  CreditCard,
  Link2,
  LogOut,
  Sparkles,
  UserRound,
} from 'lucide-react';
import type { Plan } from '@/lib/permissions';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { cn } from '@/lib/cn';

/**
 * Header compartido de las pantallas autenticadas.
 * Desktop: marca + tabs + cuenta. Mobile: marca + menú + barra inferior.
 * Un solo lugar responde "dónde estoy" y "a dónde puedo ir".
 */
const NAV = [
  { href: '/editor', label: 'Editor', icon: Box },
  { href: '/enlaces', label: 'Mis enlaces', icon: Link2 },
  { href: '/perfil', label: 'Perfil', icon: UserRound },
] as const;

const PLAN_LABEL: Record<Plan, string> = {
  free: 'Plan demo',
  pro: 'Plan PRO',
  pro_grace: 'Pago pendiente',
};

export interface AppHeaderProps {
  baseName: string;
  logoThumbUrl?: string | null;
  /** Si se omite, el header no muestra controles de plan (ej. páginas sin billing). */
  plan?: Plan | null;
  priceText?: string | null;
  demoUsed?: boolean;
  graceDaysLeft?: number | null;
  onUnlockRequest?: () => void;
  /** Contenido contextual junto a la marca (ej. título del proyecto en /editor). */
  contextSlot?: ReactNode;
  /** Contenedor más ancho para el editor (1440 px en vez de 1280 px). */
  wide?: boolean;
}

export default function AppHeader({
  baseName,
  logoThumbUrl,
  plan = null,
  priceText,
  demoUsed = false,
  graceDaysLeft,
  onUnlockRequest,
  contextSlot,
  wide = false,
}: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const initials =
    baseName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? '')
      .join('') || 'MT';

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  async function handleLogout() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.replace('/auth');
    router.refresh();
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-panel-soft/95 backdrop-blur">
        <div
          className={cn(
            'mx-auto flex h-16 w-full items-center gap-3',
            wide ? 'max-w-[1440px] px-3 sm:px-5' : 'max-w-7xl px-4',
          )}
        >
          <Link
            href="/editor"
            className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-panel-soft"
            aria-label="Ir al editor"
          >
            {logoThumbUrl ? (
              <img
                src={logoThumbUrl}
                alt=""
                className="h-9 w-9 shrink-0 rounded-xl border border-accent/30 object-cover"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-foreground/[.04] text-sm font-bold text-accent">
                {initials}
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold text-foreground">{baseName}</span>
              <span className="block text-sm uppercase tracking-[.18em] text-muted">
                MOCAP 3D
              </span>
            </span>
          </Link>

          {contextSlot}

          <nav
            aria-label="Navegación principal"
            className="hidden flex-1 items-center justify-center gap-1 md:flex"
          >
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-base font-medium transition-colors',
                    active
                      ? 'bg-accent/[.12] text-accent'
                      : 'text-muted hover:bg-foreground/[.04] hover:text-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {plan === 'free' && (
              <span className="hidden rounded-full border border-accent/25 bg-accent/[.08] px-2.5 py-1 text-sm font-semibold text-accent sm:inline">
                Demo · {demoUsed ? '1 diseño usado' : '1 diseño gratis'}
              </span>
            )}

            {plan === 'free' && onUnlockRequest && (
              <button
                type="button"
                onClick={onUnlockRequest}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-sm font-bold text-[#FFF9F5] shadow-sm shadow-primary/20 transition hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-panel-soft"
              >
                <Sparkles className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">Pasar a PRO{priceText ? ` · ${priceText}` : ''}</span>
                <span className="sm:hidden">PRO</span>
              </button>
            )}

            {plan === 'pro_grace' && (
              <Link
                href="/perfil#suscripcion"
                className="hidden h-10 items-center gap-1.5 rounded-lg border border-warning/35 bg-warning/10 px-3 text-sm font-semibold text-warning transition hover:bg-warning/15 sm:inline-flex"
              >
                <AlertTriangle className="h-4 w-4" aria-hidden />
                Actualizá tu pago
                {graceDaysLeft != null && (
                  <span className="text-warning/80">
                    · {graceDaysLeft} {graceDaysLeft === 1 ? 'día' : 'días'}
                  </span>
                )}
              </Link>
            )}

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Menú de cuenta"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-foreground/[.03] px-2.5 text-muted-strong transition hover:border-line-strong hover:bg-foreground/[.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-panel-soft"
              >
                {logoThumbUrl ? (
                  <img src={logoThumbUrl} alt="" className="h-6 w-6 rounded-md object-cover" />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent/15 text-sm font-bold text-accent">
                    {initials}
                  </span>
                )}
                <ChevronDown
                  className={cn('h-3.5 w-3.5 transition-transform', menuOpen && 'rotate-180')}
                  aria-hidden
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-line bg-panel shadow-2xl shadow-black/50"
                >
                  <div className="border-b border-line px-4 py-3">
                    <p className="truncate text-base font-semibold text-foreground">{baseName}</p>
                    {plan && (
                      <p className="mt-0.5 text-sm font-semibold uppercase tracking-wider text-accent/80">
                        {PLAN_LABEL[plan]}
                      </p>
                    )}
                  </div>

                  <div className="p-1.5">
                    {NAV.map(({ href, label, icon: Icon }) => (
                      <Link
                        key={href}
                        href={href}
                        role="menuitem"
                        aria-current={isActive(href) ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-base transition-colors',
                          isActive(href)
                            ? 'bg-accent/10 text-accent'
                            : 'text-muted-strong hover:bg-foreground/[.04] hover:text-foreground',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden />
                        {label}
                      </Link>
                    ))}
                    {(plan === 'pro' || plan === 'pro_grace') && (
                      <Link
                        href="/perfil#suscripcion"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-base text-muted-strong transition-colors hover:bg-foreground/[.04] hover:text-foreground"
                      >
                        <CreditCard className="h-4 w-4" aria-hidden />
                        Suscripción
                      </Link>
                    )}
                  </div>

                  <div className="border-t border-line p-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-base text-danger transition-colors hover:bg-danger/10"
                    >
                      <LogOut className="h-4 w-4" aria-hidden />
                      Cerrar sesión
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <nav
        aria-label="Navegación principal móvil"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel-soft/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-3">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center gap-1 py-2.5 text-sm font-medium transition-colors',
                  active ? 'text-accent' : 'text-muted-soft hover:text-muted-strong',
                )}
              >
                <Icon className={cn('h-5 w-5', active && 'text-accent')} aria-hidden />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
