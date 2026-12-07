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

## Correccion de GitHub Pages

La publicacion anterior servia la raiz de `main`, cuyo HTML apuntaba a `/src/main.tsx`. Ademas, la verificacion en Node 22 fallaba con `bad option: --test-isolation=none`, antes de compilar. Se retiro esa opcion innecesaria; las 108 pruebas pasan con el aislamiento normal del ejecutor.

Pages se configuro para GitHub Actions. El workflow ahora publica solo `dist/` despues de verificar cada push a `main`, nunca desde una pull request. La prueba de produccion comprueba explicitamente que el HTML carga JavaScript compilado y no el archivo TypeScript. Login, enlaces antiguos, recursos y registro de la PWA pasan bajo `/Productos-Sxmy/`. Esto no modifica cuentas, reglas ni datos de Firebase.

## Ajustes de uso del 2026-12-07

- 119 pruebas de servicios y dominios aprobadas, incluidas correccion del cliente, reintentos, concurrencia, preferencias y periodos de calendario.
- 33 pruebas de reglas aprobadas en emuladores locales. Admin/cajero pueden corregir solo el cliente con atribucion y fecha del servidor; importes, productos, numero, vendedor y eliminacion siguen bloqueados.
- 20 pruebas de navegador aprobadas con servicios aislados: configuracion sin duplicados, ayudas del sidebar abierto/contraido, un solo carrito, preferencia panel/icono, detalles sin agregar unidades, periodos y pestanas, correccion/reimpresion y pantallas de 320/360/768/1440 px.
- Reglas publicadas comprobadas contra la version anterior antes de desplegar exclusivamente `firestore:rules` en `sxmy-bd`. No se hicieron escrituras de ventas, productos o clientes reales durante la validacion.
