# Productos SXMY

Sistema privado de ventas e inventario para administradores y cajeros.

## Ejecutar

Requiere Node.js 22.12 o superior.

```sh
npm ci
npm run dev
```

Abre la URL que muestra Vite. Live Server y abrir el HTML directamente ya no sirven para el codigo fuente TypeScript.

```sh
npm test
npm run test:browser
npm run build
npm run preview
```

Las pruebas de navegador necesitan Google Chrome (`npx playwright install chrome`). Usan servicios simulados mediante una configuracion de Vite separada; no crean ventas, compras ni usuarios reales. Esa configuracion nunca se incluye en la compilacion normal.

## Estructura

```text
src/
  main.tsx                 Entrada, tema y proveedores
  core/                    Sesion, consultas, errores y contenedor de navegacion
  components/              Controles comunes, configuracion y busqueda
  features/
    login/                 Correo, contrasena y persistencia
    pos/                   Tienda, ventas pendientes y dominio de borradores
    products/              Inventario, vistas, seleccion e importacion CSV
    history/               Filtros, detalles y reimpresion
    analysis/              Comparaciones, graficos y alertas
    purchases/             Interpretacion y comparacion de pedidos
    cashiers/              Gestion de accesos
  api.ts                   Adaptador tipado de los servicios existentes
  types.ts                 Contratos compartidos
  styles.css               Sistema visual y responsividad
app/
  shared/firebase/         Conexion Firebase
  shared/services/         Lecturas y transacciones de negocio
  shared/sale-note/        Impresion Carta, 80 mm y 58 mm
  modules/compras/         Dominio, memoria de paquetes y cliente OpenAI
  modules/configuracion/   Preferencias locales y sincronizacion por UID
  modules/tienda/           Sonidos del carrito
public/                    Recursos y redirecciones de enlaces antiguos
assets/img/                Fondo del login procesado por Vite
firebase/                  Reglas, indices y pruebas de permisos
functions/                 Cambio privado de correo de cajeros
tests/                     Pruebas unitarias y de navegador
```

La interfaz anterior de fragmentos HTML y controladores DOM se retiro. Se conservaron los servicios y dominios probados: la migracion no reemplaza la base de datos ni cambia sus colecciones.

## Navegacion y Sesion

La entrada es `index.html`. Las rutas son `#/tienda`, `#/productos`, `#/historial`, `#/analisis`, `#/compras` y `#/cajeros`. Los enlaces antiguos `admin.html#productos` y `login.html?next=...` redirigen a la misma aplicacion, sin mantener otro panel.

Firebase restaura la sesion antes de mostrar el formulario. Un unico observador comprueba el perfil activo; sin perfil autorizado no se monta el panel. El panel y los modulos se cargan de forma diferida. No hay una vista de visitante. Desmarcar Mantener sesion iniciada conserva el acceso solo en la sesion del navegador.

El sidebar concentra el boton circular de tema y los switches Pushbuy y Modo tactil, con ayudas al pasar el cursor o enfocar el control. Todos los switches usan el mismo tamano. Configuracion conserva solo sonidos y formato de impresion; los filtros y vistas de Productos se ajustan en ese modulo. El modo tactil amplia los botones y controles de cantidad solo en el dispositivo actual.

El cajero accede a Tienda, Productos, Historial, Analisis y Compras. Solo el administrador accede a Cajeros. Los permisos reales siguen dependiendo de las reglas publicadas de Firestore, no de ocultar botones.

## Ventas

- Escritorio: se puede alternar entre el panel de venta y un unico icono de carrito; al ocultar el panel se gana una columna de productos. La preferencia se sincroniza por usuario. Movil: barra superior fija, abecedario debajo y un solo acceso al carrito junto al buscador, sin resumen duplicado.
- Hasta 20 ventas pendientes por usuario/dispositivo. Productos, cliente, telefono, direccion y descuento se guardan localmente. Se migran los borradores del formato anterior cuando son validos.
- Un lector USB que escriba el codigo y Enter puede agregar productos desde el buscador. No se requiere WebUSB.
- Pushbuy y los sonidos se conservan. No se amplian imagenes mientras se vende.
- El icono de informacion abre la descripcion del producto sin agregar unidades, incluso con Pushbuy activo.
- Cada venta conserva su identificador y el contenido enviado hasta confirmar el resultado. Un reintento de red no crea otra nota ni descuenta dos veces el stock. Un rechazo conocido desbloquea la correccion.
- La nota y el descuento de stock siguen en una transaccion. No se permiten precios antiguos ni cantidades mayores al stock vigente.
- Las ventas requieren conexion. Los borradores no son una cola de ventas confirmadas sin conexion. Si el navegador bloquea almacenamiento, aparece una advertencia.

