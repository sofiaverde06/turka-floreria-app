/**
 * ============================================================================
 * TURKA Florería — Backend REST API en Google Apps Script
 * Base de datos: Google Sheets (Hojas "Pedidos" y "Catalogo")
 * Almacenamiento de fotos: Google Drive (Carpeta "TURKA_Pedidos_Fotos")
 * ============================================================================
 *
 * INSTRUCCIONES RÁPIDAS:
 * 1. Crea una Hoja de Cálculo en Google Sheets llamada "TURKA Pedidos".
 * 2. Ve a Extensiones -> Apps Script y pega todo este archivo en Code.gs.
 * 3. Haz clic en Implementar -> Nueva implementación -> Aplicación web.
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier usuario
 * 4. Copia la URL terminada en "/exec" y pégala en config.js (API_URL).
 */

const SHEET_PEDIDOS = "Pedidos";
const SHEET_CATALOGO = "Catalogo";
const DRIVE_FOLDER_NAME = "TURKA_Pedidos_Fotos";

const HEADERS_PEDIDOS = [
  "id",
  "fecha_iso",
  "cliente",
  "telefono",
  "direccion",
  "dedicatoria",
  "origen",
  "arreglos_json",
  "extras_json",
  "entrega_json",
  "total",
  "estado",
  "foto_referencia_url",
  "foto_entrega_url",
  "fecha_entrega"
];

const HEADERS_CATALOGO = ["tipo", "id", "nombre", "precio", "etiqueta", "icono", "activo"];

/**
 * GET: Devuelve los pedidos y el catálogo desde Google Sheets.
 * Parámetros opcionales: ?action=todo | pedidos | catalogo
 */
function doGet(e) {
  try {
    ensureSheetsInitialized_();
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "todo";

    const response = {
      ok: true,
      timestamp: new Date().toISOString()
    };

    if (action === "todo" || action === "pedidos") {
      response.pedidos = getPedidos_();
    }
    if (action === "todo" || action === "catalogo") {
      response.catalogo = getCatalogo_();
    }

    return jsonResponse_(response);
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err.message || String(err)
    });
  }
}

/**
 * POST: Crea un nuevo pedido o actualiza el estado / foto de entrega.
 * Acciones soportadas en el JSON recibido:
 * - { action: "crear_pedido", pedido: { ... } }
 * - { action: "actualizar_estado", id: "TK-...", estado: "en_armado|en_camino|entregado", foto_entrega_base64?: "..." }
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    ensureSheetsInitialized_();

    if (!e || !e.postData || !e.postData.contents) {
      throw new Error("Cuerpo de la solicitud vacío.");
    }

    const body = JSON.parse(e.postData.contents);
    const action = body.action || "crear_pedido";

    if (action === "crear_pedido") {
      const result = crearPedido_(body.pedido || body);
      return jsonResponse_(result);
    }

    if (action === "actualizar_estado") {
      const result = actualizarEstado_(body);
      return jsonResponse_(result);
    }

    throw new Error("Acción no reconocida: " + action);
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err.message || String(err)
    });
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   LÓGICA DE PEDIDOS
   ============================================================================ */

function getPedidos_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PEDIDOS);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const pedidos = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[0]) continue;
    pedidos.push({
      id: String(row[0]),
      fecha_iso: String(row[1] || ""),
      cliente: String(row[2] || ""),
      telefono: String(row[3] || ""),
      direccion: String(row[4] || ""),
      dedicatoria: String(row[5] || ""),
      origen: String(row[6] || "Estado WhatsApp"),
      arreglos: safeJsonParse_(row[7], []),
      extras: safeJsonParse_(row[8], []),
      entrega: safeJsonParse_(row[9], { id: "retiro_tienda", nombre: "Retiro en tienda", precio: 0 }),
      total: Number(row[10]) || 0,
      estado: String(row[11] || "por_pagar"),
      foto_referencia: String(row[12] || ""),
      foto_entrega: String(row[13] || ""),
      fecha_entrega: String(row[14] || ""),
      sincronizado: true
    });
  }

  // Más recientes primero
  return pedidos.reverse();
}

