# Hallazgos transversales

**Estado del código:** `main` @ `f8435ba` (04-dic-2026)  
**Auditoría:** 05-dic-2026  
**Método:** lectura de código y de la documentación por vista. Sin cambios, sin builds nuevos y sin pruebas end-to-end en esta pasada.

---

## 1. Para qué sirve este documento

Los documentos `01`–`07` describen cada pantalla por separado. Acá se agrupan los patrones que se repiten en varias superficies y que hoy afectan la sensación de producto terminado: tipografía, tokens, densidad, estados, copy, accesibilidad, mobile, feedback, escena 3D y marca.

No es un plan de rediseño ni una propuesta estética. Es un mapa de lo que ya existe y de sus puntos de fricción, para que cualquier mejora posterior parta del estado real y no de una idea abstracta.

---

## 2. Lo que ya funciona

Antes de los hallazgos, conviene registrar las fortalezas porque explican por qué la app ya se siente como un producto y no como un prototipo:

- **Identidad propia:** carbón casi negro, dorado, crema, madera y una escena 3D central. No se percibe como un SaaS genérico.
- **Flujo completo:** diseñar → guardar → ficha técnica → publicar enlace → respuesta del cliente → historial en “Mis enlaces”.
- **Separación de audiencias:** el editor habla al taller; el visor habla al cliente final y no expone escala, rotación, margen ni herramientas.
- **Estados pensados:** vigente, por vencer, vencido, aprobado, rechazado, con observación; ventanas de respaldo y cupo de 15 activos.
- **Modales cuidados:** foco atrapado, Escape, retorno de foco y bloqueo de scroll mediante `useDialogFocus`.
- **Formularios legales:** labels visibles, ayudas, errores inline, honeypot y éxito con código copiable.
- **Copy rioplatense:** claro, humano y consistente en la mayoría de las superficies.

El problema no es la dirección. Es el acabado: varias piezas están al 80 % y esa diferencia se nota justo en las pantallas que deberían transmitir más confianza.

---

## 3. Tipografía y jerarquía

### 3.1 La fuente declarada no se carga

`app/globals.css` declara `--font-sans: 'Inter', system-ui, ...` y `--font-display: 'Iowan Old Style', Palatino, Georgia, ...`, pero no hay `next/font`, `@font-face` ni import de Google Fonts en el repo.

**Consecuencia:** la misma pantalla cambia según el sistema operativo. En Windows cae a Segoe UI; en macOS a SF; en Android a Roboto. La primera impresión no está garantizada y las métricas de los textos cambian entre dispositivos.

### 3.2 La serif editorial está subutilizada

`font-display` aparece solo en `auth-overlay.tsx` y `paywall-modal.tsx`. Los títulos principales de “Mis enlaces”, el modal de enlace, la ficha técnica y el visor usan sans.

**Consecuencia:** la serif se percibe como un recurso de dos pantallas, no como parte del sistema. El contraste editorial que podría elevar la percepción premium no llega a las superficies de producto.

### 3.3 Microtipografía extendida

Hay `text-[11px]` en:

- La franja de vigencia, los chips de variante, el acordeón y las tarjetas de estado del visor.
- Los metadatos y ayudas del editor.
- Los formularios y footers legales.
- Varios badges y contadores.

La escala real convive con 12, 14, 16, 18, 20, 24 y 30 px sin una progresión única. Los metadatos no siempre usan `muted`/`muted-strong`; muchas veces caen en `stone-400/500`.

**Consecuencia:** en notebooks y mobile el texto se vuelve esfuerzo, y la jerarquía se apoya más en el color que en el tamaño.

---

## 4. Tokens, superficies y foco

### 4.1 `bg-surface` no existe

`--color-surface` no está definido en `app/globals.css`, pero `bg-surface` se usa cinco veces en `components/links/link-modal.tsx` (URL del resultado, mensaje de WhatsApp, bloque de estado, contador y lista de versiones).

**Consecuencia:** Tailwind no genera la utilidad y esos bloques quedan transparentes. Es el defecto visual más concreto del modal de enlace y el de corrección más directa.

### 4.2 Dorado duplicado fuera de tokens

El botón primario usa `#c9a26a`, `#b88a4e` y `#1a1208`; el CTA del header repite hexadecimales; los checkboxes legales repiten `#b88a4e`. El token es `--gold: #c49a60` y `--gold-strong: #b88a4e`.

