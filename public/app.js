"use strict";

// CONFIGURACIÓN DEL BACKEND (ruta relativa para localhost, red local y producción)
const API_URL = "/api/transactions";
const CATEGORIES_URL = "/api/categories";
const AUTH_LOGIN_URL = "/api/auth/login";
const AUTH_REGISTER_URL = "/api/auth/register";
const AUTH_VERIFY_URL = "/api/auth/verify";
const AUTH_CONFIG_URL = "/api/auth/config";

const AUTH_TOKEN_KEY = "expense_auth_token";
const LANG_KEY = "expense_lang";
const THEME_KEY = "expense_theme";

const PAYMENT_METHODS = ["efectivo", "yape", "plin", "transferencia", "tarjeta"];

const CATEGORY_COLORS = [
  "#3b82f6",
  "#f59e0b",
  "#ef4444",
  "#10b981",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#84cc16",
];

// Categorías iniciales por defecto
const defaultCategories = [
  { id: "salary", name: "💰 Salario", type: "income" },
  { id: "freelance", name: "💻 Freelance", type: "income" },
  { id: "food", name: "🍎 Comida", type: "expense" },
  { id: "transport", name: "🚗 Transporte", type: "expense" },
  { id: "services", name: "🔌 Servicios", type: "expense" },
  { id: "other", name: "📦 Otros", type: "expense" },
];

let transactions = [];
let categories = [...defaultCategories];
let currentUser = null;
let authMode = "login";
let requireInviteCode = false;
let editingId = null;
let editingCategoryId = null;
let expenseChart = null;
let categoryChart = null;
let currentImageData = null;
let translations = {};
let currentLang = localStorage.getItem(LANG_KEY) || "es";
let selectedMonth = getCurrentMonthISO();
let statusTimer = null;

function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

async function apiFetch(url, options = {}) {
  const token = getAuthToken();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) {
    window.logoutApp(true);
  }
  return response;
}

const formatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

/* --- FECHAS Y PERIODO --- */
function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentMonthISO() {
  return getTodayISO().slice(0, 7);
}

function setDefaultDate() {
  const dateInput = document.getElementById("dateInput");
  if (dateInput) dateInput.value = getTodayISO();
}

function getPeriodLabel() {
  if (!selectedMonth) return t("allHistory", "Todo el historial");
  const [year, month] = selectedMonth.split("-").map(Number);
  const dateObj = new Date(year, month - 1, 1);
  return dateObj.toLocaleDateString(currentLang === "en" ? "en-US" : "es-PE", {
    month: "long",
    year: "numeric",
  });
}

function getPeriodTransactions() {
  if (!selectedMonth) return transactions;
  return transactions.filter((tx) =>
    String(tx.date || "").startsWith(selectedMonth),
  );
}

function updatePeriodButtons() {
  const monthInput = document.getElementById("monthFilter");
  const allBtn = document.getElementById("allMonthsBtn");
  const curBtn = document.getElementById("currentMonthBtn");
  if (monthInput) monthInput.value = selectedMonth;
  if (allBtn) allBtn.classList.toggle("active", selectedMonth === "");
  if (curBtn)
    curBtn.classList.toggle("active", selectedMonth === getCurrentMonthISO());
}

/* --- HELPERS --- */
function t(key, fallback = "") {
  return translations[currentLang]?.[key] || fallback || key;
}

function getPaymentLabel(method) {
  const map = {
    efectivo: t("pmEfectivo", "💵 Efectivo"),
    yape: t("pmYape", "📱 Yape"),
    plin: t("pmPlin", "📲 Plin"),
    transferencia: t("pmTransferencia", "🏦 Transferencia"),
    tarjeta: t("pmTarjeta", "💳 Tarjeta"),
  };
  return map[method || "efectivo"] || map.efectivo;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showStatus(message, type = "success") {
  const el = document.getElementById("statusMessage");
  if (!el) return;
  el.textContent = message;
  el.className = `status show ${type}`;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    el.className = "status";
    el.textContent = "";
  }, 3500);
}

/* --- MODAL DE CONFIRMACIÓN PERSONALIZADO --- */
function showConfirm({
  title = "¿Confirmar acción?",
  message = "",
  confirmText = "Sí, eliminar",
  cancelText = "Cancelar",
  icon = "🗑️",
} = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById("confirmModal");
    const titleEl = document.getElementById("confirmTitle");
    const msgEl = document.getElementById("confirmMessage");
    const iconEl = document.getElementById("confirmIcon");
    const okBtn = document.getElementById("confirmOkBtn");
    const cancelBtn = document.getElementById("confirmCancelBtn");

    if (!modal || !okBtn || !cancelBtn) {
      resolve(window.confirm(message || title));
      return;
    }

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;
    if (iconEl) iconEl.textContent = icon;
    okBtn.textContent = confirmText;
    cancelBtn.textContent = cancelText;

    const cleanup = (result) => {
      modal.classList.remove("active");
      setTimeout(() => (modal.style.display = "none"), 200);
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      modal.removeEventListener("click", onBackdrop);
      document.removeEventListener("keydown", onKey);
      resolve(result);
    };

    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = (e) => {
      if (e.target === modal) cleanup(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") cleanup(false);
    };

    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    modal.addEventListener("click", onBackdrop);
    document.addEventListener("keydown", onKey);

    modal.style.display = "flex";
    setTimeout(() => modal.classList.add("active"), 10);
  });
}

/* --- INTERNACIONALIZACIÓN (i18n) --- */
async function loadTranslations() {
  try {
    const res = await fetch("/lenguaje.json");
    if (res.ok) {
      translations = await res.json();
    }
  } catch (err) {
    console.warn("No se pudo cargar lenguaje.json:", err);
  }
  applyLanguage(currentLang);
}

