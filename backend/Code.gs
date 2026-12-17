/**
 * ============================================================================
 * TURKA Florería — Backend REST API en Google Apps Script
 * Base de datos: Google Sheets (Hojas "Pedidos", "Catalogo", "Usuarios" y "Clientes")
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
const SHEET_USUARIOS = "Usuarios";
const SHEET_CLIENTES = "Clientes";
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
  "fecha_entrega_real",
  "Fecha_Entrega",
  "Hora_Entrega",
  "Abono",
  "Saldo_Pendiente",
  "es_reserva",
  "estado_pago"
];

const HEADERS_CATALOGO = ["tipo", "id", "nombre", "precio", "etiqueta", "icono", "activo"];
const HEADERS_USUARIOS = ["usuario", "rol", "etiqueta", "pin", "activo"];
const HEADERS_CLIENTES = ["Telefono", "Nombre", "Direccion", "Total_Pedidos", "Ultima_Compra"];

/**
 * GET: Devuelve los pedidos, catálogo y clientes desde Google Sheets.
 * Parámetros opcionales: ?action=todo | pedidos | catalogo | usuarios | clientes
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
    if (action === "todo" || action === "clientes") {
      response.clientes = getClientes_();
    }
    if (action === "usuarios") {
      response.usuarios = getUsuariosPublicos_();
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
 * POST: Crea pedido, actualiza estado/pago/foto de entrega o valida inicio de sesión.
 * Acciones soportadas en el JSON recibido:
 * - { action: "login", usuario: "turka|armador|delivery", pin: "1111" }
 * - { action: "crear_pedido", pedido: { ... } }
 * - { action: "actualizar_estado", id: "TK-...", estado: "...", abono?: N, saldo_pendiente?: N, estado_pago?: "...", foto_entrega_base64?: "..." }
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

    if (action === "login") {
      return jsonResponse_(validarLogin_(body.usuario, body.pin));
    }

    if (action === "crear_pedido") {
      const result = crearPedido_(body.pedido || body);
      return jsonResponse_(result);
    }

    if (action === "actualizar_estado") {
      const result = actualizarEstado_(body);
      return jsonResponse_(result);
    }

    if (action === "guardar_cliente") {
      const result = upsertCliente_(body.cliente || body, false);
      return jsonResponse_({ ok: true, cliente: result });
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
   LÓGICA DE USUARIOS Y LOGIN (HOJA OPCIONAL "Usuarios")
   ============================================================================ */

function getUsuariosPublicos_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_USUARIOS);
  if (!sheet) return [];

  const values = sheet.getDataRange().getValues();
  const usuarios = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const activo = String(row[4] !== undefined ? row[4] : "SI").toUpperCase();
    if (!row[0] || activo === "NO" || activo === "FALSE") continue;
    usuarios.push({
      usuario: String(row[0]).trim().toLowerCase(),
      rol: String(row[1] || "").trim().toLowerCase(),
      etiqueta: String(row[2] || "")
    });
  }
  return usuarios;
}

function validarLogin_(usuario, pin) {
  const userKey = String(usuario || "").trim().toLowerCase();
  const pinStr = String(pin || "").trim();
  if (!userKey || !pinStr) {
    return { ok: false, error: "Selecciona un usuario e ingresa el PIN de 4 dígitos." };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_USUARIOS);
  if (!sheet) {
    return { ok: false, error: "La hoja Usuarios no está disponible." };
  }

  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const rowUser = String(row[0] || "").trim().toLowerCase();
    const rowRol = String(row[1] || "").trim().toLowerCase();
    const rowEtiqueta = String(row[2] || "").trim();
    const rowPin = String(row[3] || "").trim();
    const rowActivo = String(row[4] !== undefined ? row[4] : "SI").toUpperCase();

    if (rowUser === userKey) {
      if (rowActivo === "NO" || rowActivo === "FALSE") {
        return { ok: false, error: "Este usuario está desactivado." };
      }
      if (rowPin === pinStr) {
        return {
          ok: true,
          user: {
            usuario: rowUser,
            rol: rowRol,
            etiqueta: rowEtiqueta
          }
        };
      }
      return { ok: false, error: "PIN incorrecto. Intenta nuevamente." };
    }
  }

  return { ok: false, error: "Usuario no encontrado." };
}

