# Auditoría de interfaz

## Método

Revisión read-only de las superficies visibles del front-end: auth, editor, panel de perfil, centro de suscripción, Mis enlaces, visor público `/v/[linkId]`, modales (paywall, ficha, enlace) y páginas legales. Se evaluaron jerarquía, navegación, legibilidad, consistencia, estados y accesibilidad. No se auditó lógica de negocio ni backend.

## Fortalezas

- Identidad visual propia y coherente: carbón, dorado, crema y madera. Se percibe un taller premium, no un SaaS genérico.
- La escena 3D es el centro del producto y está bien jerarquizada en desktop.
- El flujo comercial (diseñar → ficha → enlace → respuesta del cliente) está completo y tiene buenos estados vacíos.
- El modo cliente tiene una intención clara de "propuesta oficial" y evita exponer medidas técnicas.
- Los formularios legales ya tienen foco visible y buen tratamiento de lectura.

## Hallazgos priorizados

### P0 — Ruido interno en la UI

El editor muestra texto de implementación que no le sirve al taller:

- Tarjeta "Matriz R2 · única fuente" con capacidades FREE/PRO.
- Tarjeta "Acciones pay-gated" y explicaciones de `402`, tickets y validación server-side.
- Referencias a `spec_*`, `public.users`, triggers, `jsonb`, migraciones y variables de entorno.
- Footer con "Posición 12", nombres de specs y detalles de implementación.
- Auth con "Proyecto según simulador_Mates/ — MVP paquete de 9 specs".
- Paywall con `pricing_config`, `SUPABASE_SERVICE_ROLE_KEY` y migración `0001` cuando falla el precio.

Impacto: rompe la ilusión de producto, confunde y hace que la app parezca un prototipo.

### P0 — Navegación fragmentada

- El editor tiene íconos sueltos para Perfil, Mis enlaces y logout, sin estado activo.
- Perfil y Mis enlaces usan headers distintos entre sí y respecto del editor.
- No hay un lugar único que responda "dónde estoy" y "a dónde puedo ir".
- En mobile, la navegación depende de íconos pequeños y poco descubribles.

Impacto: el usuario tiene que aprender tres navegaciones distintas.

### P1 — Panel derecho demasiado largo

- Cinco tarjetas + matriz + acciones + notas en una sola columna.
- El scroll es largo y no hay índice ni progreso.
- La tarjeta de variantes desactivadas ocupa espacio sin ofrecer una acción.

Impacto: el taller pierde el hilo y no encuentra exportar/compartir.

### P1 — Tipografía diminuta

- Uso extendido de `text-[9px]` y `text-[10px]` en ayuda, estados, badges y acciones.
- Varios textos usan `text-stone-600` sobre fondo oscuro, con contraste insuficiente.

Impacto: fatiga visual y accesibilidad deficiente, especialmente en notebooks y mobile.

### P1 — Mensajes duplicados o técnicos

- "Guardando…" aparece en el chip y otra vez como "Guardando título…".
- Errores de suscripción y perfil exponen detalles internos.
- El visor cliente acumula leyendas, estados y acciones en un área con scroll propio.

Impacto: el usuario no sabe qué mensaje es importante.

### P2 — Falta de jerarquía visual

- Casi todas las tarjetas tienen el mismo peso, borde y radio.
- Los títulos de sección compiten con el contenido.
- Los CTA principales (exportar, compartir) no se distinguen del resto.

Impacto: la pantalla se lee como una lista plana, no como un flujo.

### P2 — Accesibilidad

- Faltan `focus-visible` consistentes en botones, links e inputs.
- Algunos botones de ícono no tienen área táctil suficiente.
- El checkbox legal y los chips de filtro necesitan estados de foco más claros.
- Hay animaciones sin tratamiento de `prefers-reduced-motion`.

## Prioridad de trabajo

1. Fundaciones visuales: tokens, tipografía, foco, botones e inputs.
2. App shell: header compartido y navegación mobile.
3. Editor: índice de secciones, limpieza de copy y tarjeta única de exportación.
4. Auth, paywall, perfil y enlaces: copy y jerarquía.
5. Visor cliente y legales: pulido final y QA responsive.