function crearPedido_(pedido) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PEDIDOS);

  const id = pedido.id || ("TK-" + Date.now().toString().slice(-6));
  const fechaIso = pedido.fecha_iso || new Date().toISOString();

  // Evitar duplicados si se reintenta sincronización
  const existingRow = findRowByOrderId_(sheet, id);
  if (existingRow > 0) {
    return actualizarEstado_({
      id: id,
      estado: pedido.estado || "por_pagar",
      fecha_entrega: pedido.fecha_entrega || "",
      foto_entrega_base64: pedido.foto_entrega && String(pedido.foto_entrega).indexOf("data:image") === 0 ? pedido.foto_entrega : ""
    });
  }

  let fotoRefUrl = "";
  const rawFotoRef = pedido.foto_referencia_base64 || pedido.foto_referencia || "";
  if (rawFotoRef && String(rawFotoRef).indexOf("data:image") === 0) {
    fotoRefUrl = saveBase64ImageToDrive_(rawFotoRef, "REF_" + id);
  } else if (rawFotoRef && String(rawFotoRef).indexOf("http") === 0) {
    fotoRefUrl = String(rawFotoRef);
  }

  const row = [
    id,
    fechaIso,
    pedido.cliente || "",
    pedido.telefono || "",
    pedido.direccion || "",
    pedido.dedicatoria || "",
    pedido.origen || "Estado WhatsApp",
    JSON.stringify(pedido.arreglos || []),
    JSON.stringify(pedido.extras || []),
    JSON.stringify(pedido.entrega || {}),
    Number(pedido.total) || 0,
    pedido.estado || "por_pagar",
    fotoRefUrl,
    "",
    ""
  ];

  sheet.appendRow(row);

  return {
    ok: true,
    id: id,
    foto_referencia_url: fotoRefUrl
  };
}

function actualizarEstado_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PEDIDOS);
  const id = String(payload.id || "");
  if (!id) throw new Error("Falta el ID del pedido.");

  const rowIndex = findRowByOrderId_(sheet, id);
  if (rowIndex === -1) {
    throw new Error("Pedido no encontrado: " + id);
  }

  if (payload.estado) {
    sheet.getRange(rowIndex, 12).setValue(String(payload.estado));
  }

  let fotoEntregaUrl = "";
  if (payload.foto_entrega_base64 && String(payload.foto_entrega_base64).indexOf("data:image") === 0) {
    fotoEntregaUrl = saveBase64ImageToDrive_(payload.foto_entrega_base64, "ENTREGA_" + id);
    sheet.getRange(rowIndex, 14).setValue(fotoEntregaUrl);
  }

  if (payload.fecha_entrega || payload.estado === "entregado") {
    sheet.getRange(rowIndex, 15).setValue(payload.fecha_entrega || new Date().toISOString());
  }

  return {
    ok: true,
    id: id,
    estado: payload.estado || "",
    foto_entrega_url: fotoEntregaUrl
  };
}

function findRowByOrderId_(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      return i + 2;
    }
  }
  return -1;
}

/* ============================================================================
   LÓGICA DE CATÁLOGO
   ============================================================================ */

function getCatalogo_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CATALOGO);
  const values = sheet.getDataRange().getValues();

  const catalogo = {
    arreglos: [],
    extras: [],
    entregas: []
  };

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const tipo = String(row[0] || "").trim().toLowerCase();
    const activo = String(row[6] !== undefined ? row[6] : "SI").toUpperCase();
    if (!tipo || activo === "NO" || activo === "FALSE") continue;

    const item = {
      id: String(row[1] || ""),
      nombre: String(row[2] || ""),
      precio: Number(row[3]) || 0,
      etiqueta: String(row[4] || ""),
      icono: String(row[5] || "")
    };

    if (tipo === "arreglo") catalogo.arreglos.push(item);
    if (tipo === "extra") catalogo.extras.push(item);
    if (tipo === "entrega") catalogo.entregas.push(item);
  }

  return catalogo;
}

