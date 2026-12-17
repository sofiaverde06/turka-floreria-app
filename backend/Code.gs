/**
 * ============================================================================
 * TURKA Florería — Backend REST API en Google Apps Script
 * Base de datos: Google Sheets (Hojas "Pedidos", "Catalogo", "Usuarios", "Clientes" e "Inventario")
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
const SHEET_INVENTARIO = "Inventario";
const SHEET_CONFIG = "Configuracion";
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
  "estado_pago",
  "Tipo_Entrega",
  "Receptor",
  "Metodo_Pago",
  "Lleva_Nota",
  "Submetodo_Pago",
  "Tasa_Dia",
  "Total_Bs",
  "Link_Ubicacion",
  "Referencia_Adicional",
  "Numero_Comanda",
  "Estado_Pago",
  "Fecha_Pago",
  "Comprobante_Pago"
];

const HEADERS_CATALOGO = ["tipo", "id", "Ref", "nombre", "precio", "etiqueta", "icono", "foto_url", "activo"];
const HEADERS_USUARIOS = ["usuario", "rol", "etiqueta", "pin", "activo"];
const HEADERS_CLIENTES = ["Telefono", "Nombre", "Direccion", "Total_Pedidos", "Ultima_Compra", "Historial_JSON"];
const HEADERS_INVENTARIO = [
  "ID",
  "Nombre",
  "Categoria",
  "Unidad",
  "Stock_Actual",
  "Stock_Minimo",
  "Costo_Unitario",
  "Precio_Venta",
  "Ultima_Actualizacion"
];
const HEADERS_CONFIG = ["Clave", "Valor", "Ultima_Actualizacion"];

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
    if (action === "historial_cliente") {
      const telParam = (e && e.parameter && e.parameter.telefono) ? e.parameter.telefono : "";
      response.historial = getHistorialClientePorTelefono_(telParam);
    }
    if (action === "todo" || action === "inventario") {
      response.inventario = getInventario_();
    }
    if (action === "todo" || action === "configuracion") {
      response.configuracion = getConfiguracion_();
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

    if (action === "guardar_inventario") {
      const result = upsertInventarioItem_(body.item || body);
      return jsonResponse_({ ok: true, item: result });
    }

    if (action === "eliminar_inventario") {
      const deleted = eliminarInventarioItem_(body.id || body.ID);
      return jsonResponse_({ ok: deleted, id: body.id || body.ID });
    }

    if (action === "guardar_catalogo") {
      const result = upsertCatalogoItem_(body.item || body);
      return jsonResponse_({ ok: true, item: result });
    }

    if (action === "eliminar_catalogo") {
      const deleted = eliminarCatalogoItem_(body.id);
      return jsonResponse_({ ok: deleted, id: body.id });
    }

    if (action === "guardar_configuracion") {
      const saved = setConfigValor_(body.clave || "TASA_BDV_BCV", body.valor);
      return jsonResponse_({ ok: true, configuracion: saved });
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
      Tipo_Entrega: String(row[21] || "delivery"),
      Receptor: String(row[22] || ""),
      Metodo_Pago: String(row[23] || "Pago Móvil"),
      Lleva_Nota: String(row[24] || "").toUpperCase() === "SI" || row[24] === true,
      Submetodo_Pago: String(row[25] || ""),
      Tasa_Dia: Number(row[26]) || 0,
      Total_Bs: Number(row[27]) || 0,
      Link_Ubicacion: String(row[28] || ""),
      Referencia_Adicional: String(row[29] || ""),
      Numero_Comanda: String(row[30] || ""),
      Estado_Pago: String(row[31] || row[20] || "por_pagar"),
      Fecha_Pago: String(row[32] || ""),
      Comprobante_Pago: String(row[33] || ""),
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
  if (rawFotoRef && String(rawFotoRef).indexOf("data:image") === 0 && String(rawFotoRef).indexOf("data:image/svg") !== 0) {
    fotoRefUrl = saveBase64ImageToDrive_(rawFotoRef, "REF_" + id);
  } else if (rawFotoRef && String(rawFotoRef).indexOf("http") === 0) {
    fotoRefUrl = String(rawFotoRef);
  }

  let comprobanteUrl = "";
  const rawComp = pedido.comprobante_pago_base64 || pedido.Comprobante_Pago || "";
  if (rawComp && String(rawComp).indexOf("data:image") === 0) {
    comprobanteUrl = saveBase64ImageToDrive_(rawComp, "PAGO_" + (pedido.Numero_Comanda || id));
  } else if (rawComp && String(rawComp).indexOf("http") === 0) {
    comprobanteUrl = String(rawComp);
  }

  const total = Number(pedido.total) || 0;
  const abono = Number(pedido.Abono !== undefined ? pedido.Abono : 0) || 0;
  const saldoPendiente = pedido.Saldo_Pendiente !== undefined
    ? Number(pedido.Saldo_Pendiente)
    : Math.max(0, total - abono);
  const estadoPago = String(pedido.Estado_Pago || pedido.estado_pago || (saldoPendiente === 0 ? "pagado_total" : abono > 0 ? "abono" : "por_pagar"));
  let numeroComanda = String(pedido.Numero_Comanda || "").trim();
  if (!numeroComanda && pedido.estado && pedido.estado !== "por_pagar") {
    numeroComanda = getNextComandaNumber_(sheet);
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
    estadoPago,
    String(pedido.Tipo_Entrega || pedido.tipo_entrega || "delivery"),
    String(pedido.Receptor || pedido.receptor || ""),
    String(pedido.Metodo_Pago || pedido.metodo_pago || "Pago Móvil"),
    (pedido.Lleva_Nota || pedido.lleva_nota) ? "SI" : "NO",
    String(pedido.Submetodo_Pago || pedido.submetodo_pago || ""),
    Number(pedido.Tasa_Dia || 0) || 0,
    Number(pedido.Total_Bs || 0) || 0,
    String(pedido.Link_Ubicacion || pedido.link_ubicacion || ""),
    String(pedido.Referencia_Adicional || pedido.referencia_adicional || ""),
    numeroComanda,
    estadoPago,
    String(pedido.Fecha_Pago || (numeroComanda ? fechaIso : "")),
    comprobanteUrl
  ];

  sheet.appendRow(row);

  // Guardar / actualizar automáticamente en la hoja "Clientes" (incluyendo historial)
  const clienteGuardado = upsertCliente_({
    Telefono: pedido.telefono || "",
    Nombre: pedido.cliente || "",
    Direccion: pedido.direccion || "",
    Ultima_Compra: fechaIso,
    pedidoResumen: {
      id: id,
      Numero_Comanda: numeroComanda,
      fecha_iso: fechaIso,
      arreglos: pedido.arreglos || [],
      extras: pedido.extras || [],
      total: total,
      Total_Bs: Number(pedido.Total_Bs || 0) || 0,
      Receptor: pedido.Receptor || pedido.receptor || "",
      direccion: pedido.direccion || "",
      estado: pedido.estado || "por_pagar"
    }
  }, true);

  return {
    ok: true,
    id: id,
    Numero_Comanda: numeroComanda,
    foto_referencia_url: fotoRefUrl,
    comprobante_pago_url: comprobanteUrl,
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
  if (payload.estado_pago || payload.Estado_Pago) {
    const ep = String(payload.Estado_Pago || payload.estado_pago);
    sheet.getRange(rowIndex, 21).setValue(ep);
    sheet.getRange(rowIndex, 32).setValue(ep);
  }

  let numeroComanda = String(payload.Numero_Comanda || sheet.getRange(rowIndex, 31).getValue() || "").trim();
  if (!numeroComanda && payload.estado && payload.estado !== "por_pagar") {
    numeroComanda = getNextComandaNumber_(sheet);
  }
  if (numeroComanda) {
    sheet.getRange(rowIndex, 31).setValue(numeroComanda);
  }

  if (payload.Fecha_Pago) {
    sheet.getRange(rowIndex, 33).setValue(String(payload.Fecha_Pago));
  }

  let comprobanteUrl = "";
  if (payload.comprobante_pago_base64 && String(payload.comprobante_pago_base64).indexOf("data:image") === 0) {
    comprobanteUrl = saveBase64ImageToDrive_(payload.comprobante_pago_base64, "PAGO_" + (numeroComanda || id));
    sheet.getRange(rowIndex, 34).setValue(comprobanteUrl);
  }

  return {
    ok: true,
    id: id,
    estado: payload.estado || "",
    Numero_Comanda: numeroComanda,
    foto_entrega_url: fotoEntregaUrl,
    comprobante_pago_url: comprobanteUrl
  };
}

function getNextComandaNumber_(sheet) {
  const lastRow = sheet.getLastRow();
  let maxNum = 100;
  if (lastRow > 1) {
    const colVals = sheet.getRange(2, 31, lastRow - 1, 1).getValues();
    for (let i = 0; i < colVals.length; i++) {
      const m = String(colVals[i][0] || "").match(/CMD-(\d+)/i);
      if (m) {
        const n = Number(m[1]);
        if (n > maxNum) maxNum = n;
      }
    }
  }
  return "CMD-" + (maxNum + 1);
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
      Ultima_Compra: String(row[4] || ""),
      Historial: safeJsonParse_(row[5], [])
    });
  }

  // Ordenar por mayor cantidad de pedidos y compra más reciente
  clientes.sort(function (a, b) {
    if (b.Total_Pedidos !== a.Total_Pedidos) return b.Total_Pedidos - a.Total_Pedidos;
    return String(b.Ultima_Compra).localeCompare(String(a.Ultima_Compra));
  });
  return clientes;
}

function getHistorialClientePorTelefono_(telefono) {
  const targetKey = canonicalPhoneKey_(telefono);
  if (!targetKey) return [];
  const pedidos = getPedidos_();
  return pedidos.filter(function (p) {
    return canonicalPhoneKey_(p.telefono) === targetKey;
  });
}

function normalizePhoneDigits_(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function canonicalPhoneKey_(phone) {
  const d = normalizePhoneDigits_(phone);
  if (!d) return "";
  if (d.length === 12 && d.indexOf("58") === 0) return d.slice(2);
  if (d.length === 11 && d.indexOf("0") === 0) return d.slice(1);
  return d;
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

  const targetKey = canonicalPhoneKey_(telefono);
  const targetNameLower = nombre.toLowerCase();

  let foundRowIndex = -1;
  for (let i = 1; i < values.length; i++) {
    const rowPhone = String(values[i][0] || "").trim();
    const rowName = String(values[i][1] || "").trim();
    const rowKey = canonicalPhoneKey_(rowPhone);

    if (targetKey && rowKey && rowKey === targetKey) {
      foundRowIndex = i + 1;
      break;
    }
    if (!targetKey && !rowKey && targetNameLower && rowName.toLowerCase() === targetNameLower) {
      foundRowIndex = i + 1;
      break;
    }
  }

  const esDireccionValida = direccion && direccion !== "Por confirmar" && direccion !== "Retiro en tienda" && direccion !== "Pick Up (Retiro en tienda)";

  if (foundRowIndex > 0) {
    const currentRow = values[foundRowIndex - 1];
    const nextPhone = telefono || String(currentRow[0] || "");
    const nextName = nombre || String(currentRow[1] || "");
    const nextDir = esDireccionValida ? direccion : String(currentRow[2] || direccion || "");
    const currentTotal = Number(currentRow[3]) || 0;
    const nextTotal = incrementCount ? (currentTotal + 1) : Math.max(1, currentTotal);
    const historial = safeJsonParse_(currentRow[5], []);
    if (datos.pedidoResumen) {
      const exists = historial.some(function (h) { return h.id === datos.pedidoResumen.id; });
      if (!exists) historial.unshift(datos.pedidoResumen);
    }

    sheet.getRange(foundRowIndex, 1).setNumberFormat("@");
    sheet.getRange(foundRowIndex, 1, 1, HEADERS_CLIENTES.length).setValues([[
      nextPhone,
      nextName,
      nextDir,
      nextTotal,
      ultimaCompra,
      JSON.stringify(historial.slice(0, 50))
    ]]);

    return {
      Telefono: nextPhone,
      Nombre: nextName,
      Direccion: nextDir,
      Total_Pedidos: nextTotal,
      Ultima_Compra: ultimaCompra,
      Historial: historial
    };
  }

  const initialTotal = Math.max(1, Number(datos.Total_Pedidos) || 1);
  const initialHistorial = datos.pedidoResumen ? [datos.pedidoResumen] : [];
  const nextRowIndex = sheet.getLastRow() + 1;
  sheet.getRange(nextRowIndex, 1).setNumberFormat("@");
  sheet.getRange(nextRowIndex, 1, 1, HEADERS_CLIENTES.length).setValues([[
    telefono,
    nombre,
    direccion,
    initialTotal,
    ultimaCompra,
    JSON.stringify(initialHistorial)
  ]]);

  return {
    Telefono: telefono,
    Nombre: nombre,
    Direccion: direccion,
    Total_Pedidos: initialTotal,
    Ultima_Compra: ultimaCompra,
    Historial: initialHistorial
  };
}

/* ============================================================================
   LÓGICA DE INVENTARIO (HOJA "Inventario")
   ============================================================================ */

