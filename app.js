"use strict";

// CONFIGURACIÓN DEL BACKEND
const API_URL = "http://localhost:5000/api/transactions";

const CAT_KEY = "expense_categories_v1";
const LANG_KEY = "expense_lang";
const THEME_KEY = "expense_theme";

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
let categories = JSON.parse(localStorage.getItem(CAT_KEY)) || defaultCategories;
let editingId = null;
let expenseChart = null;
let currentImageData = null;

const formatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

/* --- INICIALIZACIÓN --- */
document.addEventListener("DOMContentLoaded", () => {
  renderCategorySelect();
  const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
  applyTheme(savedTheme);

  initChart();
  setupPinUI();

  document
    .getElementById("themeToggle")
    ?.addEventListener("change", (e) => applyTheme(e.target.value));
  document.getElementById("typeFilter")?.addEventListener("change", render);
  document.getElementById("searchInput")?.addEventListener("input", render);
  document.getElementById("previewContainer").innerHTML = ""; // Quitamos la miniatura
});

/* --- COMUNICACIÓN CON MONGODB --- */

async function loadTransactions() {
  try {
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error("Error en el servidor");
    transactions = await response.json();
    render();
    updateChart();
  } catch (error) {
    console.error("Error conectando al servidor de Sullana:", error);
  }
}

async function saveTransaction(data) {
  try {
    const method = editingId ? "PUT" : "POST";
    const url = editingId ? `${API_URL}/${editingId}` : API_URL;

    const response = await fetch(url, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (response.ok) {
      editingId = null;
      document.getElementById("submitBtn").textContent = "Agregar Transacción";
      await loadTransactions();
      return true;
    }
  } catch (error) {
    alert("Error de red: El servidor no responde");
    return false;
  }
}

/* --- LÓGICA DE FORMULARIO --- */
const form = document.getElementById("transactionForm");
form?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const categoryId = document.getElementById("categoryInput").value;
  const categoryObj = categories.find((c) => c.id === categoryId);
  if (!categoryObj) return alert("Selecciona una categoría");

  const data = {
    description: document.getElementById("descriptionInput").value.trim(),
    amount: parseFloat(document.getElementById("amountInput").value),
    categoryName: categoryObj.name,
    type: categoryObj.type,
    date: document.getElementById("dateInput").value,
    receipt: currentImageData,
  };

  const success = await saveTransaction(data);
  if (success) {
    if (navigator.vibrate) navigator.vibrate(50);
    playSuccessSound();
    if (data.type === "income" && !editingId) lanzarConfeti();
    form.reset();
    currentImageData = null;
    document.getElementById("previewContainer").innerHTML = "";
  }
});

/* --- RENDERIZADO CORREGIDO --- */
function render() {
  const list = document.getElementById("transactionList");
  const filter = document.getElementById("typeFilter").value;
  const searchTerm =
    document.getElementById("searchInput")?.value.toLowerCase() || "";

  if (!list) return;
  list.innerHTML = "";
  let income = 0,
    expense = 0;

  // Filtro que asegura que funcionen Ingresos y Egresos
  const filtered = transactions.filter((t) => {
    const matchesType =
      filter === "all" || t.type.toLowerCase() === filter.toLowerCase();
    const matchesSearch = t.description.toLowerCase().includes(searchTerm);
    return matchesType && matchesSearch;
  });

  filtered.forEach((t) => {
    const li = document.createElement("li");
    li.className = t.type;
    li.innerHTML = `
      <div class="info">
        <strong>${t.categoryName}</strong>
        <span>${t.description} <small>(${t.date})</small></span>
        ${t.receipt ? `<button class="btn-view" onclick="viewReceipt('${t._id}')">🖼️ Ticket</button>` : ""}
      </div>
      <span class="amount">${t.type === "income" ? "+" : "-"}${formatter.format(t.amount)}</span>
      <div class="actions">
        <button onclick="startEdit('${t._id}')">✏️</button>
        <button onclick="deleteTx('${t._id}')">🗑️</button>
      </div>
    `;
    list.appendChild(li);
  });

  // Totales globales
  transactions.forEach((t) => {
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  });

  document.getElementById("incomeTotal").textContent = formatter.format(income);
  document.getElementById("expenseTotal").textContent =
    formatter.format(expense);
  document.getElementById("balanceTotal").textContent = formatter.format(
    income - expense,
  );
}

