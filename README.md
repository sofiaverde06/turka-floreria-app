# 🌸 TURKA Pedidos — PWA Móvil de Gestión para Florería

Sistema web móvil progresivo (**PWA**) diseñado 100% para teléfonos y operación rápida en florerías sin local físico fijo. Construido con **HTML5, CSS3, Bootstrap 5, Bootstrap Icons y JavaScript Vanilla**, conectado a **Google Sheets + Google Drive** mediante **Google Apps Script** (con **Modo Demo / LocalStorage automático** para funcionar al instante).

---

## 🔐 Usuarios y Roles (Inicio de Sesión por PIN)

Al abrir la app se muestra un selector táctil de usuario + teclado numérico de 4 dígitos (la sesión queda guardada en `localStorage` y puede cambiarse desde el botón superior derecho):

| Usuario | Rol | PIN inicial | Acceso |
| --- | --- | --- | --- |
| `turka` | Atención al cliente y Admin | `1111` | Acceso total a las 5 pestañas (`Caja`, `Taller`, `Reparto`, `Inventario`, `Cierre`) + agenda de `Clientes`. Entra directo a `Caja`. |
| `armador` | Florista / Taller | `2222` | Solo `Taller` (`En Armado` y `Entregados Hoy`), sin precios visibles y botón único `Listo para Envío`. |
| `delivery` | Repartidor | `3333` | Solo `Reparto` (`En Camino`) con `Abrir Maps`, `Llamar / WhatsApp` y `Tomar Foto y Entregar`. |

> Los PINes se pueden modificar en [`config.js`](./config.js) y, al conectar Google Sheets, también se validan automáticamente desde la hoja **`Usuarios`** creada por [`backend/Code.gs`](./backend/Code.gs).

---

## ✨ Vistas y Funcionalidades

1. **Caja Rápida (`Caja` — Flujo secuencial de 7 bloques)**
   1. **Datos del Cliente:** `Nombre y Apellido` + `Número de Teléfono` con autocompletado en vivo de clientes frecuentes (`Cliente frecuente (#X compras)` + `Limpiar datos`), origen (`Estado WhatsApp` / `Catálogo`) y acceso rápido al directorio buscable `Clientes`.
   2. **El Pedido:** Cuadrícula visual de **tarjetas con foto** para promociones y arreglos principales, botón **`+ Subir / Pegar foto de promo`** (compresión Canvas máx. `800px`) y selector **`¿Para cuándo es?`** (`Para Hoy` o `Reserva - Fecha futura` con calendario y franja `Mañana / Mediodía / Tarde`).
   3. **¿Quiere algo más?:** Botones de 1 toque (`+ Chocolates`, `+ Globo`, `+ Peluche`, `+ Tarjeta extra`) vinculados visualmente al stock en `Inventario`, más **`+ Agregar otro producto`** libre con nombre y precio.
   4. **Tipo de Entrega:** Interruptor **`🚚 Delivery`** (despliega obligatoriamente nombre/teléfono de quien recibe, dirección exacta y zona/costo) vs **`🛍️ Pick Up (Retiro)`** (oculta campos de envío).
   5. **¿Cómo paga?:** `Transferencia`, `Pago Móvil / Zelle`, `Efectivo`, `Punto / Tarjeta` (y en Reservas, selector de `Pagado Total`, `Abono` con cálculo automático de saldo pendiente, o `Por Pagar`).
   6. **¿Lleva nota?:** Botones `No` / `Sí` (solo si marca `Sí` muestra el campo de dedicatoria).
   7. **Total en vivo + `GUARDAR Y COPIAR RESUMEN`:** Guarda el pedido, actualiza la hoja `Clientes` sin duplicar y copia el resumen formateado listo para WhatsApp.

2. **Pizarra Visual de Taller (`Taller`)**
   - Filtros semáforo con contadores en vivo: 🔴 `Por Pagar`, 🔵 `En Armado`, 🟣 `En Camino`, 🟢 `Entregados` y 📅 `Reservas` (ordenadas de la fecha más cercana a la más lejana).
   - Para **`armador`**: tarjeta visual centrada en la **foto grande de la promo**, acompañada únicamente de extras visibles, dedicatoria grande (o `Sin nota`) y el botón único **`Listo para Envío`** (sin precios ni dinero).

3. **Reparto y Entregas (`Reparto`)**
   - Lista filtrada exclusivamente con pedidos `En Camino` del día de hoy (nunca muestra reservas futuras antes de fecha), indicando receptor, dirección y acciones **`Abrir Maps`**, **`Llamar`**, **`WhatsApp`** y **`Tomar Foto y Entregar`**.

4. **Inventario (`Inventario` — Solo `turka`)**
   - Categorías tipo píldora: `Todo`, `Flores`, `Productos` e `Insumos`, más buscador en tiempo real.
   - Alerta visual **`STOCK BAJO`** cuando `Stock Actual <= Stock Mínimo` con contador y filtro rápido superior.
   - Botones táctiles **`−`** y **`+`** en cada tarjeta para entradas/salidas en 1 toque, además de **`+ Agregar Item`**, editar y eliminar.

5. **Cierre y Control (`Cierre` — Solo `turka`)**
   - 3 KPIs grandes del día: `Vendido Hoy ($)`, `Por Cobrar ($)` y `Pedidos Hoy`.
   - Tarjeta dedicada **`Reservas Activas`** (cantidad agendada, `Abonos Recibidos` y `Saldos Pendientes`), comparativa **Estados de WhatsApp vs Catálogo**, directorio de `Clientes`, historial del día y sincronización con Google Sheets.

---

