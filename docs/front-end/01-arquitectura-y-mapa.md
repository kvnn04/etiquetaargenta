# Arquitectura y mapa del front-end

**Proyecto:** Simulador 3D de Mates — MOCAP  
**Estado del código:** `main` @ `f8435ba` (04-dic-2026) · **Auditoría:** 05-dic-2026  
**Alcance:** superficie visible del producto (pantallas, componentes, navegación, estados y funcionalidades). No documenta la lógica interna de pagos, base de datos ni 3D más allá de lo necesario para entender la UI.

---

## 1. Resumen ejecutivo

La aplicación es un SaaS para talleres de grabado láser. El taller configura un producto en 3D, carga un diseño, lo exporta en alta calidad y lo comparte con su cliente mediante un enlace público. El cliente final abre ese enlace, ve la propuesta y puede aprobarla o rechazarla con una observación.

La superficie se divide en cinco experiencias:

| Experiencia | Ruta | Usuario | Estado |
| --- | --- | --- | --- |
| Acceso | `/auth` | Visitante / taller | Pública |
| Editor | `/editor` | Taller con sesión | Protegida |
| Mis enlaces | `/enlaces` | Taller con sesión | Protegida |
| Perfil y suscripción | `/perfil` | Taller con sesión | Protegida |
| Visor del cliente | `/v/[slug]/hecho-para-vos/[linkId]` | Cliente final | Pública |

A ellas se suman las páginas legales públicas (`/terminos`, `/privacidad`, `/arrepentimiento`, `/baja`, `/baja/confirmar`), la pantalla de configuración faltante (`/setup`) y las rutas de API que sostienen los flujos.

---

## 2. Stack y topología

| Capa | Tecnología | Uso en el front-end |
| --- | --- | --- |
| Framework | Next.js 15.5 (App Router) + React 19 | Rutas server-first, componentes cliente para interacción |
| Lenguaje | TypeScript strict | Tipos de estado, props y payloads |
| Estilos | Tailwind CSS v4 (CSS-first, `@theme inline`) | Tokens y utilidades |
| Estado | Zustand 5 | Store del editor |
| 3D | three 0.187 + `@react-three/fiber` 9.8 + `drei` 10.7 | Escena del editor y del visor |
| Backend | Supabase (Postgres, Auth, RLS, Storage, Realtime) | Sesión, proyectos, enlaces, archivos |
| Pagos | Mercado Pago (REST) | Checkout, suscripción, comprobantes |
| PDF | `pdf-lib` | Ficha técnica A4 |
| Iconos | `lucide-react` | Toda la iconografía |
| Animación | CSS transitions + requestAnimationFrame en 3D | Sin librería de motion |
| Tests | Vitest | 748 unitarios + QA de integración |

No hay fuentes web cargadas: `--font-sans` apunta a `Inter` y `--font-display` a una serif del sistema (`Iowan Old Style`, `Palatino`, `Georgia`). Si la máquina no tiene Inter instalada, el texto cae a `system-ui` (en Windows, Segoe UI). Este detalle afecta la consistencia tipográfica entre dispositivos.

### Flujo de render

1. El middleware refresca la sesión de Supabase en cada navegación.
2. Las páginas protegidas resuelven usuario, plan y datos en el servidor.
3. El HTML inicial llega con datos; los componentes cliente toman el control para edición, modales, 3D y llamadas a API.
4. Los cambios del editor se persisten con autosave (2 s + backoff) en `projects.state` y un borrador local como respaldo.
5. Los enlaces publicados son inmutables: congelan un payload y un snapshot del diseño.

---

## 3. Mapa de rutas

### 3.1 Páginas

