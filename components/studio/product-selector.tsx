'use client';

/* ============================================================================
 * SELECTOR DE PRODUCTO — catálogo por FAMILIA/CATEGORÍA
 * ----------------------------------------------------------------------------
 * Radio-cards con silueta SVG (sin mini-renders 3D). El componente es
 * solo-datos: agrupa `CATALOG` por `PRODUCT_CATEGORIES` y muestra únicamente
 * las categorías con productos (las "Próximamente" quedan ocultas hasta que
 * exista una entrada real).
 *
 * Camionero/Imperial/Termo (pro:false) son FREE ⇒ gancho de la demo. Un
 * producto pro:true se ve atenuado con candado y su clic abre el Paywall.
 *
 * La vista del editor filtra por categoría con pills (sin scroll infinito):
 * TODOS los productos siguen accesibles cambiando de pill.
 * ============================================================================ */

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { CATALOG, PRODUCT_CATEGORIES, silhouetteOf } from '@/lib/catalog';
import { gate, type Capability, type Plan } from '@/lib/permissions';
import { Lock } from 'lucide-react';

export default function ProductSelector({
  activeId,
  plan,
  onSelect,
  onLockedSelect,
}: {
  activeId: string;
  plan: Plan;
  onSelect: (id: string) => void;
  onLockedSelect: () => void;
}) {
  const groups = PRODUCT_CATEGORIES.map((category) => ({
    category,
    products: CATALOG.filter((product) => product.category === category.id),
  })).filter((group) => group.products.length > 0);

  const [activeCategory, setActiveCategory] = useState<string>(() => {
    const product = CATALOG.find((item) => item.id === activeId);
    return product?.category ?? groups[0]?.category.id ?? '';
  });
  const lastActiveId = useRef(activeId);

  /* Si el producto cambia desde afuera (restore de proyecto, etc.), la pill
   * acompaña para que el producto activo siempre quede a la vista. Navegar
   * entre categorías no dispara este efecto: el producto activo no cambió. */
  useEffect(() => {
    if (lastActiveId.current === activeId) return;
    lastActiveId.current = activeId;
    const product = CATALOG.find((item) => item.id === activeId);
    if (product) setActiveCategory(product.category);
  }, [activeId]);

  const group =
    groups.find((item) => item.category.id === activeCategory) ?? groups[0] ?? null;
  const products = group?.products ?? [];

  return (
    <div className="space-y-3">
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Filtrar por categoría"
      >
        {groups.map(({ category, products: categoryProducts }) => {
          const active = category.id === group?.category.id;
          return (
            <button
              key={category.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveCategory(category.id)}
              className={cn(
                'shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                active
                  ? 'bg-accent text-[#FFF9F5] shadow-sm shadow-primary/20'
                  : 'border border-line bg-surface text-muted hover:text-foreground',
              )}
            >
              {category.label} ({categoryProducts.length})
            </button>
          );
        })}
      </div>

      {group && (
        <p className="text-[11px] leading-relaxed text-muted-soft">
          {group.category.description}
        </p>
      )}

      <div
        role="radiogroup"
        aria-label={group ? `Productos de ${group.category.label}` : 'Producto'}
        className="grid grid-cols-2 gap-2.5"
      >
        {products.map((product) => {
          const capability: Capability = product.pro ? 'product.pro.catalog' : 'editor.model';
          const locked = !gate(capability, plan);
          const active = product.id === activeId;
          const silhouette = silhouetteOf(product);

          return (
            <button
              key={product.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-disabled={locked}
              onClick={() => (locked ? onLockedSelect() : onSelect(product.id))}
              className={cn(
                'group flex flex-col justify-between gap-2.5 rounded-xl border p-3 text-left transition-all duration-150',
                locked && 'cursor-not-allowed opacity-45',
                active && 'border-accent bg-accent/10 shadow-sm',
                !active && !locked && 'border-line bg-surface-soft hover:border-line-strong hover:bg-foreground/[.04]',
              )}
            >
              <div className="flex w-full items-start justify-between">
                <span
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-xl border border-line transition-colors duration-150',
                    active
                      ? 'bg-accent/20 text-accent'
                      : 'bg-background/35 text-muted-soft group-hover:text-foreground',
                  )}
                >
                  <svg
                    viewBox={silhouette.viewBox}
                    className="h-6 w-6"
                    aria-hidden="true"
                  >
                    <path
                      d={silhouette.path}
                      fill="currentColor"
                      fillOpacity={active ? 0.18 : 0.08}
                      stroke="currentColor"
                      strokeWidth={1.5}
                    />
                  </svg>
                </span>
                <span className="mt-1 flex items-center gap-1.5">
                  {active && <span className="h-2 w-2 rounded-full bg-accent" />}
                  {locked && (
                    <Lock className="h-3.5 w-3.5 text-danger" aria-label="Requiere plan PRO" />
                  )}
                </span>
              </div>

              <span className="min-w-0">
                <span
                  className={cn(
                    'block truncate text-xs font-bold leading-snug',
                    active ? 'text-foreground' : 'text-foreground/90',
                  )}
                >
                  {product.label}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-soft">
                  {product.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
