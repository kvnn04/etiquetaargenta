# Front-end de Simulador Mates — índice

**Estado del código:** `main` @ `f8435ba` (04-dic-2026)  
**Auditoría:** 05-dic-2026  
**Alcance:** superficie visible del producto: rutas, pantallas, componentes, estados, copy y sistema visual.  
**Naturaleza:** documentación descriptiva y auditoría de solo lectura. No se modificó código de la aplicación.

---

## 1. Qué hay en este directorio

Estos documentos responden una pregunta concreta: **qué ve y qué puede hacer una persona hoy en cada pantalla**, sin proponer un rediseño ni justificar decisiones futuras.

La documentación se divide por experiencia para que cada archivo se pueda leer y actualizar sin depender de los demás. El orden recomendado es:

1. `01-arquitectura-y-mapa.md` — contexto general, rutas, acceso, planes, catálogo y persistencia.
2. `02-editor.md` — la experiencia principal: estudio 3D, controles, guardado, ficha y publicación.
3. `07-sistema-visual.md` — tokens, tipografía, componentes base, movimiento y responsive.
4. `03-enlaces.md` — panel “Mis enlaces” y modal de publicación.
5. `04-visor-cliente.md` — propuesta pública, decisión y observación del cliente.
6. `05-cuenta-y-acceso.md` — auth, header, perfil, suscripción, baja y paywall.
7. `06-legales-y-setup.md` — páginas legales, formularios, confirmación de baja y setup.
8. `08-hallazgos-transversales.md` — patrones que se repiten entre pantallas y afectan la percepción de producto.

Los documentos de `docs/ui-ux/` son otra capa: registran el diagnóstico previo, las decisiones y la bitácora del rediseño ya aplicado. No describen necesariamente el estado actual; para eso está esta carpeta.

---

## 2. Mapa rápido

| Ruta | Acceso | Experiencia | Documento |
| --- | --- | --- | --- |
| `/` | Pública | Redirección a `/editor`; sin sesión termina en `/auth` | `01` |
| `/auth` | Pública | Login, registro, recuperación y confirmación | `05` |
| `/auth/callback` | Pública | Intercambio PKCE y retorno al editor | `05` |
| `/editor` | Con sesión | Estudio 3D, guardado, ficha, exportación y enlaces | `02` |
| `/enlaces` | Con sesión | Listado, filtros, versiones, respuestas y acciones | `03` |
| `/perfil` | Con sesión | Marca, contacto, logo, suscripción, derechos y baja | `05` |
| `/v/[slug]/hecho-para-vos/[linkId]` | Pública | Propuesta 3D, decisión y observación del cliente | `04` |
| `/v/[slug]` | Pública | Redirección compatible de los links viejos `/v/{id}` al slug vigente | `04` |
| Visor no encontrado | Pública | Pantalla amable para id inválido o inexistente | `04`, `06` |
| `/setup` | Pública | Diagnóstico de configuración faltante | `06` |
| `/terminos` | Pública | Términos y Condiciones | `06` |
| `/privacidad` | Pública | Política de Privacidad y formulario de derechos | `06` |
| `/arrepentimiento` | Pública | Botón de arrepentimiento y formulario | `06` |
| `/baja` | Pública | Solicitud de baja del Plan PRO | `06` |
| `/baja/confirmar` | Pública | Confirmación de baja con token | `06` |

Rutas API que sostienen estos flujos: auth, proyectos, perfil, billing, links, exports y legales. El detalle está en `01-arquitectura-y-mapa.md` §3.4.

---

## 3. Cifras y reglas que ordenan la lectura

| Tema | Estado actual |
| --- | --- |
| Planes | `free`, `pro`, `pro_grace`; la gracia dura 5 días |
| Catálogo | 13 productos en 6 categorías; todos con `pro: false` |
| Productos con sección “Medidas” en el editor | Solo la familia `mate` |
| Vigencia de un enlace | 48 h desde la publicación; aviso ámbar en las últimas 6 h |
| Enlaces activos | Tope de 15 pendientes y vigentes por taller |
| Respaldo editable | 15 días si aprobó; 7 días si rechazó o venció; tope global de 15 días desde la creación |
| Decisión del cliente | Una sola e inmutable por enlace; el visor público solo ofrece aprobar o comentar |
| Comentario | Uno por enlace; 1–300 code points; antes de aprobar |
| Ficha técnica | Hasta 9 tarjetas; PNG 2× y PDF A4; observaciones de 280 en la ficha |
| Canales de respuesta | Email automático al taller; WhatsApp queda como compatibilidad legacy |
| Fuentes | Inter y serif del sistema declaradas, pero no cargadas con `next/font` ni `@font-face` |