| URL | Archivo | Acceso | Función |
| --- | --- | --- | --- |
| `/` | `app/page.tsx` | Pública | Redirige a `/editor`. Sin sesión, el middleware termina llevando a `/auth`. |
| `/auth` | `app/auth/page.tsx` | Pública | Login, registro, recuperación y confirmación. Con sesión redirige a `/editor`. |
| `/auth/callback` | `app/auth/callback/route.ts` | Pública | Intercambia el código PKCE y redirige a `/editor` o `/auth?error=oauth`. |
| `/editor` | `app/(editor)/editor/page.tsx` | Protegida | Experiencia principal de diseño 3D, guardado, exportación y publicación. |
| `/enlaces` | `app/enlaces/page.tsx` | Protegida | Listado, filtros, versiones, respuestas y acciones sobre enlaces. |
| `/perfil` | `app/perfil/page.tsx` | Protegida | Marca del taller, datos de contacto, logo, suscripción y baja. |
| `/v/[slug]/hecho-para-vos/[linkId]` | `app/v/[slug]/hecho-para-vos/[linkId]/page.tsx` | Pública | Visor de la propuesta para el cliente final; el slug del taller se valida contra el vigente y se redirige al canónico. |
| `/v/[slug]` | `app/v/[slug]/page.tsx` | Pública | Compatibilidad: resuelve el linkId viejo y redirige a `/v/{slug}/hecho-para-vos/{id}`. |
| Visor no encontrado | `app/v/[slug]/not-found.tsx` | Pública | Mensaje amable para enlaces inexistentes o con id inválido. Los vencidos y los errores de lectura tienen pantallas propias dentro de la ruta. |
| `/setup` | `app/setup/page.tsx` | Pública | Diagnóstico de configuración faltante. En producción muestra un mensaje amable. |
| `/terminos` | `app/(legal)/terminos/page.tsx` | Pública | Términos y Condiciones. |
| `/privacidad` | `app/(legal)/privacidad/page.tsx` | Pública | Política de Privacidad y formulario de derechos. |
| `/arrepentimiento` | `app/(legal)/arrepentimiento/page.tsx` | Pública | Botón de arrepentimiento y formulario. |
| `/baja` | `app/(legal)/baja/page.tsx` | Pública | Solicitud de baja del Plan PRO. |
| `/baja/confirmar` | `app/(legal)/baja/confirmar/page.tsx` | Pública | Confirmación de baja con token de un solo uso. |

Los grupos `(editor)` y `(legal)` no agregan segmento a la URL; solo organizan layouts y archivos.

### 3.2 Reglas de acceso

El middleware (`lib/supabase/middleware.ts`) aplica este orden:

1. **Bypass de desarrollo** (`DEV_AUTH_BYPASS=1`): `/auth`, `/perfil` y `/enlaces` redirigen a `/editor`; el resto pasa.
2. **Variables de entorno faltantes:** todo redirige a `/setup`, salvo `/setup`.
3. **Sin sesión en ruta protegida:** `/editor`, `/perfil` y `/enlaces` redirigen a `/auth`.
4. **Con sesión en `/auth`:** redirige a `/editor`.
5. `/v/[slug]/hecho-para-vos/[linkId]` (y la redirección legacy `/v/[slug]`) y las páginas legales son públicas de forma deliberada.

### 3.3 Parámetros del editor

| Parámetro | Efecto |
| --- | --- |
| `?project=<id>` | Abre un proyecto propio validado por RLS y `user_id`. Si no existe o es ajeno, redirige con aviso neutro. |
| `?proyecto=no-disponible` | Muestra el aviso de proyecto no disponible. |
| `?nuevo=1` | Abre un proyecto en blanco; no reutiliza el último. |
| `?paywall=1` | Abre el paywall al entrar (usado por “Reactivar PRO”). |

### 3.4 API que consume el front-end

| Endpoint | Métodos | Uso visible |
| --- | --- | --- |
| `/api/auth/exit` | GET | Cerrar sesión y volver con mensaje neutro. |
| `/api/config/pricing` | GET | Precio vigente del Plan PRO. |
| `/api/projects/[projectId]/title` | PATCH | Renombrar el proyecto. |
| `/api/profile/logo` | POST / DELETE | Subir o quitar el logo del taller. |
| `/api/profile/delete` | POST | Eliminar la cuenta. |
| `/api/billing/checkout` | POST | Iniciar el alta de suscripción. |
| `/api/billing/cancel` | POST | Cancelar la suscripción. |
| `/api/billing/refresh` | POST | “Verifico de nuevo” (sincronizar pagos). |
| `/api/billing/receipt/[paymentId]` | GET | Descargar constancia de pago. |
| `/api/links` | GET / POST | Listar y publicar enlaces. |
| `/api/links/[linkId]` | DELETE | Eliminar una versión publicada. |
| `/api/links/[linkId]/title` | PATCH | Renombrar una versión. |
| `/api/links/[linkId]/decision` | POST | Aprobar o rechazar desde el visor. |
| `/api/links/[linkId]/observations` | POST | Dejar una observación. |
| `/api/links/[linkId]/approvals` | POST | Alias legacy de aprobación. |
| `/api/exports/ticket` | POST | Autorizar una exportación. |
| `/api/exports/ticket/verificar` | POST | Verificar el ticket de exportación. |
| `/api/exports` | GET | Registro QA de artefactos exportados. |
| `/api/legal/arrepentimiento` | POST | Solicitud de arrepentimiento. |
| `/api/legal/privacidad` | POST | Solicitud de derechos sobre datos. |
| `/api/legal/baja` | POST | Solicitud de baja. |
| `/api/legal/baja/confirm` | POST | Confirmación de baja con token. |
| `/api/webhooks/mercadopago` | POST | Webhook de pagos (sin UI). |

