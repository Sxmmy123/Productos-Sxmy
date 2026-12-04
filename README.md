# Productos SXMY

Sistema de ventas e inventario para administradores y cajeros de Productos SXMY. Es una aplicacion web estatica con Firebase y soporte PWA; no requiere un proceso de compilacion. No incluye una interfaz de visitante.

## Entradas

- `index.html`: entrada unica con correo y contrasena. Una sesion guardada abre Tienda sin mostrar el formulario.
- `login.html`: compatibilidad con enlaces antiguos; redirige al acceso conservando el destino y los mensajes de cuenta.
- `admin.html`: aplicacion interna. Sus rutas son `#productos`, `#historial`, `#analisis`, `#tienda`, `#compras` y `#cajeros`.

## Estructura

```text
app/
  core/                  Arranque, navegacion, rutas, estado y PWA
  modules/               Funcionalidad separada por pantalla
    login/               Inicio de sesion
    productos/           Inventario e importacion CSV
    historial/           Notas de venta
    analisis/             Estadisticas de ventas
    tienda/              Venta para admin y cajero
    cajeros/              Administracion de usuarios
    compras/              Interpretacion, revision y registro de compras
    configuracion/       Modal y preferencias personales por usuario
  shared/                Codigo reutilizable entre modulos
    catalog/             Utilidades y layout del catalogo
    firebase/            Configuracion de Firebase
    sale-note/           Generador e impresion de notas
    services/            Acceso a productos, ventas y usuarios
    styles/              Capas visuales compartidas
    theme/               Tema claro y oscuro
assets/                  Iconos, imagenes y recursos de la PWA
data/importaciones/       Archivos CSV para carga de productos
functions/                Operaciones privadas para cambiar correo de cajeros
firebase/                 Reglas, indices e instrucciones de despliegue
tests/                    Pruebas de ventas, stock, analisis, cajeros y preferencias
```

Cada modulo interno conserva su HTML en `view.html`, su comportamiento en `controller.js` y, cuando corresponde, estilos propios. `app/core/panel-app.js` carga estos recursos solo cuando se abre el modulo.

## Ejecucion local

Sirve la carpeta con un servidor HTTP y abre:

```text
http://127.0.0.1:5500/index.html
```

No abras los HTML directamente desde el explorador: los modulos dinamicos y el service worker necesitan HTTP.

## Reglas de mantenimiento

1. Agrega funcionalidad nueva dentro de `app/modules/<modulo>/`.
2. Mueve a `app/shared/` solo lo que realmente utilicen dos o mas modulos.
3. Mantiene `admin.html` como contenedor; no vuelvas a colocar ahi el contenido completo de las pantallas.
4. Centraliza las lecturas y escrituras de Firebase en `app/shared/services/`.
5. Al agregar o mover un recurso necesario sin conexion, incluyelo en `APP_SHELL` y cambia la version de cache en `service-worker.js`.

## Roles

- Cajero: productos, historial, analisis, tienda y compras.
- Administrador: todas las funciones anteriores y administracion de cajeros.

## Acceso y carga

La entrada solo descarga autenticacion, estilos e imagen del login: no consulta productos, ventas ni perfiles de visitantes. Firebase restaura la sesion antes de habilitar el formulario. El perfil y el rol se comprueban una sola vez en el panel; una cuenta inexistente, desactivada o sin rol valido no puede activar los modulos.

El panel adelanta los archivos estaticos del modulo mientras se verifica la cuenta, carga Configuracion por separado y conserva sus acciones bloqueadas hasta confirmar el acceso. Se mantiene la persistencia local o de pestana elegida con Mantener sesion iniciada.

El retiro de la interfaz de visitante no modifica las reglas de Firestore. La seguridad de los datos sigue dependiendo de las reglas publicadas en Firebase.

## Tecnologias

- HTML5, CSS3 y JavaScript moderno con ES Modules, sin React, Angular ni Vue.
- Arquitectura modular con fragmentos HTML y navegacion por hash dentro de `admin.html`.
- Firebase JavaScript SDK 12.1.0: Authentication para correo/contrasena y sesiones; Cloud Firestore para productos, ventas, compras, usuarios y preferencias.
- Firebase Security Rules, transacciones, indices y emuladores para permisos y pruebas.
- Node.js 22, Firebase Admin SDK 13 y Firebase Functions 6 para la funcion privada de cambio de correo de cajeros.
- API Responses de OpenAI para interpretar listas y proponer nombres/descripciones; no se entrena una red neuronal propia en este repositorio. El nombre del modelo configurado no garantiza su disponibilidad en la cuenta de OpenAI.
- Cloudinary para subir y optimizar las imagenes de productos.
- PWA con manifiestos, Service Worker y Cache API; almacenamiento local para preferencias y borradores.
- Web Audio API para los sonidos del carrito e impresion nativa del navegador para Carta y tickets de 58/80 mm.
- Node Test Runner y modulos VM para las pruebas automatizadas. La web no necesita un servidor Node.js para ejecutarse; basta un servidor HTTP estatico.

## Mejoras y puesta en marcha

Las ventas registran nota y stock en una transaccion y conservan un identificador al reintentarse. El historial carga paginas de 25 ventas. El analisis permite elegir fechas y distribuye los descuentos entre productos. El stock minimo es opcional.

Los colores de ambos temas se definen en `app/shared/styles/tokens.css`; controles y estados comunes, en `components.css`. Historial, Analisis y Carrito tienen estilos propios en sus modulos.

El boton Configuracion del sidebar abre las preferencias de General, Productos e Impresion. Se guardan por usuario y se sincronizan con su subcoleccion privada de Firebase. La impresion admite Carta y tickets de 58/80 mm, tambien al reimprimir desde Historial.

Consulta [firebase/README.md](firebase/README.md) para preparar el perfil administrador y publicar reglas, indices y la funcion de cambio de correo. Ejecuta `npm test` para las pruebas locales.

## Compras

`admin.html#compras` permite pegar una lista o cargar TXT, interpretarla con IA, ajustar una tabla editable y registrar lo comprado. Los nombres incompletos se especifican con botones de variantes; las cantidades ausentes quedan vacias, sin preguntas ni datos inventados. Nada se registra sin pulsar el boton correspondiente.

La tabla compara solo el costo unitario, sin duplicar importes: Sin cambios, Producto nuevo, Subio precio o Bajo precio, con diferencias verdes o rojas junto al costo. Los nombres genericos ofrecen botones para elegir variantes reales del inventario. Las subidas quedan seleccionadas por defecto y las bajadas son opcionales. Aplicar al inventario actualiza los costos seleccionados; la venta se conserva salvo que se active su switch. Los productos nuevos se registran expresamente sin imagen, con nombre y descripcion propuestos por IA y editables, y venta elegida por el usuario. No se modifica stock.

Registrar compra guarda exclusivamente la lista, cantidades, costos y total, sin modificar el inventario. Los alias confirmados se recuerdan al registrar. Los reintentos de registro, actualizacion y creacion conservan sus propios identificadores para evitar duplicados. El historial es inmutable y carga paginas de 20 registros.

Compras no necesita Firebase Functions ni Blaze. Utiliza automaticamente la clave ya guardada en `configuracion_privada/openai`; no muestra un formulario de API. Solo admin/cajeros activos pueden leerla y solo admin puede reemplazarla. Las cuentas autorizadas pueden extraerla del navegador; esta modalidad se eligio para uso familiar. No se guarda en el repositorio ni en borradores o preferencias. Consulta [app/modules/compras/README.md](app/modules/compras/README.md).
