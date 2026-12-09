'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

export interface PanelSection {
  id: string;
  label: string;
}

/**
 * Índice sticky del panel del editor.
 * Respeta la decisión de panel apilado: no hay tabs, solo saltos a secciones.
 */
export default function PanelNav({ sections }: { sections: PanelSection[] }) {
  const [active, setActive] = useState(sections[0]?.id ?? '');

  useEffect(() => {
    if (sections.length === 0) return;
    const elements = sections
      .map((section) => document.getElementById(section.id))
      .filter((element): element is HTMLElement => element != null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-18% 0px -58% 0px', threshold: [0, 0.15, 0.35, 0.6] },
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [sections]);

  if (sections.length === 0) return null;

  return (
    <nav
      aria-label="Secciones del editor"
      className="sticky top-16 z-20 -mx-1 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div className="flex min-w-max items-center gap-1 rounded-xl border border-line bg-panel-soft/90 p-1 shadow-lg shadow-black/40 backdrop-blur">
        {sections.map((section) => {
          const isActive = active === section.id;
          return (
            <a
              key={section.id}
              href={`#${section.id}`}
              aria-current={isActive ? 'true' : undefined}
              onClick={() => setActive(section.id)}
              className={cn(
                'rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                isActive
                  ? 'bg-accent/[.12] text-accent'
                  : 'text-muted-soft hover:bg-foreground/[.04] hover:text-foreground/90',
              )}
            >
              {section.label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