**Consecuencia:** el acento más visible del producto no siempre es el mismo dorado. La diferencia es sutil por pantalla, pero acumulada rompe la sensación de sistema.

### 4.3 Cuatro valores de radio y cuatro focos

- Radios: 8 px (botones/inputs), 12 px (tarjetas), 14 px (`.surface`), 16 px (legales).
- Focos: outline global dorado, ring de `Button`, borde + ring de `Input`, outline de `.legal-prose`.
- Sombras: cálida en CTA, neutra en `Notice`, sin sombra en tarjetas legales.
- Superficies: `background`, `panel-soft`, `panel`, `panel-raised`, más hexadecimales directos en el visor y la ficha.

**Consecuencia:** todo funciona, pero no hay una sola receta. El ojo detecta inconsistencias pequeñas que, sumadas, hacen que la interfaz se lea como varias interfaces.

### 4.4 El cascade legal pisa Tailwind

`.legal-prose p/ul/ol/strong/a` en `app/globals.css` se aplica también dentro de formularios y tarjetas de éxito. Los errores de campo pierden el rojo y los tamaños se homogeneizan a 13 px.

**Consecuencia:** los formularios legales tienen un ecosistema visual propio, con controles de 40 px/13 px conviviendo con el `Input` global de 44 px/16 px. La consistencia se rompe justo en las páginas donde el usuario necesita confiar.

---

## 5. Densidad y lectura

### 5.1 La fila de “Mis enlaces” acumula demasiada información

Cada tarjeta puede mostrar: badge, título editable, `/v/{slug}/hecho-para-vos/{id}`, versión, modelo, variante, aprobaciones, creación, vencimiento, tiempo restante, respaldo editable o archivado, decisión, cinco acciones y un `<details>` de observación.

**Consecuencia:** en desktop se tolera; en mobile la tarjeta se convierte en un bloque denso donde las acciones de 28–32 px compiten con el texto. No hay un menú secundario que ordene lo que no es principal.

### 5.2 El panel del editor es largo por acumulación

El índice sticky ayuda, pero el panel derecho sigue sumando tarjetas, avisos, candados, ficha y acciones. La sección “Exportar” concentra tres CTA del mismo tamaño y el candado del plan no siempre se distingue del botón.

**Consecuencia:** el taller encuentra las funciones, pero el flujo “diseñar → exportar → compartir” no tiene un único punto de énfasis visual.

### 5.3 El visor comprime todo en un panel de 38vh

Variantes legacy, acordeón de ficha, decisión, observación y estados persistentes viven en un panel con scroll propio. En un teléfono, la escena y el panel se reparten la altura y el contenido inferior exige varios gestos.

**Consecuencia:** la propuesta se ve bien, pero la decisión —que es el objetivo comercial— queda debajo de información secundaria.

### 5.4 La ficha técnica y el perfil tienen mucha superficie de tarjeta

La ficha usa hasta 9 tarjetas y el perfil acumula suscripción, logo, nombre, WhatsApp, Instagram, ubicación, email, derechos, baja y peligro. La jerarquía se sostiene por títulos, pero casi todas las tarjetas comparten el mismo peso visual.

**Consecuencia:** el usuario necesita leer para saber qué es importante; no hay un “esto primero” visual.

---

## 6. Tiempo, estados y verdad operativa

### 6.1 “Mis enlaces” no actualiza el reloj

`app/enlaces/page.tsx` pasa un `nowMs` fijo del render del servidor. `links-manager.tsx` lo usa para badges, tiempos restantes y cupo, pero no lo actualiza con un intervalo.

**Consecuencia:** una pestaña abierta mucho tiempo muestra “Vence en 2 h” cuando ya venció, o un cupo que ya cambió. El usuario solo lo corrige al recargar o al ejecutar una acción.

### 6.2 El visor refresca la franja, pero no bloquea la decisión sola

La franja de vigencia actualiza `hoursLeft` cada 60 s. Lo que no se reevalúa es la habilitación de la decisión: si el enlace vence con la página abierta, los botones siguen visibles hasta que el cliente intenta aprobar o rechazar y recibe el aviso de que ya no está vigente. El formulario de observación sigue visible incluso después de ese aviso.