function applyLanguage(lang) {
  currentLang = lang;
  localStorage.setItem(LANG_KEY, lang);
  document.documentElement.lang = lang;

  const langSelect = document.getElementById("langSelect");
  if (langSelect) langSelect.value = lang;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (translations[lang]?.[key]) {
      el.textContent = translations[lang][key];
    }
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (translations[lang]?.[key]) {
      el.placeholder = translations[lang][key];
    }
  });

  const submitBtn = document.getElementById("submitBtn");
  if (submitBtn) {
    submitBtn.textContent = editingId
      ? t("update", "Actualizar Transacción")
      : t("add", "Agregar Transacción");
  }

  renderCategorySelect();
  updateAuthModeUI();
  render();
  updateCharts();
}

/* --- INICIALIZACIÓN --- */
document.addEventListener("DOMContentLoaded", async () => {
  const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
  applyTheme(savedTheme);
  setDefaultDate();
  updatePeriodButtons();

  const themeToggle = document.getElementById("themeToggle");
  if (themeToggle) {
    themeToggle.value = savedTheme;
    themeToggle.addEventListener("change", (e) => applyTheme(e.target.value));
  }

  document
    .getElementById("langSelect")
    ?.addEventListener("change", (e) => applyLanguage(e.target.value));

  document.getElementById("monthFilter")?.addEventListener("change", (e) => {
    selectedMonth = e.target.value || "";
    updatePeriodButtons();
    render();
    updateCharts();
  });

  document.getElementById("allMonthsBtn")?.addEventListener("click", () => {
    selectedMonth = "";
    updatePeriodButtons();
    render();
    updateCharts();
  });

  document.getElementById("currentMonthBtn")?.addEventListener("click", () => {
    selectedMonth = getCurrentMonthISO();
    updatePeriodButtons();
    render();
    updateCharts();
  });

  initCharts();
  await loadTranslations();

  document.getElementById("typeFilter")?.addEventListener("change", render);
  document.getElementById("paymentFilter")?.addEventListener("change", render);
  document.getElementById("searchInput")?.addEventListener("input", render);
  document.getElementById("authForm")?.addEventListener("submit", handleAuthSubmit);
  const preview = document.getElementById("previewContainer");
  if (preview) preview.innerHTML = "";

  // Carga configuración de registro y verifica si ya hay sesión válida
  await loadAuthConfig();
  await checkExistingSession();
});

/* --- COMUNICACIÓN CON MONGODB --- */
async function loadCategories() {
  try {
    const response = await apiFetch(CATEGORIES_URL);
    if (!response.ok) throw new Error("Error cargando categorías");
    const serverCategories = await response.json();
    if (Array.isArray(serverCategories) && serverCategories.length > 0) {
      categories = serverCategories;
      renderCategorySelect();
    }
  } catch (error) {
    console.warn("Usando categorías por defecto:", error);
  }
}

async function loadTransactions() {
  try {
    const response = await apiFetch(API_URL);
    if (!response.ok) throw new Error("Error en el servidor");
    transactions = await response.json();
    render();
    updateCharts();
  } catch (error) {
    console.error("Error conectando al servidor:", error);
    showStatus(t("serverError", "Error de conexión con el servidor."), "error");
  }
}

async function saveTransaction(data) {
  const isEditing = Boolean(editingId);
  try {
    const method = isEditing ? "PUT" : "POST";
    const url = isEditing ? `${API_URL}/${editingId}` : API_URL;

    const response = await apiFetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      showStatus(errData.message || t("serverError"), "error");
      return false;
    }

    editingId = null;
    toggleEditUI(false);
    await loadTransactions();
    showStatus(
      isEditing
        ? t("transactionUpdated", "Transacción actualizada correctamente")
        : t("transactionAdded", "Transacción agregada correctamente"),
      "success",
    );
    return true;
  } catch (error) {
    console.error("Error de red:", error);
    showStatus(t("serverError", "Error de red: El servidor no responde"), "error");
    return false;
  }
}

function toggleEditUI(isEditing) {
  const submitBtn = document.getElementById("submitBtn");
  const cancelBtn = document.getElementById("cancelEditBtn");
  if (submitBtn) {
    submitBtn.textContent = isEditing
      ? t("update", "Actualizar Transacción")
      : t("add", "Agregar Transacción");
  }
  if (cancelBtn) {
    cancelBtn.style.display = isEditing ? "inline-flex" : "none";
  }
}

function resetFormState() {
  const form = document.getElementById("transactionForm");
  if (form) form.reset();
  setDefaultDate();
  const pmSelect = document.getElementById("paymentMethodInput");
  if (pmSelect) pmSelect.value = "efectivo";
  currentImageData = null;
  const preview = document.getElementById("previewContainer");
  if (preview) preview.innerHTML = "";
  const scanBtn = document.getElementById("scanBtn");
  if (scanBtn) {
    scanBtn.style.display = "none";
    scanBtn.textContent = t("scanAI", "✨ Autorellenar con IA");
  }
  const scanStatus = document.getElementById("scanStatus");
  if (scanStatus) scanStatus.textContent = "";
}

/* --- LÓGICA DE FORMULARIO --- */
const form = document.getElementById("transactionForm");
form?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const description = document.getElementById("descriptionInput").value.trim();
  const amount = parseFloat(document.getElementById("amountInput").value);
  const categoryId = document.getElementById("categoryInput").value;
  const date = document.getElementById("dateInput").value;
  const paymentMethod =
    document.getElementById("paymentMethodInput")?.value || "efectivo";
  const categoryObj = categories.find((c) => c.id === categoryId);

  if (
    !description ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !categoryObj ||
    !date
  ) {
    showStatus(
      t(
        "validationError",
        "Completa descripción, monto válido, categoría y fecha.",
      ),
      "error",
    );
    return;
  }

  const wasEditing = Boolean(editingId);
  const data = {
    description,
    amount,
    categoryName: categoryObj.name,
    type: categoryObj.type,
    date,
    paymentMethod,
    receipt: currentImageData,
  };

  const success = await saveTransaction(data);
  if (success) {
    if (navigator.vibrate) navigator.vibrate(50);
    playSuccessSound();
    if (data.type === "income" && !wasEditing) lanzarConfeti();
    resetFormState();
  }
});

