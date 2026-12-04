# Rediseño UI/UX — índice

Estado: **en implementación por fases**
Última actualización: 2026-12-04
Alcance: front-end de `simulador-mates` (auth, editor, perfil, enlaces, visor cliente y legales).
Dirección elegida: **dark + dorado refinado**, desktop primero con mobile cuidado.

## Documentos

| Archivo | Contenido |
| --- | --- |
| `01-auditoria.md` | Diagnóstico por pantalla, fortalezas y problemas priorizados. |
| `02-sistema-visual.md` | Tokens, tipografía, spacing, componentes y accesibilidad. |
| `03-navegacion.md` | App shell, header compartido, navegación mobile y navegación del editor. |
| `04-copy.md` | Reglas de contenido, glosario y reemplazos de textos técnicos. |
| `05-plan-implementacion.md` | Fases, archivos afectados y criterios de aceptación. |
| `06-progreso.md` | Checklist viva, decisiones y bitácora para retomar el trabajo. |

## Cómo retomar

1. Leer `06-progreso.md` para saber qué fase está cerrada.
2. Leer `05-plan-implementacion.md` para la próxima tarea.
3. Revisar `02-sistema-visual.md` antes de agregar cualquier color, tamaño o radio nuevo.
4. Actualizar `06-progreso.md` al terminar cada fase.

## Reglas del proyecto

- No mostrar nombres de specs, números de regla (`R1`, `R7`), rutas internas, tablas, triggers, códigos HTTP ni variables de entorno en la UI.
- El español rioplatense es la voz del producto.
- El dorado es el único acento de acción. Verde queda para éxito y estados positivos.
- Ningún texto funcional por debajo de 12 px. Los microtextos legales pueden usar 11 px.
- Toda acción debe tener foco visible y un área táctil mínima de 40 × 40 px.
- La escena 3D y el flujo de negocio no se tocan en esta etapa.