---

## 4. Navegación

### 4.1 Header compartido

`components/layout/app-header.tsx` es el shell de las zonas autenticadas.

| Zona | Desktop | Mobile |
| --- | --- | --- |
| Marca | Logo o iniciales + nombre del taller + “MOCAP 3D” | Logo + nombre |
| Destinos | Tabs Editor / Mis enlaces / Perfil | Barra inferior fija con tres destinos |
| Cuenta | Avatar con menú: plan, Perfil, Mis enlaces, Cerrar sesión | Avatar compacto |
| Plan | Chip demo + “Pasar a PRO”, o aviso de gracia | Igual, adaptado |
| Comportamiento | Sticky, fondo con blur y borde inferior | Sticky arriba + barra inferior |

Estados de navegación: activo dorado con `aria-current="page"`, hover sobre superficie elevada, foco con anillo dorado, deshabilitado con opacidad.

### 4.2 Navegación interna del editor

`components/editor/panel-nav.tsx` muestra un índice sticky con las secciones disponibles: Producto, Medidas, Materiales, Diseño y Exportar. “Medidas” solo existe en productos de la familia `mate`. La sección activa se detecta con `IntersectionObserver`; cada sección tiene `scroll-margin-top` para no quedar debajo del header.

### 4.3 Navegación de las páginas públicas

| Superficie | Header |
| --- | --- |
| Auth | Sin header de app. La marca aparece en el panel de valor y en el formulario mobile. |
| Visor cliente | Header propio de propuesta: marca del taller + “Vista previa oficial”. Sin navegación de app. |
| Legales | Header simple con marca y “Volver al simulador”; footer legal destacado. |
| Setup | Pantalla centrada, sin navegación. |

---

## 5. Planes y permisos

Planes: `free` (Plan demo), `pro` y `pro_grace` (gracia de 5 días).

| Capacidad | Free | PRO / gracia |
| --- | --- | --- |
| Editar producto del catálogo | Sí | Sí |
| Colores de cuerpo y virola | Sí | Sí |
| Medidas, guías y auto-giro | Sí | Sí |
| Escala, rotación y espejo del diseño | Sí | Sí |
| Cargar / reemplazar diseño | Sí | Sí |
| Guardar proyecto | Sí | Sí |
| Ver ficha técnica | Sí | Sí |
| Exportar Foto HD / Ficha PNG / PDF | No | Sí |
| Generar enlaces comerciales | No | Sí |
| Render sin marca de agua | No | Sí |
| Logo del taller en outputs | No | Sí |
| Productos PRO del catálogo | No | Sí |

Todos los productos actuales del catálogo tienen `pro: false`: hoy no hay productos exclusivos de PRO. La capacidad `product.pro.catalog` existe en la matriz pero no se usa en el catálogo vigente.

La UI decora con candados y abre el paywall; el permiso real se revalida en el servidor.

---

## 6. Catálogo vigente

`lib/catalog.ts` — `CATALOG_VERSION = 11`. Trece productos, todos disponibles en Plan demo.

| Categoría | Producto | ID | Familia | Secciones específicas |
| --- | --- | --- | --- | --- |
| Mates | Camionero | `camionero` | `mate` | Medidas, virola, guías |
| Mates | Imperial | `imperial` | `mate` | Medidas, virola, guías |
| Mates | Mate Recto Térmico | `mate-recto-termico` | `thermo` | Color, acabado, offset, inversión |
| Mates | Mate Térmico de Acero Inoxidable | `mate-acero-inoxidable` | `thermo` | Color, acabado, offset, inversión |
| Termos | Termo Matero Media Manija | `termo-media-manija-1l` | `thermo` | Color, acabado, offset, inversión |
| Termos | Termo Matero System | `termo-system-1l` | `thermo` | Color, acabado, offset, inversión |
| Vasos | Vaso Térmico Quencher | `vaso-quencher-40oz` | `thermo` | Color, acabado, offset, inversión |
| Botellas | Botella Térmica Bowling | `botella-bowling-500ml` | `thermo` | Color, acabado, offset, inversión |
| Botellas | Botella Deportiva con Pico y Mosquetón | `botella-deportiva-500ml` | `thermo` | Color, acabado, offset, inversión |
| Tablas | Tabla de Asado | `tabla-asado` | `board` | Madera, posición, quemado |
| Cajas | Caja de Presentación Matera | `caja-presentacion-matera` | `box` | Color de cartón, tinte del estampado |
| Cajas | Caja Bolsa Mate 15×15×15 | `caja-bolsa-mate-15x15x15` | `matebox` | Modo, colores, posición, intensidad |
| Cajas | Caja Bolsa Mate 21×21×12 | `caja-bolsa-mate-21x21x12` | `matebox` | Modo, colores, posición, intensidad |