/* --- GESTIÓN DE CATEGORÍAS (MODALES) --- */
window.openCategoryModal = () => {
  const modal = document.getElementById("categoryModal");
  if (modal) {
    modal.style.display = "flex";
    setTimeout(() => modal.classList.add("active"), 10);
  }
};

window.closeCategoryModal = () => {
  const modal = document.getElementById("categoryModal");
  if (modal) {
    modal.classList.remove("active");
    setTimeout(() => (modal.style.display = "none"), 300);
  }
};

window.addNewCategory = () => {
  const nameInput = document.getElementById("newCatName");
  const typeInput = document.getElementById("newCatType");
  const name = nameInput.value.trim();

  if (name.length < 2) return alert("Ponle un nombre válido");

  const newCat = {
    id: "cat_" + Date.now(),
    name: "📁 " + name,
    type: typeInput.value,
  };
  categories.push(newCat);
  localStorage.setItem(CAT_KEY, JSON.stringify(categories));

  renderCategorySelect();
  window.closeCategoryModal();
  nameInput.value = "";
};

/* --- CRUD --- */
window.deleteTx = async (id) => {
  if (confirm("¿Eliminar de la base de datos?")) {
    try {
      const response = await fetch(`${API_URL}/${id}`, { method: "DELETE" });
      if (response.ok) await loadTransactions();
    } catch (error) {
      console.error("Error al borrar");
    }
  }
};

window.startEdit = (id) => {
  const t = transactions.find((tx) => tx._id === id);
  if (!t) return;
  editingId = id;
  document.getElementById("descriptionInput").value = t.description;
  document.getElementById("amountInput").value = t.amount;
  document.getElementById("dateInput").value = t.date;
  document.getElementById("submitBtn").textContent = "Actualizar";
  window.scrollTo(0, 0);
};

window.viewReceipt = (id) => {
  const t = transactions.find((tx) => tx._id === id);
  if (t?.receipt) {
    document.getElementById("receiptFullImg").src = t.receipt;
    document.getElementById("receiptModal").style.display = "block";
  }
};

/* --- PIN Y SEGURIDAD --- */
let CORRECT_PIN = localStorage.getItem("user_pin");
let enteredPin = "";

function setupPinUI() {
  const pinText = document.querySelector(".pin-header p");
  if (!CORRECT_PIN && pinText) pinText.textContent = "Crea tu PIN de acceso";
}

window.pressPin = (num) => {
  if (enteredPin.length < 4) {
    enteredPin += num;
    updatePinDots();
    if (enteredPin.length === 4) setTimeout(checkPin, 100);
  }
};

function checkPin() {
  if (!CORRECT_PIN) {
    localStorage.setItem("user_pin", enteredPin);
    CORRECT_PIN = enteredPin;
    unlockApp();
  } else if (enteredPin === CORRECT_PIN) {
    unlockApp();
  } else {
    if (navigator.vibrate) navigator.vibrate(200);
    enteredPin = "";
    updatePinDots();
    alert("PIN Incorrecto");
  }
}

function unlockApp() {
  const overlay = document.getElementById("pinOverlay");
  if (overlay) {
    overlay.classList.add("unlocking");
    setTimeout(() => {
      overlay.style.display = "none";
      loadTransactions();
    }, 420);
  }
}

function updatePinDots() {
  const dots = document.querySelectorAll(".dot");
  dots.forEach((dot, i) =>
    dot.classList.toggle("active", i < enteredPin.length),
  );
}

window.clearPin = () => {
  enteredPin = "";
  updatePinDots();
};
window.deleteLastPin = () => {
  enteredPin = enteredPin.slice(0, -1);
  updatePinDots();
};

