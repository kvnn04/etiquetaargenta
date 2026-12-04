# Copy y contenido

## Principios

- Hablarle al taller, no al equipo de desarrollo.
- Cada mensaje responde: qué pasó, qué puede hacer el usuario y qué no se perdió.
- Menos texto, más acción. Si una explicación no cambia una decisión, se elimina.
- Los estados vacíos invitan a hacer algo concreto.
- Los errores no exponen infraestructura ni códigos internos.

## Prohibido en la UI

- Nombres de specs (`spec_*`), números de regla (`R1`, `R7`, `R13.12`), secciones (`§4`).
- Nombres de tablas, columnas, triggers, migraciones o variables de entorno.
- Códigos HTTP (`402`, `409`) y términos como "pay-gated", "server-side", "jsonb", "service-role".
- "Posición 12", "Matriz R2", "única fuente".
- Referencias a `simulador_Mates/` o al paquete de specs.
- Promesas internas de implementación ("el ticket se emite y verifica...").

## Glosario

| Interno | Visible |
| --- | --- |
| Ficha Técnica | Ficha técnica |
| Enlace Comercial | Enlace para el cliente |
| Modo Cliente | Vista del cliente |
| pay-gated | Disponible en PRO |
| FREE | Demo / Plan gratis |
| PRO | Plan PRO |
| publish | Publicar |
| snapshot | Versión |
| desborde | El diseño se sale del área grabable |
| título del enlace | Nombre de esta propuesta |

## Reemplazos clave

| Antes | Después |
| --- | --- |
| "Matriz R2 · única fuente" | (se elimina) |
| "Acciones pay-gated" | "Exportar y compartir" |
| "Foto HD y Ficha Técnica YA EXPORTAN (pos 9): el ticket se emite..." | "Descargá tu diseño en alta calidad o compartilo con tu cliente." |
| "No existe fila en public.users (¿corrió el trigger on_auth_user_created?)" | "Completá tu perfil para que tus fichas lleven tu marca." |
| "Proyecto según simulador_Mates/ — MVP paquete de 9 specs." | "Tus diseños quedan guardados en tu cuenta." |
| "Precio desde pricing_config no disponible — revisá SUPABASE_SERVICE_ROLE_KEY y la migración 0001." | "No pudimos cargar el precio. Cerrá y volvé a intentar en unos minutos." |
| "Se usa en «Mis enlaces». Si lo dejás vacío..." | "Se usa para ordenar tus proyectos." |
| "Ajustamos a webp ≤512 px + miniatura 144 (el original nunca se guarda)." | "PNG, JPG o SVG hasta 2 MB." |
| "Tu derivado de registro es X y queda como fallback." | "Si lo dejás vacío, usamos el nombre de tu cuenta." |
| "Se etiqueta en la ficha. Si falta, la fila sale oculta (R3)." | "Aparece en la ficha cuando lo completás." |
| "Solo para tu perfil — ningún output la imprime." | "Solo visible para vos. No se muestra en fichas ni enlaces." |
| "Sin verificar — se exige recién cuando pagás un plan PRO (R7)." | "Sin verificar. Te lo pediremos al contratar PRO." |
| "Respaldo editable... tope 15 días... no se borra al limpiar el respaldo..." | "Podés editar este proyecto hasta el {fecha}. Después queda el historial." |

## Tono

- Cercano, directo, rioplatense.
- Sin diminutivos innecesarios ni humor forzado.
- Sin signos de admiración en errores.
- Los títulos de acción usan verbo: "Descargar foto", "Compartir enlace", "Guardar cambios".

## Microcopy de estados

- Guardado: "Guardado" / "Guardando…".
- Error de red: "No pudimos guardar. Revisá tu conexión y reintentá."
- Vacío de enlaces: "Todavía no compartiste ninguna propuesta."
- Éxito de copia: "Enlace copiado".
- Límite de plan: "Disponible en Plan PRO".
- Nombre del enlace vacío: "El nombre del enlace no puede quedar vacío."
- Error al guardar el nombre: "No se pudo guardar el nombre del enlace. Intentá de nuevo."