Las categorías vacías no se muestran. El selector agrupa por categoría y muestra descripción.

---

## 7. Persistencia y estado

### 7.1 Editor

`lib/store/editor.ts` (Zustand) guarda el snapshot que se serializa en `projects.state`:

- Producto activo.
- Diámetros externo e interno y estado de guías (solo mates).
- Presets y colores libres de cuerpo y virola, más colores recientes.
- Diseño: rotación, escala y espejo.
- Configuración por familia: termo, caja, tabla y caja bolsa.
- Borrador de variantes del enlace (`linkDraft`).
- Estado de sesión no persistido: archivo del diseño, envolvente de tinta y modo degradado.

El autosave (`lib/projects/use-autosave.ts`) espera 2 s, reintenta con backoff y usa un borrador local si falla la red. El primer guardado crea el proyecto y actualiza la URL a `?project=<id>`.

### 7.2 Enlaces

Cada publicación congela un payload inmutable y un snapshot del diseño. Las versiones no se editan: se publican, renombran o eliminan. El enlace público vive 48 h; el respaldo editable se conserva 15 días si el cliente aprobó y 7 días si rechazó o venció.

### 7.3 Suscripción

El perfil lee el ciclo local y sincroniza con Mercado Pago con TTL: 60 s si el ciclo no está activo y 6 h si está activo. “Verifico de nuevo” tiene un cooldown de 20 s. Los estados visibles son Plan demo, PRO activo, gracia, cancelación programada, vencido y revocado por reembolso o contracargo.

---

## 8. Mapa de archivos

```text
app/
  page.tsx                     redirección raíz
  layout.tsx                   metadata global y body
  globals.css                  tokens, superficies, foco, scrollbar, print
  auth/                        acceso y callback
  (editor)/editor/             editor
  enlaces/                     panel de enlaces
  perfil/                      perfil y suscripción
  v/[linkId]/                  visor público y not-found
  setup/                       diagnóstico de configuración
  (legal)/                     páginas legales públicas
  api/                         endpoints consumidos por la UI

components/
  layout/                      header compartido
  editor/                      shell, top bar, índice de secciones
  studio/                      tarjetas y controles del editor
  thermo/ imperial/ box/       escenas por familia
  matebox/ board/
  links/                       panel, modal, visor y escena pública
  profile/                     perfil, suscripción y baja
  auth/                        overlay de acceso
  paywall/                     modal de upgrade
  quote/                       ficha técnica
  legal/                       layout, formularios y footer
  session/                     watcher de plan
  ui/                          botón, input, aviso

lib/
  store/editor.ts              estado del editor
  projects/                    persistencia y autosave
  links/                       estados, payload y respuestas
  quote/                       snapshot y textos de ficha
  permissions.ts               matriz de planes
  catalog.ts                   catálogo de productos
  ui/use-dialog-focus.ts       foco y teclado en modales
```

---

## 9. Convenciones visibles

- **Idioma:** español rioplatense.
- **Voz:** taller, no equipo técnico. Sin nombres de specs, códigos HTTP, tablas ni variables de entorno.
- **Acción:** el dorado es el único acento de acción; el verde se reserva para éxito, pago activo o verificación.
- **Navegación:** tres destinos estables, mismo orden y mismo header.
- **Foco:** anillo dorado global en todos los controles.
- **Movimiento:** transiciones de 150–200 ms; la escena 3D y el pulso de desborde son los únicos movimientos continuos de fondo (los indicadores de carga son transitorios); `prefers-reduced-motion` desactiva las animaciones CSS, pero el auto-giro 3D sigue activo porque no consulta esa preferencia.
- **Formatos:** precios en ARS, fechas en formato argentino y horas en `America/Argentina/Buenos_Aires`.

---

## 10. Fuentes de verdad

| Tema | Archivo |
| --- | --- |
| Rutas y metadata | `app/**/page.tsx`, `app/layout.tsx` |
| Acceso y sesión | `lib/supabase/middleware.ts` |
| Planes | `lib/permissions.ts` |
| Catálogo | `lib/catalog.ts` |
| Estado del editor | `lib/store/editor.ts` |
| Persistencia | `lib/projects/persistence.ts`, `lib/projects/use-autosave.ts` |
| Enlaces | `lib/links/*`, `docs/spec-links-estados.md` |
| Copy y tono | `docs/ui-ux/04-copy.md` |
| Sistema visual | `docs/ui-ux/02-sistema-visual.md`, `app/globals.css` |
| Este documento | `docs/front-end/01-arquitectura-y-mapa.md` |