**Consecuencia:** el cliente puede escribir una observación que ya no se puede enviar. El error es claro, pero la UI promete una acción que el sistema ya no acepta.

### 6.3 El estado de guardado no siempre dice la verdad

El chip muestra “Sincronizado” si no hay `lastSavedAt`; mezcla `dirty` con `titleSaving`; no hay `beforeunload` cuando quedan cambios pendientes.

**Consecuencia:** el taller puede cerrar la pestaña creyendo que guardó. El autosave es robusto, pero el indicador no transmite la misma certeza.

### 6.4 El cupo y la vigencia conviven con reglas viejas

La regla actual es 48 h y 15 activos. Los links publicados antes de la regla podían conservar ventanas distintas (hasta 30 días), y el respaldo editable tiene sus propias ventanas de 15/7 días con tope global de 15.

**Consecuencia:** la UI muestra varios relojes a la vez —vigencia pública, respaldo editable, cupo— y no siempre explicita cuál manda. El copy de “Mis enlaces” ayuda, pero la convivencia de reglas exige atención.

### 6.5 El paywall promete más de lo que el sistema entrega

El paywall dice “Enlaces ilimitados para WhatsApp” y Términos promete “enlaces comerciales ilimitados”, pero el sistema limita a 15 enlaces activos pendientes por taller.

**Consecuencia:** el usuario paga esperando un límite que no existe. Es una tensión de confianza, no solo de copy.

---

## 7. Copy y confianza

### 7.1 La nota de “go-live” es visible

`/terminos` y `/privacidad` incluyen la frase “La versión publicable se revisa con asesoría legal antes del go-live”.

**Consecuencia:** el visitante ve una nota interna de desarrollo en dos documentos contractuales. Rompe la ilusión de producto terminado.

### 7.2 Arrepentimiento: la declaración no cubre todos los casos

La página acepta solicitudes fuera de los 10 días, pero el checkbox obligatorio declara que la solicitud se hace dentro de ese plazo. Quien está fuera de ventana debe declarar algo falso para enviar.

**Consecuencia:** el formulario público de mayor sensibilidad legal contiene una contradicción que puede afectar la validez de la declaración.

### 7.3 Privacidad habla de “motivo de tu baja”

El formulario de derechos incluye la frase “No hace falta contar el motivo de tu baja”, aunque el trámite es de acceso, rectificación, supresión u oposición, no de baja.

**Consecuencia:** el usuario duda de si está en el formulario correcto.

### 7.4 Eliminación de cuenta: la promesa y el borrado no coinciden

La UI dice que la cuenta se puede restaurar dentro de 30 días. La implementación marca `deleted_at`, borra proyectos y links, limpia Storage y cierra sesión; la restauración solo limpia `deleted_at`, así que proyectos y diseños no vuelven. La purga final es un proceso operativo, no una tarea automática de la app.

**Consecuencia:** el usuario acepta una consecuencia distinta de la que el copy describe.

### 7.5 El logo tiene dos límites y el copy mezcla entrada con salida

El perfil promete “PNG, JPG o SVG hasta 2 MB”, pero el pipeline reencodea a WebP/PNG de hasta 512 px y 150 KB. El error de encoding habla de la salida, no del archivo que el usuario subió.

**Consecuencia:** un archivo válido de 1,5 MB puede fallar con un mensaje que parece contradecir la promesa inicial.

### 7.6 “Cierre programado” promete una reactivación que no está en la tarjeta

El copy dice “podés reactivarlo cuando quieras desde acá”, pero no hay botón en la tarjeta y el checkout rechaza suscripciones vivas.

**Consecuencia:** el usuario busca una acción que no existe en ese contexto.

### 7.7 La recuperación de contraseña está incompleta

`resetPasswordForEmail` apunta al callback y el callback manda al editor. No existe una pantalla ni una llamada para definir la contraseña nueva.

**Consecuencia:** quien olvidó su contraseña no puede completar el trámite. Es un problema funcional, no estético.

### 7.8 El error de OAuth no se muestra

El callback redirige a `/auth?error=oauth`, pero `/auth` solo lee `?cuenta=`.

**Consecuencia:** un fallo de Google vuelve al login sin explicación.

### 7.9 El error de contraseña corta no se renderiza

