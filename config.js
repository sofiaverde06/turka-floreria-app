/**
 * TURKA Florería - Configuración Principal
 * -------------------------------------------------------------------------
 * Para conectar con Google Sheets y Google Drive:
 * 1. Implementa el archivo /backend/Code.gs en Google Apps Script como App Web.
 * 2. Pega la URL terminada en "/exec" dentro de API_URL.
 * 3. Si API_URL está vacía (""), la app activa automáticamente el Modo Demo
 *    con almacenamiento local (LocalStorage) para funcionar sin conexión.
 */
(() => {
  function buildPromoThumb(title, badge, bgStart, bgEnd, petalPrimary, petalSecondary) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 440">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bgStart}"/>
          <stop offset="100%" stop-color="${bgEnd}"/>
        </linearGradient>
      </defs>
      <rect width="640" height="440" fill="url(#bg)"/>
      <circle cx="520" cy="70" r="90" fill="#FFFFFF" opacity="0.28"/>
      <circle cx="110" cy="360" r="110" fill="#FFFFFF" opacity="0.22"/>
      <path d="M242 225 L398 225 L350 388 L290 388 Z" fill="#D6B588"/>
      <path d="M275 230 L365 230 L345 388 L295 388 Z" fill="#E6CCA4"/>
      <path d="M286 286 Q320 310 354 286" stroke="#15803D" stroke-width="11" stroke-linecap="round" fill="none"/>
      <ellipse cx="240" cy="212" rx="46" ry="20" transform="rotate(-24 240 212)" fill="#16A34A"/>
      <ellipse cx="400" cy="212" rx="46" ry="20" transform="rotate(24 400 212)" fill="#16A34A"/>
      <circle cx="255" cy="176" r="52" fill="${petalPrimary}"/>
      <circle cx="320" cy="134" r="58" fill="${petalPrimary}"/>
      <circle cx="385" cy="176" r="52" fill="${petalPrimary}"/>
      <circle cx="290" cy="198" r="44" fill="${petalSecondary}"/>
      <circle cx="350" cy="198" r="44" fill="${petalSecondary}"/>
      <circle cx="320" cy="166" r="26" fill="#FFFFFF" opacity="0.72"/>
      <rect x="24" y="24" width="190" height="42" rx="21" fill="#111827" opacity="0.78"/>
      <text x="119" y="51" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="18" fill="#FFFFFF">${badge}</text>
      <text x="320" y="420" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="24" fill="#1F2937">${title}</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  window.TURKA_CONFIG = {
    // Pega aquí tu URL de Google Apps Script (ej: "https://script.google.com/macros/s/AKfycb.../exec")
    API_URL: "",

    BRAND_NAME: "TURKA",
    APP_TITLE: "TURKA Pedidos",
    CURRENCY: "$",
    LOCAL_STORAGE_KEY: "turka_floreria_pedidos_v1",
    CLIENTS_STORAGE_KEY: "turka_floreria_clientes_v1",
    INVENTORY_STORAGE_KEY: "turka_floreria_inventario_v1",
    CATALOG_STORAGE_KEY: "turka_floreria_catalogo_v1",
    RATE_STORAGE_KEY: "turka_floreria_tasa_bcv_v1",
    LAST_SYNC_KEY: "turka_floreria_last_sync_v1",
    SESSION_STORAGE_KEY: "turka_floreria_session_v1",

    // Tasa de referencia inicial (BDV / BCV) en Bs por 1 USD (editable en 1 toque)
    DEFAULT_TASA_BCV: 52.0,
    BCV_API_URL: "https://ve.dolarapi.com/v1/dolares/oficial",

    // Usuarios y roles (también validados en la hoja "Usuarios" de Google Sheets si API_URL está activa)
    USUARIOS: [
      {
        usuario: "turka",
        etiqueta: "Atención al cliente",
        rol: "admin",
        rolTexto: "Atención al cliente y Admin",
        pin: "1111",
        icono: "bi-shop-window",
        vistasPermitidas: ["caja", "taller", "reparto", "inventario", "cierre"],
        vistaInicial: "caja",
        mostrarPrecios: true
      },
      {
        usuario: "armador",
        etiqueta: "Taller",
        rol: "taller",
        rolTexto: "Florista / Taller",
        pin: "2222",
        icono: "bi-flower1",
        vistasPermitidas: ["taller"],
        vistaInicial: "taller",
        mostrarPrecios: false
      },
      {
        usuario: "delivery",
        etiqueta: "Reparto",
        rol: "reparto",
        rolTexto: "Repartidor",
        pin: "3333",
        icono: "bi-scooter",
        vistasPermitidas: ["reparto"],
        vistaInicial: "reparto",
        mostrarPrecios: false
      }
    ],

    // Métodos de pago exactos en Caja Rápida
    METODOS_PAGO: [
      { id: "Efectivo", label: "Efectivo", icono: "bi-cash-coin", esBs: false },
      { id: "Pago Móvil", label: "Pago Móvil", icono: "bi-phone-flip", esBs: true },
      { id: "Transferencia Bancaria", label: "Transferencia Bancaria", icono: "bi-bank", esBs: true },
      { id: "Transferencias Externas", label: "Transferencias Externas", icono: "bi-globe2", esBs: false, tieneSubmetodos: true }
    ],

    SUBMETODOS_EXTERNOS: [
      { id: "Binance", label: "Binance", icono: "bi-currency-bitcoin" },
      { id: "Zelle", label: "Zelle", icono: "bi-lightning-charge-fill" },
      { id: "PayPal", label: "PayPal", icono: "bi-paypal" }
    ],

    // Plantilla de datos bancarios para el resumen copiado a WhatsApp
    BANK_INFO_PLACEHOLDER: [
      "🏦 *Datos para transferencia:*",
      "• Banco: [Completar Banco]",
      "• Cuenta: [Completar Número]",
      "• Titular: Florería TURKA",
      "• Envíame el comprobante por aquí para pasar tu pedido a taller 💐"
    ].join("\n"),

    // Catálogo táctil con tarjetas visuales con foto y código REF (Caja Rápida)
    CATALOGO: {
      arreglos: [
        {
          id: "promo_estado",
          ref: "PROMO-1",
          nombre: "Promo Estado",
          precio: 15,
          icono: "bi-stars",
          foto: buildPromoThumb("Promo Estado", "PROMO-1", "#FDF2F8", "#FCE7F3", "#EC4899", "#FBCFE8")
        },
        {
          id: "ramo_12_rosas",
          ref: "TK-01",
          nombre: "Ramo 12 Rosas",
          precio: 35,
          icono: "bi-flower1",
          foto: buildPromoThumb("Ramo 12 Rosas", "TK-01", "#FFF1F2", "#FFE4E6", "#E11D48", "#FDA4AF")
        },
        {
          id: "caja_girasoles",
          ref: "TK-02",
          nombre: "Caja Girasoles",
          precio: 42,
          icono: "bi-sun-fill",
          foto: buildPromoThumb("Caja Girasoles", "TK-02", "#FFFBEB", "#FEF3C7", "#F59E0B", "#FDE68A")
        },
        {
          id: "arreglo_especial",
          ref: "TK-03",
          nombre: "Arreglo Especial",
          precio: 55,
          icono: "bi-gem",
          foto: buildPromoThumb("Arreglo Especial", "TK-03", "#FAF5FF", "#F3E8FF", "#9333EA", "#DDD6FE")
        }
      ],
      extras: [
        { id: "extra_chocolates", nombre: "Chocolates", etiqueta: "CON CHOCOLATES", precio: 5, icono: "bi-gift-fill", inventarioId: "INV-P01" },
        { id: "extra_globo", nombre: "Globo", etiqueta: "CON GLOBO", precio: 4, icono: "bi-balloon-heart-fill", inventarioId: "INV-P02" },
        { id: "extra_peluche", nombre: "Peluche", etiqueta: "CON PELUCHE", precio: 10, icono: "bi-heart-fill", inventarioId: "INV-P03" },
        { id: "extra_tarjeta", nombre: "Tarjeta extra", etiqueta: "CON TARJETA EXTRA", precio: 2, icono: "bi-envelope-heart-fill", inventarioId: "INV-I04" }
      ],
      entregas: [
        { id: "delivery_centro", nombre: "Delivery Centro", precio: 3, icono: "bi-scooter" },
        { id: "delivery_norte", nombre: "Delivery Norte", precio: 5, icono: "bi-truck" },
        { id: "delivery_sur", nombre: "Delivery Sur / Valle", precio: 6, icono: "bi-geo-alt-fill" }
      ]
    },

    // Inventario inicial de ejemplo (Modo Demo y referencia inicial)
    INVENTARIO_INICIAL: [
      {
        ID: "INV-F01",
        Nombre: "Rosas Rojas",
        Categoria: "Flores",
        Unidad: "tallos",
        Stock_Actual: 48,
        Stock_Minimo: 24,
        Costo_Unitario: 0.65,
        Precio_Venta: 2.5,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-F02",
        Nombre: "Girasoles",
        Categoria: "Flores",
        Unidad: "tallos",
        Stock_Actual: 8,
        Stock_Minimo: 12,
        Costo_Unitario: 0.9,
        Precio_Venta: 3.0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-F03",
        Nombre: "Follaje Eucalipto",
        Categoria: "Flores",
        Unidad: "paquetes",
        Stock_Actual: 6,
        Stock_Minimo: 4,
        Costo_Unitario: 2.5,
        Precio_Venta: 0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-P01",
        Nombre: "Chocolates Ferrero (x3)",
        Categoria: "Productos",
        Unidad: "unidades",
        Stock_Actual: 14,
        Stock_Minimo: 5,
        Costo_Unitario: 2.2,
        Precio_Venta: 5.0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-P02",
        Nombre: "Globo Metalizado",
        Categoria: "Productos",
        Unidad: "unidades",
        Stock_Actual: 18,
        Stock_Minimo: 6,
        Costo_Unitario: 1.1,
        Precio_Venta: 4.0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-P03",
        Nombre: "Peluche Oso Mediano",
        Categoria: "Productos",
        Unidad: "unidades",
        Stock_Actual: 3,
        Stock_Minimo: 4,
        Costo_Unitario: 4.5,
        Precio_Venta: 10.0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-P04",
        Nombre: "Caja Cilíndrica Premium",
        Categoria: "Productos",
        Unidad: "unidades",
        Stock_Actual: 11,
        Stock_Minimo: 5,
        Costo_Unitario: 3.2,
        Precio_Venta: 8.0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-I01",
        Nombre: "Papel Coreano Impermeable",
        Categoria: "Insumos",
        Unidad: "paquetes",
        Stock_Actual: 7,
        Stock_Minimo: 3,
        Costo_Unitario: 4.0,
        Precio_Venta: 0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-I02",
        Nombre: "Cinta Satinada TURKA",
        Categoria: "Insumos",
        Unidad: "rollos",
        Stock_Actual: 5,
        Stock_Minimo: 2,
        Costo_Unitario: 2.8,
        Precio_Venta: 0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-I03",
        Nombre: "Espuma Floral Oasis",
        Categoria: "Insumos",
        Unidad: "unidades",
        Stock_Actual: 4,
        Stock_Minimo: 6,
        Costo_Unitario: 1.4,
        Precio_Venta: 0,
        Ultima_Actualizacion: new Date().toISOString()
      },
      {
        ID: "INV-I04",
        Nombre: "Tarjetas Dedicatoria TURKA",
        Categoria: "Insumos",
        Unidad: "unidades",
        Stock_Actual: 45,
        Stock_Minimo: 15,
        Costo_Unitario: 0.2,
        Precio_Venta: 2.0,
        Ultima_Actualizacion: new Date().toISOString()
      }
    ]
  };
})();
