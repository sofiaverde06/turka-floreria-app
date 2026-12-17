/**
 * TURKA Florería - Configuración Principal
 * -------------------------------------------------------------------------
 * Para conectar con Google Sheets y Google Drive:
 * 1. Implementa el archivo /backend/Code.gs en Google Apps Script como App Web.
 * 2. Pega la URL terminada en "/exec" dentro de API_URL.
 * 3. Si API_URL está vacía (""), la app activa automáticamente el Modo Demo
 *    con almacenamiento local (LocalStorage) para funcionar sin conexión.
 */
window.TURKA_CONFIG = {
  // Pega aquí tu URL de Google Apps Script (ej: "https://script.google.com/macros/s/AKfycb.../exec")
  API_URL: "",

  BRAND_NAME: "TURKA",
  APP_TITLE: "TURKA Pedidos",
  CURRENCY: "$",
  LOCAL_STORAGE_KEY: "turka_floreria_pedidos_v1",
  CLIENTS_STORAGE_KEY: "turka_floreria_clientes_v1",
  LAST_SYNC_KEY: "turka_floreria_last_sync_v1",
  SESSION_STORAGE_KEY: "turka_floreria_session_v1",

  // Usuarios y roles (también validados en la hoja "Usuarios" de Google Sheets si API_URL está activa)
  USUARIOS: [
    {
      usuario: "turka",
      etiqueta: "Atención al cliente",
      rol: "admin",
      rolTexto: "Atención al cliente y Admin",
      pin: "1111",
      icono: "bi-shop-window",
      vistasPermitidas: ["caja", "taller", "reparto", "cierre"],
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

  // Plantilla de datos bancarios para el resumen copiado a WhatsApp
  BANK_INFO_PLACEHOLDER: [
    "🏦 *Datos para transferencia:*",
    "• Banco: [Completar Banco]",
    "• Cuenta: [Completar Número]",
    "• Titular: Florería TURKA",
    "• Envíame el comprobante por aquí para pasar tu pedido a taller 💐"
  ].join("\n"),

  // Catálogo táctil por defecto (Caja Rápida)
  CATALOGO: {
    arreglos: [
      { id: "promo_estado", nombre: "Promo Estado", precio: 15, icono: "bi-stars" },
      { id: "ramo_12_rosas", nombre: "Ramo 12 Rosas", precio: 35, icono: "bi-flower1" },
      { id: "caja_girasoles", nombre: "Caja Girasoles", precio: 42, icono: "bi-sun-fill" },
      { id: "arreglo_especial", nombre: "Arreglo Especial", precio: 55, icono: "bi-gem" }
    ],
    extras: [
      { id: "extra_chocolates", nombre: "Chocolates", etiqueta: "CON CHOCOLATES", precio: 5, icono: "bi-gift-fill" },
      { id: "extra_globo", nombre: "Globo", etiqueta: "CON GLOBO", precio: 4, icono: "bi-balloon-heart-fill" },
      { id: "extra_peluche", nombre: "Peluche", etiqueta: "CON PELUCHE", precio: 10, icono: "bi-heart-fill" }
    ],
    entregas: [
      { id: "delivery_centro", nombre: "Delivery Centro", precio: 3, icono: "bi-scooter" },
      { id: "delivery_norte", nombre: "Delivery Norte", precio: 5, icono: "bi-truck" },
      { id: "retiro_tienda", nombre: "Retiro en tienda", precio: 0, icono: "bi-shop" }
    ]
  }
};