`passwordError` se guarda, pero el texto nunca se pinta; solo se ve el borde rojo del input.

**Consecuencia:** el usuario sabe que algo está mal, pero no qué.

### 7.10 El chip demo del header no siempre es correcto

El header muestra “Demo · 1 diseño usado/gratis” según `demoUsed`; Perfil y Mis enlaces no pasan esa prop, así que el valor por defecto es `false` y el chip puede decir “1 diseño gratis” aunque ya se haya usado.

**Consecuencia:** el estado del plan no es confiable en todas las pantallas.

---

## 8. Accesibilidad

### 8.1 El visor vigente no tiene `<h1>`

El nombre del taller y “Vista previa oficial” son párrafos. Las pantallas amables de vencido, no disponible y error sí usan `<h1>`.

**Consecuencia:** la página principal del cliente no tiene encabezado semántico. Los lectores de pantalla no reciben un título de documento.

### 8.2 La escena 3D no es operable por teclado

El canvas no es focusable, no tiene nombre accesible ni instrucciones para teclado; la órbita responde solo a puntero.

**Consecuencia:** una persona que no puede arrastrar no puede explorar el producto. El texto y la ficha siguen disponibles, pero la experiencia central queda fuera.

### 8.3 El auto-giro ignora `prefers-reduced-motion`

El CSS desactiva animaciones y transiciones, pero `useFrame` sigue girando la escena. El giro es tenue, pero es movimiento continuo.

**Consecuencia:** la preferencia del sistema no se respeta en la escena principal.

### 8.4 Los cambios de estado no se anuncian

El paso de “Aprobar/Rechazar” a la tarjeta de aprobación o rechazo no usa `aria-live`; el cambio de variante tampoco se anuncia fuera del `aria-pressed`.

**Consecuencia:** quien usa lector de pantalla no recibe confirmación de que la decisión se registró, salvo que explore el DOM.

### 8.5 Objetivos táctiles por debajo de 44 px

- Acciones de “Mis enlaces”: 28–32 px.
- Chips de variante: ~30 px.
- Filtros: ~36 px.
- Botones `sm`: 36 px.
- Cerrar de modales: 24–28 px.

**Consecuencia:** en mobile se falla el toque con frecuencia, sobre todo en la fila de enlaces y en el visor.

### 8.6 `aria-disabled` sin `disabled`

Copiar y compartir en “Mis enlaces” usan `aria-disabled` y un guard en el click, pero siguen siendo focusables. El foco llega a una acción que no hace nada.

**Consecuencia:** el teclado recorre acciones muertas sin explicación inmediata, aunque el `title` y el `aria-label` sí explican el motivo.

### 8.7 Formularios sin labels asociadas

Auth y Perfil se apoyan en placeholders; no hay `aria-invalid` ni `aria-describedby` consistentes. El error de contraseña corta ni siquiera se muestra.

**Consecuencia:** los formularios más importantes después del editor no cumplen el mismo estándar que los legales.

### 8.8 El menú de cuenta no navega con flechas

El menú tiene `role="menu"`, pero no implementa navegación con flechas ni `aria-controls`; el foco no se mueve al abrir.

**Consecuencia:** el patrón de menú no coincide con lo que anuncia el rol.

### 8.9 Fortalezas que conviene reconocer

- `useDialogFocus` funciona bien: foco inicial, Tab/Shift+Tab, Escape, retorno y pila de diálogos.
- Los botones de decisión del visor usan `min-h-11` (44 px).
- Los contadores y errores del visor usan `aria-live`.
- Los formularios legales tienen labels visibles, hints y errores inline.
- El foco global dorado es visible.

---

## 9. Mobile y responsive

### 9.1 El paywall puede cortarse

`max-w-md p-6` sin `max-h` ni `overflow-y-auto`, con el scroll del body bloqueado por `useDialogFocus`. En pantallas bajas, el CTA inferior puede quedar fuera de alcance.

### 9.2 El visor usa `vh`

`h-screen` y `max-h-[38vh]` no usan `dvh` ni safe-area. En mobile con barra del navegador, la escena o el panel pueden recortarse.

### 9.3 Las estadísticas de “Mis enlaces” son siempre tres columnas

`grid-cols-3` con labels largos en mayúsculas queda comprimido en 320–360 px. No hay quiebre a una columna.