/* --- RENDERIZADO SEGURO (RESPETA PERIODO Y FILTROS) --- */
function render() {
  const list = document.getElementById("transactionList");
  const filter = document.getElementById("typeFilter")?.value || "all";
  const paymentFilter =
    document.getElementById("paymentFilter")?.value || "all";
  const searchTerm =
    document.getElementById("searchInput")?.value.toLowerCase() || "";

  if (!list) return;
  list.innerHTML = "";
  let income = 0,
    expense = 0;

  const periodTx = getPeriodTransactions();

  const filtered = periodTx.filter((tx) => {
    const matchesType =
      filter === "all" || tx.type.toLowerCase() === filter.toLowerCase();
    const matchesPayment =
      paymentFilter === "all" ||
      (tx.paymentMethod || "efectivo") === paymentFilter;
    const matchesSearch = tx.description.toLowerCase().includes(searchTerm);
    return matchesType && matchesPayment && matchesSearch;
  });

  if (filtered.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.className = "empty-state";
    emptyLi.textContent = t("emptyList", "No hay transacciones en este periodo");
    list.appendChild(emptyLi);
  } else {
    filtered.forEach((tx) => {
      const li = document.createElement("li");
      li.className = tx.type === "income" ? "income" : "expense";
      const safeId = escapeHtml(tx._id);
      const pmLabel = escapeHtml(getPaymentLabel(tx.paymentMethod));
      li.innerHTML = `
        <div class="info clickable" onclick="viewTransactionDetail('${safeId}')" title="Ver detalle">
          <strong>${escapeHtml(tx.categoryName)}</strong>
          <span>${escapeHtml(tx.description)} <small>(${escapeHtml(tx.date)})</small></span>
          <div class="tx-meta">
            <span class="pm-badge">${pmLabel}</span>
            ${tx.receipt ? `<button class="btn-view" onclick="event.stopPropagation(); viewReceipt('${safeId}')">🖼️ Ticket</button>` : ""}
          </div>
        </div>
        <span class="amount">${tx.type === "income" ? "+" : "-"}${formatter.format(tx.amount)}</span>
        <div class="actions">
          <button onclick="viewTransactionDetail('${safeId}')" aria-label="Ver detalle" title="Ver detalle">👁️</button>
          <button onclick="startEdit('${safeId}')" aria-label="Editar" title="Editar">✏️</button>
          <button onclick="deleteTx('${safeId}')" aria-label="Eliminar" title="Eliminar">🗑️</button>
        </div>
      `;
      list.appendChild(li);
    });
  }

  // Totales del periodo seleccionado
  periodTx.forEach((tx) => {
    if (tx.type === "income") income += tx.amount;
    else expense += tx.amount;
  });

  document.getElementById("incomeTotal").textContent = formatter.format(income);
  document.getElementById("expenseTotal").textContent =
    formatter.format(expense);
  document.getElementById("balanceTotal").textContent = formatter.format(
    income - expense,
  );
}

/* --- GESTIÓN DE CATEGORÍAS (CREAR, EDITAR, ELIMINAR) --- */
function startsWithEmoji(str) {
  return /^[\p{Extended_Pictographic}]/u.test(str.trim());
}

function renderCategoryManageList() {
  const ul = document.getElementById("categoryManageList");
  if (!ul) return;
  ul.innerHTML = "";

  categories.forEach((cat) => {
    const li = document.createElement("li");
    li.className = cat.type === "income" ? "income" : "expense";
    const safeMongoId = escapeHtml(cat._id || "");
    const typeLabel =
      cat.type === "income" ? t("income", "Ingreso") : t("expense", "Gasto");

    li.innerHTML = `
      <div class="cat-manage-info">
        <span class="cat-manage-name">${escapeHtml(cat.name)}</span>
        <span class="cat-type-tag ${cat.type === "income" ? "income" : "expense"}">${escapeHtml(typeLabel)}</span>
      </div>
      <div class="actions">
        ${
          safeMongoId
            ? `<button type="button" onclick="startEditCategory('${safeMongoId}')" aria-label="Editar categoría" title="Editar">✏️</button>
               <button type="button" onclick="deleteCategory('${safeMongoId}')" aria-label="Eliminar categoría" title="Eliminar">🗑️</button>`
            : ""
        }
      </div>
    `;
    ul.appendChild(li);
  });
}

window.openCategoryModal = () => {
  const modal = document.getElementById("categoryModal");
  window.cancelCategoryEdit();
  renderCategoryManageList();
  if (modal) {
    modal.style.display = "flex";
    setTimeout(() => modal.classList.add("active"), 10);
  }
};

window.closeCategoryModal = () => {
  const modal = document.getElementById("categoryModal");
  window.cancelCategoryEdit();
  if (modal) {
    modal.classList.remove("active");
    setTimeout(() => (modal.style.display = "none"), 300);
  }
};