/* ============================================================================
   GOOGLE DRIVE: GUARDAR IMÁGENES BASE64 Y DEVOLVER URL PÚBLICA
   ============================================================================ */

function saveBase64ImageToDrive_(base64DataUrl, filePrefix) {
  const folder = getOrCreateDriveFolder_(DRIVE_FOLDER_NAME);
  const match = String(base64DataUrl).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Formato de imagen Base64 inválido.");
  }

  const mimeType = match[1];
  const base64Data = match[2];
  const ext = mimeType.indexOf("png") !== -1 ? "png" : "jpg";
  const bytes = Utilities.base64Decode(base64Data);
  const fileName = filePrefix + "_" + Date.now() + "." + ext;
  const blob = Utilities.newBlob(bytes, mimeType, fileName);

  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  // URL de miniatura de alta resolución compatible con etiquetas <img> móviles
  return "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000";
}

function getOrCreateDriveFolder_(folderName) {
  const folders = DriveApp.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(folderName);
}

/* ============================================================================
   INICIALIZACIÓN AUTOMÁTICA DE HOJAS
   ============================================================================ */

function ensureSheetsInitialized_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let pedidosSheet = ss.getSheetByName(SHEET_PEDIDOS);
  if (!pedidosSheet) {
    pedidosSheet = ss.insertSheet(SHEET_PEDIDOS);
    pedidosSheet.getRange(1, 1, 1, HEADERS_PEDIDOS.length).setValues([HEADERS_PEDIDOS]).setFontWeight("bold");
    pedidosSheet.setFrozenRows(1);
  }

  let catalogoSheet = ss.getSheetByName(SHEET_CATALOGO);
  if (!catalogoSheet) {
    catalogoSheet = ss.insertSheet(SHEET_CATALOGO);
    catalogoSheet.getRange(1, 1, 1, HEADERS_CATALOGO.length).setValues([HEADERS_CATALOGO]).setFontWeight("bold");
    catalogoSheet.setFrozenRows(1);

    const defaultCatalogRows = [
      ["arreglo", "promo_estado", "Promo Estado", 15, "", "bi-stars", "SI"],
      ["arreglo", "ramo_12_rosas", "Ramo 12 Rosas", 35, "", "bi-flower1", "SI"],
      ["arreglo", "caja_girasoles", "Caja Girasoles", 42, "", "bi-sun-fill", "SI"],
      ["arreglo", "arreglo_especial", "Arreglo Especial", 55, "", "bi-gem", "SI"],
      ["extra", "extra_chocolates", "Chocolates", 5, "CON CHOCOLATES", "bi-gift-fill", "SI"],
      ["extra", "extra_globo", "Globo", 4, "CON GLOBO", "bi-balloon-heart-fill", "SI"],
      ["extra", "extra_peluche", "Peluche", 10, "CON PELUCHE", "bi-heart-fill", "SI"],
      ["entrega", "delivery_centro", "Delivery Centro", 3, "", "bi-scooter", "SI"],
      ["entrega", "delivery_norte", "Delivery Norte", 5, "", "bi-truck", "SI"],
      ["entrega", "retiro_tienda", "Retiro en tienda", 0, "", "bi-shop", "SI"]
    ];
    catalogoSheet.getRange(2, 1, defaultCatalogRows.length, HEADERS_CATALOGO.length).setValues(defaultCatalogRows);
  }
}

/* ============================================================================
   UTILIDADES JSON
   ============================================================================ */

function safeJsonParse_(value, fallback) {
  try {
    if (!value) return fallback;
    return JSON.parse(String(value));
  } catch (_) {
    return fallback;
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