## Inventario

Tabla con ordenamiento, paginacion, columnas y seleccion por pagina; tarjetas y vista compacta; filtros de estado, imagen y stock bajo; operaciones de estado/stock sobre la seleccion. Los precios se editan desde el formulario de producto.

Las vistas guardadas y columnas son locales por UID. Apariencia, sonidos, Pushbuy, filtros y formato de impresion se sincronizan con las preferencias existentes en Firebase. El modo tactil es local al dispositivo.

Las imagenes que fallan se identifican como Sin imagen durante esa sesion. No se borra automaticamente su URL, porque un fallo de red puede ser temporal. El cambio de imagen siempre abre un modal centrado, independiente del scroll.

CSV admite los campos `codigo,nombre,precioCompra,precioVenta,stock,descripcion,imagenUrl,activo` y archivos de imagen asociados por codigo o `imagenArchivo`. Se valida y confirma antes de importar. Los codigos existentes se rechazan para evitar sobrescrituras accidentales; una importacion interrumpida muestra cuantos registros faltan. No es una transaccion global.

## Historial y Analisis

Historial permite filtrar por fechas, vendedor y numero exacto; carga paginas de 25 notas, despliega productos y reimprime en Carta/80/58 mm. La busqueda global encuentra productos y notas por numero exacto; no descarga todo el historial para buscar texto.

El lapiz del historial permite corregir solo el cliente. Una transaccion valida el perfil activo y el nombre anterior para no sobrescribir una correccion de otro usuario. Las reglas permiten unicamente `cliente`, `clienteActualizadoPorUid` y `clienteActualizadoAt`, con identidad del editor y fecha del servidor; numero, vendedor, productos, precios, total y stock no cambian. Reimprimir utiliza el nombre actualizado.

Analisis consulta el periodo elegido y el periodo anterior de igual duracion. Muestra ingresos netos, notas, unidades, ticket promedio, ranking y ventas diarias. Distribuye descuentos sin perder centavos. No presenta beneficio como si conociera el costo historico de cada venta.

Abre en la pestana Mas vendidos; Ventas por dia y Resumen separan los otros datos. Los accesos de 1/3/7 dias y 1/3 meses/1 ano incluyen el dia actual. Los meses usan limites de calendario sin desbordarse en febrero. El rango manual se encuentra debajo y la pestana elegida se conserva al aplicarlo.

## Compras e IA

Se mantienen la interpretacion estructurada, variantes de producto, coincidencias confirmadas y memoria de unidades por paquete. La IA no guarda productos ni compras por su cuenta.

- **Registrar compra** guarda lista, cantidades, costos y total.
- **Aplicar al inventario** cambia solo los costos seleccionados. La venta cambia exclusivamente al activar su switch.
- **Registrar producto** pide confirmar nombre/descripcion y precio de venta; crea sin imagen ni cambios de stock.

La conexion actual usa la clave privada existente en `configuracion_privada/openai`, leida por los usuarios autorizados. No se incluye ninguna clave privada en el repositorio. Un usuario autorizado puede extraer una clave utilizada por su navegador; esta modalidad familiar no equivale a un backend que oculta secretos. El modelo configurado no garantiza disponibilidad en la cuenta de OpenAI. No se cambio Firebase a Blaze ni se desplegaron reglas automaticamente.

Consulta [el modulo de Compras](app/modules/compras/README.md) y [la configuracion Firebase](firebase/README.md).

## Publicacion y PWA

`npm run build` produce **dist/**, la unica carpeta que se publica en un hosting estatico. No publiques el codigo fuente como si siguiera siendo HTML sin compilacion. `base: './'` permite alojarlo tambien en un subdirectorio.

GitHub Pages utiliza **Settings > Pages > Source: GitHub Actions**, no la raiz de la rama. El workflow **Frontend** comprueba pruebas y compilacion, y publica exclusivamente `dist/` despues de cada push a `main`. Las pull requests solo se verifican, sin publicarse. Tambien se puede ejecutar manualmente con **Publicar en Pages** activado. Subir un commit no despliega reglas ni modifica Firestore.

La PWA genera manifiesto y cache con Workbox al compilar. El codigo y los recursos estaticos se precargan; no se cachean respuestas de OpenAI ni documentos privados en el service worker. Las actualizaciones requieren accion del usuario y no recargan automaticamente una venta abierta. HTTPS o localhost son necesarios para la PWA.

## Tecnologias

React, TypeScript, Vite, Mantine, React Router, TanStack Query/Table, Lucide, Recharts, Papa Parse, Firebase Authentication/Firestore, Cloudinary, API Responses de OpenAI, Workbox, Web Audio, Node Test Runner y Playwright. Firebase Functions se conserva solo para la operacion privada de correo de cajeros.