---

## 4. Resumen transversal

La app tiene una identidad clara —carbón, dorado, crema y una escena 3D central— y un flujo comercial completo: diseñar, guardar, generar ficha, publicar un enlace, recibir una decisión y conservar el historial. La deuda de percepción premium no está en “faltar features”, sino en detalles de ejecución: tipografía no garantizada, tokens incompletos, microtextos de 11 px, estados de tiempo que no siempre se reevalúan y varias promesas de copy que no coinciden con el comportamiento real.

Los hallazgos que más se repiten entre pantallas:

1. **La tipografía no está garantizada.** No se carga Inter ni la serif editorial; la apariencia depende del sistema operativo. Además, la serif solo se usa en auth y paywall, no en los títulos de producto.
2. **Hay un token fantasma.** `bg-surface` se usa en cinco bloques del modal de enlace, pero `--color-surface` no existe: esos bloques quedan transparentes.
3. **Conviven varios sistemas de foco, radio, superficie y color.** Botones, inputs, legales y tarjetas no comparten una única escala; el dorado se repite en hexadecimales fuera de tokens.
4. **El texto pequeño es un patrón, no una excepción.** El visor, los enlaces, el editor y las legales usan 11 px para metadatos y ayudas; en el visor, `stone-500` sobre `#0b0b0d` ronda 4:1, por debajo de AA para texto normal.
5. **Los tiempos no siempre se reevalúan.** “Mis enlaces” recibe un `nowMs` fijo del servidor y no lo actualiza; el visor refresca la franja de vigencia cada 60 s, pero no bloquea la decisión al vencer hasta que el cliente intenta una acción.
6. **La accesibilidad tiene brechas concretas.** El visor vigente no tiene `<h1>`, el canvas 3D no es operable por teclado, el auto-giro ignora `prefers-reduced-motion` y varias acciones táctiles miden 24–36 px.
7. **El móvil está resuelto con `vh`, no con `dvh`.** El visor usa `h-screen` y `max-h-[38vh]`; el paywall no tiene scroll interno y puede dejar el CTA fuera de pantalla.
8. **Hay promesas de copy que no se sostienen.** El paywall dice “Enlaces ilimitados” pero el sistema limita a 15 activos; Términos y Privacidad muestran una nota “antes del go-live”; el arrepentimiento obliga a declarar que se está dentro de los 10 días aunque la solicitud fuera de plazo se acepte; y la eliminación de cuenta promete restauración aunque proyectos y diseños se borran de inmediato.
9. **Falta infraestructura de estados.** `/enlaces` no tiene `loading.tsx` ni `error.tsx`; el error de OAuth no se muestra; el error de contraseña corta solo pinta un borde; copiar en la lista de versiones no da feedback.
10. **La escena 3D no tiene apoyo de piso.** El suelo es un círculo invisible sin sombra de contacto; el producto puede “flotar” sobre el fondo.

El desarrollo completo, con evidencia y referencias, está en `08-hallazgos-transversales.md`.

---

## 5. Cobertura y límites

**Cubierto:**

- Todas las páginas y rutas visibles, incluidas las pantallas amables del visor.
- Estados de carga, vacío, error, vencimiento y decisión.
- Copy principal, nombres de botones, badges y mensajes de validación.
- Componentes compartidos: header, botones, inputs, avisos, modales.
- Responsive, foco, teclado, `aria-*`, contraste y áreas táctiles.
- Sistema visual: tokens, tipografía, color, radios, superficies, sombras e impresión.

**No cubierto en profundidad:**

- Lógica interna de pagos, webhooks, RLS, migraciones y tareas de mantenimiento.
- Calidad del motor 3D, performance de render o fidelidad geométrica de cada producto.
- Decisiones de negocio o prioridades de roadmap.
- Pruebas end-to-end ejecutadas en esta auditoría.

---

## 6. Cómo mantenerlo

- Actualizar el documento de la vista cuando cambie su UI, su copy o sus estados.
- Mantener las referencias a archivos y las cifras (48 h, 15 activos, 300 caracteres del comentario, 280 de la ficha) en un solo lugar por documento.
- Si se agrega una ruta o un modal, actualizar el mapa de `01` y el índice de este README.
- Los hallazgos son descriptivos: si se corrige uno, moverlo a “resuelto” o eliminarlo, no dejarlo como deuda eterna.

---

*Documentación de solo lectura. No se modificó código de la aplicación para producirla.*