function getInventario_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_INVENTARIO);
  if (!sheet) return [];

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const items = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[0] && !row[1]) continue;
    items.push({
      ID: String(row[0] || "").trim(),
      Nombre: String(row[1] || "").trim(),
      Categoria: String(row[2] || "Productos").trim(),
      Unidad: String(row[3] || "unidades").trim(),
      Stock_Actual: Number(row[4]) || 0,
      Stock_Minimo: Number(row[5]) || 0,
      Costo_Unitario: Number(row[6]) || 0,
      Precio_Venta: Number(row[7]) || 0,
      Ultima_Actualizacion: String(row[8] || "")
    });
  }
  return items;
}

function upsertInventarioItem_(item) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_INVENTARIO);

  const id = String(item.ID || item.id || ("INV-" + Date.now().toString().slice(-5))).trim();
  const nombre = String(item.Nombre || item.nombre || "").trim();
  if (!nombre) throw new Error("Falta el nombre del ítem de inventario.");

  const rowValues = [
    id,
    nombre,
    String(item.Categoria || item.categoria || "Productos").trim(),
    String(item.Unidad || item.unidad || "unidades").trim(),
    Number(item.Stock_Actual !== undefined ? item.Stock_Actual : 0) || 0,
    Number(item.Stock_Minimo !== undefined ? item.Stock_Minimo : 0) || 0,
    Number(item.Costo_Unitario !== undefined ? item.Costo_Unitario : 0) || 0,
    Number(item.Precio_Venta !== undefined ? item.Precio_Venta : 0) || 0,
    String(item.Ultima_Actualizacion || new Date().toISOString())
  ];

  const rowIndex = findRowByOrderId_(sheet, id);
  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, HEADERS_INVENTARIO.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }

  return {
    ID: rowValues[0],
    Nombre: rowValues[1],
    Categoria: rowValues[2],
    Unidad: rowValues[3],
    Stock_Actual: rowValues[4],
    Stock_Minimo: rowValues[5],
    Costo_Unitario: rowValues[6],
    Precio_Venta: rowValues[7],
    Ultima_Actualizacion: rowValues[8]
  };
}