window.startEditCategory = (mongoId) => {
  const cat = categories.find((c) => c._id === mongoId);
  if (!cat) return;
  editingCategoryId = mongoId;
  const nameInput = document.getElementById("newCatName");
  const typeInput = document.getElementById("newCatType");
  const saveBtn = document.getElementById("saveCatBtn");
  const cancelBtn = document.getElementById("cancelCatEditBtn");

  if (nameInput) {
    nameInput.value = cat.name;
    nameInput.focus();
  }
  if (typeInput) typeInput.value = cat.type;
  if (saveBtn) saveBtn.textContent = t("updateCategory", "Actualizar Categoría");
  if (cancelBtn) cancelBtn.style.display = "inline-flex";
};

window.cancelCategoryEdit = () => {
  editingCategoryId = null;
  const nameInput = document.getElementById("newCatName");
  const typeInput = document.getElementById("newCatType");
  const saveBtn = document.getElementById("saveCatBtn");
  const cancelBtn = document.getElementById("cancelCatEditBtn");

  if (nameInput) nameInput.value = "";
  if (typeInput) typeInput.value = "expense";
  if (saveBtn) saveBtn.textContent = t("saveCategory", "Guardar Categoría");
  if (cancelBtn) cancelBtn.style.display = "none";
};

window.saveCategory = async () => {
  const nameInput = document.getElementById("newCatName");
  const typeInput = document.getElementById("newCatType");
  const rawName = nameInput.value.trim();

  if (rawName.length < 2) {
    showStatus("Escribe un nombre válido (mínimo 2 caracteres).", "error");
    return;
  }

  const finalName = startsWithEmoji(rawName) ? rawName : `📁 ${rawName}`;
  const isEditing = Boolean(editingCategoryId);
  const url = isEditing
    ? `${CATEGORIES_URL}/${editingCategoryId}`
    : CATEGORIES_URL;
  const method = isEditing ? "PUT" : "POST";

  try {
    const response = await apiFetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: finalName,
        type: typeInput.value,
      }),
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      showStatus(errData.message || t("serverError"), "error");
      return;
    }

    await loadCategories();
    if (isEditing) {
      await loadTransactions();
    }
    window.cancelCategoryEdit();
    renderCategoryManageList();
    showStatus(
      isEditing ? "Categoría actualizada" : "Categoría creada",
      "success",
    );
  } catch (err) {
    console.error("Error guardando categoría:", err);
    showStatus(t("serverError"), "error");
  }
};

window.addNewCategory = window.saveCategory;