## 🗄️ Hojas de Google Sheets creadas automáticamente por `backend/Code.gs`

- **`Pedidos`:** `id`, `fecha_iso`, `cliente`, `telefono`, `direccion`, `dedicatoria`, `origen`, `arreglos_json`, `extras_json`, `entrega_json`, `total`, `estado`, `foto_referencia_url`, `foto_entrega_url`, `fecha_entrega_real`, `Fecha_Entrega`, `Hora_Entrega`, `Abono`, `Saldo_Pendiente`, `es_reserva`, `estado_pago`, `Tipo_Entrega`, `Receptor`, `Metodo_Pago`, `Lleva_Nota`, `Submetodo_Pago`, `Tasa_Dia`, `Total_Bs`, `Link_Ubicacion`, `Referencia_Adicional`, `Numero_Comanda`, `Estado_Pago`, `Fecha_Pago`, `Comprobante_Pago`.
- **`Clientes`:** `Telefono`, `Nombre`, `Direccion`, `Total_Pedidos`, `Ultima_Compra`, `Historial_JSON`.
- **`Inventario`:** `ID`, `Nombre`, `Categoria`, `Unidad`, `Stock_Actual`, `Stock_Minimo`, `Costo_Unitario`, `Precio_Venta`, `Ultima_Actualizacion`.
- **`Catalogo`:** `tipo`, `id`, `Ref`, `nombre`, `precio`, `etiqueta`, `icono`, `foto_url`, `activo`.
- **`Configuracion`:** `Clave`, `Valor`, `Ultima_Actualizacion` (almacena `TASA_BDV_BCV`).
- **`Usuarios`:** `usuario`, `rol`, `etiqueta`, `pin`, `activo`.

---

## 📁 Estructura del Proyecto

```text
turka-floreria-app/
├── index.html          # Estructura móvil PWA con las 4 vistas y barra inferior fija
├── styles.css          # Diseño minimalista de alto contraste y colores semáforo
├── config.js           # URL del backend (API_URL), catálogo y datos de marca
├── app.js              # Lógica completa, compresión Canvas, portapapeles y sincronización
├── manifest.json       # Configuración de instalación PWA ("TURKA Pedidos")
├── sw.js               # Service Worker para caché offline y carga instantánea
├── icons/              # Íconos PWA (SVG y PNG 192x192 / 512x512)
├── backend/
│   └── Code.gs         # API REST lista para pegar en Google Apps Script
└── README.md           # Esta guía
```

---

## 🚀 Cómo probarla al instante (Modo Demo)

Mientras `API_URL` en `config.js` esté vacía (`""`), la aplicación activa automáticamente el **Modo Demo con LocalStorage**, cargando 3 pedidos de ejemplo para que puedas probar las 4 pestañas de inmediato sin configurar nada.

---

## 🔗 Cómo conectar con Google Sheets y Google Drive

Sigue estos 5 pasos para activar la base de datos en la nube gratuita con tu cuenta de Google:

### Paso 1: Crear la Hoja de Cálculo
1. Ingresa a [Google Sheets](https://sheets.google.com) y crea una hoja nueva llamada **`TURKA Pedidos`**.
2. No necesitas crear pestañas manualmente: el script crea automáticamente las hojas **`Pedidos`** y **`Catalogo`** en la primera ejecución.

### Paso 2: Pegar el Backend en Apps Script
1. Dentro de tu Google Sheet, ve al menú superior **Extensiones → Apps Script**.
2. Borra el código que aparece por defecto en `Código.gs` / `Code.gs`.
3. Abre el archivo [`backend/Code.gs`](./backend/Code.gs) de este repositorio, copia todo su contenido y pégalo en el editor de Apps Script.
4. Guarda el proyecto (**Ctrl + S**).

### Paso 3: Publicar como Aplicación Web
1. Haz clic en el botón azul **Implementar → Nueva implementación**.
2. En el icono de engranaje selecciona **Aplicación web**.
3. Configura exactamente:
   - **Descripción:** `API TURKA Pedidos v1`
   - **Ejecutar como:** `Yo (tu correo)`
   - **Quién tiene acceso:** `Cualquier usuario`
4. Haz clic en **Implementar** y autoriza los permisos de **Google Sheets** y **Google Drive** (necesarios para guardar las fotos en la carpeta `TURKA_Pedidos_Fotos`).
5. Copia la **URL de la aplicación web** (debe terminar en `/exec`).

### Paso 4: Pegar la URL en `config.js`
Abre el archivo [`config.js`](./config.js) y pega la URL dentro de `API_URL`:

```javascript
window.TURKA_CONFIG = {
  API_URL: "https://script.google.com/macros/s/TU_ID_AQUI/exec",
  ...
};
```

Guarda y recarga la aplicación. El indicador superior cambiará automáticamente de **`Modo Demo`** a **`En Línea`**.

### Paso 5: Instalar como App en el Teléfono (PWA)
Publica estos archivos en **GitHub Pages**, **Netlify** o **Vercel** (HTTPS obligatorio para PWA):
- **Android (Chrome):** Abre el enlace → toca el botón **Instalar** en el encabezado o el menú `⋮` → *Instalar aplicación*.
- **iPhone (Safari):** Abre el enlace → toca el botón **Compartir** → *Agregar a pantalla de inicio*.

---

## 🛠️ Personalización Rápida
- **Datos bancarios del resumen WhatsApp:** Edita `BANK_INFO_PLACEHOLDER` en [`config.js`](./config.js).
- **Precios o productos:** Puedes editarlos en [`config.js`](./config.js) o directamente desde la hoja **`Catalogo`** en Google Sheets.
