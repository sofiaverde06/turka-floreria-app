# 🌸 TURKA Pedidos — PWA Móvil de Gestión para Florería

Sistema web móvil progresivo (**PWA**) diseñado 100% para teléfonos y operación rápida en florerías sin local físico fijo. Construido con **HTML5, CSS3, Bootstrap 5, Bootstrap Icons y JavaScript Vanilla**, conectado a **Google Sheets + Google Drive** mediante **Google Apps Script** (con **Modo Demo / LocalStorage automático** para funcionar al instante).

---

## 🔐 Usuarios y Roles (Inicio de Sesión por PIN)

Al abrir la app se muestra un selector táctil de usuario + teclado numérico de 4 dígitos (la sesión queda guardada en `localStorage` y puede cambiarse desde el botón superior derecho):

| Usuario | Rol | PIN inicial | Acceso |
| --- | --- | --- | --- |
| `turka` | Atención al cliente y Admin | `1111` | Las 4 pestañas (`Caja`, `Taller`, `Reparto`, `Cierre`). Entra directo a `Caja`. |
| `armador` | Florista / Taller | `2222` | Solo `Taller` (`En Armado` y `Entregados Hoy`), sin precios visibles y botón único `Listo para Envío`. |
| `delivery` | Repartidor | `3333` | Solo `Reparto` (`En Camino`) con `Abrir Maps`, `Llamar / WhatsApp` y `Tomar Foto y Entregar`. |

> Los PINes se pueden modificar en [`config.js`](./config.js) y, al conectar Google Sheets, también se validan automáticamente desde la hoja **`Usuarios`** creada por [`backend/Code.gs`](./backend/Code.gs).

---

## ✨ Vistas y Funcionalidades

1. **Caja Rápida (`Caja`)**
   - Selector táctil **`Para Hoy`** vs **`Reserva (Fecha futura)`** con fecha mínima desde mañana, franja horaria (`Mañana`, `Mediodía`, `Tarde`) y estado de pago (`Pagado Total`, `Abono` con cálculo automático de saldo pendiente, o `Por Pagar`).
   - **Clientes frecuentes con autocompletado en vivo:** Al escribir 2+ letras/números en `Nombre del Cliente` o `Teléfono`, sugiere clientes previos con su teléfono, dirección y cantidad de pedidos; al tocar una sugerencia rellena automáticamente los datos, muestra el badge **`Cliente frecuente (#X compras)`** y botón **`Limpiar datos`**.
   - **Directorio buscable de `Clientes` (solo `turka`):** Accesible desde el encabezado de `Caja Rápida` y desde `Cierre`, con botón **`Nuevo Pedido`** para iniciar una compra con los datos pre-llenados.
   - Guardado automático en `localStorage` y en la hoja **`Clientes`** (`Telefono | Nombre | Direccion | Total_Pedidos | Ultima_Compra`) de Google Sheets sin duplicar filas.
   - Botonera táctil gigante por categorías: **Arreglos / Promos**, **Extras** y **Entrega**, con cálculo de total en tiempo real.
   - Subida de foto de referencia (ej. captura de Estado de WhatsApp) con compresión automática en Canvas (máx. `800px`) a Base64.
   - Campos mínimos y selector rápido de origen (`Estado WhatsApp` vs `Catálogo`).
   - Botón gigante **`GUARDAR Y COPIAR RESUMEN`**: registra el pedido y copia automáticamente al portapapeles el mensaje listo para WhatsApp (incluyendo fecha programada, abono y saldo pendiente cuando es reserva).

2. **Pizarra Visual de Taller (`Taller`)**
   - Filtros superiores tipo semáforo con contadores en vivo: 🔴 `Por Pagar`, 🔵 `En Armado`, 🟣 `En Camino`, 🟢 `Entregados` y 📅 `Reservas` (próximas fechas ordenadas de la más cercana a la más lejana).
   - Las reservas futuras no se mezclan con los pedidos de hoy y bajan automáticamente a la cola del día (`En Armado` o `Por Pagar`) con la etiqueta **`ES RESERVA`** el día programado.
   - Tarjetas visuales grandes con foto destacada del arreglo, etiqueta de origen, badges amarillos de extras (`CON CHOCOLATES`, `CON GLOBO`, `CON PELUCHE`), dedicatoria en tipografía grande y botón de avance secuencial.

3. **Reparto y Entregas (`Reparto`)**
   - Lista filtrada exclusivamente con pedidos `En Camino` del día de hoy (nunca muestra reservas futuras antes de fecha).
   - Botones táctiles de **Abrir Maps**, **Llamar**, **WhatsApp** y **Tomar Foto y Entregar** (abre la cámara trasera, comprime la evidencia y marca el pedido como `entregado`).

4. **Cierre y Control (`Cierre`)**
   - 3 KPIs grandes del día: `Vendido Hoy ($)`, `Por Cobrar ($)` y `Pedidos Hoy`.
   - Tarjeta dedicada de **`Reservas Activas`** con cantidad agendada, **Abonos Recibidos ($)** y **Saldos Pendientes ($)** separados de las ventas del día.
   - Comparativa visual con barras de progreso entre ventas de **Estados de WhatsApp** vs **Catálogo**.
   - Historial del día y botón de sincronización manual con Google Sheets.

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
