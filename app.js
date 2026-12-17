/**
 * TURKA Florería — Lógica Principal de la PWA
 * Vanilla JavaScript + Fetch API + LocalStorage (Modo Demo automático)
 */
(() => {
  "use strict";

  const CFG = window.TURKA_CONFIG;
  const IS_DEMO = !CFG.API_URL || CFG.API_URL.trim() === "";

  const WHATSAPP_CLIENT_TEMPLATE = [
    "🌸 *PEDIDO TURKA FLOWERS* 🌸",
    "Nombre y apellido:",
    "Teléfono:",
    "Pedido / Código de referencia (ej. TK-01):",
    "¿Deseas agregar algo más? (chocolates, globo, peluche, etc.):",
    "¿Delivery o Pick Up?:",
    "Si es Delivery - Nombre y teléfono de quien recibe:",
    "Dirección exacta o envía tu Ubicación actual de WhatsApp:",
    "Fecha de entrega (Hoy o fecha):",
    "Método de pago:",
    "¿Lleva nota? (Sí/No):",
    "¿Qué quieres que diga la nota?:"
  ].join("\n");

  // Estados y transiciones del semáforo
  const ESTADOS = {
    por_pagar: {
      label: "Por Pagar",
      next: "en_armado",
      btnText: "✅ Confirmar Pago → Generar Comanda",
      btnClass: "btn-stage-pay",
      btnIcon: "bi-check2-circle"
    },
    en_armado: {
      label: "En Armado",
      next: "en_camino",
      btnText: "Listo para Envío",
      btnClass: "btn-stage-ready",
      btnIcon: "bi-box-seam-fill"
    },
    en_camino: {
      label: "En Camino",
      next: "entregado",
      btnText: "Marcar Entregado",
      btnClass: "btn-stage-deliver",
      btnIcon: "bi-check-circle-fill"
    },
    entregado: {
      label: "Entregados",
      next: null,
      btnText: "",
      btnClass: "",
      btnIcon: ""
    }
  };

  // Estado reactivo de la aplicación
  const state = {
    currentUser: null,
    loginSelectedUser: "turka",
    currentView: "caja",
    cajaSubtab: "nuevo", // "nuevo" | "pendientes"
    tallerFilter: "por_pagar",
    catalogo: structuredCloneFallback(CFG.CATALOGO),
    tasaBcv: {
      valor: Number(CFG.DEFAULT_TASA_BCV) || 52.0,
      updatedAt: "",
      source: "Manual"
    },
    catFormFotoBase64: "",
    pedidos: [],
    clientes: [],
    inventario: [],
    invCategory: "Todo",
    invOnlyLowStock: false,
    selectedFrequentClient: null,
    historyModalClient: null,
    // Carrito actual en Caja Rápida
    caja: {
      tipoProgramacion: "hoy", // "hoy" | "reserva"
      fechaEntrega: "",
      horaEntrega: "Mañana",
      estadoPago: "pagado_total", // "pagado_total" | "abono" | "por_pagar"
      montoAbono: 0,
      tipoEntrega: "delivery", // "delivery" | "pickup"
      metodoPago: "Pago Móvil",
      subMetodoExterno: "",
      yaPago: false,
      comprobantePagoBase64: "",
      llevaNota: false,
      arreglos: {}, // { id: cantidad }
      extras: new Set(),
      customExtras: [], // [{ id, nombre, etiqueta, precio }]
      entregaId: "delivery_centro",
      origen: "Estado WhatsApp",
      fotoReferenciaBase64: ""
    },
    ultimoResumenTexto: "",
    lastGeneratedOrder: null,
    entregaTargetOrderId: null,
    captureTargetOrderId: null,
    deferredInstallPrompt: null,
    syncing: false
  };

  // Referencias DOM
  const els = {};

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    cacheDom();
    initReservationDateInput();
    loadLocalCatalog();
    loadLocalRate();
    loadLocalOrders();
    loadLocalClients();
    loadLocalInventory();
    bindEvents();
    registerServiceWorker();
    updateConnectionBadge();
    updateRateUi();
    renderPaymentMethods();
    renderCajaCatalogo();
    syncDeliveryModeUi();
    syncNoteToggleUi();
    syncPaidNowUi();
    updateCajaLiveSummary();
    updateClientsCounters();
    restoreSessionOrShowLogin();

    if (!IS_DEMO) {
      syncWithBackend(false);
    }
  }

  function cacheDom() {
    // Login y contenedor principal
    els.loginScreen = document.getElementById("loginScreen");
    els.appShell = document.getElementById("appShell");
    els.loginUserBtns = document.querySelectorAll(".login-user-btn");
    els.inputLoginPin = document.getElementById("inputLoginPin");
    els.pinDots = document.querySelectorAll("#pinDots .pin-dot");
    els.loginError = document.getElementById("loginError");
    els.btnLoginSubmit = document.getElementById("btnLoginSubmit");
    els.pinKeys = document.querySelectorAll(".pin-key");
    els.headerUserRole = document.getElementById("headerUserRole");
    els.headerUserName = document.getElementById("headerUserName");
    els.btnLogout = document.getElementById("btnLogout");
    els.bottomNav = document.getElementById("bottomNav");

    els.statusBadge = document.getElementById("statusBadge");
    els.statusBadgeText = document.getElementById("statusBadgeText");
    els.btnInstallPwa = document.getElementById("btnInstallPwa");

    // Barra WhatsApp, parser y Carta del Pedido
    els.btnCopiarPlantillaWa = document.getElementById("btnCopiarPlantillaWa");
    els.btnAbrirPegarWa = document.getElementById("btnAbrirPegarWa");
    els.waParseNotice = document.getElementById("waParseNotice");
    els.waParseNoticeText = document.getElementById("waParseNoticeText");
    els.btnCerrarWaNotice = document.getElementById("btnCerrarWaNotice");
    els.pegarWaModalEl = document.getElementById("pegarWaModal");
    els.btnPegarDesdePortapapeles = document.getElementById("btnPegarDesdePortapapeles");
    els.inputPegarWaTexto = document.getElementById("inputPegarWaTexto");
    els.btnLeerLlenarWa = document.getElementById("btnLeerLlenarWa");
    els.ordenCartaModalEl = document.getElementById("ordenCartaModal");
    els.printableOrderCard = document.getElementById("printableOrderCard");
    els.btnCartaCopiarWa = document.getElementById("btnCartaCopiarWa");
    els.btnCartaVerTaller = document.getElementById("btnCartaVerTaller");
    els.btnCartaImprimir = document.getElementById("btnCartaImprimir");

    // Tasa BDV/BCV y Gestión de Catálogo
    els.cajaRateValue = document.getElementById("cajaRateValue");
    els.btnFetchBcvCaja = document.getElementById("btnFetchBcvCaja");
    els.btnToggleEditRateCaja = document.getElementById("btnToggleEditRateCaja");
    els.cajaRateEditor = document.getElementById("cajaRateEditor");
    els.inputRateCaja = document.getElementById("inputRateCaja");
    els.btnSaveRateCaja = document.getElementById("btnSaveRateCaja");
    els.cierreRateBadge = document.getElementById("cierreRateBadge");
    els.cierreRateMeta = document.getElementById("cierreRateMeta");
    els.inputRateCierre = document.getElementById("inputRateCierre");
    els.btnSaveRateCierre = document.getElementById("btnSaveRateCierre");
    els.btnFetchBcvCierre = document.getElementById("btnFetchBcvCierre");

    els.btnGestionarCatalogo = document.getElementById("btnGestionarCatalogo");
    els.catalogoModalEl = document.getElementById("catalogoModal");
    els.catFormHeading = document.getElementById("catFormHeading");
    els.btnCatFormReset = document.getElementById("btnCatFormReset");
    els.catFormId = document.getElementById("catFormId");
    els.catFormRef = document.getElementById("catFormRef");
    els.catFormPrecio = document.getElementById("catFormPrecio");
    els.catFormNombre = document.getElementById("catFormNombre");
    els.catFormFotoInput = document.getElementById("catFormFotoInput");
    els.catFormFotoPreview = document.getElementById("catFormFotoPreview");
    els.btnCatElegirFoto = document.getElementById("btnCatElegirFoto");
    els.btnGuardarCatalogoItem = document.getElementById("btnGuardarCatalogoItem");
    els.catalogoManageList = document.getElementById("catalogoManageList");

    // Sub-pestañas Caja (Nuevo Pedido vs Pendientes de Pago) y ¿Ya pagó?
    els.cajaSubtabBtns = document.querySelectorAll(".caja-subtab-btn");
    els.cajaSubNuevo = document.getElementById("cajaSubNuevo");
    els.cajaSubPendientes = document.getElementById("cajaSubPendientes");
    els.cajaPendientesCount = document.getElementById("cajaPendientesCount");
    els.pendientesPagoList = document.getElementById("pendientesPagoList");
    els.inputCapturePendiente = document.getElementById("inputCapturePendiente");
    els.paidNowBtns = document.querySelectorAll(".paid-now-btn");
    els.comprobantePagoWrap = document.getElementById("comprobantePagoWrap");
    els.inputComprobantePago = document.getElementById("inputComprobantePago");
    els.btnSubirComprobante = document.getElementById("btnSubirComprobante");
    els.previewComprobanteWrap = document.getElementById("previewComprobanteWrap");
    els.previewComprobanteImg = document.getElementById("previewComprobanteImg");
    els.previewComprobanteInfo = document.getElementById("previewComprobanteInfo");
    els.btnQuitarComprobante = document.getElementById("btnQuitarComprobante");
    els.btnGuardarCopiarText = document.getElementById("btnGuardarCopiarText");

    // Caja
    els.scheduleBtns = document.querySelectorAll(".schedule-btn");
    els.reservaPanel = document.getElementById("reservaPanel");
    els.reservaPaymentWrap = document.getElementById("reservaPaymentWrap");
    els.inputFechaReserva = document.getElementById("inputFechaReserva");
    els.slotBtns = document.querySelectorAll(".slot-btn");
    els.paystateBtns = document.querySelectorAll(".paystate-btn");
    els.abonoInputWrap = document.getElementById("abonoInputWrap");
    els.inputMontoAbono = document.getElementById("inputMontoAbono");
    els.btnAbono50 = document.getElementById("btnAbono50");
    els.cajaSaldoPendiente = document.getElementById("cajaSaldoPendiente");
    els.gridArreglos = document.getElementById("gridArreglos");
    els.gridExtras = document.getElementById("gridExtras");
    els.customExtrasChips = document.getElementById("customExtrasChips");
    els.btnToggleCustomExtra = document.getElementById("btnToggleCustomExtra");
    els.customExtraForm = document.getElementById("customExtraForm");
    els.inputCustomExtraNombre = document.getElementById("inputCustomExtraNombre");
    els.inputCustomExtraPrecio = document.getElementById("inputCustomExtraPrecio");
    els.btnConfirmCustomExtra = document.getElementById("btnConfirmCustomExtra");
    els.deliveryModeBtns = document.querySelectorAll(".delivery-mode-btn");
    els.deliveryDetailsWrap = document.getElementById("deliveryDetailsWrap");
    els.inputReceptor = document.getElementById("inputReceptor");
    els.btnCopiarMismoCliente = document.getElementById("btnCopiarMismoCliente");
    els.gridEntregas = document.getElementById("gridEntregas");
    els.gridMetodoPago = document.getElementById("gridMetodoPago");
    els.subMetodoExternoWrap = document.getElementById("subMetodoExternoWrap");
    els.gridSubMetodoExterno = document.getElementById("gridSubMetodoExterno");
    els.noteToggleBtns = document.querySelectorAll(".note-toggle-btn");
    els.notaTextoWrap = document.getElementById("notaTextoWrap");
    els.btnAbrirClientes = document.getElementById("btnAbrirClientes");
    els.cajaClientesCount = document.getElementById("cajaClientesCount");
    els.btnLimpiarCaja = document.getElementById("btnLimpiarCaja");
    els.frequentClientBanner = document.getElementById("frequentClientBanner");
    els.btnFrequentClientHistory = document.getElementById("btnFrequentClientHistory");
    els.frequentClientBadgeText = document.getElementById("frequentClientBadgeText");
    els.btnLimpiarCliente = document.getElementById("btnLimpiarCliente");
    els.autocompleteCliente = document.getElementById("autocompleteCliente");
    els.autocompleteTelefono = document.getElementById("autocompleteTelefono");
    els.inputFotoRef = document.getElementById("inputFotoRef");
    els.btnSubirFotoRef = document.getElementById("btnSubirFotoRef");
    els.previewFotoRefWrap = document.getElementById("previewFotoRefWrap");
    els.previewFotoRefImg = document.getElementById("previewFotoRefImg");
    els.previewFotoRefInfo = document.getElementById("previewFotoRefInfo");
    els.btnQuitarFotoRef = document.getElementById("btnQuitarFotoRef");
    els.inputCliente = document.getElementById("inputCliente");
    els.inputTelefono = document.getElementById("inputTelefono");
    els.inputDireccion = document.getElementById("inputDireccion");
    els.btnPegarLinkMaps = document.getElementById("btnPegarLinkMaps");
    els.mapsLinkDetectedPill = document.getElementById("mapsLinkDetectedPill");
    els.inputReferenciaAdicional = document.getElementById("inputReferenciaAdicional");
    els.inputDedicatoria = document.getElementById("inputDedicatoria");
    els.cajaResumenItems = document.getElementById("cajaResumenItems");
    els.cajaTotalMonto = document.getElementById("cajaTotalMonto");
    els.cajaTotalBs = document.getElementById("cajaTotalBs");
    els.btnGuardarCopiar = document.getElementById("btnGuardarCopiar");
    els.btnCopiarUltimo = document.getElementById("btnCopiarUltimo");

    // Taller
    els.tallerList = document.getElementById("tallerList");
    els.countPorPagar = document.getElementById("count-por_pagar");
    els.countEnArmado = document.getElementById("count-en_armado");
    els.countEnCamino = document.getElementById("count-en_camino");
    els.countEntregado = document.getElementById("count-entregado");
    els.countReservas = document.getElementById("count-reservas");

    // Reparto
    els.repartoList = document.getElementById("repartoList");
    els.repartoTotalBadge = document.getElementById("repartoTotalBadge");
    els.inputFotoEntrega = document.getElementById("inputFotoEntrega");

    // Cierre
    els.cierreFechaHoy = document.getElementById("cierreFechaHoy");
    els.kpiVendido = document.getElementById("kpiVendido");
    els.kpiPorCobrar = document.getElementById("kpiPorCobrar");
    els.kpiPedidos = document.getElementById("kpiPedidos");
    els.cierreReservasCount = document.getElementById("cierreReservasCount");
    els.cierreReservasAbonos = document.getElementById("cierreReservasAbonos");
    els.cierreReservasSaldos = document.getElementById("cierreReservasSaldos");
    els.cierreClientesCount = document.getElementById("cierreClientesCount");
    els.btnAbrirClientesCierre = document.getElementById("btnAbrirClientesCierre");
    els.compWhatsappMeta = document.getElementById("compWhatsappMeta");
    els.compCatalogoMeta = document.getElementById("compCatalogoMeta");
    els.barWhatsapp = document.getElementById("barWhatsapp");
    els.barCatalogo = document.getElementById("barCatalogo");
    els.syncStatusText = document.getElementById("syncStatusText");
    els.btnSincronizar = document.getElementById("btnSincronizar");
    els.historialCountBadge = document.getElementById("historialCountBadge");
    els.cierreHistorialList = document.getElementById("cierreHistorialList");

    // Inventario
    els.btnAgregarInvItem = document.getElementById("btnAgregarInvItem");
    els.invLowStockBanner = document.getElementById("invLowStockBanner");
    els.invLowStockText = document.getElementById("invLowStockText");
    els.btnFilterLowStock = document.getElementById("btnFilterLowStock");
    els.inputBuscarInventario = document.getElementById("inputBuscarInventario");
    els.invCatPills = document.querySelectorAll(".inv-cat-pill");
    els.inventarioList = document.getElementById("inventarioList");
    els.inventarioModalEl = document.getElementById("inventarioModal");
    els.inventarioModalTitle = document.getElementById("inventarioModalTitle");
    els.invFormId = document.getElementById("invFormId");
    els.invFormNombre = document.getElementById("invFormNombre");
    els.invFormCategoria = document.getElementById("invFormCategoria");
    els.invFormUnidad = document.getElementById("invFormUnidad");
    els.invFormStock = document.getElementById("invFormStock");
    els.invFormMinimo = document.getElementById("invFormMinimo");
    els.invFormCosto = document.getElementById("invFormCosto");
    els.invFormPrecio = document.getElementById("invFormPrecio");
    els.btnGuardarInvItem = document.getElementById("btnGuardarInvItem");

    // Navegación y badges
    els.navTabs = document.querySelectorAll(".nav-tab");
    els.views = document.querySelectorAll(".app-view");
    els.navBadgeTaller = document.getElementById("navBadgeTaller");
    els.navBadgeReparto = document.getElementById("navBadgeReparto");
    els.navBadgeInventario = document.getElementById("navBadgeInventario");

    // Modal clientes, historial de cliente, modal foto y toasts
    els.clientesModalEl = document.getElementById("clientesModal");
    els.clientesModalSubtitle = document.getElementById("clientesModalSubtitle");
    els.inputBuscarClientes = document.getElementById("inputBuscarClientes");
    els.clientesDirectoryList = document.getElementById("clientesDirectoryList");
    els.clienteHistorialModalEl = document.getElementById("clienteHistorialModal");
    els.clienteHistorialTitle = document.getElementById("clienteHistorialTitle");
    els.clienteHistorialSub = document.getElementById("clienteHistorialSub");
    els.clienteHistorialProfile = document.getElementById("clienteHistorialProfile");
    els.clienteHistorialList = document.getElementById("clienteHistorialList");
    els.btnHistorialNuevoPedido = document.getElementById("btnHistorialNuevoPedido");
    els.photoModalEl = document.getElementById("photoModal");
    els.photoModalImg = document.getElementById("photoModalImg");
    els.photoModalTitle = document.getElementById("photoModalTitle");
    els.toastContainer = document.getElementById("toastContainer");
  }

  function bindEvents() {
    // Login: selector táctil de usuario
    els.loginUserBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.loginSelectedUser = btn.dataset.loginUser;
        els.loginUserBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        hideLoginError();
      });
    });

    // Login: input manual de PIN
    els.inputLoginPin.addEventListener("input", () => {
      const clean = els.inputLoginPin.value.replace(/\D/g, "").slice(0, 4);
      els.inputLoginPin.value = clean;
      updatePinDots(clean.length);
      hideLoginError();
    });

    els.inputLoginPin.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleLoginSubmit();
      }
    });

    // Login: teclado numérico táctil
    els.pinKeys.forEach((keyBtn) => {
      keyBtn.addEventListener("click", () => {
        const digit = keyBtn.dataset.pinKey;
        const action = keyBtn.dataset.pinAction;
        let current = els.inputLoginPin.value.replace(/\D/g, "");

        if (digit !== undefined) {
          if (current.length < 4) {
            current += digit;
          }
        } else if (action === "backspace") {
          current = current.slice(0, -1);
        } else if (action === "clear") {
          current = "";
        }

        els.inputLoginPin.value = current;
        updatePinDots(current.length);
        hideLoginError();
      });
    });

    els.btnLoginSubmit.addEventListener("click", handleLoginSubmit);
    els.btnLogout.addEventListener("click", handleLogout);

    // Navegación inferior
    els.navTabs.forEach((tab) => {
      tab.addEventListener("click", () => switchView(tab.dataset.view));
    });

    // Selector Para Hoy vs Reserva (Fecha futura)
    els.scheduleBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.tipoProgramacion = btn.dataset.schedule;
        syncReservationFormUi();
        updateCajaLiveSummary();
      });
    });

    els.inputFechaReserva.addEventListener("change", () => {
      state.caja.fechaEntrega = els.inputFechaReserva.value;
    });

    els.slotBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.horaEntrega = btn.dataset.hora;
        els.slotBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
      });
    });

    els.paystateBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.estadoPago = btn.dataset.paystate;
        state.caja.yaPago = state.caja.estadoPago !== "por_pagar";
        syncReservationFormUi();
        syncPaidNowUi();
        updateCajaLiveSummary();
      });
    });

    els.inputMontoAbono.addEventListener("input", () => {
      state.caja.montoAbono = Math.max(0, Number(els.inputMontoAbono.value) || 0);
      updateCajaLiveSummary();
    });

    els.btnAbono50.addEventListener("click", () => {
      const { total } = calculateCajaTotals();
      const half = Math.round((total / 2) * 100) / 100;
      state.caja.montoAbono = half;
      els.inputMontoAbono.value = half > 0 ? String(half) : "";
      updateCajaLiveSummary();
    });

    // Sub-pestañas de Caja (Nuevo Pedido vs Pendientes de Pago)
    els.cajaSubtabBtns.forEach((btn) => {
      btn.addEventListener("click", () => switchCajaSubtab(btn.dataset.cajaSubtab));
    });

    // Interruptor ¿Ya pagó? + comprobante de pago opcional
    els.paidNowBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.yaPago = btn.dataset.yaPago === "si";
        if (state.caja.tipoProgramacion === "reserva") {
          if (!state.caja.yaPago) {
            state.caja.estadoPago = "por_pagar";
          } else if (state.caja.estadoPago === "por_pagar") {
            state.caja.estadoPago = "pagado_total";
          }
          syncReservationFormUi();
        }
        syncPaidNowUi();
      });
    });

    els.btnSubirComprobante.addEventListener("click", () => els.inputComprobantePago.click());
    els.inputComprobantePago.addEventListener("change", handleComprobanteFormChange);
    els.btnQuitarComprobante.addEventListener("click", clearComprobanteForm);
    els.inputCapturePendiente.addEventListener("change", handleCapturePendienteChange);

    // WhatsApp: Copiar plantilla, Pegar pedido y Carta del Pedido
    els.btnCopiarPlantillaWa.addEventListener("click", handleCopyClientTemplate);
    els.btnAbrirPegarWa.addEventListener("click", openPegarWaModal);
    els.btnCerrarWaNotice.addEventListener("click", () => els.waParseNotice.classList.add("d-none"));
    els.btnPegarDesdePortapapeles.addEventListener("click", handlePasteFromClipboardToModal);
    els.btnLeerLlenarWa.addEventListener("click", handleReadAndFillWhatsAppOrder);
    els.btnCartaCopiarWa.addEventListener("click", async () => {
      if (!state.ultimoResumenTexto) return;
      const ok = await copyToClipboard(state.ultimoResumenTexto);
      showToast(ok ? "Resumen copiado para enviar por WhatsApp" : "No se pudo copiar automáticamente", ok ? "success" : "warning");
    });
    els.btnCartaVerTaller.addEventListener("click", handleCartaGoToTaller);
    els.btnCartaImprimir.addEventListener("click", () => window.print());

    // Tasa BDV / BCV (Caja + Cierre)
    els.btnToggleEditRateCaja.addEventListener("click", () => {
      els.cajaRateEditor.classList.toggle("d-none");
      if (!els.cajaRateEditor.classList.contains("d-none")) {
        els.inputRateCaja.value = String(state.tasaBcv.valor);
        els.inputRateCaja.focus();
      }
    });
    els.btnSaveRateCaja.addEventListener("click", () => {
      const val = Number(els.inputRateCaja.value);
      if (saveRateValue(val, "Manual")) {
        els.cajaRateEditor.classList.add("d-none");
      }
    });
    els.btnSaveRateCierre.addEventListener("click", () => {
      saveRateValue(Number(els.inputRateCierre.value), "Manual");
    });
    els.btnFetchBcvCaja.addEventListener("click", fetchOfficialBcvRate);
    els.btnFetchBcvCierre.addEventListener("click", fetchOfficialBcvRate);

    // Gestión de Catálogo (REF, nombre, precio y foto)
    els.btnGestionarCatalogo.addEventListener("click", openCatalogoModal);
    els.btnCatFormReset.addEventListener("click", resetCatalogoForm);
    els.btnCatElegirFoto.addEventListener("click", () => els.catFormFotoInput.click());
    els.catFormFotoInput.addEventListener("change", handleCatalogoFotoUpload);
    els.btnGuardarCatalogoItem.addEventListener("click", handleSaveCatalogoItem);

    // Producto extra personalizado
    els.btnToggleCustomExtra.addEventListener("click", () => {
      els.customExtraForm.classList.toggle("d-none");
      if (!els.customExtraForm.classList.contains("d-none")) {
        els.inputCustomExtraNombre.focus();
      }
    });
    els.btnConfirmCustomExtra.addEventListener("click", handleAddCustomExtra);

    // Tipo de entrega: Delivery vs Pick Up
    els.deliveryModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.tipoEntrega = btn.dataset.deliveryMode;
        syncDeliveryModeUi();
        updateCajaLiveSummary();
      });
    });

    // Copiar comprador a receptor en Delivery
    els.btnCopiarMismoCliente.addEventListener("click", () => {
      const n = els.inputCliente.value.trim();
      const t = els.inputTelefono.value.trim();
      if (!n && !t) {
        showToast("Escribe primero el nombre o teléfono del cliente", "warning");
        return;
      }
      els.inputReceptor.value = [n, t].filter(Boolean).join(" — ");
    });

    // Pegar link de Google Maps / Waze y detección en vivo
    els.btnPegarLinkMaps.addEventListener("click", handlePasteMapsLink);
    els.inputDireccion.addEventListener("input", updateMapsLinkBadgeUi);

    // Nota / Dedicatoria (No / Sí)
    els.noteToggleBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.llevaNota = btn.dataset.llevaNota === "si";
        syncNoteToggleUi();
        if (state.caja.llevaNota) {
          els.inputDedicatoria.focus();
        }
      });
    });

    // Pegar foto de promo desde portapapeles (Ctrl+V o pegar imagen)
    window.addEventListener("paste", (e) => {
      if (state.currentView !== "caja" || !isAdmin()) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            processReferencePhotoFile(file);
            break;
          }
        }
      }
    });

    // Inventario (solo turka)
    els.btnAgregarInvItem.addEventListener("click", () => openInventarioModal(null));
    els.btnGuardarInvItem.addEventListener("click", handleSaveInventarioItem);
    els.inputBuscarInventario.addEventListener("input", renderInventario);
    els.invCatPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        state.invCategory = pill.dataset.invCat;
        state.invOnlyLowStock = false;
        els.invCatPills.forEach((p) => {
          const active = p === pill;
          p.classList.toggle("active", active);
          p.setAttribute("aria-selected", String(active));
        });
        renderInventario();
      });
    });
    els.btnFilterLowStock.addEventListener("click", () => {
      state.invOnlyLowStock = !state.invOnlyLowStock;
      els.btnFilterLowStock.textContent = state.invOnlyLowStock ? "Ver todos" : "Ver bajos";
      renderInventario();
    });

    // Limpiar Caja
    els.btnLimpiarCaja.addEventListener("click", () => {
      resetCajaForm();
      showToast("Caja lista para un nuevo pedido", "info");
    });

    // Clientes frecuentes: modal y autocompletado (solo turka)
    els.btnAbrirClientes.addEventListener("click", openClientesModal);
    els.btnAbrirClientesCierre.addEventListener("click", openClientesModal);
    els.inputBuscarClientes.addEventListener("input", () => renderClientesDirectory(els.inputBuscarClientes.value));

    els.inputCliente.addEventListener("input", () => {
      handleClientAutocompleteInput("nombre", els.inputCliente.value, els.autocompleteCliente);
    });
    els.inputTelefono.addEventListener("input", () => {
      handleClientAutocompleteInput("telefono", els.inputTelefono.value, els.autocompleteTelefono);
    });

    els.btnLimpiarCliente.addEventListener("click", () => {
      clearSelectedClientFields();
      els.inputCliente.focus();
      showToast("Datos del cliente limpiados", "info");
    });

    if (els.btnFrequentClientHistory) {
      els.btnFrequentClientHistory.addEventListener("click", () => {
        if (state.selectedFrequentClient) {
          openClienteHistorialModal(state.selectedFrequentClient);
        }
      });
    }

    if (els.btnHistorialNuevoPedido) {
      els.btnHistorialNuevoPedido.addEventListener("click", () => {
        if (!state.historyModalClient) return;
        const chosen = state.historyModalClient;
        if (window.bootstrap && window.bootstrap.Modal) {
          const m = window.bootstrap.Modal.getInstance(els.clienteHistorialModalEl);
          if (m) m.hide();
        }
        startNewOrderForClient(chosen);
      });
    }

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".autocomplete-wrap")) {
        closeAllAutocompletes();
      }
    });

    // Selector de origen (Estado WhatsApp vs Catálogo)
    document.querySelectorAll(".origin-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.origen = btn.dataset.origen;
        document.querySelectorAll(".origin-btn").forEach((b) => {
          const isActive = b === btn;
          b.classList.toggle("active", isActive);
          b.setAttribute("aria-pressed", String(isActive));
        });
      });
    });

    // Subida de foto de referencia
    els.btnSubirFotoRef.addEventListener("click", () => els.inputFotoRef.click());
    els.inputFotoRef.addEventListener("change", handleReferencePhotoChange);
    els.btnQuitarFotoRef.addEventListener("click", clearReferencePhoto);

    // Guardar y copiar resumen
    els.btnGuardarCopiar.addEventListener("click", handleSaveAndCopyOrder);
    els.btnCopiarUltimo.addEventListener("click", async () => {
      if (!state.ultimoResumenTexto) return;
      const ok = await copyToClipboard(state.ultimoResumenTexto);
      showToast(ok ? "Resumen copiado nuevamente al portapapeles" : "No se pudo copiar automáticamente", ok ? "success" : "warning");
    });

    // Filtros semáforo del Taller
    document.querySelectorAll(".sem-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const targetFilter = pill.dataset.filter;
        if (isArmador() && targetFilter !== "en_armado" && targetFilter !== "entregado" && targetFilter !== "reservas") {
          return;
        }
        state.tallerFilter = targetFilter;
        syncSemaphoreActiveUi();
        renderTaller();
      });
    });

    // Cámara de entrega (Reparto)
    els.inputFotoEntrega.addEventListener("change", handleDeliveryPhotoChange);

    // Botón sincronización manual
    els.btnSincronizar.addEventListener("click", () => syncWithBackend(true));

    // Estado de red del navegador
    window.addEventListener("online", updateConnectionBadge);
    window.addEventListener("offline", updateConnectionBadge);

    // Prompt de instalación PWA
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      state.deferredInstallPrompt = event;
      els.btnInstallPwa.classList.remove("d-none");
    });

    els.btnInstallPwa.addEventListener("click", async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      els.btnInstallPwa.classList.add("d-none");
    });
  }

  /* ==========================================================================
     AUTENTICACIÓN POR USUARIO + PIN Y PERMISOS POR ROL
     ========================================================================== */
  function getUserConfig(username) {
    const key = String(username || "").trim().toLowerCase();
    return (CFG.USUARIOS || []).find((u) => u.usuario === key) || null;
  }

  function isArmador() {
    return Boolean(state.currentUser && state.currentUser.rol === "taller");
  }

  function isAdmin() {
    return Boolean(state.currentUser && state.currentUser.rol === "admin");
  }

  function restoreSessionOrShowLogin() {
    try {
      const raw = localStorage.getItem(CFG.SESSION_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        const profile = saved && getUserConfig(saved.usuario);
        if (profile) {
          applyAuthenticatedSession(profile, false);
          return;
        }
      }
    } catch (err) {
      console.warn("No se pudo restaurar la sesión:", err);
    }
    showLoginScreen();
  }

  function showLoginScreen() {
    state.currentUser = null;
    els.appShell.classList.add("d-none");
    els.loginScreen.classList.remove("d-none");
    els.inputLoginPin.value = "";
    updatePinDots(0);
    hideLoginError();
    window.scrollTo(0, 0);
  }

  function updatePinDots(length) {
    els.pinDots.forEach((dot, idx) => {
      dot.classList.toggle("filled", idx < length);
    });
  }

  function showLoginError(message) {
    els.loginError.textContent = message;
    els.loginError.classList.remove("d-none");
  }

  function hideLoginError() {
    els.loginError.textContent = "";
    els.loginError.classList.add("d-none");
  }

  async function handleLoginSubmit() {
    const selectedUsername = state.loginSelectedUser;
    const pin = els.inputLoginPin.value.replace(/\D/g, "").trim();

    if (pin.length !== 4) {
      showLoginError("Ingresa tu PIN de 4 dígitos.");
      return;
    }

    const localProfile = getUserConfig(selectedUsername);
    if (!localProfile) {
      showLoginError("Usuario no válido.");
      return;
    }

    els.btnLoginSubmit.disabled = true;

    try {
      let authorized = false;

      // Si hay backend conectado en línea, validar primero contra la hoja "Usuarios"
      if (!IS_DEMO && navigator.onLine) {
        try {
          const res = await fetch(CFG.API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
              action: "login",
              usuario: selectedUsername,
              pin
            })
          });
          const data = await res.json();
          if (data && data.ok) {
            authorized = true;
          } else if (data && data.error && !String(data.error).includes("Acción no reconocida")) {
            showLoginError(data.error);
            els.inputLoginPin.value = "";
            updatePinDots(0);
            return;
          }
        } catch (err) {
          console.warn("Validación remota no disponible, usando validación local:", err);
        }
      }

      // Validación local (Modo Demo o respaldo si el backend está sin conexión)
      if (!authorized) {
        if (String(localProfile.pin) === pin) {
          authorized = true;
        } else {
          showLoginError("PIN incorrecto. Verifica e intenta nuevamente.");
          els.inputLoginPin.value = "";
          updatePinDots(0);
          return;
        }
      }

      localStorage.setItem(CFG.SESSION_STORAGE_KEY, JSON.stringify({
        usuario: localProfile.usuario,
        rol: localProfile.rol,
        loginAt: new Date().toISOString()
      }));

      applyAuthenticatedSession(localProfile, true);
    } finally {
      els.btnLoginSubmit.disabled = false;
    }
  }

  function applyAuthenticatedSession(profile, showWelcomeToast) {
    state.currentUser = profile;
    els.loginScreen.classList.add("d-none");
    els.appShell.classList.remove("d-none");

    // Encabezado con nombre de usuario y rol
    els.headerUserName.textContent = profile.usuario;
    els.headerUserRole.textContent = profile.rolTexto || profile.etiqueta;

    // Mostrar únicamente las pestañas permitidas en la barra inferior
    const allowed = profile.vistasPermitidas || ["caja"];
    els.navTabs.forEach((tab) => {
      const canAccess = allowed.includes(tab.dataset.view);
      tab.classList.toggle("d-none", !canAccess);
    });
    els.bottomNav.classList.toggle("single-tab", allowed.length === 1);
    els.bottomNav.classList.toggle("five-tabs", allowed.length === 5);

    // Configurar filtros del Taller según rol
    configureTallerPermissionsForRole();

    // Ir directo a la vista inicial del usuario
    switchView(profile.vistaInicial || allowed[0]);

    if (showWelcomeToast) {
      showToast(`Bienvenido, ${profile.usuario} (${profile.etiqueta})`, "success");
    }
  }

  function configureTallerPermissionsForRole() {
    const pills = document.querySelectorAll(".sem-pill");
    if (isArmador()) {
      pills.forEach((pill) => {
        const f = pill.dataset.filter;
        const visible = f === "en_armado" || f === "entregado" || f === "reservas";
        pill.classList.toggle("d-none", !visible);
        const textEl = pill.querySelector(".sem-text");
        if (textEl && f === "entregado") {
          textEl.textContent = "Entregados Hoy";
        }
        if (textEl && f === "reservas") {
          textEl.textContent = "Reservas Pagadas";
        }
      });
      state.tallerFilter = "en_armado";
    } else {
      pills.forEach((pill) => {
        pill.classList.remove("d-none");
        const textEl = pill.querySelector(".sem-text");
        if (textEl && pill.dataset.filter === "entregado") {
          textEl.textContent = "Entregados";
        }
        if (textEl && pill.dataset.filter === "reservas") {
          textEl.textContent = "Reservas";
        }
      });
      if (!ESTADOS[state.tallerFilter] && state.tallerFilter !== "reservas") {
        state.tallerFilter = "por_pagar";
      }
    }
    syncSemaphoreActiveUi();
  }

  function syncSemaphoreActiveUi() {
    document.querySelectorAll(".sem-pill").forEach((p) => {
      const active = p.dataset.filter === state.tallerFilter;
      p.classList.toggle("active", active);
      p.setAttribute("aria-selected", String(active));
    });
  }

  function handleLogout() {
    localStorage.removeItem(CFG.SESSION_STORAGE_KEY);
    showLoginScreen();
    showToast("Sesión cerrada. Elige otro usuario para entrar.", "info");
  }

  /* ==========================================================================
     NAVEGACIÓN Y ESTADO DE CONEXIÓN
     ========================================================================== */
  function switchView(viewName) {
    if (state.currentUser && Array.isArray(state.currentUser.vistasPermitidas)) {
      if (!state.currentUser.vistasPermitidas.includes(viewName)) {
        viewName = state.currentUser.vistaInicial || state.currentUser.vistasPermitidas[0];
      }
    }

    state.currentView = viewName;
    els.views.forEach((v) => v.classList.toggle("active", v.id === `view-${viewName}`));
    els.navTabs.forEach((t) => {
      const isActive = t.dataset.view === viewName;
      t.classList.toggle("active", isActive);
      if (isActive) {
        t.setAttribute("aria-current", "page");
      } else {
        t.removeAttribute("aria-current");
      }
    });
    window.scrollTo(0, 0);
    renderAllViews();
  }

  function updateConnectionBadge() {
    els.statusBadge.classList.remove("status-demo", "status-online", "status-syncing", "status-offline");

    if (state.syncing) {
      els.statusBadge.classList.add("status-syncing");
      els.statusBadgeText.textContent = "Sincronizando…";
      return;
    }

    if (IS_DEMO) {
      els.statusBadge.classList.add("status-demo");
      els.statusBadgeText.textContent = "Modo Demo";
      return;
    }

    if (!navigator.onLine) {
      els.statusBadge.classList.add("status-offline");
      els.statusBadgeText.textContent = "Sin Señal";
      return;
    }

    els.statusBadge.classList.add("status-online");
    els.statusBadgeText.textContent = "En Línea";
  }

  /* ==========================================================================
     VISTA 1: CAJA RÁPIDA (INCLUYE RESERVAS CON FECHA Y ABONO)
     ========================================================================== */
  function initReservationDateInput() {
    const tomorrow = getTomorrowYMD();
    els.inputFechaReserva.min = tomorrow;
    if (!els.inputFechaReserva.value || els.inputFechaReserva.value <= getLocalYMD()) {
      els.inputFechaReserva.value = tomorrow;
    }
    state.caja.fechaEntrega = els.inputFechaReserva.value;
    syncReservationFormUi();
  }

  function syncReservationFormUi() {
    const isReserva = state.caja.tipoProgramacion === "reserva";

    els.scheduleBtns.forEach((b) => {
      const active = b.dataset.schedule === state.caja.tipoProgramacion;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });

    els.reservaPanel.classList.toggle("d-none", !isReserva);
    if (els.reservaPaymentWrap) {
      els.reservaPaymentWrap.classList.toggle("d-none", !isReserva);
    }

    if (isReserva) {
      const tomorrow = getTomorrowYMD();
      els.inputFechaReserva.min = tomorrow;
      if (!els.inputFechaReserva.value || els.inputFechaReserva.value <= getLocalYMD()) {
        els.inputFechaReserva.value = tomorrow;
        state.caja.fechaEntrega = tomorrow;
      }
    }

    els.slotBtns.forEach((b) => {
      const active = b.dataset.hora === state.caja.horaEntrega;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });

    els.paystateBtns.forEach((b) => {
      const active = b.dataset.paystate === state.caja.estadoPago;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });

    els.abonoInputWrap.classList.toggle("d-none", !(isReserva && state.caja.estadoPago === "abono"));
  }

  function syncDeliveryModeUi() {
    const isDelivery = state.caja.tipoEntrega === "delivery";
    els.deliveryModeBtns.forEach((b) => {
      const active = b.dataset.deliveryMode === state.caja.tipoEntrega;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    els.deliveryDetailsWrap.classList.toggle("d-none", !isDelivery);
  }

  function syncNoteToggleUi() {
    els.noteToggleBtns.forEach((b) => {
      const active = (b.dataset.llevaNota === "si") === state.caja.llevaNota;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    els.notaTextoWrap.classList.toggle("d-none", !state.caja.llevaNota);
  }

  function switchCajaSubtab(subtab) {
    state.cajaSubtab = subtab === "pendientes" ? "pendientes" : "nuevo";
    els.cajaSubtabBtns.forEach((b) => {
      const active = b.dataset.cajaSubtab === state.cajaSubtab;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    if (els.cajaSubNuevo) els.cajaSubNuevo.classList.toggle("d-none", state.cajaSubtab !== "nuevo");
    if (els.cajaSubPendientes) els.cajaSubPendientes.classList.toggle("d-none", state.cajaSubtab !== "pendientes");
    if (state.cajaSubtab === "pendientes") {
      renderPendientesPago();
    }
    window.scrollTo(0, 0);
  }

  function syncPaidNowUi() {
    const paid = Boolean(state.caja.yaPago);
    if (els.paidNowBtns) {
      els.paidNowBtns.forEach((b) => {
        const active = (b.dataset.yaPago === "si") === paid;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
    }
    if (els.comprobantePagoWrap) {
      els.comprobantePagoWrap.classList.toggle("d-none", !paid);
    }
    if (els.btnGuardarCopiarText) {
      els.btnGuardarCopiarText.textContent = paid
        ? "✅ GUARDAR Y GENERAR COMANDA OFICIAL"
        : "GUARDAR PRE-ORDEN Y COPIAR COBRO";
    }
  }

  async function handleComprobanteFormChange(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file, 800, 0.72);
      state.caja.comprobantePagoBase64 = compressed.dataUrl;
      els.previewComprobanteImg.src = compressed.dataUrl;
      els.previewComprobanteInfo.textContent = `Capture listo (${compressed.sizeKb} KB)`;
      els.previewComprobanteWrap.classList.remove("d-none");
      els.btnSubirComprobante.classList.add("d-none");
      showToast("Comprobante de pago adjuntado", "success");
    } catch (_) {
      showToast("No se pudo procesar el comprobante", "danger");
    }
  }

  function clearComprobanteForm() {
    state.caja.comprobantePagoBase64 = "";
    if (els.inputComprobantePago) els.inputComprobantePago.value = "";
    if (els.previewComprobanteImg) els.previewComprobanteImg.src = "";
    if (els.previewComprobanteWrap) els.previewComprobanteWrap.classList.add("d-none");
    if (els.btnSubirComprobante) els.btnSubirComprobante.classList.remove("d-none");
  }

  function isOfficialComanda(order) {
    return Boolean(order && order.Numero_Comanda && order.estado !== "por_pagar");
  }

  function getNextComandaNumber() {
    const seqKey = "turka_floreria_cmd_seq_v1";
    let maxNum = Number(localStorage.getItem(seqKey)) || 100;
    state.pedidos.forEach((p) => {
      const m = String(p.Numero_Comanda || "").match(/CMD-(\d+)/i);
      if (m) {
        const n = Number(m[1]);
        if (n > maxNum) maxNum = n;
      }
    });
    const next = maxNum + 1;
    localStorage.setItem(seqKey, String(next));
    return `CMD-${next}`;
  }

  function renderPendientesPago() {
    const pendientes = state.pedidos.filter((p) => p.estado === "por_pagar");
    if (els.cajaPendientesCount) {
      els.cajaPendientesCount.textContent = String(pendientes.length);
    }
    if (!els.pendientesPagoList) return;

    if (pendientes.length === 0) {
      els.pendientesPagoList.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-check2-all text-success"></i>
          <h3>Sin pre-órdenes pendientes de pago</h3>
          <p class="mb-0 small">Todas las pre-órdenes ya fueron cobradas y convertidas en Comandas Oficiales.</p>
        </div>
      `;
      return;
    }

    els.pendientesPagoList.innerHTML = pendientes.map((order) => {
      const tasa = Number(order.Tasa_Dia) || Number(state.tasaBcv.valor) || 52.0;
      const totalBs = Number(order.Total_Bs) > 0 ? Number(order.Total_Bs) : +(Number(order.total || 0) * tasa).toFixed(2);
      const productos = (order.arreglos || []).map((a) => `${a.cantidad > 1 ? `${a.cantidad}× ` : ""}${a.nombre}`).join(" + ");
      const reservaLine = order.es_reserva && order.Fecha_Entrega
        ? `<div class="small fw-bold text-warning-emphasis mb-1"><i class="bi bi-calendar-event me-1"></i>Reserva para ${escapeHtml(formatHumanDate(order.Fecha_Entrega))} (${escapeHtml(order.Hora_Entrega || "Mañana")})</div>`
        : "";

      return `
        <article class="preorden-card">
          <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
            <div>
              <span class="badge-preorden">⏳ PRE-ORDEN • #${escapeHtml(order.id)}</span>
              <h3 class="h6 fw-bold mt-1 mb-0">${escapeHtml(order.cliente)}</h3>
              <div class="small text-muted">${escapeHtml(order.telefono || "S/N")} • ${formatTime(order.fecha_iso)}</div>
            </div>
            <div class="text-end">
              <div class="fw-bold text-success fs-5 lh-1">${formatMoneyUsd(order.total)}</div>
              <div class="small fw-bold text-primary">${formatBs(totalBs)}</div>
            </div>
          </div>

          ${reservaLine}
          <div class="small fw-semibold text-dark mb-1">${escapeHtml(productos)}</div>
          <div class="small text-muted mb-2">${escapeHtml(order.Metodo_Pago || "Pago Móvil")} • ${escapeHtml(order.entrega ? order.entrega.nombre : "")}</div>

          ${order.Comprobante_Pago ? `
            <div class="small text-success fw-bold mb-2">
              <i class="bi bi-check-circle-fill me-1"></i>Capture adjunto
              <button type="button" class="btn btn-link btn-sm p-0 ms-1" data-zoom-src="${escapeAttr(order.Comprobante_Pago)}" data-zoom-title="Comprobante — ${escapeAttr(order.cliente)}">Ver</button>
            </div>
          ` : ""}

          <div class="preorden-actions-top">
            <button type="button" class="btn-pre-secondary" data-pre-copy-id="${escapeAttr(order.id)}">
              <i class="bi bi-whatsapp text-success"></i> Copiar Cobro
            </button>
            <button type="button" class="btn-pre-secondary" data-pre-capture-id="${escapeAttr(order.id)}">
              <i class="bi bi-receipt text-primary"></i> ${order.Comprobante_Pago ? "Cambiar Capture" : "Subir Capture"}
            </button>
          </div>

          <button type="button" class="btn-confirm-comanda" data-pre-confirm-id="${escapeAttr(order.id)}">
            <i class="bi bi-check-circle-fill"></i>
            <span>✅ Confirmar Pago → Generar Comanda</span>
          </button>
        </article>
      `;
    }).join("");

    els.pendientesPagoList.querySelectorAll("[data-pre-copy-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const order = state.pedidos.find((p) => p.id === btn.dataset.preCopyId);
        if (!order) return;
        const ok = await copyToClipboard(buildWhatsAppSummary(order));
        showToast(ok ? "Cobro copiado para WhatsApp 📋" : "No se pudo copiar", ok ? "success" : "warning");
      });
    });

    els.pendientesPagoList.querySelectorAll("[data-pre-capture-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.captureTargetOrderId = btn.dataset.preCaptureId;
        els.inputCapturePendiente.value = "";
        els.inputCapturePendiente.click();
      });
    });

    els.pendientesPagoList.querySelectorAll("[data-pre-confirm-id]").forEach((btn) => {
      btn.addEventListener("click", () => confirmPaymentAndGenerateComanda(btn.dataset.preConfirmId));
    });

    bindZoomButtons(els.pendientesPagoList);
  }

  async function handleCapturePendienteChange(event) {
    const file = event.target.files && event.target.files[0];
    const orderId = state.captureTargetOrderId;
    if (!file || !orderId) return;

    const order = state.pedidos.find((p) => p.id === orderId);
    if (!order) return;

    try {
      const compressed = await compressImageToBase64(file, 800, 0.72);
      order.Comprobante_Pago = compressed.dataUrl;
      saveLocalOrders();
      renderPendientesPago();
      showToast("Comprobante adjuntado. Ahora pulsa Confirmar Pago.", "success");
    } catch (_) {
      showToast("Error al procesar el comprobante", "danger");
    } finally {
      state.captureTargetOrderId = null;
      els.inputCapturePendiente.value = "";
    }
  }

  async function confirmPaymentAndGenerateComanda(orderId) {
    if (!isAdmin()) return;
    const order = state.pedidos.find((p) => p.id === orderId);
    if (!order) return;

    const nowIso = new Date().toISOString();
    if (!order.Numero_Comanda) {
      order.Numero_Comanda = getNextComandaNumber();
    }
    order.estado = "en_armado";
    order.Fecha_Pago = nowIso;

    if (order.es_reserva && (Number(order.Abono) || 0) > 0 && (Number(order.Saldo_Pendiente) || 0) > 0) {
      order.Estado_Pago = "abono";
      order.estado_pago = "abono";
    } else {
      order.Abono = Number(order.total) || 0;
      order.Saldo_Pendiente = 0;
      order.Estado_Pago = "pagado_total";
      order.estado_pago = "pagado_total";
    }

    order.sincronizado = IS_DEMO;
    state.lastGeneratedOrder = order;
    state.ultimoResumenTexto = buildWhatsAppSummary(order);
    saveLocalOrders();
    renderAllViews();

    const destino = isFutureReservation(order) ? "Reservas Pagadas 📅" : "Pizarra de Taller 🔵";
    showToast(`✅ Pago confirmado • Comanda Oficial ${order.Numero_Comanda} enviada a ${destino}`, "success");

    openOrderCartaModal(order);

    if (!IS_DEMO && navigator.onLine) {
      await updateOrderInBackend(order);
    }
  }

  function renderPaymentMethods() {
    const methods = CFG.METODOS_PAGO || [];
    els.gridMetodoPago.innerHTML = methods.map((m) => {
      const active = state.caja.metodoPago === m.id;
      return `
        <button type="button" class="pay-method-btn ${active ? "active" : ""}" data-pay-method="${escapeAttr(m.id)}" aria-pressed="${active}">
          <i class="bi ${escapeHtml(m.icono || "bi-wallet2")}"></i>
          <span>${escapeHtml(m.label)}</span>
        </button>
      `;
    }).join("");

    els.gridMetodoPago.querySelectorAll("[data-pay-method]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.metodoPago = btn.dataset.payMethod;
        if (state.caja.metodoPago !== "Transferencias Externas") {
          state.caja.subMetodoExterno = "";
        }
        renderPaymentMethods();
      });
    });

    const isExternal = state.caja.metodoPago === "Transferencias Externas";
    if (els.subMetodoExternoWrap && els.gridSubMetodoExterno) {
      els.subMetodoExternoWrap.classList.toggle("d-none", !isExternal);
      if (isExternal) {
        const subs = CFG.SUBMETODOS_EXTERNOS || [];
        els.gridSubMetodoExterno.innerHTML = subs.map((s) => {
          const active = state.caja.subMetodoExterno === s.id;
          return `
            <button type="button" class="sub-method-btn ${active ? "active" : ""}" data-sub-method="${escapeAttr(s.id)}" aria-pressed="${active}">
              <i class="bi ${escapeHtml(s.icono || "bi-globe2")}"></i>
              <span>${escapeHtml(s.label)}</span>
            </button>
          `;
        }).join("");

        els.gridSubMetodoExterno.querySelectorAll("[data-sub-method]").forEach((btn) => {
          btn.addEventListener("click", () => {
            state.caja.subMetodoExterno = btn.dataset.subMethod;
            renderPaymentMethods();
          });
        });
      }
    }
  }

  function handleAddCustomExtra() {
    const nombre = els.inputCustomExtraNombre.value.trim();
    const precio = Math.max(0, Number(els.inputCustomExtraPrecio.value) || 0);
    if (!nombre) {
      showToast("Escribe el nombre del producto extra", "warning");
      els.inputCustomExtraNombre.focus();
      return;
    }

    state.caja.customExtras.push({
      id: `custom_${Date.now()}`,
      nombre,
      etiqueta: `+ ${nombre.toUpperCase()}`,
      precio
    });

    els.inputCustomExtraNombre.value = "";
    els.inputCustomExtraPrecio.value = "";
    els.customExtraForm.classList.add("d-none");
    renderCustomExtrasChips();
    updateCajaLiveSummary();
    showToast(`"${nombre}" sumado al pedido`, "success");
  }

  function renderCustomExtrasChips() {
    if (!state.caja.customExtras.length) {
      els.customExtrasChips.classList.add("d-none");
      els.customExtrasChips.innerHTML = "";
      return;
    }
    els.customExtrasChips.classList.remove("d-none");
    els.customExtrasChips.innerHTML = state.caja.customExtras.map((ex, idx) => `
      <span class="custom-extra-chip">
        <span>+ ${escapeHtml(ex.nombre)} (${formatMoney(ex.precio)})</span>
        <button type="button" data-remove-custom-idx="${idx}" aria-label="Quitar ${escapeAttr(ex.nombre)}">×</button>
      </span>
    `).join("");

    els.customExtrasChips.querySelectorAll("[data-remove-custom-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.customExtras.splice(Number(btn.dataset.removeCustomIdx), 1);
        renderCustomExtrasChips();
        updateCajaLiveSummary();
      });
    });
  }

  function findLinkedInventoryForExtra(extra) {
    if (!state.inventario || !state.inventario.length) return null;
    if (extra.inventarioId) {
      const byId = state.inventario.find((i) => i.ID === extra.inventarioId);
      if (byId) return byId;
    }
    const q = normalizeSearchText(extra.nombre);
    return state.inventario.find((i) => normalizeSearchText(i.Nombre).includes(q)) || null;
  }

  function renderCajaCatalogo() {
    // 1. Arreglos / Promos con tarjetas visuales de foto
    els.gridArreglos.innerHTML = state.catalogo.arreglos.map((item) => {
      const qty = state.caja.arreglos[item.id] || 0;
      const isActive = qty > 0;
      const fallbackPhoto = makeDemoBouquetSvg(item.nombre, "#16A34A", "#DCFCE7");
      const fotoSrc = item.foto || fallbackPhoto;
      const refCode = String(item.ref || "").trim().toUpperCase();
      return `
        <div class="promo-card-btn ${isActive ? "active" : ""}" role="button" tabindex="0" data-type="arreglo" data-id="${escapeHtml(item.id)}">
          <div class="promo-card-img-wrap">
            <img src="${escapeAttr(fotoSrc)}" alt="${escapeAttr(item.nombre)}" loading="lazy">
            ${refCode ? `<span class="promo-ref-badge">${escapeHtml(refCode)}</span>` : ""}
            <span class="promo-card-check"><i class="bi bi-check-lg"></i></span>
          </div>
          <div class="promo-card-body">
            <span class="promo-card-name">${escapeHtml(item.nombre)}</span>
            <div class="d-flex align-items-center justify-content-between gap-1">
              <span class="promo-card-price">${formatMoney(item.precio)}</span>
              ${isActive ? `
                <div class="qty-pill" data-qty-wrap="true">
                  <button type="button" class="qty-step-btn" data-qty-action="dec" data-id="${escapeHtml(item.id)}" aria-label="Quitar uno">−</button>
                  <span class="qty-val">${qty}</span>
                  <button type="button" class="qty-step-btn" data-qty-action="inc" data-id="${escapeHtml(item.id)}" aria-label="Agregar uno">+</button>
                </div>
              ` : ""}
            </div>
          </div>
        </div>
      `;
    }).join("");

    // 2. Extras (vinculados visualmente al Inventario si existe stock)
    els.gridExtras.innerHTML = state.catalogo.extras.map((item) => {
      const isActive = state.caja.extras.has(item.id);
      const inv = findLinkedInventoryForExtra(item);
      const isLow = inv && Number(inv.Stock_Actual) <= Number(inv.Stock_Minimo);
      const stockTag = inv
        ? `<span class="extra-stock-tag ${isLow ? "low" : ""}">Stock: ${Number(inv.Stock_Actual)}</span>`
        : "";
      return `
        <button type="button" class="touch-btn extra-btn ${isActive ? "active" : ""}" data-type="extra" data-id="${escapeHtml(item.id)}">
          <span class="tb-check"><i class="bi bi-check-lg"></i></span>
          <i class="bi ${escapeHtml(item.icono || "bi-plus-circle")} tb-icon"></i>
          <span class="tb-name">+ ${escapeHtml(item.nombre)}</span>
          <span class="tb-price">${formatMoney(item.precio)}</span>
          ${stockTag}
        </button>
      `;
    }).join("");

    // 3. Zonas de Delivery
    const deliveryZones = state.catalogo.entregas.filter((d) => d.id !== "retiro_tienda");
    els.gridEntregas.innerHTML = deliveryZones.map((item) => {
      const isActive = state.caja.entregaId === item.id;
      return `
        <button type="button" class="touch-btn delivery-btn ${isActive ? "active" : ""}" data-type="entrega" data-id="${escapeHtml(item.id)}">
          <span class="tb-check"><i class="bi bi-check-lg"></i></span>
          <i class="bi ${escapeHtml(item.icono || "bi-truck")} tb-icon"></i>
          <span class="tb-name">${escapeHtml(item.nombre)}</span>
          <span class="tb-price">${formatMoney(item.precio)}</span>
        </button>
      `;
    }).join("");

    // Listeners táctiles delegados por contenedor
    els.gridArreglos.querySelectorAll('[data-type="arreglo"]').forEach((card) => {
      card.addEventListener("click", (e) => {
        const stepBtn = e.target.closest("[data-qty-action]");
        const id = card.dataset.id;
        if (stepBtn) {
          e.stopPropagation();
          const action = stepBtn.dataset.qtyAction;
          const current = state.caja.arreglos[id] || 0;
          if (action === "inc") {
            state.caja.arreglos[id] = current + 1;
          } else if (current <= 1) {
            delete state.caja.arreglos[id];
          } else {
            state.caja.arreglos[id] = current - 1;
          }
        } else {
          if (state.caja.arreglos[id]) {
            delete state.caja.arreglos[id];
          } else {
            state.caja.arreglos[id] = 1;
          }
        }
        renderCajaCatalogo();
        updateCajaLiveSummary();
      });
    });

    els.gridExtras.querySelectorAll('[data-type="extra"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        if (state.caja.extras.has(id)) {
          state.caja.extras.delete(id);
        } else {
          state.caja.extras.add(id);
        }
        renderCajaCatalogo();
        updateCajaLiveSummary();
      });
    });

    els.gridEntregas.querySelectorAll('[data-type="entrega"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        state.caja.entregaId = btn.dataset.id;
        renderCajaCatalogo();
        updateCajaLiveSummary();
      });
    });
  }

  function calculateCajaTotals() {
    const itemsArreglos = [];
    let total = 0;

    state.catalogo.arreglos.forEach((a) => {
      const qty = state.caja.arreglos[a.id] || 0;
      if (qty > 0) {
        itemsArreglos.push({ id: a.id, nombre: a.nombre, precio: a.precio, cantidad: qty, foto: a.foto || "" });
        total += a.precio * qty;
      }
    });

    const itemsExtras = [];
    state.catalogo.extras.forEach((ex) => {
      if (state.caja.extras.has(ex.id)) {
        itemsExtras.push({ id: ex.id, nombre: ex.nombre, etiqueta: ex.etiqueta, precio: ex.precio });
        total += ex.precio;
      }
    });

    (state.caja.customExtras || []).forEach((cx) => {
      itemsExtras.push({ id: cx.id, nombre: cx.nombre, etiqueta: cx.etiqueta, precio: cx.precio });
      total += Number(cx.precio) || 0;
    });

    let entrega;
    if (state.caja.tipoEntrega === "pickup") {
      entrega = { id: "pickup", nombre: "Pick Up (Retiro)", precio: 0 };
    } else {
      entrega = state.catalogo.entregas.find((d) => d.id === state.caja.entregaId) || state.catalogo.entregas[0];
      if (entrega) {
        total += Number(entrega.precio) || 0;
      }
    }

    return { itemsArreglos, itemsExtras, entrega, total };
  }

  function updateCajaLiveSummary() {
    const { itemsArreglos, itemsExtras, entrega, total } = calculateCajaTotals();
    const tasa = Number(state.tasaBcv.valor) || 0;
    const totalBs = +(total * tasa).toFixed(2);

    els.cajaTotalMonto.textContent = formatMoneyUsd(total);
    if (els.cajaTotalBs) {
      els.cajaTotalBs.textContent = formatBs(totalBs);
    }

    // Actualizar saldo pendiente en vivo si es Reserva con Abono
    if (state.caja.tipoProgramacion === "reserva" && state.caja.estadoPago === "abono") {
      const abono = Math.min(total, Math.max(0, Number(state.caja.montoAbono) || 0));
      const saldo = Math.max(0, +(total - abono).toFixed(2));
      const saldoBs = +(saldo * tasa).toFixed(2);
      els.cajaSaldoPendiente.textContent = `${formatMoney(saldo)} (${formatBs(saldoBs)})`;
    } else if (els.cajaSaldoPendiente) {
      els.cajaSaldoPendiente.textContent = formatMoney(0);
    }

    if (itemsArreglos.length === 0 && itemsExtras.length === 0) {
      els.cajaResumenItems.textContent = "Selecciona un arreglo para empezar";
      return;
    }

    const parts = [];
    if (state.caja.tipoProgramacion === "reserva" && state.caja.fechaEntrega) {
      parts.push(`📅 ${formatHumanDate(state.caja.fechaEntrega)}`);
    }
    itemsArreglos.forEach((a) => parts.push(a.cantidad > 1 ? `${a.cantidad}x ${a.nombre}` : a.nombre));
    itemsExtras.forEach((e) => parts.push(`+ ${e.nombre}`));
    if (entrega) parts.push(entrega.nombre);
    els.cajaResumenItems.textContent = parts.join(" • ");
  }

  async function handleReferencePhotoChange(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    await processReferencePhotoFile(file);
  }

  async function processReferencePhotoFile(file) {
    try {
      const compressed = await compressImageToBase64(file, 800, 0.74);
      state.caja.fotoReferenciaBase64 = compressed.dataUrl;
      els.previewFotoRefImg.src = compressed.dataUrl;
      els.previewFotoRefInfo.textContent = `Comprimida: ${compressed.sizeKb} KB (${compressed.width}×${compressed.height}px)`;
      els.previewFotoRefWrap.classList.remove("d-none");
      els.btnSubirFotoRef.classList.add("d-none");
      showToast("Foto de promo lista y comprimida", "success");
    } catch (err) {
      console.error(err);
      showToast("No se pudo procesar la imagen seleccionada", "danger");
    }
  }

  function clearReferencePhoto() {
    state.caja.fotoReferenciaBase64 = "";
    els.inputFotoRef.value = "";
    els.previewFotoRefImg.src = "";
    els.previewFotoRefWrap.classList.add("d-none");
    els.btnSubirFotoRef.classList.remove("d-none");
  }

  async function handleSaveAndCopyOrder() {
    const { itemsArreglos, itemsExtras, entrega, total } = calculateCajaTotals();
    const cliente = els.inputCliente.value.trim();
    const telefono = els.inputTelefono.value.trim();
    const isDelivery = state.caja.tipoEntrega === "delivery";
    const receptor = isDelivery ? els.inputReceptor.value.trim() : "";
    const rawDireccion = isDelivery ? els.inputDireccion.value.trim() : "Pick Up (Retiro en tienda)";
    const linkUbicacion = isDelivery ? extractLocationUrl(rawDireccion) : "";
    const referenciaAdicional = isDelivery ? els.inputReferenciaAdicional.value.trim() : "";
    const direccion = rawDireccion;
    const llevaNota = state.caja.llevaNota;
    const dedicatoria = llevaNota ? (els.inputDedicatoria.value.trim() || "Sin nota") : "Sin nota";

    if (!cliente) {
      showToast("Escribe el nombre y apellido del cliente", "warning");
      els.inputCliente.focus();
      return;
    }
    if (!telefono) {
      showToast("Escribe el número de teléfono del cliente", "warning");
      els.inputTelefono.focus();
      return;
    }
    if (itemsArreglos.length === 0 && !state.caja.fotoReferenciaBase64 && itemsExtras.length === 0) {
      showToast("Selecciona una promo o sube una foto del pedido", "warning");
      return;
    }
    if (isDelivery && !receptor) {
      showToast("Indica nombre y teléfono de quien recibe el delivery", "warning");
      els.inputReceptor.focus();
      return;
    }
    if (isDelivery && !direccion) {
      showToast("Escribe la dirección exacta / referencia para el delivery", "warning");
      els.inputDireccion.focus();
      return;
    }
    if (state.caja.metodoPago === "Transferencias Externas" && !state.caja.subMetodoExterno) {
      showToast("Selecciona Binance, Zelle o PayPal en Transferencias Externas", "warning");
      return;
    }

    const metodoPagoExacto = state.caja.metodoPago === "Transferencias Externas"
      ? `Transferencias Externas - ${state.caja.subMetodoExterno}`
      : (state.caja.metodoPago || "Pago Móvil");
    const tasaDia = Number(state.tasaBcv.valor) || Number(CFG.DEFAULT_TASA_BCV) || 52.0;
    const totalBs = +(total * tasaDia).toFixed(2);

    const esReserva = state.caja.tipoProgramacion === "reserva";
    const yaPago = Boolean(state.caja.yaPago);
    const todayYmd = getLocalYMD();
    let fechaProgramada = todayYmd;
    let horaEntrega = "Hoy";
    let estadoPago = yaPago ? "pagado_total" : "por_pagar";
    let abono = yaPago ? total : 0;
    let saldoPendiente = yaPago ? 0 : total;
    let estadoInicial = yaPago ? "en_armado" : "por_pagar";

    if (esReserva) {
      fechaProgramada = els.inputFechaReserva.value || state.caja.fechaEntrega;
      if (!fechaProgramada || fechaProgramada <= todayYmd) {
        showToast("Elige una fecha futura (a partir de mañana) para la reserva", "warning");
        els.inputFechaReserva.focus();
        return;
      }

      horaEntrega = state.caja.horaEntrega || "Mañana";
      estadoPago = yaPago ? (state.caja.estadoPago === "por_pagar" ? "pagado_total" : state.caja.estadoPago) : "por_pagar";

      if (!yaPago || estadoPago === "por_pagar") {
        abono = 0;
        saldoPendiente = total;
        estadoPago = "por_pagar";
        estadoInicial = "por_pagar";
      } else if (estadoPago === "pagado_total") {
        abono = total;
        saldoPendiente = 0;
        estadoInicial = "en_armado";
      } else if (estadoPago === "abono") {
        const rawAbono = Number(els.inputMontoAbono.value) || 0;
        if (rawAbono <= 0) {
          showToast("Ingresa el monto del abono recibido", "warning");
          els.inputMontoAbono.focus();
          return;
        }
        abono = Math.min(total, +rawAbono.toFixed(2));
        saldoPendiente = Math.max(0, +(total - abono).toFixed(2));
        estadoPago = saldoPendiente === 0 ? "pagado_total" : "abono";
        estadoInicial = "en_armado";
      }
    }

    els.btnGuardarCopiar.disabled = true;

    const nowIso = new Date().toISOString();
    const esComandaOficial = estadoInicial !== "por_pagar";
    const numeroComanda = esComandaOficial ? getNextComandaNumber() : "";
    const orderId = esComandaOficial ? numeroComanda : generatePreOrderId();

    // Si no subió foto manual, usar automáticamente la foto de la tarjeta de promo elegida
    const promoFoto = itemsArreglos.find((a) => a.foto)?.foto || "";
    const fotoFinal = state.caja.fotoReferenciaBase64 || promoFoto;
    const arreglosLimpios = itemsArreglos.length > 0
      ? itemsArreglos.map(({ id, nombre, precio, cantidad }) => {
          const catItem = state.catalogo.arreglos.find((a) => a.id === id);
          return { id, ref: (catItem && catItem.ref) || "", nombre, precio, cantidad };
        })
      : [{ id: "promo_foto", ref: "", nombre: "Pedido según foto", precio: 0, cantidad: 1 }];

    const nuevoPedido = {
      id: orderId,
      Numero_Comanda: numeroComanda,
      Estado_Pago: estadoPago,
      Fecha_Pago: esComandaOficial ? nowIso : "",
      Comprobante_Pago: esComandaOficial ? (state.caja.comprobantePagoBase64 || "") : "",
      fecha_iso: nowIso,
      cliente,
      telefono,
      direccion,
      Link_Ubicacion: linkUbicacion,
      Referencia_Adicional: referenciaAdicional,
      dedicatoria,
      Lleva_Nota: llevaNota && dedicatoria !== "Sin nota",
      Tipo_Entrega: state.caja.tipoEntrega,
      Receptor: receptor,
      Metodo_Pago: metodoPagoExacto,
      Submetodo_Pago: state.caja.subMetodoExterno || "",
      Tasa_Dia: tasaDia,
      Total_Bs: totalBs,
      origen: state.caja.origen,
      arreglos: arreglosLimpios,
      extras: itemsExtras,
      entrega: entrega || { id: "pickup", nombre: "Pick Up (Retiro)", precio: 0 },
      total,
      estado: estadoInicial,
      es_reserva: esReserva,
      Fecha_Entrega: fechaProgramada,
      Hora_Entrega: horaEntrega,
      Abono: abono,
      Saldo_Pendiente: saldoPendiente,
      estado_pago: estadoPago,
      foto_referencia: fotoFinal,
      foto_entrega: "",
      sincronizado: IS_DEMO
    };

    // 1. Guardar inmediatamente en respaldo local (pedido + cliente frecuente)
    state.pedidos.unshift(nuevoPedido);
    saveLocalOrders();
    upsertLocalClient(nuevoPedido);

    // 2. Generar y copiar mensaje de WhatsApp
    const resumenWhatsApp = buildWhatsAppSummary(nuevoPedido);
    state.ultimoResumenTexto = resumenWhatsApp;
    els.btnCopiarUltimo.classList.remove("d-none");
    const copied = await copyToClipboard(resumenWhatsApp);

    // 3. Enviar a Google Apps Script si hay API_URL configurada
    let backendSynced = false;
    if (!IS_DEMO && navigator.onLine) {
      backendSynced = await postOrderToBackend(nuevoPedido);
    }

    // 4. Actualizar UI y limpiar formulario
    state.lastGeneratedOrder = nuevoPedido;
    renderAllViews();
    resetCajaForm();
    els.btnGuardarCopiar.disabled = false;

    if (esComandaOficial) {
      showToast(`✅ Pago confirmado • Comanda Oficial ${numeroComanda} generada`, "success");
      openOrderCartaModal(nuevoPedido);
    } else {
      const preMsg = copied
        ? `⏳ Pre-Orden #${orderId} guardada en Pendientes de Pago y cobro copiado`
        : `⏳ Pre-Orden #${orderId} guardada en Pendientes de Pago`;
      showToast(preMsg, "success");
    }
  }

  function buildWhatsAppSummary(order) {
    const lineasProductos = order.arreglos.map((a) =>
      `• ${a.cantidad > 1 ? `${a.cantidad}x ` : ""}${a.nombre} (${formatMoney(a.precio * a.cantidad)})`
    );
    order.extras.forEach((e) => {
      lineasProductos.push(`• + ${e.nombre} (${formatMoney(e.precio)})`);
    });
    if (order.entrega) {
      lineasProductos.push(`• ${order.entrega.nombre} (${formatMoney(order.entrega.precio)})`);
    }

    const titulo = order.es_reserva
      ? `📅 *RESERVA PROGRAMADA — FLORERÍA ${CFG.BRAND_NAME}* 🌸`
      : `🌸 *RESUMEN DE PEDIDO — FLORERÍA ${CFG.BRAND_NAME}* 🌸`;

    const lineasReserva = [];
    if (order.es_reserva && order.Fecha_Entrega) {
      lineasReserva.push(`📅 *Fecha de entrega:* ${formatHumanDate(order.Fecha_Entrega)} (${order.Hora_Entrega || "Mañana"})`);
    }

    const lineasEntrega = order.Tipo_Entrega === "pickup"
      ? [`🛍️ *Entrega:* Pick Up (Retiro en tienda)`]
      : [
          `🚚 *Entrega:* ${order.entrega ? order.entrega.nombre : "Delivery"}`,
          ...(order.Receptor ? [`👤 *Recibe:* ${order.Receptor}`] : []),
          `📍 *Dirección / Ubicación:* ${order.Link_Ubicacion || order.direccion}`,
          ...(order.Referencia_Adicional ? [`🏠 *Referencia:* ${order.Referencia_Adicional}`] : [])
        ];

    const tasa = Number(order.Tasa_Dia) || Number(state.tasaBcv.valor) || 52.0;
    const totalBs = order.Total_Bs !== undefined && Number(order.Total_Bs) > 0
      ? Number(order.Total_Bs)
      : +(Number(order.total || 0) * tasa).toFixed(2);
    const resaltarBs = isBsPaymentMethod(order.Metodo_Pago);

    const lineasPago = [`💳 *Método de pago:* ${order.Metodo_Pago || "Pago Móvil"}`];
    if (resaltarBs) {
      lineasPago.push(`💵 *TOTAL A PAGAR EN BOLÍVARES: ${formatBs(totalBs)}*`);
      lineasPago.push(`_(Ref: ${formatMoneyUsd(order.total)} • Tasa BDV/BCV: ${formatRateNum(tasa)} Bs/$)_`);
    } else {
      lineasPago.push(`💵 *TOTAL A PAGAR: ${formatMoneyUsd(order.total)}*`);
      lineasPago.push(`_(Ref: ${formatBs(totalBs)} • Tasa BDV/BCV: ${formatRateNum(tasa)} Bs/$)_`);
    }

    if (order.es_reserva) {
      if ((Number(order.Saldo_Pendiente) || 0) <= 0) {
        lineasPago.push(`✅ *Estado de pago:* PAGADO TOTAL`);
      } else if ((Number(order.Abono) || 0) > 0) {
        const saldoBs = +(Number(order.Saldo_Pendiente) * tasa).toFixed(2);
        lineasPago.push(`✅ *Monto abonado:* ${formatMoney(order.Abono)}`);
        lineasPago.push(`⚠️ *Saldo pendiente:* ${resaltarBs ? `${formatBs(saldoBs)} (${formatMoney(order.Saldo_Pendiente)})` : `${formatMoney(order.Saldo_Pendiente)} (${formatBs(saldoBs)})`}`);
      } else {
        const saldoBs = +(Number(order.Saldo_Pendiente) * tasa).toFixed(2);
        lineasPago.push(`⚠️ *Saldo pendiente por pagar:* ${resaltarBs ? `${formatBs(saldoBs)} (${formatMoney(order.Saldo_Pendiente)})` : `${formatMoney(order.Saldo_Pendiente)} (${formatBs(saldoBs)})`}`);
      }
    }

    const notaTexto = order.Lleva_Nota ? `"${order.dedicatoria}"` : "Sin nota";
    const incluirDatosBancarios = (!order.es_reserva || (Number(order.Saldo_Pendiente) || 0) > 0) && order.Metodo_Pago !== "Efectivo";

    const bloques = [
      titulo,
      `Pedido: *#${order.id}*`,
      `Cliente: *${order.cliente}* (${order.telefono || "S/N"})`,
      ...lineasReserva,
      ``,
      `💐 *Detalle:*`,
      ...lineasProductos,
      ``,
      `💌 *Nota:* ${notaTexto}`,
      ...lineasEntrega,
      ``,
      ...lineasPago
    ];

    if (incluirDatosBancarios) {
      bloques.push(``, CFG.BANK_INFO_PLACEHOLDER);
    } else {
      bloques.push(``, `💐 ¡Gracias por comprar en Florería ${CFG.BRAND_NAME}!`);
    }

    return bloques.join("\n");
  }

  function resetCajaForm() {
    state.caja.tipoProgramacion = "hoy";
    state.caja.fechaEntrega = getTomorrowYMD();
    state.caja.horaEntrega = "Mañana";
    state.caja.estadoPago = "pagado_total";
    state.caja.montoAbono = 0;
    state.caja.tipoEntrega = "delivery";
    state.caja.metodoPago = "Pago Móvil";
    state.caja.subMetodoExterno = "";
    state.caja.yaPago = false;
    clearComprobanteForm();
    state.caja.llevaNota = false;
    state.caja.arreglos = {};
    state.caja.extras.clear();
    state.caja.customExtras = [];
    state.caja.entregaId = "delivery_centro";
    state.caja.origen = "Estado WhatsApp";
    clearReferencePhoto();

    els.inputFechaReserva.value = state.caja.fechaEntrega;
    els.inputMontoAbono.value = "";
    els.inputReceptor.value = "";
    if (els.inputReferenciaAdicional) els.inputReferenciaAdicional.value = "";
    if (els.mapsLinkDetectedPill) els.mapsLinkDetectedPill.classList.add("d-none");
    els.inputCustomExtraNombre.value = "";
    els.inputCustomExtraPrecio.value = "";
    els.customExtraForm.classList.add("d-none");
    if (els.waParseNotice) els.waParseNotice.classList.add("d-none");
    clearSelectedClientFields();
    els.inputDedicatoria.value = "";

    document.querySelectorAll(".origin-btn").forEach((b) => {
      const isDefault = b.dataset.origen === "Estado WhatsApp";
      b.classList.toggle("active", isDefault);
      b.setAttribute("aria-pressed", String(isDefault));
    });

    syncReservationFormUi();
    syncDeliveryModeUi();
    syncNoteToggleUi();
    syncPaidNowUi();
    renderPaymentMethods();
    renderCustomExtrasChips();
    renderCajaCatalogo();
    updateCajaLiveSummary();
  }

  /* ==========================================================================
     ENLACES DE UBICACIÓN (GOOGLE MAPS / WAZE)
     ========================================================================== */
  function extractLocationUrl(text) {
    if (!text) return "";
    const matches = String(text).match(/https?:\/\/[^\s<>"']+/gi);
    if (!matches) return "";
    for (const rawUrl of matches) {
      const cleaned = rawUrl.replace(/[.,;)\]]+$/, "");
      const lower = cleaned.toLowerCase();
      if (
        lower.includes("maps.google.") ||
        lower.includes("google.com/maps") ||
        lower.includes("goo.gl/maps") ||
        lower.includes("maps.app.goo.gl") ||
        lower.includes("waze.com")
      ) {
        return cleaned;
      }
    }
    return "";
  }

  function updateMapsLinkBadgeUi() {
    if (!els.mapsLinkDetectedPill) return;
    const found = Boolean(extractLocationUrl(els.inputDireccion.value));
    els.mapsLinkDetectedPill.classList.toggle("d-none", !found);
  }

  async function handlePasteMapsLink() {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = (await navigator.clipboard.readText()).trim();
        if (text) {
          const url = extractLocationUrl(text);
          els.inputDireccion.value = url || text;
          updateMapsLinkBadgeUi();
          showToast(url ? "Link de ubicación pegado correctamente 📍" : "Texto pegado en dirección", "success");
          return;
        }
      }
    } catch (_) {
      // Fallback manual
    }
    els.inputDireccion.focus();
    showToast("Mantén presionado el campo Dirección y toca Pegar", "info");
  }

  /* ==========================================================================
     WHATSAPP: PLANTILLA, LECTOR INTELIGENTE (PARSER) Y CARTA DEL PEDIDO
     ========================================================================== */
  async function handleCopyClientTemplate() {
    const ok = await copyToClipboard(WHATSAPP_CLIENT_TEMPLATE);
    showToast(
      ok ? "Plantilla copiada. Pégala en el WhatsApp del cliente 📋" : "No se pudo copiar automáticamente",
      ok ? "success" : "warning"
    );
  }

  function openPegarWaModal() {
    if (!isAdmin()) return;
    els.inputPegarWaTexto.value = "";
    if (window.bootstrap && window.bootstrap.Modal) {
      window.bootstrap.Modal.getOrCreateInstance(els.pegarWaModalEl).show();
    }
    setTimeout(() => els.inputPegarWaTexto.focus(), 200);
  }

  async function handlePasteFromClipboardToModal() {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          els.inputPegarWaTexto.value = text;
          showToast("Texto pegado desde el portapapeles", "success");
          return;
        }
      }
      showToast("Mantén presionado el cuadro y toca Pegar", "info");
      els.inputPegarWaTexto.focus();
    } catch (_) {
      showToast("Mantén presionado el cuadro y toca Pegar", "info");
      els.inputPegarWaTexto.focus();
    }
  }

  function handleReadAndFillWhatsAppOrder() {
    const raw = els.inputPegarWaTexto.value.trim();
    if (!raw) {
      showToast("Pega primero el mensaje de WhatsApp del cliente", "warning");
      els.inputPegarWaTexto.focus();
      return;
    }

    const parsed = parseWhatsAppOrderText(raw);
    const report = applyParsedWhatsAppOrder(parsed);

    if (window.bootstrap && window.bootstrap.Modal) {
      const m = window.bootstrap.Modal.getInstance(els.pegarWaModalEl);
      if (m) m.hide();
    }

    const warningsHtml = report.warnings.length
      ? `<div class="mt-1 text-warning-emphasis">${report.warnings.map((w) => `• ${escapeHtml(w)}`).join("<br>")}</div>`
      : `<div class="mt-1">Revisa los datos, sube la foto si aplica y pulsa <strong>GUARDAR Y GENERAR ORDEN</strong>.</div>`;

    els.waParseNoticeText.innerHTML = `
      <div><strong>Autollenado inteligente:</strong> ${report.filledCount} campo${report.filledCount === 1 ? "" : "s"} detectado${report.filledCount === 1 ? "" : "s"}.</div>
      ${warningsHtml}
    `;
    els.waParseNotice.classList.remove("d-none");
    window.scrollTo(0, 0);
    showToast(`Orden autocompletada (${report.filledCount} campos)`, "success");
  }

  function parseWhatsAppOrderText(rawText) {
    const result = {
      nombre: "",
      telefono: "",
      pedido: "",
      extras: "",
      tipoEntrega: "",
      receptor: "",
      direccion: "",
      linkUbicacion: "",
      referenciaAdicional: "",
      fecha: "",
      metodoPago: "",
      llevaNota: "",
      notaTexto: ""
    };

    // Extraer cualquier enlace de Google Maps / Waze del mensaje completo sin romper el resto
    const globalLocUrl = extractLocationUrl(rawText);
    if (globalLocUrl) {
      result.linkUbicacion = globalLocUrl;
    }

    const lines = String(rawText || "").split(/\r?\n/);
    let lastField = null;

    const detectFieldKey = (rawLabel) => {
      const clean = normalizeSearchText(rawLabel)
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      if (!clean) return null;
      if (clean.includes("quien recibe") || clean.includes("recibe") || clean.includes("receptor") || clean.includes("destinatario")) {
        return "receptor";
      }
      if (clean.includes("nombre") || clean.includes("cliente")) return "nombre";
      if (clean.includes("telefono") || clean.includes("celular") || clean.includes("whatsapp") && !clean.includes("ubicacion") && !clean.includes("direccion") || clean.includes("numero")) {
        return "telefono";
      }
      if (clean.includes("referencia adicional")) return "referenciaAdicional";
      if (clean.includes("direccion") || clean.includes("ubicacion") || clean.includes("maps") || clean.includes("waze")) {
        return "direccion";
      }
      if (clean.includes("pedido") || clean.includes("codigo") || (clean.includes("referencia") && !clean.includes("direccion")) || clean.includes("promo") || clean.includes("arreglo") || clean.includes("ramo") || clean === "ref") {
        return "pedido";
      }
      if (clean.includes("agregar") || clean.includes("algo mas") || clean.includes("extra") || clean.includes("adicional")) {
        return "extras";
      }
      if (clean.includes("fecha") || clean.includes("para cuando")) return "fecha";
      if (clean.includes("delivery o pick") || clean.includes("pick up") || clean.includes("pickup") || clean.includes("tipo de entrega") || clean === "entrega") {
        return "tipoEntrega";
      }
      if (clean.includes("metodo de pago") || clean.includes("como paga") || clean.includes("pago")) {
        return "metodoPago";
      }
      if (clean.includes("que quieres que diga") || clean.includes("que quiere que diga") || clean.includes("dedicatoria") || clean.includes("mensaje de la nota") || clean.includes("texto de la nota")) {
        return "notaTexto";
      }
      if (clean.includes("lleva nota") || clean === "nota") {
        return "llevaNota";
      }
      return null;
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      const normLine = normalizeSearchText(line);
      if (normLine.includes("pedido turka")) {
        lastField = null;
        continue;
      }

      // Si la línea es únicamente una URL de Maps/Waze (ej. pin enviado aparte), no la confundas con "label: value"
      const lineOnlyUrl = extractLocationUrl(line);
      if (lineOnlyUrl && line.replace(lineOnlyUrl, "").trim() === "") {
        result.linkUbicacion = lineOnlyUrl;
        lastField = null;
        continue;
      }

      const colonIdx = line.indexOf(":");
      if (colonIdx > 0) {
        const labelPart = line.slice(0, colonIdx);
        const valuePart = line.slice(colonIdx + 1).trim();
        const fieldKey = detectFieldKey(labelPart);
        if (fieldKey) {
          if (valuePart) {
            result[fieldKey] = result[fieldKey] ? `${result[fieldKey]} ${valuePart}` : valuePart;
          }
          lastField = fieldKey;
          continue;
        }
      }

      // Continuación de línea (ej: nota dedicatoria o dirección en 2 líneas)
      if (lastField && (lastField === "notaTexto" || lastField === "direccion" || lastField === "pedido")) {
        result[lastField] = result[lastField] ? `${result[lastField]}\n${line}` : line;
      }
    }

    return result;
  }

  function isNegativeAnswer(val) {
    const clean = normalizeSearchText(val).replace(/[^a-z0-9\s]/g, "").trim();
    return !clean || ["no", "nada", "ninguno", "ninguna", "na", "sin", "no gracias", "nope"].includes(clean);
  }

  function parseSpanishFutureDate(rawVal) {
    const clean = normalizeSearchText(rawVal).trim();
    if (!clean) return { ymd: "", slot: "" };

    let slot = "";
    if (clean.includes("mediodia") || clean.includes("medio dia")) slot = "Mediodía";
    else if (clean.includes("tarde") || clean.includes("pm")) slot = "Tarde";
    else if (clean.includes("am") || (clean.includes("manana") && /\d/.test(clean))) slot = "Mañana";

    if (clean.includes("hoy") || clean.includes("today")) {
      return { ymd: getLocalYMD(), slot };
    }

    // "mañana" sin número de día -> fecha de mañana
    if (clean.includes("manana") && !/\d/.test(clean)) {
      return { ymd: getTomorrowYMD(), slot: slot || "Mañana" };
    }

    const now = new Date();
    const curYear = now.getFullYear();

    // Formato ISO YYYY-MM-DD
    const isoMatch = clean.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]);
      const d = Number(isoMatch[3]);
      return { ymd: buildValidYmd(y, m, d), slot };
    }

    // Formato DD/MM/YYYY o DD-MM-YYYY o DD/MM
    const dmyMatch = clean.match(/\b(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?\b/);
    if (dmyMatch) {
      const d = Number(dmyMatch[1]);
      const m = Number(dmyMatch[2]);
      let y = dmyMatch[3] ? Number(dmyMatch[3]) : curYear;
      if (y < 100) y += 2000;
      let ymd = buildValidYmd(y, m, d);
      if (!dmyMatch[3] && ymd && ymd < getLocalYMD()) {
        ymd = buildValidYmd(curYear + 1, m, d);
      }
      return { ymd, slot };
    }

    // Formato texto en español: "20 de diciembre", "24 dic", "sabado 19 diciembre"
    const months = {
      ene: 1, enero: 1,
      feb: 2, febrero: 2,
      mar: 3, marzo: 3,
      abr: 4, abril: 4,
      may: 5, mayo: 5,
      jun: 6, junio: 6,
      jul: 7, julio: 7,
      ago: 8, agosto: 8,
      sep: 9, sept: 9, septiembre: 9,
      oct: 10, octubre: 10,
      nov: 11, noviembre: 11,
      dic: 12, diciembre: 12
    };
    const textDateMatch = clean.match(/\b(\d{1,2})\s*(?:de\s*)?([a-z]{3,10})(?:\s*(?:de\s*|del\s*)?(20\d{2}))?\b/);
    if (textDateMatch && months[textDateMatch[2]]) {
      const d = Number(textDateMatch[1]);
      const m = months[textDateMatch[2]];
      let y = textDateMatch[3] ? Number(textDateMatch[3]) : curYear;
      let ymd = buildValidYmd(y, m, d);
      if (!textDateMatch[3] && ymd && ymd < getLocalYMD()) {
        ymd = buildValidYmd(curYear + 1, m, d);
      }
      return { ymd, slot };
    }

    return { ymd: "", slot };
  }

  function buildValidYmd(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return "";
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return "";
    return getLocalYMD(dt);
  }

  function applyParsedWhatsAppOrder(parsed) {
    resetCajaForm();
    let filledCount = 0;
    const warnings = [];

    // 1. Cliente y Teléfono (+ detección de cliente frecuente)
    if (parsed.nombre) {
      els.inputCliente.value = parsed.nombre.trim();
      filledCount += 1;
    }
    if (parsed.telefono) {
      els.inputTelefono.value = parsed.telefono.trim();
      filledCount += 1;
    }

    const phoneDigits = normalizePhoneDigits(parsed.telefono);
    const nameNorm = normalizeSearchText(parsed.nombre);
    const existingClient = state.clientes.find((c) => {
      const cDigits = normalizePhoneDigits(c.Telefono);
      if (phoneDigits.length >= 6 && cDigits && cDigits === phoneDigits) return true;
      if (!phoneDigits && nameNorm && normalizeSearchText(c.Nombre) === nameNorm) return true;
      return false;
    });
    if (existingClient) {
      state.selectedFrequentClient = existingClient;
      if (!els.inputCliente.value && existingClient.Nombre) els.inputCliente.value = existingClient.Nombre;
      if (!els.inputTelefono.value && existingClient.Telefono) els.inputTelefono.value = existingClient.Telefono;
      if (!parsed.direccion && existingClient.Direccion) els.inputDireccion.value = existingClient.Direccion;
      const totalCompras = Number(existingClient.Total_Pedidos) || 1;
      els.frequentClientBadgeText.textContent = `Cliente frecuente (#${totalCompras} compra${totalCompras === 1 ? "" : "s"})`;
      els.frequentClientBanner.classList.remove("d-none");
    }

    // 2. Pedido / Promo -> primero coincidencia exacta por código REF (ej. TK-01, PROMO-1), luego por nombre
    if (parsed.pedido && !isNegativeAnswer(parsed.pedido)) {
      const pNorm = normalizeSearchText(parsed.pedido);
      const pCompact = pNorm.replace(/[^a-z0-9]/g, "");
      const qtyMatch = pNorm.match(/^(\d+)\s*(?:x\s*)?/);
      const qty = qtyMatch ? Math.max(1, Math.min(20, Number(qtyMatch[1]))) : 1;

      // 2a. Búsqueda exacta por código REF (con o sin guión/espacios)
      let matchedPromo = state.catalogo.arreglos.find((a) => {
        const refNorm = normalizeSearchText(a.ref || "").trim();
        if (!refNorm) return false;
        const refCompact = refNorm.replace(/[^a-z0-9]/g, "");
        return pNorm.includes(refNorm) || (refCompact.length >= 3 && pCompact.includes(refCompact));
      });

      // 2b. Si no coincidió por REF, buscar por nombre o palabras clave
      if (!matchedPromo) {
        matchedPromo = state.catalogo.arreglos.find((a) => pNorm.includes(normalizeSearchText(a.nombre)));
      }
      if (!matchedPromo) {
        if (pNorm.includes("girasol")) matchedPromo = state.catalogo.arreglos.find((a) => a.id === "caja_girasoles");
        else if (pNorm.includes("rosa")) matchedPromo = state.catalogo.arreglos.find((a) => a.id === "ramo_12_rosas");
        else if (pNorm.includes("especial") || pNorm.includes("premium")) matchedPromo = state.catalogo.arreglos.find((a) => a.id === "arreglo_especial");
        else if (pNorm.includes("promo") || pNorm.includes("estado")) matchedPromo = state.catalogo.arreglos.find((a) => a.id === "promo_estado");
      }

      if (matchedPromo) {
        state.caja.arreglos[matchedPromo.id] = qty;
        filledCount += 1;
      } else {
        // Pedido personalizado no listado en la cuadrícula: lo agrega y avisa para confirmar precio/foto
        const priceMatch = parsed.pedido.match(/\$\s*(\d+(?:[.,]\d+)?)/);
        const parsedPrice = priceMatch ? Number(priceMatch[1].replace(",", ".")) : 0;
        const cleanLabel = parsed.pedido.replace(/\$\s*\d+(?:[.,]\d+)?/g, "").trim();
        state.caja.customExtras.push({
          id: `wa_pedido_${Date.now()}`,
          nombre: cleanLabel,
          etiqueta: `+ ${cleanLabel.toUpperCase()}`,
          precio: parsedPrice
        });
        filledCount += 1;
        warnings.push(`Pedido personalizado detectado ("${cleanLabel}"): revisa el precio o sube foto de referencia.`);
      }
    } else {
      warnings.push("No se detectó la promo/arreglo. Toca una tarjeta visual o sube la foto.");
    }

    // 3. Extras / Algo más
    if (parsed.extras && !isNegativeAnswer(parsed.extras)) {
      const eNorm = normalizeSearchText(parsed.extras);
      let anyExtraMatched = false;

      const extraKeywords = [
        { id: "extra_chocolates", keys: ["chocolate", "ferrero", "bombon"] },
        { id: "extra_globo", keys: ["globo", "burbuja", "helio"] },
        { id: "extra_peluche", keys: ["peluche", "oso", "osito"] },
        { id: "extra_tarjeta", keys: ["tarjeta"] }
      ];

      let leftoverText = parsed.extras;
      extraKeywords.forEach((ek) => {
        if (ek.keys.some((k) => eNorm.includes(k))) {
          state.caja.extras.add(ek.id);
          anyExtraMatched = true;
          ek.keys.forEach((k) => {
            leftoverText = leftoverText.replace(new RegExp(k + "s?", "ig"), "");
          });
        }
      });

      // Si mencionó algún otro producto fuera de los 4 botones rápidos, añadirlo a productos adicionales
      const cleanedLeftover = leftoverText
        .replace(/[,+•/]+/g, " ")
        .replace(/\b(y|con|un|una|unos|unas|de|extra|mas|más)\b/ig, " ")
        .replace(/\s+/g, " ")
        .trim();

      if (cleanedLeftover.length >= 3 && !isNegativeAnswer(cleanedLeftover)) {
        const pMatch = cleanedLeftover.match(/\$\s*(\d+(?:[.,]\d+)?)/);
        const precio = pMatch ? Number(pMatch[1].replace(",", ".")) : 0;
        const label = cleanedLeftover.replace(/\$\s*\d+(?:[.,]\d+)?/g, "").trim();
        if (label) {
          state.caja.customExtras.push({
            id: `wa_extra_${Date.now()}`,
            nombre: label,
            etiqueta: `+ ${label.toUpperCase()}`,
            precio
          });
          anyExtraMatched = true;
          if (precio === 0) {
            warnings.push(`Extra adicional "${label}" agregado con $0: ajusta su precio si aplica.`);
          }
        }
      }

      if (anyExtraMatched) filledCount += 1;
    }

    // 4. Tipo de Entrega (Delivery vs Pick Up), Receptor y Dirección
    const entregaNorm = normalizeSearchText(parsed.tipoEntrega);
    if (entregaNorm.includes("pick") || entregaNorm.includes("retir") || entregaNorm.includes("tienda") || entregaNorm.includes("local")) {
      state.caja.tipoEntrega = "pickup";
      filledCount += 1;
    } else if (entregaNorm.includes("delivery") || entregaNorm.includes("envio") || entregaNorm.includes("domicilio") || parsed.direccion || parsed.receptor) {
      state.caja.tipoEntrega = "delivery";
      if (entregaNorm) filledCount += 1;
    }

    if (parsed.receptor && !isNegativeAnswer(parsed.receptor)) {
      els.inputReceptor.value = parsed.receptor.trim();
      filledCount += 1;
    }

    // Dirección y/o enlace directo de Maps/Waze + Referencia adicional
    if (parsed.linkUbicacion) {
      els.inputDireccion.value = parsed.linkUbicacion;
      updateMapsLinkBadgeUi();
      if (state.caja.tipoEntrega !== "pickup") {
        state.caja.tipoEntrega = "delivery";
      }
      filledCount += 1;

      // Si además escribió detalles junto al link en la línea de dirección, colocarlos en Referencia adicional
      const extraTextDir = (parsed.direccion || "")
        .replace(parsed.linkUbicacion, "")
        .replace(/^[\s\-–:,]+|[\s\-–:,]+$/g, "")
        .trim();
      const combinedRef = [parsed.referenciaAdicional, extraTextDir].filter((t) => t && !isNegativeAnswer(t)).join(" • ");
      if (combinedRef && els.inputReferenciaAdicional) {
        els.inputReferenciaAdicional.value = combinedRef;
      }
    } else if (parsed.direccion && !isNegativeAnswer(parsed.direccion)) {
      els.inputDireccion.value = parsed.direccion.trim();
      updateMapsLinkBadgeUi();
      filledCount += 1;
      const dirNorm = normalizeSearchText(`${parsed.direccion} ${parsed.tipoEntrega}`);
      if (dirNorm.includes("norte")) state.caja.entregaId = "delivery_norte";
      else if (dirNorm.includes("sur") || dirNorm.includes("valle")) state.caja.entregaId = "delivery_sur";
      else state.caja.entregaId = "delivery_centro";
    }

    if (!parsed.linkUbicacion && parsed.referenciaAdicional && !isNegativeAnswer(parsed.referenciaAdicional) && els.inputReferenciaAdicional) {
      els.inputReferenciaAdicional.value = parsed.referenciaAdicional.trim();
      filledCount += 1;
    }

    // 5. Fecha de entrega (Hoy vs Reserva futura)
    if (parsed.fecha) {
      const parsedDate = parseSpanishFutureDate(parsed.fecha);
      if (parsedDate.ymd && parsedDate.ymd > getLocalYMD()) {
        state.caja.tipoProgramacion = "reserva";
        state.caja.fechaEntrega = parsedDate.ymd;
        els.inputFechaReserva.value = parsedDate.ymd;
        if (parsedDate.slot) state.caja.horaEntrega = parsedDate.slot;
        filledCount += 1;
      } else if (parsedDate.ymd) {
        state.caja.tipoProgramacion = "hoy";
        filledCount += 1;
      } else {
        warnings.push(`No se pudo interpretar la fecha "${parsed.fecha}": verifica si es Para Hoy o Reserva.`);
      }
    }

    // 6. Método de pago (4 opciones exactas + sub-selector externo Binance / Zelle / PayPal)
    if (parsed.metodoPago) {
      const pmNorm = normalizeSearchText(parsed.metodoPago);
      if (pmNorm.includes("binance")) {
        state.caja.metodoPago = "Transferencias Externas";
        state.caja.subMetodoExterno = "Binance";
      } else if (pmNorm.includes("zelle")) {
        state.caja.metodoPago = "Transferencias Externas";
        state.caja.subMetodoExterno = "Zelle";
      } else if (pmNorm.includes("paypal")) {
        state.caja.metodoPago = "Transferencias Externas";
        state.caja.subMetodoExterno = "PayPal";
      } else if (pmNorm.includes("externa")) {
        state.caja.metodoPago = "Transferencias Externas";
        state.caja.subMetodoExterno = "";
        warnings.push("Selecciona Binance, Zelle o PayPal en Transferencias Externas.");
      } else if (pmNorm.includes("movil")) {
        state.caja.metodoPago = "Pago Móvil";
        state.caja.subMetodoExterno = "";
      } else if (pmNorm.includes("efectivo") || pmNorm.includes("cash") || pmNorm.includes("divisa")) {
        state.caja.metodoPago = "Efectivo";
        state.caja.subMetodoExterno = "";
      } else if (pmNorm.includes("transfer") || pmNorm.includes("banco")) {
        state.caja.metodoPago = "Transferencia Bancaria";
        state.caja.subMetodoExterno = "";
      }
      filledCount += 1;
    }

    // 7. Nota / Dedicatoria
    const llevaNotaNorm = normalizeSearchText(parsed.llevaNota);
    const hasNoteText = Boolean(parsed.notaTexto && !isNegativeAnswer(parsed.notaTexto));
    if (hasNoteText) {
      state.caja.llevaNota = true;
      els.inputDedicatoria.value = parsed.notaTexto.trim();
      filledCount += 1;
    } else if (llevaNotaNorm.startsWith("si")) {
      state.caja.llevaNota = true;
      filledCount += 1;
    } else if (llevaNotaNorm.startsWith("no")) {
      state.caja.llevaNota = false;
      filledCount += 1;
    }

    // Refrescar toda la UI de Caja Rápida
    syncReservationFormUi();
    syncDeliveryModeUi();
    syncNoteToggleUi();
    syncPaidNowUi();
    renderPaymentMethods();
    renderCustomExtrasChips();
    renderCajaCatalogo();
    updateCajaLiveSummary();

    return { filledCount, warnings };
  }

  function openOrderCartaModal(order) {
    if (!order || !els.printableOrderCard) return;

    const productosStr = (order.arreglos || [])
      .map((a) => `${a.cantidad > 1 ? `${a.cantidad}× ` : ""}${a.nombre}`)
      .join(" + ");

    const extrasHtml = (order.extras && order.extras.length > 0)
      ? `<div class="extras-row mb-2">
           ${order.extras.map((ex) => `<span class="badge-extra-yellow"><i class="bi bi-plus-circle-fill me-1"></i>+ ${escapeHtml(ex.nombre)}</span>`).join("")}
         </div>`
      : "";

    const entregaTexto = order.Tipo_Entrega === "pickup"
      ? "🛍️ Pick Up (Retiro en tienda)"
      : `🚚 ${order.entrega ? order.entrega.nombre : "Delivery"} — ${order.Link_Ubicacion ? "📍 Pin Google Maps / Waze" : order.direccion}`;

    const fechaTexto = order.es_reserva && order.Fecha_Entrega
      ? `📅 Reserva: ${formatHumanDate(order.Fecha_Entrega)} (${order.Hora_Entrega || "Mañana"})`
      : `⚡ Para Hoy (${formatTime(order.fecha_iso)})`;

    let pagoEstadoTexto = "Por Pagar";
    if (order.es_reserva) {
      if ((Number(order.Saldo_Pendiente) || 0) <= 0) pagoEstadoTexto = "Pagado Total ✓";
      else if ((Number(order.Abono) || 0) > 0) pagoEstadoTexto = `Abono ${formatMoney(order.Abono)} • Saldo ${formatMoney(order.Saldo_Pendiente)}`;
      else pagoEstadoTexto = `Por Pagar (${formatMoney(order.Saldo_Pendiente)})`;
    } else if (order.estado !== "por_pagar") {
      pagoEstadoTexto = "Pagado ✓";
    }

    const tieneNota = order.Lleva_Nota !== undefined
      ? Boolean(order.Lleva_Nota)
      : (order.dedicatoria && order.dedicatoria !== "Sin nota" && order.dedicatoria !== "Sin dedicatoria");

    const notaBlockHtml = tieneNota
      ? `<div class="carta-note-highlight">
           <span class="carta-note-label"><i class="bi bi-envelope-heart-fill me-1"></i>Nota Dedicatoria</span>
           <p class="carta-note-body">“${escapeHtml(order.dedicatoria)}”</p>
         </div>`
      : `<div class="badge-sin-nota w-100 justify-content-center mb-0">
           <i class="bi bi-slash-circle"></i> Sin nota dedicatoria
         </div>`;

    const tasa = Number(order.Tasa_Dia) || Number(state.tasaBcv.valor) || 52.0;
    const totalBs = order.Total_Bs !== undefined && Number(order.Total_Bs) > 0
      ? Number(order.Total_Bs)
      : +(Number(order.total || 0) * tasa).toFixed(2);
    const resaltarBs = isBsPaymentMethod(order.Metodo_Pago);

    const currencyHighlightHtml = resaltarBs
      ? `<div class="carta-currency-highlight">
           <div class="carta-currency-primary">${escapeHtml(formatBs(totalBs))}</div>
           <div class="carta-currency-secondary">Ref: ${escapeHtml(formatMoneyUsd(order.total))} • Tasa BDV/BCV: ${escapeHtml(formatRateNum(tasa))} Bs/$</div>
         </div>`
      : `<div class="carta-currency-highlight usd-focus">
           <div class="carta-currency-primary">${escapeHtml(formatMoneyUsd(order.total))}</div>
           <div class="carta-currency-secondary">Ref: ${escapeHtml(formatBs(totalBs))} • Tasa BDV/BCV: ${escapeHtml(formatRateNum(tasa))} Bs/$</div>
         </div>`;

    const esComanda = Boolean(order.Numero_Comanda);
    const codigoDisplay = esComanda ? order.Numero_Comanda : `PRE-ORDEN #${order.id}`;
    const subtituloCarta = esComanda ? "Comanda Oficial — Pago Confirmado" : "Pre-Orden (Pendiente de Pago)";

    els.printableOrderCard.innerHTML = `
      <div class="carta-header">
        <div class="carta-brand">
          <img src="./logo.png" alt="TURKA Flowers" class="carta-logo">
          <div>
            <div class="fw-bold fs-6 lh-1">TURKA Flowers</div>
            <small class="text-muted">${escapeHtml(subtituloCarta)}</small>
          </div>
        </div>
        <span class="${esComanda ? "badge-comanda-oficial" : "badge-preorden"}">${escapeHtml(codigoDisplay)}</span>
      </div>

      ${order.foto_referencia ? `
        <div class="carta-photo-wrap">
          <img src="${escapeAttr(order.foto_referencia)}" alt="Arreglo ${escapeAttr(order.id)}">
        </div>
      ` : ""}

      <div class="fw-bold fs-6 mb-2">${escapeHtml(productosStr)}</div>
      ${extrasHtml}

      <div class="carta-info-grid">
        <div class="carta-row">
          <span class="carta-row-label">Cliente</span>
          <span class="carta-row-val">${escapeHtml(order.cliente)} (${escapeHtml(order.telefono || "S/N")})</span>
        </div>
        <div class="carta-row">
          <span class="carta-row-label">Programación</span>
          <span class="carta-row-val">${escapeHtml(fechaTexto)}</span>
        </div>
        ${order.Receptor ? `
          <div class="carta-row">
            <span class="carta-row-label">Recibe</span>
            <span class="carta-row-val">${escapeHtml(order.Receptor)}</span>
          </div>
        ` : ""}
        <div class="carta-row">
          <span class="carta-row-label">Entrega</span>
          <span class="carta-row-val">${escapeHtml(entregaTexto)}</span>
        </div>
        ${order.Referencia_Adicional ? `
          <div class="carta-row">
            <span class="carta-row-label">Referencia</span>
            <span class="carta-row-val">${escapeHtml(order.Referencia_Adicional)}</span>
          </div>
        ` : ""}
        <div class="carta-row">
          <span class="carta-row-label">Pago</span>
          <span class="carta-row-val">${escapeHtml(order.Metodo_Pago || "Pago Móvil")} • ${escapeHtml(pagoEstadoTexto)}</span>
        </div>
        ${order.Fecha_Pago ? `
          <div class="carta-row border-0 pb-0">
            <span class="carta-row-label">Confirmado</span>
            <span class="carta-row-val text-success">${escapeHtml(formatDateTime(order.Fecha_Pago))}</span>
          </div>
        ` : ""}
      </div>

      ${currencyHighlightHtml}
      ${notaBlockHtml}
    `;

    if (window.bootstrap && window.bootstrap.Modal) {
      window.bootstrap.Modal.getOrCreateInstance(els.ordenCartaModalEl).show();
    }
  }

  function handleCartaGoToTaller() {
    if (window.bootstrap && window.bootstrap.Modal) {
      const m = window.bootstrap.Modal.getInstance(els.ordenCartaModalEl);
      if (m) m.hide();
    }

    const order = state.lastGeneratedOrder;
    if (order) {
      state.tallerFilter = isFutureReservation(order) ? "reservas" : (order.estado || "por_pagar");
      syncSemaphoreActiveUi();
    }
    switchView("taller");
  }

  /* ==========================================================================
     TASA BDV / BCV (USD -> Bs) Y GESTIÓN DEL CATÁLOGO CON CÓDIGOS REF
     ========================================================================== */
  function isBsPaymentMethod(metodoPago) {
    const norm = normalizeSearchText(metodoPago || "");
    return norm.includes("pago movil") || norm.includes("transferencia bancaria");
  }

  function loadLocalRate() {
    try {
      const raw = localStorage.getItem(CFG.RATE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Number(parsed.valor) > 0) {
          state.tasaBcv = {
            valor: Number(parsed.valor),
            updatedAt: parsed.updatedAt || "",
            source: parsed.source || "Manual"
          };
          return;
        }
      }
    } catch (err) {
      console.warn("Error leyendo tasa BCV local:", err);
    }
    state.tasaBcv = {
      valor: Number(CFG.DEFAULT_TASA_BCV) || 52.0,
      updatedAt: "",
      source: "Referencia"
    };
  }

  function saveRateValue(numVal, source) {
    const clean = Number(numVal);
    if (!Number.isFinite(clean) || clean <= 0) {
      showToast("Ingresa una tasa válida mayor a 0 (ej: 52.45)", "warning");
      return false;
    }

    state.tasaBcv = {
      valor: +clean.toFixed(2),
      updatedAt: new Date().toISOString(),
      source: source || "Manual"
    };
    try {
      localStorage.setItem(CFG.RATE_STORAGE_KEY, JSON.stringify(state.tasaBcv));
    } catch (err) {
      console.warn("No se pudo guardar tasa local:", err);
    }

    updateRateUi();
    updateCajaLiveSummary();
    showToast(`Tasa actualizada: ${formatRateNum(state.tasaBcv.valor)} Bs/$ (${state.tasaBcv.source})`, "success");

    if (!IS_DEMO && navigator.onLine) {
      fetch(CFG.API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "guardar_configuracion",
          clave: "TASA_BDV_BCV",
          valor: state.tasaBcv.valor
        })
      }).catch(() => {});
    }
    return true;
  }

  function updateRateUi() {
    const rateLabel = `${formatRateNum(state.tasaBcv.valor)} Bs/$`;
    if (els.cajaRateValue) els.cajaRateValue.textContent = rateLabel;
    if (els.cierreRateBadge) els.cierreRateBadge.textContent = rateLabel;
    if (els.inputRateCierre) els.inputRateCierre.value = String(state.tasaBcv.valor);
    if (els.cierreRateMeta) {
      els.cierreRateMeta.textContent = state.tasaBcv.updatedAt
        ? `Actualizada (${state.tasaBcv.source}): ${formatDateTime(state.tasaBcv.updatedAt)}`
        : "Conversión automática USD → Bs (editable en 1 toque)";
    }
  }

  async function fetchOfficialBcvRate() {
    if (!navigator.onLine) {
      showToast("Sin conexión. Edita la tasa manualmente en 1 toque.", "warning");
      return;
    }
    const url = CFG.BCV_API_URL || "https://ve.dolarapi.com/v1/dolares/oficial";
    try {
      showToast("Consultando tasa oficial BCV…", "info");
      const res = await fetch(url, { method: "GET" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const rate = Number(data && (data.promedio || data.venta || data.compra || data.price));
      if (Number.isFinite(rate) && rate > 0) {
        saveRateValue(rate, "BCV");
      } else {
        showToast("Respuesta BCV no disponible. Edita la tasa manualmente.", "warning");
      }
    } catch (_) {
      showToast("No se pudo leer BCV automáticamente. Edita la tasa manualmente.", "warning");
    }
  }

  function loadLocalCatalog() {
    try {
      const raw = localStorage.getItem(CFG.CATALOG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.arreglos) && parsed.arreglos.length > 0) {
          // Asegurar que cada arreglo tenga código Ref si viene de una versión anterior
          const defaultsById = new Map((CFG.CATALOGO.arreglos || []).map((a) => [a.id, a]));
          parsed.arreglos = parsed.arreglos.map((a, idx) => {
            const def = defaultsById.get(a.id);
            return {
              ...a,
              ref: a.ref || (def && def.ref) || `TK-0${idx + 1}`,
              foto: a.foto || (def && def.foto) || ""
            };
          });
          state.catalogo.arreglos = parsed.arreglos;
          return;
        }
      }
    } catch (err) {
      console.warn("Error leyendo catálogo local:", err);
    }
  }

  function saveLocalCatalog() {
    try {
      localStorage.setItem(CFG.CATALOG_STORAGE_KEY, JSON.stringify({ arreglos: state.catalogo.arreglos }));
    } catch (err) {
      console.warn("Error guardando catálogo local:", err);
    }
  }

  function openCatalogoModal() {
    if (!isAdmin()) return;
    resetCatalogoForm();
    renderCatalogoManageList();
    if (window.bootstrap && window.bootstrap.Modal) {
      window.bootstrap.Modal.getOrCreateInstance(els.catalogoModalEl).show();
    }
  }

  function resetCatalogoForm() {
    state.catFormFotoBase64 = "";
    els.catFormHeading.textContent = "Nuevo ramo / promo";
    els.btnCatFormReset.classList.add("d-none");
    els.catFormId.value = "";
    els.catFormRef.value = "";
    els.catFormPrecio.value = "";
    els.catFormNombre.value = "";
    els.catFormFotoInput.value = "";
    els.catFormFotoPreview.src = "";
    els.catFormFotoPreview.classList.add("d-none");
  }

  async function handleCatalogoFotoUpload(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file, 800, 0.74);
      state.catFormFotoBase64 = compressed.dataUrl;
      els.catFormFotoPreview.src = compressed.dataUrl;
      els.catFormFotoPreview.classList.remove("d-none");
      showToast(`Foto de catálogo comprimida (${compressed.sizeKb} KB)`, "success");
    } catch (_) {
      showToast("No se pudo procesar la foto seleccionada", "danger");
    }
  }

  async function handleSaveCatalogoItem() {
    if (!isAdmin()) return;
    const ref = els.catFormRef.value.trim().toUpperCase();
    const nombre = els.catFormNombre.value.trim();
    const precio = Math.max(0, Number(els.catFormPrecio.value) || 0);

    if (!ref) {
      showToast("Escribe un código REF (ej: TK-04 o PROMO-2)", "warning");
      els.catFormRef.focus();
      return;
    }
    if (!nombre) {
      showToast("Escribe el nombre del ramo o promo", "warning");
      els.catFormNombre.focus();
      return;
    }

    const existingId = els.catFormId.value.trim();
    const id = existingId || `ramo_${Date.now().toString().slice(-5)}`;
    const prev = state.catalogo.arreglos.find((a) => a.id === id);

    const item = {
      id,
      ref,
      nombre,
      precio,
      icono: (prev && prev.icono) || "bi-flower1",
      foto: state.catFormFotoBase64 || (prev && prev.foto) || makeDemoBouquetSvg(nombre, "#EC4899", "#FCE7F3")
    };

    const idx = state.catalogo.arreglos.findIndex((a) => a.id === id);
    if (idx >= 0) {
      state.catalogo.arreglos[idx] = item;
    } else {
      state.catalogo.arreglos.push(item);
    }

    saveLocalCatalog();
    renderCajaCatalogo();
    updateCajaLiveSummary();
    resetCatalogoForm();
    renderCatalogoManageList();
    showToast(existingId ? `Catálogo actualizado (${ref})` : `"${nombre}" (${ref}) agregado al catálogo`, "success");

    if (!IS_DEMO && navigator.onLine) {
      fetch(CFG.API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "guardar_catalogo", item: { ...item, tipo: "arreglo" } })
      }).catch(() => {});
    }
  }

  function renderCatalogoManageList() {
    if (!els.catalogoManageList) return;
    els.catalogoManageList.innerHTML = state.catalogo.arreglos.map((a) => `
      <article class="cat-manage-card">
        <img class="cat-manage-thumb" src="${escapeAttr(a.foto || makeDemoBouquetSvg(a.nombre, "#16A34A", "#DCFCE7"))}" alt="${escapeAttr(a.nombre)}">
        <div class="flex-grow-1">
          <div class="d-flex align-items-center gap-2 mb-1">
            <span class="badge text-bg-dark">${escapeHtml(a.ref || "SIN REF")}</span>
            <strong class="text-success">${formatMoney(a.precio)}</strong>
          </div>
          <div class="fw-bold small">${escapeHtml(a.nombre)}</div>
        </div>
        <div class="inv-edit-actions">
          <button type="button" class="btn-inv-icon" data-cat-edit="${escapeAttr(a.id)}" aria-label="Editar ${escapeAttr(a.nombre)}">
            <i class="bi bi-pencil-fill"></i>
          </button>
          <button type="button" class="btn-inv-icon delete" data-cat-delete="${escapeAttr(a.id)}" aria-label="Eliminar ${escapeAttr(a.nombre)}">
            <i class="bi bi-trash3-fill"></i>
          </button>
        </div>
      </article>
    `).join("");

    els.catalogoManageList.querySelectorAll("[data-cat-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = state.catalogo.arreglos.find((a) => a.id === btn.dataset.catEdit);
        if (!found) return;
        els.catFormHeading.textContent = `Editando ${found.ref || found.nombre}`;
        els.btnCatFormReset.classList.remove("d-none");
        els.catFormId.value = found.id;
        els.catFormRef.value = found.ref || "";
        els.catFormNombre.value = found.nombre || "";
        els.catFormPrecio.value = String(found.precio || 0);
        state.catFormFotoBase64 = "";
        if (found.foto) {
          els.catFormFotoPreview.src = found.foto;
          els.catFormFotoPreview.classList.remove("d-none");
        } else {
          els.catFormFotoPreview.classList.add("d-none");
        }
        els.catFormRef.focus();
      });
    });

    els.catalogoManageList.querySelectorAll("[data-cat-delete]").forEach((btn) => {
      btn.addEventListener("click", () => deleteCatalogoItem(btn.dataset.catDelete));
    });
  }

  function deleteCatalogoItem(id) {
    if (!isAdmin()) return;
    if (state.catalogo.arreglos.length <= 1) {
      showToast("Debe quedar al menos 1 producto en el catálogo", "warning");
      return;
    }
    const found = state.catalogo.arreglos.find((a) => a.id === id);
    if (!found) return;
    if (!window.confirm(`¿Eliminar "${found.nombre}" (${found.ref || ""}) del catálogo?`)) return;

    state.catalogo.arreglos = state.catalogo.arreglos.filter((a) => a.id !== id);
    delete state.caja.arreglos[id];
    saveLocalCatalog();
    renderCajaCatalogo();
    updateCajaLiveSummary();
    renderCatalogoManageList();
    showToast(`"${found.nombre}" eliminado del catálogo`, "info");

    if (!IS_DEMO && navigator.onLine) {
      fetch(CFG.API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "eliminar_catalogo", id })
      }).catch(() => {});
    }
  }

  /* ==========================================================================
     MÓDULO DE CLIENTES FRECUENTES, AUTOCOMPLETADO E HISTORIAL (SOLO turka)
     ========================================================================== */
  function normalizePhoneDigits(phone) {
    return String(phone || "").replace(/\D/g, "");
  }

  function canonicalPhoneKey(phone) {
    const d = normalizePhoneDigits(phone);
    if (!d) return "";
    if (d.length === 12 && d.startsWith("58")) return d.slice(2);
    if (d.length === 11 && d.startsWith("0")) return d.slice(1);
    return d;
  }

  function formatWhatsAppPhone(rawPhone) {
    const d = normalizePhoneDigits(rawPhone);
    if (!d) return "";
    // Números venezolanos de 11 dígitos con 0 inicial (ej: 04121234567 -> 584121234567)
    if (d.length === 11 && d.startsWith("0")) {
      return `58${d.slice(1)}`;
    }
    // Números venezolanos de 10 dígitos sin 0 inicial (ej: 4121234567 -> 584121234567)
    if (d.length === 10 && (d.startsWith("4") || d.startsWith("2"))) {
      return `58${d}`;
    }
    return d;
  }

  function resolveDeliveryContact(order) {
    const buyerPhone = String(order.telefono || "").trim();
    const rawReceptor = String(order.Receptor || "").trim();
    const normReceptor = normalizeSearchText(rawReceptor).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

    const selfRefs = ["yo", "mismo", "misma", "el cliente", "la cliente", "mismo cliente", "yo mismo", "yo misma", "comprador", "cliente"];
    const isSelfRef = !rawReceptor || selfRefs.includes(normReceptor);

    if (isSelfRef) {
      return {
        telefonoDestino: buyerPhone,
        label: `Recibe: el mismo cliente${buyerPhone ? ` (${buyerPhone})` : ""}`,
        esMismoCliente: true
      };
    }

    // Buscar si el campo Receptor incluye un teléfono propio (7+ dígitos)
    const phoneMatch = rawReceptor.match(/\+?\d[\d\s\-().]{6,}\d/);
    if (phoneMatch) {
      const extractedPhone = phoneMatch[0].trim();
      const recipientName = rawReceptor
        .replace(phoneMatch[0], "")
        .replace(/^[\s\-–—:,]+|[\s\-–—:,]+$/g, "")
        .trim();
      return {
        telefonoDestino: extractedPhone,
        label: `Recibe: ${recipientName || "Destinatario"} (${extractedPhone})`,
        esMismoCliente: false
      };
    }

    // Si solo escribió el nombre (ej: "sofia") sin teléfono, usar teléfono del cliente comprador
    return {
      telefonoDestino: buyerPhone,
      label: `Recibe: ${rawReceptor}${buyerPhone ? ` (tel. cliente: ${buyerPhone})` : ""}`,
      esMismoCliente: false
    };
  }

  function buildOrderHistoryEntry(order) {
    return {
      id: order.id,
      Numero_Comanda: order.Numero_Comanda || "",
      fecha_iso: order.fecha_iso || new Date().toISOString(),
      arreglos: order.arreglos || [],
      extras: order.extras || [],
      total: Number(order.total) || 0,
      Total_Bs: Number(order.Total_Bs) || 0,
      Tasa_Dia: Number(order.Tasa_Dia) || Number(state.tasaBcv.valor) || 52.0,
      Receptor: order.Receptor || "",
      direccion: order.direccion || "",
      Link_Ubicacion: order.Link_Ubicacion || "",
      Referencia_Adicional: order.Referencia_Adicional || "",
      estado: order.estado || "por_pagar",
      Metodo_Pago: order.Metodo_Pago || "",
      es_reserva: Boolean(order.es_reserva),
      Fecha_Entrega: order.Fecha_Entrega || ""
    };
  }

  function normalizeSearchText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function loadLocalClients() {
    try {
      const raw = localStorage.getItem(CFG.CLIENTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.clientes = parsed.map((c) => ({
            ...c,
            Historial: Array.isArray(c.Historial) ? c.Historial : []
          }));
          return;
        }
      }
    } catch (err) {
      console.warn("Error leyendo clientes de LocalStorage:", err);
    }

    // Construir directorio inicial con Historial a partir de los pedidos existentes (o demo)
    const seeded = [];
    state.pedidos.forEach((p, idx) => {
      if (!p.cliente && !p.telefono) return;
      const key = canonicalPhoneKey(p.telefono);
      const existing = seeded.find((c) => key && canonicalPhoneKey(c.Telefono) === key);
      const entry = buildOrderHistoryEntry(p);
      if (existing) {
        existing.Total_Pedidos += 1;
        existing.Historial.push(entry);
      } else {
        seeded.push({
          Telefono: p.telefono || "",
          Nombre: p.cliente || "",
          Direccion: p.direccion || "",
          Total_Pedidos: IS_DEMO ? (idx === 0 ? 3 : idx === 1 ? 2 : 1) : 1,
          Ultima_Compra: p.fecha_iso || new Date().toISOString(),
          Historial: [entry]
        });
      }
    });

    state.clientes = sortClientsList(seeded);
    saveLocalClients();
  }

  function saveLocalClients() {
    try {
      localStorage.setItem(CFG.CLIENTS_STORAGE_KEY, JSON.stringify(state.clientes));
    } catch (err) {
      console.warn("Error guardando clientes en LocalStorage:", err);
    }
    updateClientsCounters();
  }

  function sortClientsList(list) {
    return [...list].sort((a, b) => {
      const diff = (Number(b.Total_Pedidos) || 0) - (Number(a.Total_Pedidos) || 0);
      if (diff !== 0) return diff;
      return String(b.Ultima_Compra || "").localeCompare(String(a.Ultima_Compra || ""));
    });
  }

  function upsertLocalClient(order) {
    const telefono = String(order.telefono || "").trim();
    const nombre = String(order.cliente || "").trim();
    const direccion = String(order.direccion || "").trim();
    if (!telefono && !nombre) return;

    const targetKey = canonicalPhoneKey(telefono);
    const targetNameNorm = normalizeSearchText(nombre);
    const esDirValida = direccion && direccion !== "Por confirmar" && direccion !== "Retiro en tienda" && direccion !== "Pick Up (Retiro en tienda)";

    const idx = state.clientes.findIndex((c) => {
      const cKey = canonicalPhoneKey(c.Telefono);
      if (targetKey && cKey) return cKey === targetKey;
      if (!targetKey && !cKey) return normalizeSearchText(c.Nombre) === targetNameNorm;
      return false;
    });

    const ultimaCompra = order.fecha_iso || new Date().toISOString();
    const historyEntry = buildOrderHistoryEntry(order);

    if (idx >= 0) {
      const prev = state.clientes[idx];
      const prevHist = Array.isArray(prev.Historial) ? prev.Historial : [];
      const mergedHist = prevHist.some((h) => h.id === historyEntry.id)
        ? prevHist
        : [historyEntry, ...prevHist].slice(0, 50);

      state.clientes[idx] = {
        Telefono: telefono || prev.Telefono,
        Nombre: nombre || prev.Nombre,
        Direccion: esDirValida ? direccion : (prev.Direccion || direccion),
        Total_Pedidos: (Number(prev.Total_Pedidos) || 0) + 1,
        Ultima_Compra: ultimaCompra,
        Historial: mergedHist
      };
    } else {
      state.clientes.push({
        Telefono: telefono,
        Nombre: nombre,
        Direccion: direccion,
        Total_Pedidos: 1,
        Ultima_Compra: ultimaCompra,
        Historial: [historyEntry]
      });
    }

    state.clientes = sortClientsList(state.clientes);
    saveLocalClients();
  }

  function updateClientsCounters() {
    const total = state.clientes.length;
    if (els.cajaClientesCount) els.cajaClientesCount.textContent = String(total);
    if (els.cierreClientesCount) els.cierreClientesCount.textContent = String(total);
    if (els.clientesModalSubtitle) {
      els.clientesModalSubtitle.textContent = `${total} cliente${total === 1 ? "" : "s"} guardado${total === 1 ? "" : "s"}`;
    }
  }

  function closeAllAutocompletes() {
    if (els.autocompleteCliente) els.autocompleteCliente.classList.add("d-none");
    if (els.autocompleteTelefono) els.autocompleteTelefono.classList.add("d-none");
  }

  function handleClientAutocompleteInput(field, rawQuery, listEl) {
    if (!isAdmin()) return;

    // Si el usuario modifica manualmente los campos, ocultar el badge hasta que seleccione otro cliente
    if (state.selectedFrequentClient) {
      const curName = els.inputCliente.value.trim();
      const curPhone = els.inputTelefono.value.trim();
      if (curName !== state.selectedFrequentClient.Nombre || curPhone !== state.selectedFrequentClient.Telefono) {
        state.selectedFrequentClient = null;
        els.frequentClientBanner.classList.add("d-none");
      }
    }

    const trimmed = String(rawQuery || "").trim();
    const otherList = field === "nombre" ? els.autocompleteTelefono : els.autocompleteCliente;
    otherList.classList.add("d-none");

    if (trimmed.length < 2) {
      listEl.classList.add("d-none");
      listEl.innerHTML = "";
      return;
    }

    const qNorm = normalizeSearchText(trimmed);
    const qDigits = normalizePhoneDigits(trimmed);

    const matches = state.clientes.filter((c) => {
      const nameMatch = normalizeSearchText(c.Nombre).includes(qNorm);
      const phoneRawMatch = String(c.Telefono || "").toLowerCase().includes(qNorm);
      const phoneDigitsMatch = qDigits.length >= 2 && normalizePhoneDigits(c.Telefono).includes(qDigits);
      return nameMatch || phoneRawMatch || phoneDigitsMatch;
    }).slice(0, 6);

    if (matches.length === 0) {
      listEl.classList.add("d-none");
      listEl.innerHTML = "";
      return;
    }

    listEl.innerHTML = matches.map((c, idx) => {
      const total = Number(c.Total_Pedidos) || 1;
      const pedidosLabel = `${total} pedido${total === 1 ? "" : "s"}`;
      return `
        <button type="button" class="autocomplete-item" role="option" data-ac-idx="${idx}">
          <div class="ac-top">
            <span class="ac-name">${escapeHtml(c.Nombre || "Sin nombre")}</span>
            <span class="ac-count">${escapeHtml(pedidosLabel)}</span>
          </div>
          <div class="ac-meta">
            <i class="bi bi-telephone me-1"></i>${escapeHtml(c.Telefono || "Sin teléfono")} • ${escapeHtml(c.Direccion || "Sin dirección")}
          </div>
        </button>
      `;
    }).join("");

    listEl.classList.remove("d-none");

    listEl.querySelectorAll(".autocomplete-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = matches[Number(btn.dataset.acIdx)];
        if (chosen) {
          applyFrequentClientToCaja(chosen);
        }
      });
    });
  }

  function applyFrequentClientToCaja(client) {
    state.selectedFrequentClient = client;
    els.inputCliente.value = client.Nombre || "";
    els.inputTelefono.value = client.Telefono || "";
    els.inputDireccion.value = client.Direccion || "";

    const total = Number(client.Total_Pedidos) || 1;
    els.frequentClientBadgeText.textContent = `Cliente frecuente (#${total} compra${total === 1 ? "" : "s"})`;
    els.frequentClientBanner.classList.remove("d-none");
    closeAllAutocompletes();
  }

  function clearSelectedClientFields() {
    state.selectedFrequentClient = null;
    els.inputCliente.value = "";
    els.inputTelefono.value = "";
    els.inputDireccion.value = "";
    if (els.frequentClientBanner) els.frequentClientBanner.classList.add("d-none");
    closeAllAutocompletes();
  }

  function openClientesModal() {
    if (!isAdmin()) return;
    els.inputBuscarClientes.value = "";
    renderClientesDirectory("");
    if (window.bootstrap && window.bootstrap.Modal) {
      window.bootstrap.Modal.getOrCreateInstance(els.clientesModalEl).show();
    }
  }

  function renderClientesDirectory(query) {
    updateClientsCounters();
    const qNorm = normalizeSearchText(String(query || "").trim());
    const qDigits = normalizePhoneDigits(query);

    const list = state.clientes.filter((c) => {
      if (!qNorm) return true;
      return (
        normalizeSearchText(c.Nombre).includes(qNorm) ||
        normalizeSearchText(c.Direccion).includes(qNorm) ||
        String(c.Telefono || "").toLowerCase().includes(qNorm) ||
        (qDigits.length >= 2 && normalizePhoneDigits(c.Telefono).includes(qDigits))
      );
    });

    if (list.length === 0) {
      els.clientesDirectoryList.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-people"></i>
          <h3>Sin clientes encontrados</h3>
          <p class="mb-0 small">Los clientes se guardan automáticamente al registrar pedidos en Caja Rápida.</p>
        </div>
      `;
      return;
    }

    els.clientesDirectoryList.innerHTML = list.map((c, idx) => {
      const total = Number(c.Total_Pedidos) || 1;
      const ultimaStr = c.Ultima_Compra ? formatDateTime(c.Ultima_Compra) : "";
      return `
        <article class="client-dir-card">
          <div class="client-dir-top">
            <div>
              <h4 class="client-dir-name">${escapeHtml(c.Nombre || "Sin nombre")}</h4>
              <div class="client-dir-phone">
                <i class="bi bi-telephone-fill me-1"></i>${escapeHtml(c.Telefono || "Sin teléfono")}
              </div>
            </div>
            <span class="ac-count"><i class="bi bi-bag-heart-fill me-1"></i>#${total} compra${total === 1 ? "" : "s"}</span>
          </div>
          <div class="client-dir-address">
            <i class="bi bi-geo-alt-fill text-danger me-1"></i>${escapeHtml(c.Direccion || "Sin dirección registrada")}
            ${ultimaStr ? `<div class="small text-muted mt-1">Última compra: ${escapeHtml(ultimaStr)}</div>` : ""}
          </div>
          <div class="client-dir-actions">
            <button type="button" class="btn-client-history" data-client-hist-idx="${idx}">
              <i class="bi bi-clock-history"></i>
              <span>Ver Historial</span>
            </button>
            <button type="button" class="btn-client-new-order" data-client-new-idx="${idx}">
              <i class="bi bi-plus-circle-fill"></i>
              <span>Nuevo Pedido</span>
            </button>
          </div>
        </article>
      `;
    }).join("");

    els.clientesDirectoryList.querySelectorAll("[data-client-hist-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = list[Number(btn.dataset.clientHistIdx)];
        if (chosen) openClienteHistorialModal(chosen);
      });
    });

    els.clientesDirectoryList.querySelectorAll("[data-client-new-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = list[Number(btn.dataset.clientNewIdx)];
        if (!chosen) return;
        startNewOrderForClient(chosen);
      });
    });
  }

  function getClientFullHistory(client) {
    const targetKey = canonicalPhoneKey(client.Telefono);
    const targetNameNorm = normalizeSearchText(client.Nombre);
    const byId = new Map();

    // 1. Cargar snapshots guardados en la ficha del cliente
    (client.Historial || []).forEach((h) => {
      if (h && h.id) byId.set(h.id, { ...h });
    });

    // 2. Fusionar / actualizar con los pedidos en vivo (para reflejar CMD-XXX y estado actual)
    state.pedidos.forEach((p) => {
      const pKey = canonicalPhoneKey(p.telefono);
      const matchByPhone = targetKey && pKey && pKey === targetKey;
      const matchByName = !targetKey && targetNameNorm && normalizeSearchText(p.cliente) === targetNameNorm;
      if (matchByPhone || matchByName) {
        byId.set(p.id, buildOrderHistoryEntry(p));
      }
    });

    return Array.from(byId.values()).sort((a, b) =>
      String(b.fecha_iso || "").localeCompare(String(a.fecha_iso || ""))
    );
  }

  function openClienteHistorialModal(client) {
    if (!isAdmin() || !client) return;
    state.historyModalClient = client;

    // Cerrar el modal del directorio si estaba abierto para evitar superposición
    if (window.bootstrap && window.bootstrap.Modal) {
      const dirModal = window.bootstrap.Modal.getInstance(els.clientesModalEl);
      if (dirModal) dirModal.hide();
    }

    const history = getClientFullHistory(client);
    const totalPedidos = Math.max(Number(client.Total_Pedidos) || 0, history.length);

    els.clienteHistorialTitle.textContent = client.Nombre || "Historial del Cliente";
    els.clienteHistorialSub.textContent = `${totalPedidos} compra${totalPedidos === 1 ? "" : "s"} registrada${totalPedidos === 1 ? "" : "s"}`;

    els.clienteHistorialProfile.innerHTML = `
      <div class="d-flex justify-content-between align-items-start gap-2">
        <div>
          <div class="fw-bold fs-6">${escapeHtml(client.Nombre || "Sin nombre")}</div>
          <div class="small fw-bold text-success"><i class="bi bi-telephone-fill me-1"></i>${escapeHtml(client.Telefono || "Sin teléfono")}</div>
          <div class="small text-muted mt-1"><i class="bi bi-geo-alt-fill text-danger me-1"></i>${escapeHtml(client.Direccion || "Sin dirección registrada")}</div>
        </div>
        <span class="ac-count">#${totalPedidos} compra${totalPedidos === 1 ? "" : "s"}</span>
      </div>
    `;

    if (history.length === 0) {
      els.clienteHistorialList.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-clock-history"></i>
          <h3>Sin pedidos en el historial</h3>
          <p class="mb-0 small">Los nuevos pedidos de este cliente se guardarán aquí automáticamente.</p>
        </div>
      `;
    } else {
      els.clienteHistorialList.innerHTML = history.map((h) => {
        const meta = ESTADOS[h.estado] || ESTADOS.por_pagar;
        const comandaTag = h.Numero_Comanda || `PRE-ORDEN #${h.id}`;
        const tasa = Number(h.Tasa_Dia) || Number(state.tasaBcv.valor) || 52.0;
        const totalBs = Number(h.Total_Bs) > 0 ? Number(h.Total_Bs) : +(Number(h.total || 0) * tasa).toFixed(2);
        const productos = (h.arreglos || []).map((a) => {
          const refPart = a.ref ? `[${a.ref}] ` : "";
          return `${a.cantidad > 1 ? `${a.cantidad}× ` : ""}${refPart}${a.nombre}`;
        }).join(" + ");
        const extrasTxt = (h.extras || []).map((ex) => `+ ${ex.nombre}`).join(" • ");
        const receptorTxt = h.Receptor ? `Recibe: ${h.Receptor}` : "Recibe: el mismo cliente";

        return `
          <article class="client-history-order-card">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
              <div>
                <span class="${h.Numero_Comanda ? "badge-comanda-oficial" : "badge-preorden"}">${escapeHtml(comandaTag)}</span>
                <div class="small text-muted mt-1">${escapeHtml(formatDateTime(h.fecha_iso))}</div>
              </div>
              <span class="badge-estado estado-${escapeAttr(h.estado)}" style="font-size:0.68rem;padding:4px 8px;">${escapeHtml(meta.label)}</span>
            </div>

            <div class="fw-bold small text-dark mt-2">${escapeHtml(productos || "Pedido TURKA")}</div>
            ${extrasTxt ? `<div class="small fw-semibold text-warning-emphasis">${escapeHtml(extrasTxt)}</div>` : ""}

            <div class="small text-muted mt-1">
              <div><i class="bi bi-person-check me-1"></i>${escapeHtml(receptorTxt)}</div>
              <div><i class="bi bi-geo-alt me-1"></i>${escapeHtml(h.direccion || "Sin dirección")}</div>
            </div>

            <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top">
              <span class="small text-muted fw-semibold">${escapeHtml(h.Metodo_Pago || "Pago")}</span>
              <div class="text-end">
                <strong class="text-success">${formatMoneyUsd(h.total)}</strong>
                <span class="small text-primary fw-semibold ms-1">(${formatBs(totalBs)})</span>
              </div>
            </div>
          </article>
        `;
      }).join("");
    }

    if (window.bootstrap && window.bootstrap.Modal) {
      window.bootstrap.Modal.getOrCreateInstance(els.clienteHistorialModalEl).show();
    }
  }

  function startNewOrderForClient(client) {
    if (!isAdmin()) return;

    if (window.bootstrap && window.bootstrap.Modal) {
      const modalInstance = window.bootstrap.Modal.getInstance(els.clientesModalEl);
      if (modalInstance) modalInstance.hide();
    }

    // Limpiar arreglos, extras, foto y dedicatoria para el nuevo pedido, pero pre-llenar cliente
    resetCajaForm();
    applyFrequentClientToCaja(client);
    switchView("caja");
    showToast(`Cliente ${client.Nombre} cargado. Elige el arreglo para este pedido 🌸`, "success");
  }

  /* ==========================================================================
     VISTA 2: PIZARRA VISUAL DE TALLER (CON SEPARACIÓN ESTRICTA DE RESERVAS)
     ========================================================================== */
  function renderTaller() {
    const soloTaller = isArmador();
    const showPrices = !state.currentUser || state.currentUser.mostrarPrecios !== false;
    const hoy = new Date();

    const counts = {
      por_pagar: 0,
      en_armado: 0,
      en_camino: 0,
      entregado: 0,
      reservas: 0
    };

    state.pedidos.forEach((p) => {
      // Regla estricta: el armador NUNCA ve pre-órdenes sin pago confirmado
      if (soloTaller && !isOfficialComanda(p)) return;

      // Pre-órdenes sin pagar (incluso futuras) permanecen en Por Pagar para turka hasta confirmar pago
      if (p.estado === "por_pagar") {
        counts.por_pagar += 1;
        return;
      }

      // Reservas futuras PAGADAS van EXCLUSIVAMENTE a "Reservas" / "Reservas Pagadas"
      if (isFutureReservation(p)) {
        counts.reservas += 1;
        return;
      }
      if (counts[p.estado] === undefined) return;
      if (soloTaller && p.estado === "entregado") {
        if (isSameLocalDay(p.fecha_entrega || p.fecha_iso, hoy)) {
          counts.entregado += 1;
        }
        return;
      }
      counts[p.estado] += 1;
    });

    els.countPorPagar.textContent = counts.por_pagar;
    els.countEnArmado.textContent = counts.en_armado;
    els.countEnCamino.textContent = counts.en_camino;
    els.countEntregado.textContent = counts.entregado;
    els.countReservas.textContent = counts.reservas;

    // Badges de la barra inferior (solo trabajo oficial / de HOY)
    const pendientesTaller = soloTaller ? counts.en_armado : (counts.por_pagar + counts.en_armado);
    els.navBadgeTaller.textContent = pendientesTaller;
    els.navBadgeTaller.classList.toggle("d-none", pendientesTaller === 0);

    els.navBadgeReparto.textContent = counts.en_camino;
    els.navBadgeReparto.classList.toggle("d-none", counts.en_camino === 0);

    if (soloTaller && state.tallerFilter !== "en_armado" && state.tallerFilter !== "entregado" && state.tallerFilter !== "reservas") {
      state.tallerFilter = "en_armado";
      syncSemaphoreActiveUi();
    }

    let filtered = [];
    if (state.tallerFilter === "por_pagar") {
      filtered = soloTaller ? [] : state.pedidos.filter((p) => p.estado === "por_pagar");
    } else if (state.tallerFilter === "reservas") {
      filtered = state.pedidos
        .filter((p) => isOfficialComanda(p) && isFutureReservation(p))
        .sort((a, b) => String(a.Fecha_Entrega || "").localeCompare(String(b.Fecha_Entrega || "")));
    } else {
      filtered = state.pedidos.filter((p) => {
        if (soloTaller && !isOfficialComanda(p)) return false;
        if (isFutureReservation(p)) return false;
        if (p.estado !== state.tallerFilter) return false;
        if (soloTaller && p.estado === "entregado") {
          return isSameLocalDay(p.fecha_entrega || p.fecha_iso, hoy);
        }
        return true;
      });
    }

    if (filtered.length === 0) {
      const emptyLabel = state.tallerFilter === "reservas"
        ? (soloTaller ? "Próximas Reservas" : "Reservas")
        : (soloTaller && state.tallerFilter === "entregado" ? "Entregados Hoy" : ESTADOS[state.tallerFilter].label);
      els.tallerList.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-calendar2-heart"></i>
          <h3>Sin pedidos en "${escapeHtml(emptyLabel)}"</h3>
          <p class="mb-0 small">Cuando ingresen o avancen pedidos aparecerán aquí automáticamente.</p>
        </div>
      `;
      return;
    }

    els.tallerList.innerHTML = filtered.map((order) => {
      const isFuture = isFutureReservation(order);
      const meta = ESTADOS[order.estado] || ESTADOS.por_pagar;
      const origenClass = order.origen === "Estado WhatsApp" ? "origen-whatsapp" : "origen-catalogo";
      const origenIcon = order.origen === "Estado WhatsApp" ? "bi-whatsapp" : "bi-journal-richtext";
      const saldoPendiente = Number(order.Saldo_Pendiente) || 0;
      const abono = Number(order.Abono) || 0;

      const photoHtml = order.foto_referencia
        ? `<img src="${escapeAttr(order.foto_referencia)}" alt="Referencia ${escapeAttr(order.cliente)}" loading="lazy">`
        : `<div class="photo-placeholder">
             <i class="bi bi-flower1 fs-1"></i>
             <span>Sin foto de referencia</span>
           </div>`;

      const productosTexto = order.arreglos
        .map((a) => `${a.cantidad > 1 ? `${a.cantidad}× ` : ""}${a.nombre}`)
        .join(" + ");

      const extrasHtml = order.extras && order.extras.length > 0
        ? `<div class="extras-row">
            ${order.extras.map((ex) => `<span class="badge-extra-yellow"><i class="bi bi-star-fill me-1"></i>${escapeHtml(ex.etiqueta || `CON ${ex.nombre.toUpperCase()}`)}</span>`).join("")}
           </div>`
        : "";

      // Banner superior de fecha programada para la pestaña 📅 Reservas
      const futureBannerHtml = isFuture
        ? `<div class="reserva-date-banner">
             <span><i class="bi bi-calendar-event-fill me-1"></i>${escapeHtml(formatHumanDate(order.Fecha_Entrega))} • ${escapeHtml(order.Hora_Entrega || "Mañana")}</span>
             ${showPrices ? `<span>${saldoPendiente > 0 ? `Saldo: ${formatMoney(saldoPendiente)}` : "Pagado Total ✓"}</span>` : `<span>Reserva futura</span>`}
           </div>`
        : "";

      // Etiqueta destacada ES RESERVA cuando ya bajó a la cola del día de hoy
      const dueReservationTag = (!isFuture && order.es_reserva)
        ? `<div class="mb-2 d-flex flex-wrap gap-2 align-items-center">
             <span class="badge-es-reserva"><i class="bi bi-calendar2-check-fill"></i> ES RESERVA • ${escapeHtml(order.Hora_Entrega || "Hoy")}</span>
           </div>`
        : "";

      // Alerta de saldo pendiente visible únicamente para turka (admin)
      let saldoAlertHtml = "";
      if (isAdmin() && order.es_reserva && saldoPendiente > 0 && order.estado !== "entregado") {
        saldoAlertHtml = `
          <div class="saldo-alert-box">
            <div>
              <i class="bi bi-exclamation-triangle-fill me-1"></i>
              Saldo pendiente: <strong>${formatMoney(saldoPendiente)}</strong>
              ${abono > 0 ? `<div class="small fw-semibold opacity-75">Abonó ${formatMoney(abono)} • Cobrar antes de despachar</div>` : `<div class="small fw-semibold opacity-75">Sin abono • Cobrar antes de despachar</div>`}
            </div>
            <button type="button" class="btn-settle-balance" data-settle-id="${escapeAttr(order.id)}">
              Cobrar Saldo
            </button>
          </div>
        `;
      }

      let actionHtml = "";
      if (isFuture) {
        actionHtml = `
          <div class="reserva-readonly-note">
            <i class="bi bi-clock-history me-1"></i>
            Bajará automáticamente a la cola de <strong>${order.estado === "por_pagar" ? "Por Pagar" : "En Armado"}</strong> el ${escapeHtml(formatHumanDate(order.Fecha_Entrega))}.
          </div>
        `;
      } else if (meta.next && (!soloTaller || order.estado === "en_armado")) {
        actionHtml = `
          <button type="button" class="btn-stage-action ${meta.btnClass}" data-advance-id="${escapeAttr(order.id)}">
            <i class="bi ${meta.btnIcon} fs-5"></i>
            <span>${escapeHtml(meta.btnText)}</span>
          </button>
        `;
      } else if (order.estado === "entregado") {
        actionHtml = `
          <div class="delivered-done-banner">
            <div>
              <i class="bi bi-check-circle-fill me-1"></i> Entregado correctamente
              <div class="small fw-normal opacity-75">${formatTime(order.fecha_entrega || order.fecha_iso)}</div>
            </div>
            ${order.foto_entrega ? `
              <button type="button" class="proof-thumb-btn" data-zoom-src="${escapeAttr(order.foto_entrega)}" data-zoom-title="Evidencia de entrega — ${escapeAttr(order.cliente)}" aria-label="Ver foto de entrega">
                <img src="${escapeAttr(order.foto_entrega)}" alt="Foto de entrega">
              </button>
            ` : ""}
          </div>
        `;
      }

      const tieneNota = order.Lleva_Nota !== undefined
        ? Boolean(order.Lleva_Nota)
        : (order.dedicatoria && order.dedicatoria !== "Sin nota" && order.dedicatoria !== "Sin dedicatoria");

      const notaHtml = tieneNota
        ? `<div class="dedicatoria-box">
             <span class="dedicatoria-label"><i class="bi bi-envelope-heart-fill me-1"></i>Nota / Dedicatoria</span>
             <p class="dedicatoria-text">“${escapeHtml(order.dedicatoria)}”</p>
           </div>`
        : `<div class="badge-sin-nota">
             <i class="bi bi-slash-circle"></i> Sin nota
           </div>`;

      const extrasTagsArmador = order.extras && order.extras.length > 0
        ? `<div class="extras-row">
            ${order.extras.map((ex) => `<span class="badge-extra-yellow"><i class="bi bi-plus-circle-fill me-1"></i>+ ${escapeHtml(ex.nombre)}</span>`).join("")}
           </div>`
        : "";

      const comandaLabel = order.Numero_Comanda || `PRE-ORDEN #${order.id}`;

      // Tarjeta simplificada y visual para el armador: foto grande principal + Comanda Oficial CMD-XXX + extras + nota (o Sin nota) + Listo para Envío
      if (soloTaller) {
        return `
          <article class="taller-card armador-focus">
            ${futureBannerHtml}
            <div class="taller-photo-wrap" ${order.foto_referencia ? `data-zoom-src="${escapeAttr(order.foto_referencia)}" data-zoom-title="Comanda ${escapeAttr(comandaLabel)}"` : ""}>
              ${photoHtml}
              <div class="photo-badges-top">
                <span class="badge-estado estado-${escapeAttr(order.estado)}">${escapeHtml(isFuture ? "Reserva Pagada" : meta.label)}</span>
                <span class="badge-comanda-oficial">${escapeHtml(comandaLabel)}</span>
              </div>
            </div>

            <div class="taller-body">
              ${dueReservationTag}
              <div class="taller-productos mb-2">${escapeHtml(productosTexto)}</div>
              ${extrasTagsArmador}
              ${notaHtml}
              ${actionHtml}
            </div>
          </article>
        `;
      }

      return `
        <article class="taller-card">
          ${futureBannerHtml}
          <div class="taller-photo-wrap" ${order.foto_referencia ? `data-zoom-src="${escapeAttr(order.foto_referencia)}" data-zoom-title="Referencia — ${escapeAttr(order.cliente)}"` : ""}>
            ${photoHtml}
            <div class="photo-badges-top">
              <span class="badge-estado estado-${escapeAttr(order.estado)}">${escapeHtml(order.estado === "por_pagar" ? "⏳ PRE-ORDEN" : isFuture ? "Reserva Pagada" : meta.label)}</span>
              <span class="${order.Numero_Comanda ? "badge-comanda-oficial" : "badge-origen " + origenClass}">
                ${order.Numero_Comanda ? escapeHtml(order.Numero_Comanda) : `<i class="bi ${origenIcon} me-1"></i>${escapeHtml(order.origen)}`}
              </span>
            </div>
          </div>

          <div class="taller-body">
            ${dueReservationTag}
            <div class="taller-meta-top">
              <div>
                <h3 class="taller-cliente">${escapeHtml(order.cliente)}</h3>
                <div class="small text-muted">${escapeHtml(comandaLabel)} • ${formatTime(order.fecha_iso)} • ${escapeHtml(order.entrega ? order.entrega.nombre : "")}${order.Metodo_Pago ? ` • ${escapeHtml(order.Metodo_Pago)}` : ""}</div>
              </div>
              ${showPrices ? `<div class="taller-precio">${formatMoney(order.total)}</div>` : ""}
            </div>

            <div class="taller-productos">${escapeHtml(productosTexto)}</div>

            ${extrasHtml}
            ${saldoAlertHtml}
            ${notaHtml}
            ${actionHtml}
          </div>
        </article>
      `;
    }).join("");

    // Listeners botones de avance y cobro de saldo
    els.tallerList.querySelectorAll("[data-advance-id]").forEach((btn) => {
      btn.addEventListener("click", () => advanceOrderStage(btn.dataset.advanceId));
    });
    els.tallerList.querySelectorAll("[data-settle-id]").forEach((btn) => {
      btn.addEventListener("click", () => settleOrderBalance(btn.dataset.settleId));
    });

    bindZoomButtons(els.tallerList);
  }

  async function settleOrderBalance(orderId) {
    if (!isAdmin()) return;
    const order = state.pedidos.find((p) => p.id === orderId);
    if (!order) return;

    order.Abono = Number(order.total) || 0;
    order.Saldo_Pendiente = 0;
    order.estado_pago = "pagado_total";
    if (order.estado === "por_pagar") {
      order.estado = "en_armado";
    }
    order.sincronizado = IS_DEMO;
    saveLocalOrders();
    renderAllViews();
    showToast(`Saldo cobrado. Pedido #${order.id} pagado al 100% ✅`, "success");

    if (!IS_DEMO && navigator.onLine) {
      await updateOrderInBackend(order);
    }
  }

  async function advanceOrderStage(orderId) {
    const order = state.pedidos.find((p) => p.id === orderId);
    if (!order) return;

    // Confirmar pago desde Taller -> genera Comanda Oficial CMD-XXX y abre la Carta
    if (order.estado === "por_pagar") {
      await confirmPaymentAndGenerateComanda(orderId);
      return;
    }

    if (isFutureReservation(order)) {
      showToast("Esta reserva es para una fecha futura y aún no entra a despacho hoy", "warning");
      return;
    }

    if (isArmador() && order.estado !== "en_armado") {
      showToast("Solo puedes marcar pedidos En Armado como Listos para Envío", "warning");
      return;
    }

    const currentMeta = ESTADOS[order.estado];
    if (!currentMeta || !currentMeta.next) return;

    // Aviso a turka antes de despachar una reserva con saldo pendiente
    if (isAdmin() && order.estado === "en_armado" && (Number(order.Saldo_Pendiente) || 0) > 0) {
      const proceed = window.confirm(`⚠️ Esta reserva tiene un saldo pendiente de ${formatMoney(order.Saldo_Pendiente)}. ¿Deseas enviarla igual a Reparto?`);
      if (!proceed) return;
    }

    const nextStage = currentMeta.next;
    order.estado = nextStage;
    if (nextStage === "en_armado") {
      order.Abono = Number(order.total) || 0;
      order.Saldo_Pendiente = 0;
      order.estado_pago = "pagado_total";
    }
    if (nextStage === "entregado") {
      order.fecha_entrega = new Date().toISOString();
    }
    order.sincronizado = IS_DEMO;
    saveLocalOrders();
    renderAllViews();

    const labels = {
      en_armado: "Pago confirmado. Pedido enviado a Taller 🔵",
      en_camino: "Pedido marcado Listo para Envío 🟣",
      entregado: "Pedido marcado como Entregado 🟢"
    };
    showToast(labels[nextStage] || "Estado actualizado", "success");

    if (!IS_DEMO && navigator.onLine) {
      await updateOrderInBackend(order);
    }
  }

  /* ==========================================================================
     VISTA 3: REPARTO Y ENTREGAS (SOLO PEDIDOS EN CAMINO DE HOY)
     ========================================================================== */
  function renderReparto() {
    const enRuta = state.pedidos.filter((p) => isOfficialComanda(p) && p.estado === "en_camino" && !isFutureReservation(p));
    els.repartoTotalBadge.textContent = `${enRuta.length} en ruta`;

    if (enRuta.length === 0) {
      els.repartoList.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-scooter"></i>
          <h3>Sin entregas pendientes hoy</h3>
          <p class="mb-0 small">Cuando Taller marque un pedido de hoy como <strong>Listo para Envío</strong> aparecerá aquí.</p>
        </div>
      `;
      return;
    }

    els.repartoList.innerHTML = enRuta.map((order) => {
      const directLocUrl = order.Link_Ubicacion || extractLocationUrl(order.direccion || "");
      const mapsUrl = directLocUrl
        ? directLocUrl
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.direccion || "")}`;

      // Enrutamiento inteligente de Llamar y WhatsApp (receptor con teléfono -> receptor; sino -> comprador)
      const contact = resolveDeliveryContact(order);
      const waPhone = formatWhatsAppPhone(contact.telefonoDestino);
      const callDigits = normalizePhoneDigits(contact.telefonoDestino);
      const waText = encodeURIComponent("¡Hola! Te escribimos de TURKA Flowers, ya vamos en camino con tu entrega 🛵🌸");
      const waUrl = waPhone ? `https://wa.me/${waPhone}?text=${waText}` : `https://wa.me/?text=${waText}`;
      const telUrl = callDigits ? `tel:${callDigits}` : "#";

      const thumbHtml = order.foto_referencia
        ? `<img class="reparto-thumb" src="${escapeAttr(order.foto_referencia)}" alt="Arreglo" data-zoom-src="${escapeAttr(order.foto_referencia)}" data-zoom-title="Pedido — ${escapeAttr(order.cliente)}">`
        : `<div class="reparto-thumb-placeholder"><i class="bi bi-flower1"></i></div>`;

      const productos = order.arreglos.map((a) => `${a.cantidad > 1 ? `${a.cantidad}× ` : ""}${a.nombre}`).join(" + ");
      const extrasTags = (order.extras || []).map((e) => e.etiqueta || `CON ${e.nombre.toUpperCase()}`).join(" • ");
      const reservaBadge = order.es_reserva
        ? `<div class="mb-1"><span class="badge-es-reserva"><i class="bi bi-calendar2-check-fill"></i> ES RESERVA • ${escapeHtml(order.Hora_Entrega || "Hoy")}</span></div>`
        : "";

      const receptorLine = `<div class="reparto-contact-tag"><i class="bi bi-person-check-fill"></i><span>${escapeHtml(contact.label)}</span></div>`;

      return `
        <article class="reparto-card">
          <div class="reparto-top">
            ${thumbHtml}
            <div class="flex-grow-1">
              ${reservaBadge}
              <div class="d-flex justify-content-between align-items-start gap-2">
                <h3 class="h6 fw-bold mb-1">${escapeHtml(order.cliente)}</h3>
                <span class="badge-comanda-oficial">${escapeHtml(order.Numero_Comanda || order.id)}</span>
              </div>
              ${receptorLine}
              <div class="small fw-semibold text-secondary mb-1">${escapeHtml(productos)}</div>
              ${extrasTags ? `<div class="small fw-bold text-warning-emphasis">${escapeHtml(extrasTags)}</div>` : ""}
              <div class="small text-muted">${escapeHtml(order.entrega ? order.entrega.nombre : "")}</div>
            </div>
          </div>

          <div class="reparto-address-box">
            <i class="bi bi-geo-alt-fill text-danger fs-5"></i>
            <div class="flex-grow-1">
              ${directLocUrl ? `<div class="reparto-pin-badge"><i class="bi bi-pin-map-fill"></i> Pin directo de Maps / Waze</div>` : ""}
              <div style="word-break: break-word;">${escapeHtml(order.direccion)}</div>
              ${order.Referencia_Adicional ? `<div class="reparto-ref-extra"><i class="bi bi-house-door-fill text-primary me-1"></i>Ref: ${escapeHtml(order.Referencia_Adicional)}</div>` : ""}
            </div>
          </div>

          <div class="reparto-actions">
            <a class="btn-reparto btn-reparto-maps" href="${escapeAttr(mapsUrl)}" target="_blank" rel="noopener noreferrer">
              <i class="bi bi-map-fill fs-5"></i>
              <span>Abrir Maps</span>
            </a>

            <a class="btn-reparto btn-reparto-call" href="${escapeAttr(telUrl)}">
              <i class="bi bi-telephone-fill"></i>
              <span>Llamar</span>
            </a>

            <a class="btn-reparto btn-reparto-wa" href="${escapeAttr(waUrl)}" target="_blank" rel="noopener noreferrer">
              <i class="bi bi-whatsapp"></i>
              <span>WhatsApp</span>
            </a>

            <button type="button" class="btn-reparto btn-reparto-camera" data-deliver-photo-id="${escapeAttr(order.id)}">
              <i class="bi bi-camera-fill fs-5"></i>
              <span>Tomar Foto y Entregar</span>
            </button>
          </div>
        </article>
      `;
    }).join("");

    els.repartoList.querySelectorAll("[data-deliver-photo-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.entregaTargetOrderId = btn.dataset.deliverPhotoId;
        els.inputFotoEntrega.value = "";
        els.inputFotoEntrega.click();
      });
    });

    bindZoomButtons(els.repartoList);
  }

  async function handleDeliveryPhotoChange(event) {
    const file = event.target.files && event.target.files[0];
    const orderId = state.entregaTargetOrderId;
    if (!file || !orderId) return;

    const order = state.pedidos.find((p) => p.id === orderId);
    if (!order) return;

    try {
      showToast("Comprimiendo foto de entrega…", "info");
      const compressed = await compressImageToBase64(file, 800, 0.72);
      order.foto_entrega = compressed.dataUrl;
      order.estado = "entregado";
      order.fecha_entrega = new Date().toISOString();
      order.sincronizado = IS_DEMO;

      saveLocalOrders();
      renderAllViews();
      showToast(`Entrega confirmada con foto (${compressed.sizeKb} KB) 🟢`, "success");

      if (!IS_DEMO && navigator.onLine) {
        await updateOrderInBackend(order);
      }
    } catch (err) {
      console.error(err);
      showToast("Error al procesar la foto de entrega", "danger");
    } finally {
      state.entregaTargetOrderId = null;
      els.inputFotoEntrega.value = "";
    }
  }

  /* ==========================================================================
     VISTA 4: CIERRE Y CONTROL (DUEÑA)
     ========================================================================== */
  function renderCierre() {
    const hoy = new Date();
    const todayYmd = getLocalYMD(hoy);
    const todayStr = hoy.toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long"
    });
    els.cierreFechaHoy.textContent = capitalize(todayStr);

    // Pedidos del día (no reservas futuras) + reservas cuya fecha es hoy
    const pedidosHoy = state.pedidos.filter((p) => {
      if (isFutureReservation(p)) return false;
      return isSameLocalDay(p.fecha_iso, hoy) || (p.es_reserva && p.Fecha_Entrega === todayYmd);
    });

    // Reservas futuras activas (separadas de las ventas del día)
    const reservasActivas = state.pedidos.filter((p) => isFutureReservation(p));
    let totalAbonosReservas = 0;
    let totalSaldosReservas = 0;
    reservasActivas.forEach((r) => {
      totalAbonosReservas += Number(r.Abono) || 0;
      totalSaldosReservas += Number(r.Saldo_Pendiente) || 0;
    });

    els.cierreReservasCount.textContent = String(reservasActivas.length);
    els.cierreReservasAbonos.textContent = formatMoney(totalAbonosReservas);
    els.cierreReservasSaldos.textContent = formatMoney(totalSaldosReservas);

    let vendidoHoy = 0;
    let porCobrar = 0;
    let totalWhatsapp = 0;
    let totalCatalogo = 0;

    pedidosHoy.forEach((p) => {
      const monto = Number(p.total) || 0;
      if (p.estado === "por_pagar") {
        porCobrar += monto;
      } else if (p.es_reserva && (Number(p.Saldo_Pendiente) || 0) > 0) {
        vendidoHoy += Number(p.Abono) || 0;
        porCobrar += Number(p.Saldo_Pendiente) || 0;
      } else {
        vendidoHoy += monto;
      }

      if (p.origen === "Estado WhatsApp") {
        totalWhatsapp += monto;
      } else {
        totalCatalogo += monto;
      }
    });

    els.kpiVendido.textContent = formatMoney(vendidoHoy);
    els.kpiPorCobrar.textContent = formatMoney(porCobrar);
    els.kpiPedidos.textContent = String(pedidosHoy.length);

    // Comparativa WhatsApp vs Catálogo
    const totalOrigenes = totalWhatsapp + totalCatalogo;
    const pctWa = totalOrigenes > 0 ? Math.round((totalWhatsapp / totalOrigenes) * 100) : 0;
    const pctCat = totalOrigenes > 0 ? 100 - pctWa : 0;

    els.compWhatsappMeta.textContent = `${formatMoney(totalWhatsapp)} (${pctWa}%)`;
    els.compCatalogoMeta.textContent = `${formatMoney(totalCatalogo)} (${pctCat}%)`;
    els.barWhatsapp.style.width = `${pctWa}%`;
    els.barCatalogo.style.width = `${pctCat}%`;

    // Estado de sincronización
    const lastSync = localStorage.getItem(CFG.LAST_SYNC_KEY);
    if (IS_DEMO) {
      els.syncStatusText.textContent = "Modo Demo activo (respaldo automático en LocalStorage). Configura API_URL en config.js para conectar Google Sheets.";
    } else if (lastSync) {
      els.syncStatusText.textContent = `Última sincronización: ${formatDateTime(lastSync)}`;
    } else {
      els.syncStatusText.textContent = "Conectado a Google Apps Script. Toca para sincronizar.";
    }

    // Historial del día
    els.historialCountBadge.textContent = `${pedidosHoy.length} pedido${pedidosHoy.length === 1 ? "" : "s"}`;

    if (pedidosHoy.length === 0) {
      els.cierreHistorialList.innerHTML = `
        <div class="text-center text-muted py-3 small">
          Aún no hay pedidos registrados hoy.
        </div>
      `;
      return;
    }

    els.cierreHistorialList.innerHTML = pedidosHoy.map((order) => {
      const meta = ESTADOS[order.estado] || ESTADOS.por_pagar;
      return `
        <div class="history-item">
          <div>
            <div class="history-title">
              ${escapeHtml(order.cliente)}
              <span class="badge-estado estado-${escapeAttr(order.estado)} ms-1" style="font-size:0.65rem;padding:3px 7px;">${escapeHtml(meta.label)}</span>
            </div>
            <div class="history-sub">
              ${formatTime(order.fecha_iso)} • ${escapeHtml(order.origen)} • #${escapeHtml(order.id)}
            </div>
          </div>
          <div class="history-right">
            <div class="history-amount">${formatMoney(order.total)}</div>
            ${order.foto_entrega ? `
              <button type="button" class="btn btn-link btn-sm p-0 text-success fw-bold text-decoration-none" data-zoom-src="${escapeAttr(order.foto_entrega)}" data-zoom-title="Evidencia — ${escapeAttr(order.cliente)}">
                <i class="bi bi-camera-fill"></i> Foto
              </button>
            ` : ""}
          </div>
        </div>
      `;
    }).join("");

    bindZoomButtons(els.cierreHistorialList);
  }

  /* ==========================================================================
     MÓDULO DE INVENTARIO (FLORES, PRODUCTOS E INSUMOS — SOLO USUARIO turka)
     ========================================================================== */
  function loadLocalInventory() {
    try {
      const raw = localStorage.getItem(CFG.INVENTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.inventario = parsed;
          return;
        }
      }
    } catch (err) {
      console.warn("Error leyendo inventario de LocalStorage:", err);
    }

    state.inventario = structuredCloneFallback(CFG.INVENTARIO_INICIAL || []);
    saveLocalInventory();
  }

  function saveLocalInventory() {
    try {
      localStorage.setItem(CFG.INVENTORY_STORAGE_KEY, JSON.stringify(state.inventario));
    } catch (err) {
      console.warn("Error guardando inventario en LocalStorage:", err);
    }
    updateInventoryBadges();
  }

  function updateInventoryBadges() {
    const lowCount = state.inventario.filter((i) => Number(i.Stock_Actual) <= Number(i.Stock_Minimo)).length;
    if (els.navBadgeInventario) {
      els.navBadgeInventario.textContent = String(lowCount);
      els.navBadgeInventario.classList.toggle("d-none", lowCount === 0);
    }
    if (els.invLowStockBanner && els.invLowStockText) {
      els.invLowStockBanner.classList.toggle("d-none", lowCount === 0);
      els.invLowStockText.textContent = `${lowCount} ítem${lowCount === 1 ? "" : "s"} con STOCK BAJO`;
    }
  }

  function renderInventario() {
    if (!isAdmin() || !els.inventarioList) return;
    updateInventoryBadges();

    const q = normalizeSearchText(els.inputBuscarInventario ? els.inputBuscarInventario.value.trim() : "");

    const filtered = state.inventario.filter((item) => {
      if (state.invCategory !== "Todo" && item.Categoria !== state.invCategory) return false;
      if (state.invOnlyLowStock && Number(item.Stock_Actual) > Number(item.Stock_Minimo)) return false;
      if (q) {
        const matchName = normalizeSearchText(item.Nombre).includes(q);
        const matchCat = normalizeSearchText(item.Categoria).includes(q);
        const matchId = normalizeSearchText(item.ID).includes(q);
        if (!matchName && !matchCat && !matchId) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      els.inventarioList.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-box-seam"></i>
          <h3>Sin ítems en esta vista</h3>
          <p class="mb-0 small">Prueba otro filtro o toca <strong>+ Agregar Item</strong>.</p>
        </div>
      `;
      return;
    }

    els.inventarioList.innerHTML = filtered.map((item) => {
      const stock = Number(item.Stock_Actual) || 0;
      const minimo = Number(item.Stock_Minimo) || 0;
      const isLow = stock <= minimo;
      const costo = Number(item.Costo_Unitario) || 0;
      const venta = Number(item.Precio_Venta) || 0;

      return `
        <article class="inv-card ${isLow ? "low-stock" : ""}">
          <div class="inv-card-top">
            <div>
              <div class="d-flex align-items-center gap-2 flex-wrap mb-1">
                <span class="badge-inv-cat">${escapeHtml(item.Categoria)}</span>
                <span class="small text-muted fw-bold">${escapeHtml(item.ID)}</span>
              </div>
              <h3 class="inv-name">${escapeHtml(item.Nombre)}</h3>
              <div class="inv-meta">
                Mín: ${minimo} ${escapeHtml(item.Unidad)} • Costo: ${formatMoney(costo)}${venta > 0 ? ` • Venta: ${formatMoney(venta)}` : ""}
              </div>
            </div>
            ${isLow ? `<span class="badge-stock-bajo"><i class="bi bi-exclamation-triangle-fill me-1"></i>STOCK BAJO</span>` : ""}
          </div>

          <div class="inv-controls-row">
            <div class="inv-stepper">
              <button type="button" class="btn-inv-step minus" data-inv-step="-1" data-inv-id="${escapeAttr(item.ID)}" aria-label="Restar 1 a ${escapeAttr(item.Nombre)}">−</button>
              <div class="inv-stock-readout">
                <span class="inv-stock-num">${stock}</span>
                <span class="inv-stock-unit">${escapeHtml(item.Unidad)}</span>
              </div>
              <button type="button" class="btn-inv-step plus" data-inv-step="1" data-inv-id="${escapeAttr(item.ID)}" aria-label="Sumar 1 a ${escapeAttr(item.Nombre)}">+</button>
            </div>

            <div class="inv-edit-actions">
              <button type="button" class="btn-inv-icon" data-inv-edit="${escapeAttr(item.ID)}" aria-label="Editar ${escapeAttr(item.Nombre)}">
                <i class="bi bi-pencil-fill"></i>
              </button>
              <button type="button" class="btn-inv-icon delete" data-inv-delete="${escapeAttr(item.ID)}" aria-label="Eliminar ${escapeAttr(item.Nombre)}">
                <i class="bi bi-trash3-fill"></i>
              </button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    els.inventarioList.querySelectorAll("[data-inv-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        adjustInventoryStock(btn.dataset.invId, Number(btn.dataset.invStep));
      });
    });

    els.inventarioList.querySelectorAll("[data-inv-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = state.inventario.find((i) => i.ID === btn.dataset.invEdit);
        if (found) openInventarioModal(found);
      });
    });

    els.inventarioList.querySelectorAll("[data-inv-delete]").forEach((btn) => {
      btn.addEventListener("click", () => deleteInventarioItem(btn.dataset.invDelete));
    });
  }

  async function adjustInventoryStock(id, delta) {
    if (!isAdmin()) return;
    const item = state.inventario.find((i) => i.ID === id);
    if (!item) return;

    item.Stock_Actual = Math.max(0, (Number(item.Stock_Actual) || 0) + delta);
    item.Ultima_Actualizacion = new Date().toISOString();
    saveLocalInventory();
    renderInventario();
    renderCajaCatalogo();

    if (!IS_DEMO && navigator.onLine) {
      await syncInventoryItemToBackend(item);
    }
  }

  function openInventarioModal(item) {
    if (!isAdmin()) return;
    const isEdit = Boolean(item);
    els.inventarioModalTitle.textContent = isEdit ? "Editar Ítem de Inventario" : "Agregar Ítem de Inventario";
    els.invFormId.value = isEdit ? item.ID : "";
    els.invFormNombre.value = isEdit ? item.Nombre : "";
    els.invFormCategoria.value = isEdit ? item.Categoria : "Flores";
    els.invFormUnidad.value = isEdit ? item.Unidad : "tallos";
    els.invFormStock.value = isEdit ? String(item.Stock_Actual) : "10";
    els.invFormMinimo.value = isEdit ? String(item.Stock_Minimo) : "5";
    els.invFormCosto.value = isEdit ? String(item.Costo_Unitario || 0) : "";
    els.invFormPrecio.value = isEdit && item.Precio_Venta ? String(item.Precio_Venta) : "";

    if (window.bootstrap && window.bootstrap.Modal) {
      window.bootstrap.Modal.getOrCreateInstance(els.inventarioModalEl).show();
    }
  }

  async function handleSaveInventarioItem() {
    if (!isAdmin()) return;
    const nombre = els.invFormNombre.value.trim();
    if (!nombre) {
      showToast("Escribe el nombre del ítem", "warning");
      els.invFormNombre.focus();
      return;
    }

    const existingId = els.invFormId.value.trim();
    const categoria = els.invFormCategoria.value;
    const prefix = categoria === "Flores" ? "INV-F" : categoria === "Insumos" ? "INV-I" : "INV-P";
    const id = existingId || `${prefix}${Date.now().toString().slice(-4)}`;

    const updatedItem = {
      ID: id,
      Nombre: nombre,
      Categoria: categoria,
      Unidad: els.invFormUnidad.value,
      Stock_Actual: Math.max(0, Number(els.invFormStock.value) || 0),
      Stock_Minimo: Math.max(0, Number(els.invFormMinimo.value) || 0),
      Costo_Unitario: Math.max(0, Number(els.invFormCosto.value) || 0),
      Precio_Venta: Math.max(0, Number(els.invFormPrecio.value) || 0),
      Ultima_Actualizacion: new Date().toISOString()
    };

    const idx = state.inventario.findIndex((i) => i.ID === id);
    if (idx >= 0) {
      state.inventario[idx] = updatedItem;
    } else {
      state.inventario.unshift(updatedItem);
    }

    saveLocalInventory();
    renderInventario();
    renderCajaCatalogo();

    if (window.bootstrap && window.bootstrap.Modal) {
      const m = window.bootstrap.Modal.getInstance(els.inventarioModalEl);
      if (m) m.hide();
    }
    showToast(existingId ? `Ítem "${nombre}" actualizado` : `Ítem "${nombre}" agregado al inventario`, "success");

    if (!IS_DEMO && navigator.onLine) {
      await syncInventoryItemToBackend(updatedItem);
    }
  }

  async function deleteInventarioItem(id) {
    if (!isAdmin()) return;
    const item = state.inventario.find((i) => i.ID === id);
    if (!item) return;
    const ok = window.confirm(`¿Eliminar "${item.Nombre}" del inventario?`);
    if (!ok) return;

    state.inventario = state.inventario.filter((i) => i.ID !== id);
    saveLocalInventory();
    renderInventario();
    renderCajaCatalogo();
    showToast(`"${item.Nombre}" eliminado del inventario`, "info");

    if (!IS_DEMO && navigator.onLine) {
      try {
        await fetch(CFG.API_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ action: "eliminar_inventario", id })
        });
      } catch (err) {
        console.warn("No se pudo eliminar el ítem en Sheets:", err);
      }
    }
  }

  async function syncInventoryItemToBackend(item) {
    try {
      await fetch(CFG.API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "guardar_inventario", item })
      });
    } catch (err) {
      console.warn("No se pudo sincronizar inventario con Sheets:", err);
    }
  }

  function renderAllViews() {
    renderPendientesPago();
    renderTaller();
    renderReparto();
    renderInventario();
    renderCierre();
  }

  /* ==========================================================================
     PERSISTENCIA LOCAL (MODO DEMO) Y SINCRONIZACIÓN CON GOOGLE APPS SCRIPT
     ========================================================================== */
  function loadLocalOrders() {
    try {
      const raw = localStorage.getItem(CFG.LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.pedidos = parsed;
          // Migración automática: pedidos ya pagados de versiones previas reciben CMD-XXX oficial
          let migrated = false;
          state.pedidos.forEach((p) => {
            if (p.estado && p.estado !== "por_pagar" && !p.Numero_Comanda) {
              p.Numero_Comanda = getNextComandaNumber();
              p.Estado_Pago = p.Estado_Pago || p.estado_pago || "pagado_total";
              p.Fecha_Pago = p.Fecha_Pago || p.fecha_iso || new Date().toISOString();
              migrated = true;
            }
          });
          if (migrated) saveLocalOrders();
          return;
        }
      }
    } catch (err) {
      console.warn("Error leyendo LocalStorage:", err);
    }

    // Si está en Modo Demo y vacío por primera vez, precargar pedidos de ejemplo (1 Pre-Orden + 3 Comandas Oficiales)
    if (IS_DEMO) {
      state.pedidos = createDemoOrders();
      saveLocalOrders();
    }
  }

  function saveLocalOrders() {
    try {
      localStorage.setItem(CFG.LOCAL_STORAGE_KEY, JSON.stringify(state.pedidos));
    } catch (err) {
      console.warn("LocalStorage lleno o no disponible:", err);
      showToast("Memoria local casi llena; sincroniza con Google Sheets", "warning");
    }
  }

  async function postOrderToBackend(order) {
    try {
      const payload = {
        action: "crear_pedido",
        pedido: {
          ...order,
          foto_referencia_base64: order.foto_referencia
        }
      };

      const res = await fetch(CFG.API_URL, {
        method: "POST",
        // text/plain evita preflight CORS en Google Apps Script
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data && data.ok) {
        if (data.foto_referencia_url) {
          order.foto_referencia = data.foto_referencia_url;
        }
        order.sincronizado = true;
        saveLocalOrders();
        localStorage.setItem(CFG.LAST_SYNC_KEY, new Date().toISOString());
        return true;
      }
    } catch (err) {
      console.warn("No se pudo enviar el pedido al backend:", err);
    }
    return false;
  }

  async function updateOrderInBackend(order) {
    try {
      const payload = {
        action: "actualizar_estado",
        id: order.id,
        estado: order.estado,
        fecha_entrega: order.fecha_entrega || "",
        Abono: order.Abono,
        Saldo_Pendiente: order.Saldo_Pendiente,
        estado_pago: order.estado_pago || "",
        Estado_Pago: order.Estado_Pago || order.estado_pago || "",
        Numero_Comanda: order.Numero_Comanda || "",
        Fecha_Pago: order.Fecha_Pago || "",
        comprobante_pago_base64: order.Comprobante_Pago && order.Comprobante_Pago.startsWith("data:image") ? order.Comprobante_Pago : "",
        foto_entrega_base64: order.foto_entrega && order.foto_entrega.startsWith("data:image") ? order.foto_entrega : ""
      };

      const res = await fetch(CFG.API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data && data.ok) {
        if (data.foto_entrega_url) {
          order.foto_entrega = data.foto_entrega_url;
        }
        order.sincronizado = true;
        saveLocalOrders();
        localStorage.setItem(CFG.LAST_SYNC_KEY, new Date().toISOString());
        return true;
      }
    } catch (err) {
      console.warn("No se pudo actualizar estado en backend:", err);
    }
    return false;
  }

  async function syncWithBackend(userTriggered) {
    if (IS_DEMO) {
      if (userTriggered) {
        showToast("Modo Demo activo: pega tu URL de Apps Script en config.js para sincronizar con Sheets", "warning");
      }
      return;
    }

    if (!navigator.onLine) {
      if (userTriggered) showToast("Sin conexión a internet. Los datos siguen seguros en tu teléfono.", "warning");
      return;
    }

    state.syncing = true;
    updateConnectionBadge();
    els.btnSincronizar.classList.add("spinning");
    els.btnSincronizar.disabled = true;

    try {
      // 1. Subir pedidos locales pendientes primero
      const pendientes = state.pedidos.filter((p) => !p.sincronizado);
      for (const p of pendientes) {
        await postOrderToBackend(p);
      }

      // 2. Traer pedidos y catálogo desde Google Sheets
      const res = await fetch(`${CFG.API_URL}?action=todo`, { method: "GET" });
      const data = await res.json();

      if (data && data.ok) {
        if (Array.isArray(data.pedidos)) {
          state.pedidos = data.pedidos;
          saveLocalOrders();
        }
        if (Array.isArray(data.clientes)) {
          state.clientes = sortClientsList(data.clientes);
          saveLocalClients();
        }
        if (Array.isArray(data.inventario) && data.inventario.length > 0) {
          state.inventario = data.inventario;
          saveLocalInventory();
          renderCajaCatalogo();
        }
        if (data.catalogo && Array.isArray(data.catalogo.arreglos) && data.catalogo.arreglos.length > 0) {
          const defaultsById = new Map((CFG.CATALOGO.arreglos || []).map((a) => [a.id, a]));
          data.catalogo.arreglos = data.catalogo.arreglos.map((a) => {
            const def = defaultsById.get(a.id);
            return {
              ...a,
              ref: a.ref || (def && def.ref) || "",
              foto: a.foto || (def && def.foto) || ""
            };
          });
          state.catalogo = data.catalogo;
          saveLocalCatalog();
          renderCajaCatalogo();
          updateCajaLiveSummary();
        }
        if (data.configuracion && Number(data.configuracion.TASA_BDV_BCV) > 0) {
          state.tasaBcv = {
            valor: Number(data.configuracion.TASA_BDV_BCV),
            updatedAt: data.configuracion.TASA_BDV_BCV_UPDATED || new Date().toISOString(),
            source: "Sheets"
          };
          localStorage.setItem(CFG.RATE_STORAGE_KEY, JSON.stringify(state.tasaBcv));
          updateRateUi();
          updateCajaLiveSummary();
        }
        localStorage.setItem(CFG.LAST_SYNC_KEY, new Date().toISOString());
        renderAllViews();
        if (userTriggered) showToast("Sincronizado con Google Sheets correctamente", "success");
      } else if (userTriggered) {
        showToast("Respuesta inesperada del servidor de Google Sheets", "warning");
      }
    } catch (err) {
      console.error("Error de sincronización:", err);
      if (userTriggered) showToast("Error al conectar con Google Sheets. Revisa API_URL.", "danger");
    } finally {
      state.syncing = false;
      els.btnSincronizar.classList.remove("spinning");
      els.btnSincronizar.disabled = false;
      updateConnectionBadge();
      renderCierre();
    }
  }

  /* ==========================================================================
     UTILIDADES: COMPRESIÓN CANVAS, PORTAPAPELES, MODAL, TOASTS Y PWA
     ========================================================================== */
  function compressImageToBase64(file, maxSize = 800, quality = 0.74) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => reject(new Error("Formato de imagen inválido"));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxSize || height > maxSize) {
            if (width >= height) {
              height = Math.round((height * maxSize) / width);
              width = maxSize;
            } else {
              width = Math.round((width * maxSize) / height);
              height = maxSize;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          const approxBytes = Math.round((dataUrl.length * 3) / 4);
          resolve({
            dataUrl,
            width,
            height,
            sizeKb: Math.max(1, Math.round(approxBytes / 1024))
          });
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      // Continuar al fallback
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      return copied;
    } catch (_) {
      return false;
    }
  }

  function bindZoomButtons(container) {
    container.querySelectorAll("[data-zoom-src]").forEach((el) => {
      el.addEventListener("click", () => {
        const src = el.dataset.zoomSrc;
        if (!src) return;
        els.photoModalImg.src = src;
        els.photoModalTitle.textContent = el.dataset.zoomTitle || "Foto del pedido";
        if (window.bootstrap && window.bootstrap.Modal) {
          window.bootstrap.Modal.getOrCreateInstance(els.photoModalEl).show();
        }
      });
    });
  }

  function showToast(message, variant = "info") {
    const iconMap = {
      success: "bi-check-circle-fill",
      warning: "bi-exclamation-triangle-fill",
      danger: "bi-x-circle-fill",
      info: "bi-info-circle-fill"
    };

    const toast = document.createElement("div");
    toast.className = `turka-toast toast-${variant}`;
    toast.innerHTML = `<i class="bi ${iconMap[variant] || iconMap.info} fs-5"></i><span>${escapeHtml(message)}</span>`;
    els.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s ease";
      setTimeout(() => toast.remove(), 260);
    }, 3000);
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((err) => {
          console.warn("Service Worker no registrado:", err);
        });
      });
    }
  }

  function generatePreOrderId() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const rand = Math.floor(10 + Math.random() * 89);
    return `PRE-${hh}${mm}${rand}`;
  }

  function generateOrderId() {
    return generatePreOrderId();
  }

  function formatMoney(value) {
    const num = Number(value) || 0;
    return `${CFG.CURRENCY}${Number.isInteger(num) ? num : num.toFixed(2)}`;
  }

  function formatMoneyUsd(value) {
    const num = Number(value) || 0;
    return `${CFG.CURRENCY}${num.toFixed(2)}`;
  }

  function formatRateNum(value) {
    const num = Number(value) || 0;
    const [intPart, decPart] = num.toFixed(2).split(".");
    return `${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${decPart}`;
  }

  function formatBs(value) {
    return `Bs. ${formatRateNum(value)}`;
  }

  function formatTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  }

  function formatDateTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  function getLocalYMD(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getTomorrowYMD() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return getLocalYMD(d);
  }

  function getFutureYMD(daysAhead) {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return getLocalYMD(d);
  }

  function isFutureReservation(order) {
    if (!order || !order.Fecha_Entrega) return false;
    if (order.estado === "entregado") return false;
    return String(order.Fecha_Entrega) > getLocalYMD();
  }

  function formatHumanDate(ymd) {
    if (!ymd) return "";
    const parts = String(ymd).split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return capitalize(d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }));
  }

  function isSameLocalDay(iso, refDate) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return false;
    return (
      d.getFullYear() === refDate.getFullYear() &&
      d.getMonth() === refDate.getMonth() &&
      d.getDate() === refDate.getDate()
    );
  }

  function capitalize(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }

  function structuredCloneFallback(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /* ==========================================================================
     DATOS DE DEMOSTRACIÓN INICIALES (SOLO SI API_URL ESTÁ VACÍA Y SIN DATOS)
     ========================================================================== */
  function makeDemoBouquetSvg(title, petalColor, accentColor) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#F8FAFC"/>
          <stop offset="100%" stop-color="${accentColor}"/>
        </linearGradient>
      </defs>
      <rect width="640" height="420" fill="url(#g)"/>
      <path d="M250 220 L390 220 L345 385 L295 385 Z" fill="#D6B588"/>
      <path d="M295 275 Q320 295 345 275" stroke="#15803D" stroke-width="10" fill="none"/>
      <circle cx="265" cy="185" r="48" fill="${petalColor}"/>
      <circle cx="320" cy="145" r="54" fill="${petalColor}"/>
      <circle cx="375" cy="185" r="48" fill="${petalColor}"/>
      <circle cx="295" cy="205" r="42" fill="#FFFFFF" opacity="0.75"/>
      <circle cx="348" cy="205" r="42" fill="#FFFFFF" opacity="0.75"/>
      <text x="320" y="398" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="22" fill="#334155">${title}</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  function createDemoOrders() {
    const now = Date.now();
    const todayYmd = getLocalYMD();
    const inTwoDaysYmd = getFutureYMD(2);
    return [
      {
        id: "PRE-101",
        Numero_Comanda: "",
        Estado_Pago: "por_pagar",
        Fecha_Pago: "",
        Comprobante_Pago: "",
        fecha_iso: new Date(now - 1000 * 60 * 12).toISOString(),
        cliente: "Andrea Morales",
        telefono: "0998123456",
        direccion: "Av. Amazonas y Naciones Unidas, Edificio Solaris Piso 3",
        dedicatoria: "Feliz cumpleaños mamá, gracias por todo tu amor",
        origen: "Estado WhatsApp",
        arreglos: [{ id: "ramo_12_rosas", nombre: "Ramo 12 Rosas", precio: 35, cantidad: 1 }],
        extras: [
          { id: "extra_chocolates", nombre: "Chocolates", etiqueta: "CON CHOCOLATES", precio: 5 },
          { id: "extra_globo", nombre: "Globo", etiqueta: "CON GLOBO", precio: 4 }
        ],
        entrega: { id: "delivery_norte", nombre: "Delivery Norte", precio: 5 },
        total: 49,
        estado: "por_pagar",
        es_reserva: false,
        Fecha_Entrega: todayYmd,
        Hora_Entrega: "Hoy",
        Abono: 0,
        Saldo_Pendiente: 49,
        estado_pago: "por_pagar",
        foto_referencia: makeDemoBouquetSvg("Ramo 12 Rosas", "#E11D48", "#FFE4E6"),
        foto_entrega: "",
        sincronizado: true
      },
      {
        id: "CMD-101",
        Numero_Comanda: "CMD-101",
        Estado_Pago: "pagado_total",
        Fecha_Pago: new Date(now - 1000 * 60 * 30).toISOString(),
        Comprobante_Pago: "",
        fecha_iso: new Date(now - 1000 * 60 * 35).toISOString(),
        cliente: "Carlos Mendoza",
        telefono: "0987654321",
        direccion: "Calle Bolívar 412 y Rocafuerte, casa portón verde",
        dedicatoria: "Que tengas un día brillante como estos girasoles",
        origen: "Catálogo",
        arreglos: [{ id: "caja_girasoles", nombre: "Caja Girasoles", precio: 42, cantidad: 1 }],
        extras: [{ id: "extra_peluche", nombre: "Peluche", etiqueta: "CON PELUCHE", precio: 10 }],
        entrega: { id: "delivery_centro", nombre: "Delivery Centro", precio: 3 },
        total: 55,
        estado: "en_armado",
        es_reserva: false,
        Fecha_Entrega: todayYmd,
        Hora_Entrega: "Hoy",
        Abono: 55,
        Saldo_Pendiente: 0,
        estado_pago: "pagado_total",
        foto_referencia: makeDemoBouquetSvg("Caja Girasoles", "#F59E0B", "#FEF3C7"),
        foto_entrega: "",
        sincronizado: true
      },
      {
        id: "CMD-102",
        Numero_Comanda: "CMD-102",
        Estado_Pago: "pagado_total",
        Fecha_Pago: new Date(now - 1000 * 60 * 50).toISOString(),
        Comprobante_Pago: "",
        fecha_iso: new Date(now - 1000 * 60 * 55).toISOString(),
        cliente: "Lucía Vega",
        telefono: "0994455667",
        direccion: "Parque La Carolina, entrada Cruz del Papa",
        dedicatoria: "Para la mejor amiga del mundo — Te quiero!",
        origen: "Estado WhatsApp",
        arreglos: [{ id: "promo_estado", nombre: "Promo Estado", precio: 15, cantidad: 1 }],
        extras: [{ id: "extra_chocolates", nombre: "Chocolates", etiqueta: "CON CHOCOLATES", precio: 5 }],
        entrega: { id: "delivery_centro", nombre: "Delivery Centro", precio: 3 },
        total: 23,
        estado: "en_camino",
        es_reserva: false,
        Fecha_Entrega: todayYmd,
        Hora_Entrega: "Hoy",
        Abono: 23,
        Saldo_Pendiente: 0,
        estado_pago: "pagado_total",
        foto_referencia: makeDemoBouquetSvg("Promo Estado", "#EC4899", "#FCE7F3"),
        foto_entrega: "",
        sincronizado: true
      },
      {
        id: "CMD-103",
        Numero_Comanda: "CMD-103",
        Estado_Pago: "abono",
        Fecha_Pago: new Date(now - 1000 * 60 * 4).toISOString(),
        Comprobante_Pago: "",
        fecha_iso: new Date(now - 1000 * 60 * 5).toISOString(),
        cliente: "Fernanda Salazar",
        telefono: "0993344556",
        direccion: "Av. Shyris y Portugal, Torre Norte Depto 5B",
        dedicatoria: "Feliz aniversario amor, por muchos años más juntos",
        origen: "Estado WhatsApp",
        arreglos: [{ id: "arreglo_especial", nombre: "Arreglo Especial", precio: 55, cantidad: 1 }],
        extras: [{ id: "extra_chocolates", nombre: "Chocolates", etiqueta: "CON CHOCOLATES", precio: 5 }],
        entrega: { id: "delivery_norte", nombre: "Delivery Norte", precio: 5 },
        total: 65,
        estado: "en_armado",
        es_reserva: true,
        Fecha_Entrega: inTwoDaysYmd,
        Hora_Entrega: "Mañana",
        Abono: 32.5,
        Saldo_Pendiente: 32.5,
        estado_pago: "abono",
        foto_referencia: makeDemoBouquetSvg("Arreglo Especial", "#9333EA", "#F3E8FF"),
        foto_entrega: "",
        sincronizado: true
      }
    ];
  }
})();