### 9.4 La fila de enlaces no tiene una versión compacta

En mobile, la tarjeta conserva fechas, decisión, respaldo, cinco acciones y observación. La única concesión es `flex-wrap`; no hay un patrón de lista resumida ni un menú “⋯”.

### 9.5 El header tiene dos navegaciones

Desktop usa tabs desde `md`; mobile usa barra inferior fija. Es una solución correcta, pero convive con headers propios del visor y de las legales, que no comparten el mismo lenguaje.

---

## 10. Feedback, carga y recuperación

### 10.1 No hay `loading.tsx` ni `error.tsx` en `/enlaces`

La página es `force-dynamic`, limpia respaldos y hace varias consultas antes de pintar. No hay skeleton ni boundary propio.

**Consecuencia:** el usuario ve blanco o un error genérico; no hay una señal de que el sistema está trabajando.

### 10.2 Copiar en la lista de versiones no da feedback

El botón de copiar de cada versión en el modal escribe en el portapapeles y ignora el resultado. El botón principal sí muestra “¡Copiado!”.

**Consecuencia:** el usuario no sabe si copió.

### 10.3 La exportación no tiene progreso

La ficha muestra “Preparando la vista HD…” sin skeleton ni porcentaje. La foto HD y el PDF pueden tardar; el usuario no sabe si avanzó o se colgó.

### 10.4 “Guardando…” aparece dos veces

El chip de guardado y el título del proyecto compiten con estados similares. No hay una sola fuente visual de verdad.

### 10.5 El setup muestra diagnóstico interno fuera de producción

`isDev = NODE_ENV !== 'production'`; cualquier preview/staging muestra la tabla de variables, migraciones y pasos internos. Tampoco exporta metadata ni `noindex`.

**Consecuencia:** un entorno accesible por URL puede exponer detalles de configuración y indexarse.

### 10.6 El error de OAuth y el de contraseña corta son invisibles

Ya detallados en §7.8 y §7.9. Son fallos de feedback, no solo de validación.

---

## 11. Escena 3D

### 11.1 El producto no tiene sombra de contacto

El suelo es un círculo invisible del mismo color del fondo, sin sombra, y la malla del diseño usa `castShadow={false}`.

**Consecuencia:** el mate, la caja o la tabla pueden leerse como si flotaran sobre el fondo: no hay una referencia visual de apoyo.

### 11.2 La marca de agua demo puede tapar el diseño

La banda “MODO DEMO · Suscribite para descargar en HD” cruza el 78 % del ancho con opacidad 0.3 y se cuece en el canvas.

**Consecuencia:** en Plan demo, la marca compite con el grabado justo cuando el usuario está evaluando la calidad del render.

### 11.3 La cámara y el giro están bien resueltos, pero no son accesibles

La cámara se fija por silueta con margen; el giro es de 0.5 RPM, se pausa al arrastrar y se reanuda al soltar. Es una buena base. La deuda es de teclado y `prefers-reduced-motion`, no de comportamiento visual.

### 11.4 El visor no muestra Instagram

El payload congela el handle de Instagram, pero el visor no lo muestra. La ficha sí lo usa en el pie. No es un error, pero es una inconsistencia de canales entre dos superficies de marca.

---

## 12. Metadata y marca

### 12.1 Conviven cuatro nombres

“MOCAP”, “MOCAP 3D”, “Simulador Mates” y “Simulador de mates” aparecen en títulos, metadata, footers y pantallas de error.

**Consecuencia:** la marca no tiene un nombre único en los puntos donde el usuario decide si confía.

### 12.2 No hay Open Graph, Twitter card ni `metadataBase`

Las páginas legales generan canonical solo si existe `NEXT_PUBLIC_SITE_URL`; el resto hereda metadata del layout. No hay imagen social ni descripción consistente.

**Consecuencia:** compartir el producto por fuera de la app no produce una vista previa cuidada.

### 12.3 El visor sí está bien protegido

`/v/[slug]/hecho-para-vos/[linkId]` usa `noindex, nofollow` y las propuestas son privadas por diseño. La protección es correcta y conviene conservarla.

### 12.4 La tipografía también es un tema de marca

La serif editorial y la Inter declarada no están cargadas. La identidad visual depende del sistema, no de una decisión de diseño reproducible.

