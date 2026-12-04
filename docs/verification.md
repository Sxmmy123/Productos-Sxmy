# Verificacion de la migracion

Fecha: 2026-12-04.

- `npm test`: 108 pruebas de servicios y dominios aprobadas.
- `npm run test:browser`: 12 pruebas aprobadas en Chrome con servicios aislados. Incluyen restauracion de sesion, rol cajero, multiples ventas pendientes, reintentos, escaner, Pushbuy, comparacion de compras, modal de imagen, columnas, responsividad y ambos temas.
- `npm run build`: TypeScript y compilacion de produccion aprobados.
- `npm run test:build`: acceso sin sesion, enlaces antiguos, recursos y service worker comprobados en un subdirectorio como GitHub Pages.
- PDF de prueba generado en Carta, 80 mm y 58 mm, con ancho fisico verificado y productos visibles.
- `npm audit --omit=dev`: ninguna vulnerabilidad de dependencias de produccion. Se corrigio la dependencia transitoria de gRPC sin degradar Firebase.

La auditoria completa aun informa cuatro avisos moderados en herramientas de compilacion (Workbox/glob/minimatch); `npm audit fix` no los resuelve con las versiones compatibles disponibles. No se forzaron cambios mayores en estas herramientas. No forman parte del JavaScript de la aplicacion servido al navegador.

No se crearon ventas, compras ni cajeros en Firestore de produccion durante las pruebas. No se consumio la API de OpenAI, no se cambiaron permisos ni reglas publicadas y no se activo facturacion. Las impresoras fisicas y la cuenta real de OpenAI no forman parte de estas pruebas.

La nueva interfaz requiere Vite en desarrollo y publicar `dist/` en produccion. Los archivos TypeScript no se sirven directamente con Live Server. El README y el workflow de GitHub describen la compilacion y publicacion.