/* ============================================================================
   LÓGICA DE PEDIDOS Y RESERVAS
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
    const total = Number(row[10]) || 0;
    const abono = row[17] !== "" && row[17] !== undefined ? Number(row[17]) : 0;
    const saldo = row[18] !== "" && row[18] !== undefined ? Number(row[18]) : Math.max(0, total - abono);
    const fechaProg = formatSheetDateYmd_(row[15]);
    const esReserva = String(row[19] || "").toUpperCase() === "SI" || row[19] === true;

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
      total: total,
      estado: String(row[11] || "por_pagar"),
      foto_referencia: String(row[12] || ""),
      foto_entrega: String(row[13] || ""),
      fecha_entrega: String(row[14] || ""),
      Fecha_Entrega: fechaProg,
      Hora_Entrega: String(row[16] || ""),
      Abono: abono,
      Saldo_Pendiente: saldo,
      es_reserva: esReserva,
      estado_pago: String(row[20] || (saldo === 0 ? "pagado_total" : abono > 0 ? "abono" : "por_pagar")),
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
      Abono: pedido.Abono,
      Saldo_Pendiente: pedido.Saldo_Pendiente,
      estado_pago: pedido.estado_pago,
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

  const total = Number(pedido.total) || 0;
  const abono = Number(pedido.Abono !== undefined ? pedido.Abono : 0) || 0;
  const saldoPendiente = pedido.Saldo_Pendiente !== undefined
    ? Number(pedido.Saldo_Pendiente)
    : Math.max(0, total - abono);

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
    total,
    pedido.estado || "por_pagar",
    fotoRefUrl,
    "",
    "",
    String(pedido.Fecha_Entrega || ""),
    String(pedido.Hora_Entrega || ""),
    abono,
    saldoPendiente,
    pedido.es_reserva ? "SI" : "NO",
    String(pedido.estado_pago || (saldoPendiente === 0 ? "pagado_total" : abono > 0 ? "abono" : "por_pagar"))
  ];

  sheet.appendRow(row);

  // Guardar / actualizar automáticamente en la hoja "Clientes"
  const clienteGuardado = upsertCliente_({
    Telefono: pedido.telefono || "",
    Nombre: pedido.cliente || "",
    Direccion: pedido.direccion || "",
    Ultima_Compra: fechaIso
  }, true);

  return {
    ok: true,
    id: id,
    foto_referencia_url: fotoRefUrl,
    cliente_frecuente: clienteGuardado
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

  if (payload.Abono !== undefined) {
    sheet.getRange(rowIndex, 18).setValue(Number(payload.Abono) || 0);
  }
  if (payload.Saldo_Pendiente !== undefined) {
    sheet.getRange(rowIndex, 19).setValue(Number(payload.Saldo_Pendiente) || 0);
  }
  if (payload.estado_pago) {
    sheet.getRange(rowIndex, 21).setValue(String(payload.estado_pago));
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

function formatSheetDateYmd_(val) {
  if (!val) return "";
  if (val instanceof Date && !isNaN(val.getTime())) {
    const tz = Session.getScriptTimeZone();
    return Utilities.formatDate(val, tz, "yyyy-MM-dd");
  }
  return String(val).slice(0, 10);
}

/* ============================================================================
   LÓGICA DE CLIENTES FRECUENTES (HOJA "Clientes")
   ============================================================================ */

function getClientes_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CLIENTES);
  if (!sheet) return [];

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const clientes = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[0] && !row[1]) continue;
    clientes.push({
      Telefono: String(row[0] || "").trim(),
      Nombre: String(row[1] || "").trim(),
      Direccion: String(row[2] || "").trim(),
      Total_Pedidos: Number(row[3]) || 1,
      Ultima_Compra: String(row[4] || "")
    });
  }

  // Ordenar por mayor cantidad de pedidos y compra más reciente
  clientes.sort(function (a, b) {
    if (b.Total_Pedidos !== a.Total_Pedidos) return b.Total_Pedidos - a.Total_Pedidos;
    return String(b.Ultima_Compra).localeCompare(String(a.Ultima_Compra));
  });
  return clientes;
}