function eliminarInventarioItem_(id) {
  const target = String(id || "").trim();
  if (!target) return false;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_INVENTARIO);
  const rowIndex = findRowByOrderId_(sheet, target);
  if (rowIndex > 0) {
    sheet.deleteRow(rowIndex);
    return true;
  }
  return false;
}

/* ============================================================================
   LÓGICA DE CONFIGURACIÓN (TASA BDV / BCV)
   ============================================================================ */

function getConfiguracion_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CONFIG);
  if (!sheet) return { TASA_BDV_BCV: 52.0 };

  const values = sheet.getDataRange().getValues();
  const cfg = {};
  for (let i = 1; i < values.length; i++) {
    const key = String(values[i][0] || "").trim();
    if (!key) continue;
    cfg[key] = values[i][1];
    cfg[key + "_UPDATED"] = String(values[i][2] || "");
  }
  return cfg;
}

function setConfigValor_(clave, valor) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CONFIG);
  const key = String(clave || "TASA_BDV_BCV").trim();
  const nowIso = new Date().toISOString();

  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || "").trim() === key) {
      sheet.getRange(i + 1, 2, 1, 2).setValues([[valor, nowIso]]);
      return { Clave: key, Valor: valor, Ultima_Actualizacion: nowIso };
    }
  }

  sheet.appendRow([key, valor, nowIso]);
  return { Clave: key, Valor: valor, Ultima_Actualizacion: nowIso };
}