/* --- UTILIDADES --- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
}

function renderCategorySelect() {
  const select = document.getElementById("categoryInput");
  if (!select) return;
  select.innerHTML = '<option value="">Categoría</option>';
  const incG = document.createElement("optgroup"),
    expG = document.createElement("optgroup");
  incG.label = "Ingresos";
  expG.label = "Gastos";
  categories.forEach((c) => {
    const o = document.createElement("option");
    o.value = c.id;
    o.textContent = c.name;
    (c.type === "income" ? incG : expG).appendChild(o);
  });
  select.append(incG, expG);
}

function initChart() {
  const ctx = document.getElementById("expenseChart")?.getContext("2d");
  if (!ctx) return;
  expenseChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Ingresos", "Gastos"],
      datasets: [
        {
          data: [0, 0],
          backgroundColor: ["#22c55e", "#ef4444"],
          borderWeight: 0,
        },
      ],
    },
    options: { plugins: { legend: { position: "bottom" } } },
  });
}

function updateChart() {
  if (!expenseChart) return;
  const inc = transactions
    .filter((t) => t.type === "income")
    .reduce((a, t) => a + t.amount, 0);
  const exp = transactions
    .filter((t) => t.type === "expense")
    .reduce((a, t) => a + t.amount, 0);
  expenseChart.data.datasets[0].data = [inc, exp];
  expenseChart.update();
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
  if (transactions.length === 0) return alert("No hay datos para exportar");

  // Preparamos los datos
  const data = transactions.map((t) => ({
    Fecha: t.date,
    Descripción: t.description,
    Categoría: t.categoryName,
    Tipo: t.type === "income" ? "Ingreso" : "Gasto",
    Monto: t.amount,
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Transacciones");

  // Descargar archivo
  XLSX.writeFile(
    workbook,
    `Reporte_Gastos_SullanaMotos_${new Date().toLocaleDateString()}.xlsx`,
  );
};

/* --- EXPORTAR A PDF --- */
window.exportToPDF = () => {
  if (transactions.length === 0) return alert("No hay datos para exportar");

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text("Reporte de Control de Gastos - Sullana Motos", 14, 20);
  doc.setFontSize(11);
  doc.text(`Generado el: ${new Date().toLocaleString()}`, 14, 30);

  const tableRows = transactions.map((t) => [
    t.date,
    t.description,
    t.categoryName,
    t.type === "income" ? "Ingreso" : "Gasto",
    formatter.format(t.amount),
  ]);

  doc.autoTable({
    startY: 35,
    head: [["Fecha", "Descripción", "Categoría", "Tipo", "Monto"]],
    body: tableRows,
    theme: "striped",
    headStyles: { fillStyle: [37, 99, 235] },
  });

  doc.save(
    `Reporte_Gastos_SullanaMotos_${new Date().toLocaleDateString()}.pdf`,
  );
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
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        currentImageData = canvas.toDataURL("image/jpeg", 0.7);

        // Muestra miniatura
        const preview = document.getElementById("previewContainer");
        if (preview) {
          preview.innerHTML = `<img src="${currentImageData}" style="width:50px;height:50px;object-fit:cover;border-radius:5px;border:1px solid var(--border);">`;
        }

        // Muestra el botón de IA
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
    btn.textContent = "⏳ Analizando...";
    status.textContent = "";

    try {
      const response = await fetch("/api/scan-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: currentImageData }),
      });

      if (!response.ok) throw new Error("Error del servidor");

      const data = await response.json();

      // Rellena el formulario automáticamente
      if (data.monto) document.getElementById("amountInput").value = data.monto;
      if (data.descripcion)
        document.getElementById("descriptionInput").value = data.descripcion;
      if (data.fecha) document.getElementById("dateInput").value = data.fecha;

      // Selecciona categoría según si es ingreso o gasto
      const select = document.getElementById("categoryInput");
      const options = Array.from(select.options);

      if (data.tipo === "income" && data.categoria_ingreso) {
        // Busca dentro del optgroup de Ingresos
        const match = options.find(
          (o) =>
            o.parentElement?.label === "Ingresos" &&
            o.text.toLowerCase().includes(data.categoria_ingreso.toLowerCase()),
        );
        // Si no encuentra coincidencia exacta, selecciona Salario por defecto
        if (match) {
          select.value = match.value;
        } else {
          const fallback = options.find(
            (o) => o.parentElement?.label === "Ingresos",
          );
          if (fallback) select.value = fallback.value;
        }
      } else if (data.tipo === "expense" && data.categoria_gasto) {
        // Busca dentro del optgroup de Gastos
        const match = options.find(
          (o) =>
            o.parentElement?.label === "Gastos" &&
            o.text.toLowerCase().includes(data.categoria_gasto.toLowerCase()),
        );
        if (match) select.value = match.value;
      }

      // Muestra al usuario qué detectó la IA
      const tipoDetectado = data.tipo === "income" ? "Ingreso" : "Gasto";
      status.textContent = `✅ Detectado como ${tipoDetectado} — revisa y ajusta si es necesario.`;
      status.style.color =
        data.tipo === "income" ? "var(--emerald)" : "var(--coral)";
      btn.textContent = "✨ Autorellenar con IA";

    
    } catch (err) {
      console.error(err);
      status.textContent = "❌ No se pudo leer el ticket. Rellena manualmente.";
      status.style.color = "var(--coral)";
      btn.textContent = "✨ Reintentar";
    } finally {
      btn.disabled = false;
    }
  });