function normalizePhoneDigits_(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function upsertCliente_(datos, incrementCount) {
  const telefono = String(datos.Telefono || datos.telefono || "").trim();
  const nombre = String(datos.Nombre || datos.nombre || "").trim();
  const direccion = String(datos.Direccion || datos.direccion || "").trim();
  const ultimaCompra = String(datos.Ultima_Compra || datos.ultima_compra || new Date().toISOString());

  if (!telefono && !nombre) return null;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CLIENTES);
  const values = sheet.getDataRange().getValues();

  const targetDigits = normalizePhoneDigits_(telefono);
  const targetNameLower = nombre.toLowerCase();

  let foundRowIndex = -1;
  for (let i = 1; i < values.length; i++) {
    const rowPhone = String(values[i][0] || "").trim();
    const rowName = String(values[i][1] || "").trim();
    const rowDigits = normalizePhoneDigits_(rowPhone);

    if (targetDigits && rowDigits && rowDigits === targetDigits) {
      foundRowIndex = i + 1;
      break;
    }
    if (!targetDigits && !rowDigits && targetNameLower && rowName.toLowerCase() === targetNameLower) {
      foundRowIndex = i + 1;
      break;
    }
  }

  const esDireccionValida = direccion && direccion !== "Por confirmar" && direccion !== "Retiro en tienda";

  if (foundRowIndex > 0) {
    const currentRow = values[foundRowIndex - 1];
    const nextPhone = telefono || String(currentRow[0] || "");
    const nextName = nombre || String(currentRow[1] || "");
    const nextDir = esDireccionValida ? direccion : String(currentRow[2] || direccion || "");
    const currentTotal = Number(currentRow[3]) || 0;
    const nextTotal = incrementCount ? (currentTotal + 1) : Math.max(1, currentTotal);

    sheet.getRange(foundRowIndex, 1).setNumberFormat("@");
    sheet.getRange(foundRowIndex, 1, 1, 5).setValues([[nextPhone, nextName, nextDir, nextTotal, ultimaCompra]]);

    return {
      Telefono: nextPhone,
      Nombre: nextName,
      Direccion: nextDir,
      Total_Pedidos: nextTotal,
      Ultima_Compra: ultimaCompra
    };
  }

  const initialTotal = Math.max(1, Number(datos.Total_Pedidos) || 1);
  const nextRowIndex = sheet.getLastRow() + 1;
  sheet.getRange(nextRowIndex, 1).setNumberFormat("@");
  sheet.getRange(nextRowIndex, 1, 1, 5).setValues([[telefono, nombre, direccion, initialTotal, ultimaCompra]]);

  return {
    Telefono: telefono,
    Nombre: nombre,
    Direccion: direccion,
    Total_Pedidos: initialTotal,
    Ultima_Compra: ultimaCompra
  };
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
  } else if (pedidosSheet.getLastColumn() < HEADERS_PEDIDOS.length) {
    // Agregar nuevas columnas de Reservas en hojas existentes sin perder datos
    pedidosSheet.getRange(1, 1, 1, HEADERS_PEDIDOS.length).setValues([HEADERS_PEDIDOS]).setFontWeight("bold");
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

  let usuariosSheet = ss.getSheetByName(SHEET_USUARIOS);
  if (!usuariosSheet) {
    usuariosSheet = ss.insertSheet(SHEET_USUARIOS);
    usuariosSheet.getRange(1, 1, 1, HEADERS_USUARIOS.length).setValues([HEADERS_USUARIOS]).setFontWeight("bold");
    usuariosSheet.setFrozenRows(1);

    const defaultUserRows = [
      ["turka", "admin", "Atención al cliente", "1111", "SI"],
      ["armador", "taller", "Taller", "2222", "SI"],
      ["delivery", "reparto", "Reparto", "3333", "SI"]
    ];
    // Forzar formato texto en columna PIN para preservar ceros iniciales
    usuariosSheet.getRange(2, 4, defaultUserRows.length, 1).setNumberFormat("@");
    usuariosSheet.getRange(2, 1, defaultUserRows.length, HEADERS_USUARIOS.length).setValues(defaultUserRows);
  }

  let clientesSheet = ss.getSheetByName(SHEET_CLIENTES);
  if (!clientesSheet) {
    clientesSheet = ss.insertSheet(SHEET_CLIENTES);
    clientesSheet.getRange(1, 1, 1, HEADERS_CLIENTES.length).setValues([HEADERS_CLIENTES]).setFontWeight("bold");
    clientesSheet.setFrozenRows(1);
    clientesSheet.getRange("A:A").setNumberFormat("@");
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