/* ============================================================================
   LÓGICA DE CATÁLOGO (CON CÓDIGO REF Y FOTO)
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

  if (values.length <= 1) return catalogo;

  // Compatibilidad automática con hojas antiguas (sin columna Ref) y nuevas (con Ref y foto_url)
  const headerRow = values[0].map(function (h) { return String(h || "").trim().toLowerCase(); });
  const hasRefCol = headerRow.indexOf("ref") !== -1;

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const tipo = String(row[0] || "").trim().toLowerCase();
    const activoCol = hasRefCol ? row[8] : row[6];
    const activo = String(activoCol !== undefined ? activoCol : "SI").toUpperCase();
    if (!tipo || activo === "NO" || activo === "FALSE") continue;

    const item = hasRefCol
      ? {
          id: String(row[1] || ""),
          ref: String(row[2] || "").trim().toUpperCase(),
          nombre: String(row[3] || ""),
          precio: Number(row[4]) || 0,
          etiqueta: String(row[5] || ""),
          icono: String(row[6] || ""),
          foto: String(row[7] || "")
        }
      : {
          id: String(row[1] || ""),
          ref: "",
          nombre: String(row[2] || ""),
          precio: Number(row[3]) || 0,
          etiqueta: String(row[4] || ""),
          icono: String(row[5] || ""),
          foto: ""
        };

    if (tipo === "arreglo") catalogo.arreglos.push(item);
    if (tipo === "extra") catalogo.extras.push(item);
    if (tipo === "entrega") catalogo.entregas.push(item);
  }

  return catalogo;
}

function upsertCatalogoItem_(item) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CATALOGO);

  const id = String(item.id || ("ramo_" + Date.now().toString().slice(-5))).trim();
  const ref = String(item.ref || item.Ref || "").trim().toUpperCase();
  const nombre = String(item.nombre || "").trim();
  if (!nombre) throw new Error("Falta el nombre del ramo o promo.");

  let fotoUrl = String(item.foto || "");
  if (fotoUrl && fotoUrl.indexOf("data:image") === 0 && fotoUrl.indexOf("data:image/svg") !== 0) {
    fotoUrl = saveBase64ImageToDrive_(fotoUrl, "CAT_" + (ref || id));
  }

  const rowValues = [
    String(item.tipo || "arreglo"),
    id,
    ref,
    nombre,
    Number(item.precio) || 0,
    String(item.etiqueta || ""),
    String(item.icono || "bi-flower1"),
    fotoUrl,
    "SI"
  ];

  const values = sheet.getDataRange().getValues();
  let foundRow = -1;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][1] || "").trim() === id) {
      foundRow = i + 1;
      break;
    }
  }

  if (foundRow > 0) {
    sheet.getRange(foundRow, 1, 1, HEADERS_CATALOGO.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }

  return {
    id: id,
    ref: ref,
    nombre: nombre,
    precio: Number(item.precio) || 0,
    foto: fotoUrl
  };
}

function eliminarCatalogoItem_(id) {
  const target = String(id || "").trim();
  if (!target) return false;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CATALOGO);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][1] || "").trim() === target) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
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
      ["arreglo", "promo_estado", "PROMO-1", "Promo Estado", 15, "", "bi-stars", "", "SI"],
      ["arreglo", "ramo_12_rosas", "TK-01", "Ramo 12 Rosas", 35, "", "bi-flower1", "", "SI"],
      ["arreglo", "caja_girasoles", "TK-02", "Caja Girasoles", 42, "", "bi-sun-fill", "", "SI"],
      ["arreglo", "arreglo_especial", "TK-03", "Arreglo Especial", 55, "", "bi-gem", "", "SI"],
      ["extra", "extra_chocolates", "EX-01", "Chocolates", 5, "CON CHOCOLATES", "bi-gift-fill", "", "SI"],
      ["extra", "extra_globo", "EX-02", "Globo", 4, "CON GLOBO", "bi-balloon-heart-fill", "", "SI"],
      ["extra", "extra_peluche", "EX-03", "Peluche", 10, "CON PELUCHE", "bi-heart-fill", "", "SI"],
      ["extra", "extra_tarjeta", "EX-04", "Tarjeta extra", 2, "CON TARJETA EXTRA", "bi-envelope-heart-fill", "", "SI"],
      ["entrega", "delivery_centro", "DEL-1", "Delivery Centro", 3, "", "bi-scooter", "", "SI"],
      ["entrega", "delivery_norte", "DEL-2", "Delivery Norte", 5, "", "bi-truck", "", "SI"],
      ["entrega", "delivery_sur", "DEL-3", "Delivery Sur / Valle", 6, "", "bi-geo-alt-fill", "", "SI"]
    ];
    catalogoSheet.getRange(2, 1, defaultCatalogRows.length, HEADERS_CATALOGO.length).setValues(defaultCatalogRows);
  }

  let configSheet = ss.getSheetByName(SHEET_CONFIG);
  if (!configSheet) {
    configSheet = ss.insertSheet(SHEET_CONFIG);
    configSheet.getRange(1, 1, 1, HEADERS_CONFIG.length).setValues([HEADERS_CONFIG]).setFontWeight("bold");
    configSheet.setFrozenRows(1);
    configSheet.appendRow(["TASA_BDV_BCV", 52.0, new Date().toISOString()]);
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
  } else if (clientesSheet.getLastColumn() < HEADERS_CLIENTES.length) {
    clientesSheet.getRange(1, 1, 1, HEADERS_CLIENTES.length).setValues([HEADERS_CLIENTES]).setFontWeight("bold");
  }

  let inventarioSheet = ss.getSheetByName(SHEET_INVENTARIO);
  if (!inventarioSheet) {
    inventarioSheet = ss.insertSheet(SHEET_INVENTARIO);
    inventarioSheet.getRange(1, 1, 1, HEADERS_INVENTARIO.length).setValues([HEADERS_INVENTARIO]).setFontWeight("bold");
    inventarioSheet.setFrozenRows(1);

    const nowIso = new Date().toISOString();
    const defaultInvRows = [
      ["INV-F01", "Rosas Rojas", "Flores", "tallos", 48, 24, 0.65, 2.5, nowIso],
      ["INV-F02", "Girasoles", "Flores", "tallos", 8, 12, 0.9, 3.0, nowIso],
      ["INV-F03", "Follaje Eucalipto", "Flores", "paquetes", 6, 4, 2.5, 0, nowIso],
      ["INV-P01", "Chocolates Ferrero (x3)", "Productos", "unidades", 14, 5, 2.2, 5.0, nowIso],
      ["INV-P02", "Globo Metalizado", "Productos", "unidades", 18, 6, 1.1, 4.0, nowIso],
      ["INV-P03", "Peluche Oso Mediano", "Productos", "unidades", 3, 4, 4.5, 10.0, nowIso],
      ["INV-P04", "Caja Cilíndrica Premium", "Productos", "unidades", 11, 5, 3.2, 8.0, nowIso],
      ["INV-I01", "Papel Coreano Impermeable", "Insumos", "paquetes", 7, 3, 4.0, 0, nowIso],
      ["INV-I02", "Cinta Satinada TURKA", "Insumos", "rollos", 5, 2, 2.8, 0, nowIso],
      ["INV-I03", "Espuma Floral Oasis", "Insumos", "unidades", 4, 6, 1.4, 0, nowIso],
      ["INV-I04", "Tarjetas Dedicatoria TURKA", "Insumos", "unidades", 45, 15, 0.2, 2.0, nowIso]
    ];
    inventarioSheet.getRange(2, 1, defaultInvRows.length, HEADERS_INVENTARIO.length).setValues(defaultInvRows);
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