---

## 13. Enlaces: ciclo de vida y permisos

### 13.1 No hay ruta de detalle

No existe `/enlaces/[id]`; el detalle se reparte entre la fila, el modal de publicación y el visor público. Tampoco hay paginación: el listado tiene un tope defensivo de 500 versiones.

**Consecuencia:** para auditar una versión hay que usar la fila o el modal; no hay una URL estable de gestión.

### 13.2 La decisión es inmutable y el comentario es único

Una decisión por enlace; un comentario de 1–300 code points; el mismo texto es idempotente; un texto distinto devuelve `OBSERVATION_TAKEN`. El visor permite comentar antes de aprobar y bloquea comentarios nuevos después de la aprobación. La fila se guarda antes de enviar el email, que es fail-soft.

**Consecuencia:** el contrato es sólido, pero el usuario no siempre entiende que no puede corregir una decisión: el visor no lo advierte antes de decidir y, una vez registrada, solo muestra el estado.

### 13.3 El cupo de 15 activos no se libera con una observación

Solo aprobar o rechazar libera cupo; una observación sola no. El contador del modal y el de “Mis enlaces” lo reflejan.

**Consecuencia:** un taller con 15 propuestas observadas pero sin decisión no puede publicar una nueva. Es correcto según la regla, pero puede sorprender si el cliente ya dejó una observación.

### 13.4 Copiar/compartir se bloquea, abrir no

Copiar y WhatsApp se deshabilitan si el enlace venció o el proyecto está archivado; abrir el visor y abrir el proyecto siguen disponibles para ver el aviso o el historial.

**Consecuencia:** el comportamiento es coherente, pero los botones deshabilitados siguen siendo focusables y no usan `disabled`.

---

## 14. Orden de impacto para la percepción premium

Esta tabla no es un plan de implementación; es un orden de lectura de los hallazgos según cuánto se nota su ausencia en una demo o en el lanzamiento.

| Impacto | Tema | Por qué se nota |
| --- | --- | --- |
| Alto | Cargar una tipografía real y fijar la escala | Cambia todas las pantallas a la vez y estabiliza la primera impresión. |
| Alto | Corregir `bg-surface` | Cinco bloques del modal de enlace hoy quedan transparentes. |
| Alto | `h1`, contraste y áreas táctiles del visor | Es la pantalla que ve el cliente final y la que decide la compra. |
| Alto | Copy que promete de más | “Enlaces ilimitados”, restauración de cuenta y nota de go-live afectan la confianza. |
| Alto | Paywall con scroll en mobile | Un CTA inaccesible bloquea la conversión. |
| Medio | Estados de tiempo y vencimiento | “Mis enlaces” no refresca su reloj y el visor no reevalúa la decisión al vencer. |
| Medio | Densidad de la fila de enlaces | La gestión diaria se vuelve lenta en mobile. |
| Medio | Unificar radios, focos y dorados | Sube la sensación de sistema sin cambiar la dirección. |
| Medio | `loading.tsx` / `error.tsx` en enlaces | Evita el blanco y el error genérico en una ruta dinámica. |
| Medio | Sombra de contacto en la escena | Da profundidad de estudio al producto. |
| Bajo | Metadata, Open Graph y nombre de marca | Importa al compartir fuera de la app. |
| Bajo | Copy menor y microestados | Pule la experiencia, pero no cambia la percepción general. |

---

## 15. Evidencia por documento

| Tema | Documento |
| --- | --- |
| Rutas, acceso, planes, catálogo y persistencia | `01-arquitectura-y-mapa.md` |
| Editor, estudio, guardado, ficha y publicación | `02-editor.md` |
| Mis enlaces, filtros, versiones y retención | `03-enlaces.md` |
| Visor público, decisión, observación y accesibilidad | `04-visor-cliente.md` |
| Auth, header, perfil, suscripción, baja y paywall | `05-cuenta-y-acceso.md` |
| Legales, formularios, setup y confirmación de baja | `06-legales-y-setup.md` |
| Tokens, tipografía, componentes, foco y responsive | `07-sistema-visual.md` |
| Patrones que cruzan todas las vistas | Este documento |

---

*Auditoría de solo lectura. No se modificó código, no se generaron imágenes y no se implementó ningún cambio de diseño.*
