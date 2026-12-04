'use client';

/* ============================================================================
 * MATERIALES DE LA TABLA DE ASADO — madera + intensidad de quemado
 * ----------------------------------------------------------------------------
 * La tabla no usa la paleta de cuerpos/virolas del mate: su estado vive en
 * `board` (wood, posX, posY, burnIntensity) y la paleta sale de lib/board, la
 * misma fuente que la escena, la ficha y el visor.
 * ============================================================================ */

import { Crosshair, Flame, TreePine } from 'lucide-react';
import {
  BOARD_BURN_RANGE,
  BOARD_POSITION_RANGE,
  BOARD_WOODS,
  boardWoodById,
} from '@/lib/board';
import { useEditorStore } from '@/lib/store/editor';

export default function BoardWoodCard() {
  const board = useEditorStore((s) => s.board);
  const setBoardWood = useEditorStore((s) => s.setBoardWood);
  const setBoardBurn = useEditorStore((s) => s.setBoardBurn);
  const setBoardPosition = useEditorStore((s) => s.setBoardPosition);

  const active = boardWoodById(board.wood);

  return (
    <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
      <div className="flex items-center gap-2">
        <TreePine className="h-4 w-4 text-gold-soft" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-gold-soft/80">
          Materiales
        </p>
      </div>
      <div>
        <h2 className="text-base font-semibold text-cream">Madera y grabado</h2>
        <p className="mt-1 text-xs leading-relaxed text-stone-400">
          Elegí la madera de la tabla. La intensidad regula la profundidad visual del grabado.
        </p>
      </div>

      <section className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-stone-400">Madera</p>
        <div className="grid grid-cols-5 gap-1.5">
          {BOARD_WOODS.map((wood) => {
            const on = wood.id === board.wood;
            return (
              <button
                key={wood.id}
                type="button"
                title={wood.name}
                aria-label={wood.name}
                aria-pressed={on}
                onClick={() => setBoardWood(wood.id)}
                className={[
                  'group flex flex-col items-center gap-1 rounded-lg border p-1.5 transition-all focus:outline-none',
                  on
                    ? 'border-gold bg-gold/10 ring-2 ring-gold/60'
                    : 'border-line hover:border-gold/50',
                ].join(' ')}
              >
                <span
                  className="h-8 w-full rounded-md border border-black/30 shadow-inner"
                  style={{
                    background: `linear-gradient(135deg, ${wood.grainLight}, ${wood.hex} 55%, ${wood.grainDark})`,
                  }}
                  aria-hidden="true"
                />
                <span
                  className={[
                    'text-[11px] font-medium leading-tight',
                    on ? 'text-cream' : 'text-stone-400 group-hover:text-stone-200',
                  ].join(' ')}
                >
                  {wood.name}
                </span>
              </button>
            );
          })}
        </div>
        <p className="flex items-center gap-2 text-[11px] text-stone-500">
          <span
            className="inline-block h-3 w-3 rounded-full border border-white/20"
            style={{ backgroundColor: active.burnTint }}
            aria-hidden="true"
          />
          Quemado: <span className="text-stone-300">{active.name}</span>
          <span className="font-mono text-stone-500">{active.burnTint}</span>
        </p>
      </section>

      <hr className="border-line" />

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.14em] text-stone-400">
            <Flame className="h-3.5 w-3.5 text-gold" />
            Intensidad de quemado
          </p>
          <span className="font-mono text-xs text-cream">{board.burnIntensity}%</span>
        </div>
        <input
          type="range"
          min={BOARD_BURN_RANGE.min}
          max={BOARD_BURN_RANGE.max}
          step={1}
          value={board.burnIntensity}
          aria-label="Intensidad de quemado"
          onChange={(e) => setBoardBurn(Number(e.target.value))}
          className="w-full accent-gold"
        />
        <div className="flex justify-between text-[11px] text-stone-500">
          <span>{BOARD_BURN_RANGE.min}% · suave</span>
          <span>{BOARD_BURN_RANGE.max}% · profundo</span>
        </div>
      </section>

      <hr className="border-line" />

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.14em] text-stone-400">
            <Crosshair className="h-3.5 w-3.5 text-gold" />
            Posición del grabado
          </p>
          <button
            type="button"
            onClick={() => setBoardPosition({ x: 0, y: 0 })}
            className="flex items-center gap-1 text-[11px] text-stone-500 transition hover:text-stone-300 focus:outline-none"
          >
            Centrar
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] text-stone-500">
          <label className="flex items-center gap-2">
            <span className="w-3">X</span>
            <input
              type="range"
              min={BOARD_POSITION_RANGE.min}
              max={BOARD_POSITION_RANGE.max}
              step={1}
              value={board.posX}
              aria-label="Posición horizontal del grabado"
              onChange={(e) => setBoardPosition({ x: Number(e.target.value) })}
              className="w-full accent-gold"
            />
            <span className="w-8 text-right font-mono text-stone-300">{board.posX}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-3">Y</span>
            <input
              type="range"
              min={BOARD_POSITION_RANGE.min}
              max={BOARD_POSITION_RANGE.max}
              step={1}
              value={board.posY}
              aria-label="Posición vertical del grabado"
              onChange={(e) => setBoardPosition({ y: Number(e.target.value) })}
              className="w-full accent-gold"
            />
            <span className="w-8 text-right font-mono text-stone-300">{board.posY}</span>
          </label>
        </div>
        <p className="text-[11px] leading-relaxed text-stone-500">
          Mové el grabado con estos sliders X/Y (o “Centrar”). La órbita de la vista queda libre:
          el diseño no se arrastra con el puntero y nunca invade la canaleta antiderrame.
        </p>
      </section>
    </div>
  );
}