window.deleteCategory = async (mongoId) => {
  const cat = categories.find((c) => c._id === mongoId);
  if (!cat) return;
  const confirmed = await showConfirm({
    title: "Eliminar categoría",
    message: `¿Seguro que deseas eliminar "${cat.name}"? Tus movimientos anteriores no se borrarán.`,
    confirmText: "Sí, eliminar",
    cancelText: "Cancelar",
    icon: "🗑️",
  });
  if (!confirmed) return;

  try {
    const response = await apiFetch(`${CATEGORIES_URL}/${mongoId}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      showStatus(errData.message || t("serverError"), "error");
      return;
    }
    if (editingCategoryId === mongoId) window.cancelCategoryEdit();
    await loadCategories();
    renderCategoryManageList();
    showStatus("Categoría eliminada", "success");
  } catch (err) {
    console.error("Error eliminando categoría:", err);
    showStatus(t("serverError"), "error");
  }
};

/* --- CRUD --- */
window.deleteTx = async (id) => {
  const tx = transactions.find((item) => item._id === id);
  const confirmed = await showConfirm({
    title: "Eliminar movimiento",
    message: tx
      ? `¿Seguro que deseas eliminar "${tx.description}" (${formatter.format(tx.amount)})?`
      : t("confirmDelete", "¿Eliminar de la base de datos?"),
    confirmText: "Sí, eliminar",
    cancelText: "Cancelar",
    icon: "🗑️",
  });
  if (confirmed) {
    try {
      const response = await apiFetch(`${API_URL}/${id}`, { method: "DELETE" });
      if (response.ok) {
        if (editingId === id) {
          editingId = null;
          toggleEditUI(false);
          resetFormState();
        }
        await loadTransactions();
        showStatus(t("transactionRemoved", "Transacción eliminada"), "success");
      } else {
        showStatus(t("serverError"), "error");
      }
    } catch (error) {
      console.error("Error al borrar:", error);
      showStatus(t("serverError"), "error");
    }
  }
};

window.startEdit = (id) => {
  const tx = transactions.find((item) => item._id === id);
  if (!tx) return;
  editingId = id;
  document.getElementById("descriptionInput").value = tx.description;
  document.getElementById("amountInput").value = tx.amount;
  document.getElementById("dateInput").value = tx.date;

  const pmSelect = document.getElementById("paymentMethodInput");
  if (pmSelect) pmSelect.value = tx.paymentMethod || "efectivo";

  const categorySelect = document.getElementById("categoryInput");
  const matchedCat =
    categories.find(
      (c) => c.name === tx.categoryName && c.type === tx.type,
    ) || categories.find((c) => c.name === tx.categoryName);
  if (categorySelect && matchedCat) {
    categorySelect.value = matchedCat.id;
  }

  currentImageData = tx.receipt || null;
  const preview = document.getElementById("previewContainer");
  if (preview) {
    preview.innerHTML = currentImageData
      ? `<img src="${currentImageData}" alt="Comprobante">`
      : "";
  }

  toggleEditUI(true);
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.cancelEdit = () => {
  editingId = null;
  toggleEditUI(false);
  resetFormState();
  showStatus(t("editCancelled", "Edición cancelada"), "success");
};

window.viewReceipt = (id) => {
  const tx = transactions.find((item) => item._id === id);
  if (tx?.receipt) {
    document.getElementById("receiptFullImg").src = tx.receipt;
    document.getElementById("receiptModal").style.display = "flex";
  }
};

window.viewTransactionDetail = (id) => {
  const tx = transactions.find((item) => item._id === id);
  const modal = document.getElementById("detailModal");
  const body = document.getElementById("detailModalBody");
  if (!tx || !modal || !body) return;

  const isIncome = tx.type === "income";
  const safeId = escapeHtml(tx._id);
  const createdStr = tx.createdAt
    ? new Date(tx.createdAt).toLocaleString(
        currentLang === "en" ? "en-US" : "es-PE",
      )
    : tx.date;

  body.innerHTML = `
    <div class="detail-hero">
      <span class="detail-type-pill ${isIncome ? "income" : "expense"}">
        ${isIncome ? escapeHtml(t("income", "Ingreso")) : escapeHtml(t("expense", "Gasto"))}
      </span>
      <div class="detail-amount ${isIncome ? "positive" : "negative"}">
        ${isIncome ? "+" : "-"}${formatter.format(tx.amount)}
      </div>
    </div>

    <div class="detail-rows">
      <div class="detail-row">
        <span class="detail-label">Categoría</span>
        <span class="detail-value">${escapeHtml(tx.categoryName)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Descripción</span>
        <span class="detail-value">${escapeHtml(tx.description)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Fecha</span>
        <span class="detail-value">${escapeHtml(tx.date)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Método de pago</span>
        <span class="detail-value">${escapeHtml(getPaymentLabel(tx.paymentMethod))}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Registrado</span>
        <span class="detail-value">${escapeHtml(createdStr)}</span>
      </div>
    </div>

    ${
      tx.receipt
        ? `<div class="detail-receipt-box">
             <img src="${tx.receipt}" alt="Comprobante" onclick="viewReceipt('${safeId}')" title="Ampliar comprobante" />
           </div>`
        : ""
    }

    <div class="detail-actions">
      <button class="btn-detail-edit" onclick="closeDetailModal(); startEdit('${safeId}')">
        ✏️ Editar
      </button>
      <button class="btn-detail-delete" onclick="closeDetailModal(); deleteTx('${safeId}')">
        🗑️ Eliminar
      </button>
    </div>
  `;

  modal.style.display = "flex";
  setTimeout(() => modal.classList.add("active"), 10);
};

window.closeDetailModal = () => {
  const modal = document.getElementById("detailModal");
  if (modal) {
    modal.classList.remove("active");
    setTimeout(() => (modal.style.display = "none"), 300);
  }
};

/* --- CIERRE DE CAJA --- */
function computeCashCloseData() {
  const periodTx = getPeriodTransactions();
  let totalIncome = 0;
  let totalExpense = 0;

  const byMethod = {};
  PAYMENT_METHODS.forEach((m) => {
    byMethod[m] = { income: 0, expense: 0, net: 0, count: 0 };
  });

  const expensesByCategory = {};

  periodTx.forEach((tx) => {
    const method = byMethod[tx.paymentMethod] ? tx.paymentMethod : "efectivo";
    byMethod[method].count += 1;
    if (tx.type === "income") {
      totalIncome += tx.amount;
      byMethod[method].income += tx.amount;
      byMethod[method].net += tx.amount;
    } else {
      totalExpense += tx.amount;
      byMethod[method].expense += tx.amount;
      byMethod[method].net -= tx.amount;
      expensesByCategory[tx.categoryName] =
        (expensesByCategory[tx.categoryName] || 0) + tx.amount;
    }
  });

  const sortedCategories = Object.entries(expensesByCategory).sort(
    (a, b) => b[1] - a[1],
  );

  return {
    periodLabel: getPeriodLabel(),
    count: periodTx.length,
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
    byMethod,
    sortedCategories,
  };
}

window.openCashCloseModal = () => {
  const modal = document.getElementById("cashCloseModal");
  const body = document.getElementById("cashCloseBody");
  if (!modal || !body) return;

  const data = computeCashCloseData();

  const methodRows = PAYMENT_METHODS.map((m) => {
    const row = data.byMethod[m];
    const netClass = row.net >= 0 ? "positive" : "negative";
    return `
      <tr>
        <td>${escapeHtml(getPaymentLabel(m))}</td>
        <td class="mono positive">${formatter.format(row.income)}</td>
        <td class="mono negative">${formatter.format(row.expense)}</td>
        <td class="mono ${netClass}"><strong>${formatter.format(row.net)}</strong></td>
      </tr>
    `;
  }).join("");

  const categoryRows =
    data.sortedCategories.length > 0
      ? data.sortedCategories
          .map(([cat, amount]) => {
            const pct =
              data.totalExpense > 0
                ? ((amount / data.totalExpense) * 100).toFixed(1)
                : "0.0";
            return `
              <tr>
                <td>${escapeHtml(cat)}</td>
                <td class="mono">${formatter.format(amount)}</td>
                <td class="mono">${pct}%</td>
              </tr>
            `;
          })
          .join("")
      : `<tr><td colspan="3" style="text-align:center;color:var(--text-muted)">${escapeHtml(t("noExpensesChart", "Sin gastos en este periodo"))}</td></tr>`;

  body.innerHTML = `
    <div class="cash-close-meta">
      <span>📅 <strong>${escapeHtml(data.periodLabel)}</strong></span>
      <span>${data.count} mov.</span>
    </div>
    <div class="cash-close-summary">
      <div class="cash-close-kpi">
        <span>${escapeHtml(t("income", "Ingresos"))}</span>
        <strong class="positive">${formatter.format(data.totalIncome)}</strong>
      </div>
      <div class="cash-close-kpi">
        <span>${escapeHtml(t("expense", "Gastos"))}</span>
        <strong class="negative">${formatter.format(data.totalExpense)}</strong>
      </div>
      <div class="cash-close-kpi">
        <span>${escapeHtml(t("balance", "Balance"))}</span>
        <strong style="color:var(--blue-bright)">${formatter.format(data.balance)}</strong>
      </div>
    </div>

    <div class="cash-close-section-title">Desglose por método de pago</div>
    <table class="cash-close-table">
      <thead>
        <tr>
          <th>Método</th>
          <th>Ingresos</th>
          <th>Gastos</th>
          <th>Neto</th>
        </tr>
      </thead>
      <tbody>${methodRows}</tbody>
    </table>

    <div class="cash-close-section-title">${escapeHtml(t("chartByCategory", "Gastos por Categoría"))}</div>
    <table class="cash-close-table">
      <thead>
        <tr>
          <th>Categoría</th>
          <th>Monto</th>
          <th>%</th>
        </tr>
      </thead>
      <tbody>${categoryRows}</tbody>
    </table>

    <button class="btn-save" onclick="exportCashClosePDF()">
      ${escapeHtml(t("exportCashClosePDF", "📄 Exportar Cierre en PDF"))}
    </button>
  `;

  modal.style.display = "flex";
  setTimeout(() => modal.classList.add("active"), 10);
};

window.closeCashCloseModal = () => {
  const modal = document.getElementById("cashCloseModal");
  if (modal) {
    modal.classList.remove("active");
    setTimeout(() => (modal.style.display = "none"), 300);
  }
};

window.exportCashClosePDF = () => {
  const data = computeCashCloseData();
  if (data.count === 0)
    return showStatus(t("noDataExport", "No hay datos para exportar"), "error");

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text("Cierre de Caja - Mis Gastos Personales", 14, 20);
  doc.setFontSize(11);
  doc.text(`Periodo: ${data.periodLabel}`, 14, 28);
  doc.text(`Generado el: ${new Date().toLocaleString()}`, 14, 34);

  doc.autoTable({
    startY: 40,
    head: [["Resumen", "Monto"]],
    body: [
      ["Total Ingresos", formatter.format(data.totalIncome)],
      ["Total Gastos", formatter.format(data.totalExpense)],
      ["Balance Neto", formatter.format(data.balance)],
      ["Total Movimientos", String(data.count)],
    ],
    theme: "grid",
    headStyles: { fillColor: [37, 99, 235] },
  });

  const methodBody = PAYMENT_METHODS.map((m) => [
    getPaymentLabel(m).replace(/^[^\w]+/u, "").trim(),
    formatter.format(data.byMethod[m].income),
    formatter.format(data.byMethod[m].expense),
    formatter.format(data.byMethod[m].net),
  ]);

  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 10,
    head: [["Método de Pago", "Ingresos", "Gastos", "Neto"]],
    body: methodBody,
    theme: "striped",
    headStyles: { fillColor: [16, 185, 129] },
  });

  if (data.sortedCategories.length > 0) {
    const catBody = data.sortedCategories.map(([cat, amount]) => [
      cat.replace(/^[^\w]+/u, "").trim() || cat,
      formatter.format(amount),
      `${((amount / data.totalExpense) * 100).toFixed(1)}%`,
    ]);

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 10,
      head: [["Categoría de Gasto", "Monto", "% del Total"]],
      body: catBody,
      theme: "striped",
      headStyles: { fillColor: [239, 68, 68] },
    });
  }

  const suffix = selectedMonth || "Completo";
  doc.save(`Cierre_Caja_Mis_Gastos_Personales_${suffix}.pdf`);
};

/* --- AUTENTICACIÓN MULTIUSUARIO (LOGIN / REGISTRO) --- */
function setAuthError(msg = "") {
  const el = document.getElementById("authError");
  if (el) el.textContent = msg;
}

function updateUserBadge() {
  const badge = document.getElementById("userBadge");
  if (!badge) return;
  if (currentUser?.name) {
    badge.textContent = `👤 ${currentUser.name}`;
    badge.style.display = "inline-flex";
  } else {
    badge.textContent = "";
    badge.style.display = "none";
  }
}

async function loadAuthConfig() {
  try {
    const res = await fetch(AUTH_CONFIG_URL);
    if (res.ok) {
      const cfg = await res.json();
      requireInviteCode = Boolean(cfg.requireInviteCode);
      updateAuthModeUI();
    }
  } catch {
    // Mantiene valor por defecto
  }
}

function updateAuthModeUI() {
  const isRegister = authMode === "register";
  const tabLogin = document.getElementById("tabLogin");
  const tabRegister = document.getElementById("tabRegister");
  const nameGroup = document.getElementById("authNameGroup");
  const inviteGroup = document.getElementById("authInviteGroup");
  const subtitle = document.getElementById("authSubtitle");
  const submitBtn = document.getElementById("authSubmitBtn");
  const passInput = document.getElementById("authPassword");

  if (tabLogin) tabLogin.classList.toggle("active", !isRegister);
  if (tabRegister) tabRegister.classList.toggle("active", isRegister);
  if (nameGroup) nameGroup.style.display = isRegister ? "flex" : "none";
  if (inviteGroup)
    inviteGroup.style.display = isRegister && requireInviteCode ? "flex" : "none";
  if (subtitle) {
    subtitle.textContent = isRegister
      ? t("authSubtitleRegister", "Crea tu cuenta personal")
      : t("authSubtitleLogin", "Inicia sesión para ver tus finanzas");
  }
  if (submitBtn) {
    submitBtn.textContent = isRegister
      ? t("authRegisterBtn", "Crear cuenta")
      : t("authLoginBtn", "Ingresar");
  }
  if (passInput) {
    passInput.autocomplete = isRegister ? "new-password" : "current-password";
  }
}

window.switchAuthMode = (mode) => {
  authMode = mode === "register" ? "register" : "login";
  setAuthError("");
  updateAuthModeUI();
};

async function checkExistingSession() {
  const token = getAuthToken();
  if (!token) return;
  try {
    const res = await fetch(AUTH_VERIFY_URL, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      currentUser = data.user || null;
      updateUserBadge();
      unlockApp(true);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Sin conexión aún: permanece en la pantalla de login
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const isRegister = authMode === "register";
  const name = document.getElementById("authName")?.value.trim() || "";
  const email = document.getElementById("authEmail")?.value.trim() || "";
  const password = document.getElementById("authPassword")?.value || "";
  const inviteCode = document.getElementById("authInvite")?.value.trim() || "";
  const submitBtn = document.getElementById("authSubmitBtn");

  if (isRegister && name.length < 2) {
    setAuthError("Ingresa tu nombre (mínimo 2 caracteres).");
    return;
  }
  if (!email || !password) {
    setAuthError("Completa correo y contraseña.");
    return;
  }
  if (isRegister && password.length < 6) {
    setAuthError("La contraseña debe tener al menos 6 caracteres.");
    return;
  }

  setAuthError("");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = t("authLoading", "Verificando...");
  }

  try {
    const url = isRegister ? AUTH_REGISTER_URL : AUTH_LOGIN_URL;
    const payload = isRegister
      ? { name, email, password, inviteCode }
      : { email, password };

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.token) {
      localStorage.setItem(AUTH_TOKEN_KEY, data.token);
      currentUser = data.user || null;
      updateUserBadge();
      document.getElementById("authForm")?.reset();
      unlockApp();
    } else {
      setAuthError(data.error || "No se pudo iniciar sesión.");
    }
  } catch (err) {
    console.error("Error de autenticación:", err);
    setAuthError(t("serverError", "Error de conexión con el servidor."));
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      updateAuthModeUI();
    }
  }
}

function unlockApp(instant = false) {
  const overlay = document.getElementById("authOverlay");
  const loadAppData = async () => {
    await loadCategories();
    await loadTransactions();
  };
  if (overlay) {
    if (instant) {
      overlay.style.display = "none";
      loadAppData();
    } else {
      overlay.classList.add("unlocking");
      setTimeout(() => {
        overlay.style.display = "none";
        overlay.classList.remove("unlocking");
        loadAppData();
      }, 420);
    }
  }
}

window.logoutApp = (fromExpired = false) => {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  currentUser = null;
  transactions = [];
  categories = [...defaultCategories];
  editingId = null;
  toggleEditUI(false);
  resetFormState();
  updateUserBadge();
  render();
  updateCharts();
  setAuthError(
    fromExpired ? "Tu sesión expiró. Inicia sesión nuevamente." : "",
  );
  const overlay = document.getElementById("authOverlay");
  if (overlay) {
    overlay.classList.remove("unlocking");
    overlay.style.display = "flex";
  }
};

/* --- UTILIDADES --- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", theme === "light" ? "#f1f5f9" : "#060d1a");
  }
}

function renderCategorySelect() {
  const select = document.getElementById("categoryInput");
  if (!select) return;
  const previousValue = select.value;
  select.innerHTML = `<option value="">${escapeHtml(t("categoryPlaceholder", "Categoría"))}</option>`;
  const incG = document.createElement("optgroup"),
    expG = document.createElement("optgroup");
  incG.label = t("income", "Ingresos");
  expG.label = t("expense", "Gastos");
  categories.forEach((c) => {
    const o = document.createElement("option");
    o.value = c.id;
    o.textContent = c.name;
    (c.type === "income" ? incG : expG).appendChild(o);
  });
  select.append(incG, expG);
  if (previousValue) select.value = previousValue;
}

/* --- GRÁFICOS --- */
function initCharts() {
  const expCtx = document.getElementById("expenseChart")?.getContext("2d");
  if (expCtx) {
    expenseChart = new Chart(expCtx, {
      type: "doughnut",
      data: {
        labels: [t("income", "Ingresos"), t("expense", "Gastos")],
        datasets: [
          {
            data: [0, 0],
            backgroundColor: ["#22c55e", "#ef4444"],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom" } },
      },
    });
  }

  const catCtx = document.getElementById("categoryChart")?.getContext("2d");
  if (catCtx) {
    categoryChart = new Chart(catCtx, {
      type: "doughnut",
      data: {
        labels: [],
        datasets: [
          {
            data: [],
            backgroundColor: CATEGORY_COLORS,
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom" } },
      },
    });
  }
}

function updateCharts() {
  const periodTx = getPeriodTransactions();

  if (expenseChart) {
    const inc = periodTx
      .filter((tx) => tx.type === "income")
      .reduce((a, tx) => a + tx.amount, 0);
    const exp = periodTx
      .filter((tx) => tx.type === "expense")
      .reduce((a, tx) => a + tx.amount, 0);
    expenseChart.data.labels = [t("income", "Ingresos"), t("expense", "Gastos")];
    expenseChart.data.datasets[0].data = [inc, exp];
    expenseChart.update();
  }

  if (categoryChart) {
    const totalsByCat = {};
    periodTx
      .filter((tx) => tx.type === "expense")
      .forEach((tx) => {
        totalsByCat[tx.categoryName] =
          (totalsByCat[tx.categoryName] || 0) + tx.amount;
      });

    const entries = Object.entries(totalsByCat).sort((a, b) => b[1] - a[1]);
    const canvas = document.getElementById("categoryChart");
    const emptyMsg = document.getElementById("categoryChartEmpty");

    if (entries.length === 0) {
      if (canvas) canvas.style.display = "none";
      if (emptyMsg) emptyMsg.style.display = "block";
    } else {
      if (canvas) canvas.style.display = "block";
      if (emptyMsg) emptyMsg.style.display = "none";
      categoryChart.data.labels = entries.map(([label]) => label);
      categoryChart.data.datasets[0].data = entries.map(([, val]) => val);
      categoryChart.data.datasets[0].backgroundColor = entries.map(
        (_, i) => CATEGORY_COLORS[i % CATEGORY_COLORS.length],
      );
      categoryChart.update();
    }
  }
}

function playSuccessSound() {
  const s = document.getElementById("clickSound");
  if (s) {
    s.currentTime = 0;
    s.play().catch(() => {});
  }
}

function lanzarConfeti() {
  if (typeof confetti === "function") {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#22c55e", "#3b82f6", "#ffffff"],
    });
  }
}

/* --- EXPORTAR A EXCEL --- */
window.exportToExcel = () => {
  const periodTx = getPeriodTransactions();
  if (periodTx.length === 0)
    return showStatus(t("noDataExport", "No hay datos para exportar"), "error");

  const data = periodTx.map((tx) => ({
    Fecha: tx.date,
    Descripción: tx.description,
    Categoría: tx.categoryName,
    "Método de Pago": getPaymentLabel(tx.paymentMethod),
    Tipo: tx.type === "income" ? "Ingreso" : "Gasto",
    Monto: tx.amount,
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Transacciones");

  const suffix = selectedMonth || getTodayISO();
  XLSX.writeFile(workbook, `Mis_Gastos_Personales_${suffix}.xlsx`);
};

/* --- EXPORTAR A PDF --- */
window.exportToPDF = () => {
  const periodTx = getPeriodTransactions();
  if (periodTx.length === 0)
    return showStatus(t("noDataExport", "No hay datos para exportar"), "error");

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text("Mis Gastos Personales", 14, 20);
  doc.setFontSize(11);
  doc.text(`Periodo: ${getPeriodLabel()}`, 14, 28);
  doc.text(`Generado el: ${new Date().toLocaleString()}`, 14, 34);

  const tableRows = periodTx.map((tx) => [
    tx.date,
    tx.description,
    tx.categoryName,
    getPaymentLabel(tx.paymentMethod).replace(/^[^\w]+/u, "").trim(),
    tx.type === "income" ? "Ingreso" : "Gasto",
    formatter.format(tx.amount),
  ]);

  doc.autoTable({
    startY: 40,
    head: [["Fecha", "Descripción", "Categoría", "Método", "Tipo", "Monto"]],
    body: tableRows,
    theme: "striped",
    headStyles: { fillColor: [37, 99, 235] },
  });

  const suffix = selectedMonth || getTodayISO();
  doc.save(`Mis_Gastos_Personales_${suffix}.pdf`);
};

/* --- MANEJO DE FOTOS + ESCANEO IA --- */
const receiptInput = document.getElementById("receiptInput");

if (receiptInput) {
  receiptInput.addEventListener("change", function (e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 600;
        const scaleSize = Math.min(1, MAX_WIDTH / img.width);
        canvas.width = img.width * scaleSize;
        canvas.height = img.height * scaleSize;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        currentImageData = canvas.toDataURL("image/jpeg", 0.7);

        const preview = document.getElementById("previewContainer");
        if (preview) {
          preview.innerHTML = `<img src="${currentImageData}" alt="Comprobante">`;
        }

        const scanBtn = document.getElementById("scanBtn");
        if (scanBtn) scanBtn.style.display = "inline-flex";
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// Botón "Autorellenar con IA"
document
  .getElementById("scanBtn")
  ?.addEventListener("click", async function () {
    if (!currentImageData) return;

    const btn = this;
    const status = document.getElementById("scanStatus");

    btn.disabled = true;
    btn.textContent = t("scanningAI", "⏳ Analizando...");
    status.textContent = "";

    try {
      const response = await apiFetch("/api/scan-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: currentImageData }),
      });

      if (!response.ok) throw new Error("Error del servidor");

      const data = await response.json();

      if (data.monto) document.getElementById("amountInput").value = data.monto;
      if (data.descripcion)
        document.getElementById("descriptionInput").value = data.descripcion;
      if (data.fecha) document.getElementById("dateInput").value = data.fecha;

      const select = document.getElementById("categoryInput");
      const options = Array.from(select.options);
      const incomeLabel = t("income", "Ingresos");
      const expenseLabel = t("expense", "Gastos");

      if (data.tipo === "income" && data.categoria_ingreso) {
        const match = options.find(
          (o) =>
            o.parentElement?.label === incomeLabel &&
            o.text.toLowerCase().includes(data.categoria_ingreso.toLowerCase()),
        );
        if (match) {
          select.value = match.value;
        } else {
          const fallback = options.find(
            (o) => o.parentElement?.label === incomeLabel,
          );
          if (fallback) select.value = fallback.value;
        }
      } else if (data.tipo === "expense" && data.categoria_gasto) {
        const match = options.find(
          (o) =>
            o.parentElement?.label === expenseLabel &&
            o.text.toLowerCase().includes(data.categoria_gasto.toLowerCase()),
        );
        if (match) select.value = match.value;
      }

      const tipoDetectado = data.tipo === "income" ? "Ingreso" : "Gasto";
      status.textContent = `✅ Detectado como ${tipoDetectado} — revisa y ajusta si es necesario.`;
      status.style.color =
        data.tipo === "income" ? "var(--emerald)" : "var(--coral)";
      btn.textContent = t("scanAI", "✨ Autorellenar con IA");
    } catch (err) {
      console.error(err);
      status.textContent = "❌ No se pudo leer el ticket. Rellena manualmente.";
      status.style.color = "var(--coral)";
      btn.textContent = t("retryAI", "✨ Reintentar");
    } finally {
      btn.disabled = false;
    }
  });
