// Simple configuration so you can tweak prices easily
const CONFIG = {
  currency: "EGP",
  acaiBowls: [
    { id: "acai-small", name: "Acai Bowl - Small", basePrice: 180, freeToppings: 2, size: "Small" },
    { id: "acai-medium", name: "Acai Bowl - Medium", basePrice: 250, freeToppings: 3, size: "Medium" },
    { id: "acai-large", name: "Acai Bowl - Large", basePrice: 300, freeToppings: 3, size: "Large" },
  ],
  acaiToppings: [
    "Granola",
    "Banana",
    "Strawberry",
    "Blueberry",
    "Peanut Butter",
    "Nutella",
    "Almonds",
    "Coconut",
  ],
  acaiSmoothies: [
    { id: "sm-berry", name: "Acai Berry Smoothie", price: 90 },
    { id: "sm-tropical", name: "Acai Tropical Smoothie", price: 95 },
    { id: "sm-protein", name: "Acai Protein Smoothie", price: 100 },
  ],
  sobyaDrinks: [
    { id: "sb-classic", name: "Classic Sobyaholic", price: 35 },
    { id: "sb-mango", name: "Sobyaholic Mango Mix", price: 45 },
    { id: "sb-strawberry", name: "Sobyaholic Strawberry Mix", price: 45 },
    { id: "sb-oreo", name: "Sobyaholic Oreo", price: 50 },
  ],
  sobyaSauces: [
    { id: "sc-caramel", name: "Caramel Sauce", price: 10 },
    { id: "sc-choco", name: "Chocolate Sauce", price: 10 },
    { id: "sc-strawberry", name: "Strawberry Sauce", price: 10 },
    { id: "sc-bisc", name: "Biscoff", price: 15 },
  ],
  sharedItems: [
    { id: "sh-water", name: "Water", price: 10 },
    { id: "sh-pepsi", name: "Pepsi", price: 20 },
    { id: "sh-7up", name: "7UP", price: 20 },
    { id: "sh-sprite", name: "Sprite", price: 20 },
  ],
  extraToppingPrice: 15,
};

const API_BASE_URL = "http://localhost:4100/api"; // backend base URL
const API_KEY = "dev-key"; // change in production

let orderItems = [];
let orderHistory = [];
let currentRegister = null;
let receiptCounter = 0;

function formatPrice(amount) {
  if (amount == null || isNaN(amount)) return `0 ${CONFIG.currency}`;
  return `${Number(amount).toFixed(0)} ${CONFIG.currency}`;
}

function loadOrderHistory() {
  try {
    const raw = localStorage.getItem("posOrderHistoryV1");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error("Failed to load order history", e);
    return [];
  }
}

function saveOrderHistory() {
  try {
    localStorage.setItem("posOrderHistoryV1", JSON.stringify(orderHistory));
  } catch (e) {
    console.error("Failed to save order history", e);
  }
}

function init() {
  orderHistory = loadOrderHistory();
  if (orderHistory.length) {
    receiptCounter = orderHistory.length + 1;
  }
  setupNav();
  setupTabs();
  renderProducts();
  setupOrderControls();
  renderOrder();
  loadDashboard();
}

function setupNav() {
  const buttons = document.querySelectorAll(".top-nav-btn");
  const views = document.querySelectorAll(".view");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.view;

      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      views.forEach((v) => {
        if (v.id === `view-${view}`) {
          v.classList.remove("hidden");
        } else {
          v.classList.add("hidden");
        }
      });
      if (view === "dashboard") loadDashboard();
      if (view === "orders") loadOrdersView();
      if (view === "registers") loadRegistersView();
      if (view === "history") loadHistoryView();
      if (view === "settings") loadSettingsView();
    });
  });
}

function setupTabs() {
  const tabs = document.querySelectorAll(".tab");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
    });
  });

  const searchInput = document.getElementById("product-search");
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      const term = searchInput.value.toLowerCase();
      filterProducts(term);
    });
  }
}

function filterProducts(term) {
  const cards = document.querySelectorAll(".product-card");
  cards.forEach((card) => {
    const name = card.querySelector(".product-name")?.textContent?.toLowerCase() || "";
    const meta = card.querySelector(".product-meta")?.textContent?.toLowerCase() || "";
    const matches = name.includes(term) || meta.includes(term);
    card.style.display = matches ? "" : "none";
  });
}

function renderProducts() {
  // Acai bowls
  const acaiBowlsContainer = document.getElementById("acai-bowls");
  CONFIG.acaiBowls.forEach((bowl) => {
    const card = document.createElement("button");
    card.className = "product-card";
    card.innerHTML = `
      <div class="product-name">${bowl.name}</div>
      <div class="product-meta">${bowl.size} • ${bowl.freeToppings} free toppings</div>
      <div class="product-price">${formatPrice(bowl.basePrice)}</div>
      <div class="badge">Toppings & offer</div>
    `;
    card.addEventListener("click", () => openAcaiDialog(bowl));
    acaiBowlsContainer.appendChild(card);
  });

  // Acai smoothies
  const smoothiesContainer = document.getElementById("acai-smoothies");
  CONFIG.acaiSmoothies.forEach((sm) => {
    const card = document.createElement("button");
    card.className = "product-card";
    card.innerHTML = `
      <div class="product-name">${sm.name}</div>
      <div class="product-meta">Smoothie</div>
      <div class="product-price">${formatPrice(sm.price)}</div>
    `;
    card.addEventListener("click", () => {
      addItemToOrder({
        name: sm.name,
        basePrice: sm.price,
        qty: 1,
        details: "",
      });
    });
    smoothiesContainer.appendChild(card);
  });

  // Sobya drinks
  const sobyaContainer = document.getElementById("sobya-drinks");
  CONFIG.sobyaDrinks.forEach((drink) => {
    const card = document.createElement("button");
    card.className = "product-card";
    card.innerHTML = `
      <div class="product-name">${drink.name}</div>
      <div class="product-meta">Sobyaholic mix</div>
      <div class="product-price">${formatPrice(drink.price)}</div>
      <div class="badge">Add sauces</div>
    `;
    card.addEventListener("click", () => openSobyaDialog(drink));
    sobyaContainer.appendChild(card);
  });

  // Shared items
  const sharedContainer = document.getElementById("shared-items");
  CONFIG.sharedItems.forEach((item) => {
    const card = document.createElement("button");
    card.className = "product-card";
    card.innerHTML = `
      <div class="product-name">${item.name}</div>
      <div class="product-meta">Shared item</div>
      <div class="product-price">${formatPrice(item.price)}</div>
    `;
    card.addEventListener("click", () => {
      addItemToOrder({
        name: item.name,
        basePrice: item.price,
        qty: 1,
        details: "",
      });
    });
    sharedContainer.appendChild(card);
  });
}

function setupOrderControls() {
  document.getElementById("new-order-btn").addEventListener("click", () => {
    if (orderItems.length && !confirm("Start new order and clear current items?")) return;
    clearOrder();
  });

  document.getElementById("clear-order-btn").addEventListener("click", () => {
    if (!orderItems.length) return;
    if (confirm("Clear current order?")) clearOrder();
  });

  const payCashBtn = document.getElementById("pay-cash-btn");
  const payCardBtn = document.getElementById("pay-card-btn");
  if (payCashBtn) {
    payCashBtn.addEventListener("click", () => handlePaymentAndPopup("cash"));
  }
  if (payCardBtn) {
    payCardBtn.addEventListener("click", () => handlePaymentAndPopup("card"));
  }

  const exportCsvBtn = document.getElementById("export-csv-btn");
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener("click", () => {
      exportOrdersToCSV();
    });
  }
}

function clearOrder() {
  orderItems = [];
  renderOrder();
}

function addItemToOrder(item) {
  const existingIndex = orderItems.findIndex(
    (it) => it.name === item.name && it.details === item.details
  );
  if (existingIndex >= 0) {
    orderItems[existingIndex].qty += item.qty || 1;
  } else {
    orderItems.push({ ...item, qty: item.qty || 1 });
  }
  renderOrder();
}

function renderOrder() {
  const container = document.getElementById("order-items");
  container.innerHTML = "";

  if (!orderItems.length) {
    const empty = document.createElement("div");
    empty.className = "order-empty";
    empty.textContent = "No items yet. Tap a product to add it.";
    container.appendChild(empty);
    updateTotals();
    return;
  }

  orderItems.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "order-item";

    const main = document.createElement("div");
    main.className = "order-item-main";
    const nameRow = document.createElement("div");
    nameRow.className = "order-item-name";
    const nameSpan = document.createElement("span");
    nameSpan.textContent = item.name;
    nameRow.appendChild(nameSpan);
    main.appendChild(nameRow);

    if (item.details) {
      const details = document.createElement("div");
      details.className = "order-item-details";
      details.textContent = item.details;
      main.appendChild(details);
    }

    const qtyCol = document.createElement("div");
    qtyCol.className = "order-item-qty";
    const minus = document.createElement("button");
    minus.className = "qty-btn";
    minus.textContent = "-";
    minus.addEventListener("click", () => {
      if (item.qty > 1) {
        item.qty -= 1;
      } else {
        orderItems.splice(index, 1);
      }
      renderOrder();
    });
    const qtyText = document.createElement("span");
    qtyText.textContent = item.qty;
    const plus = document.createElement("button");
    plus.className = "qty-btn";
    plus.textContent = "+";
    plus.addEventListener("click", () => {
      item.qty += 1;
      renderOrder();
    });
    qtyCol.append(minus, qtyText, plus);

    const priceCol = document.createElement("div");
    priceCol.className = "order-item-price";
    const lineBase = item.basePrice || 0;
    const lineExtras = item.extrasTotal || 0;
    const lineTotal = (lineBase + lineExtras) * item.qty;
    const priceMain = document.createElement("span");
    priceMain.textContent = formatPrice(lineTotal);
    priceCol.appendChild(priceMain);
    if (lineExtras > 0) {
      const extraLine = document.createElement("span");
      extraLine.className = "muted";
      extraLine.style.fontSize = "11px";
      extraLine.textContent = `+ extras ${formatPrice(lineExtras * item.qty)}`;
      priceCol.appendChild(extraLine);
    }
    const removeBtn = document.createElement("button");
    removeBtn.className = "order-item-remove";
    removeBtn.textContent = "×";
    removeBtn.title = "Remove line";
    removeBtn.addEventListener("click", () => {
      orderItems.splice(index, 1);
      renderOrder();
    });

    row.append(main, qtyCol, priceCol, removeBtn);
    container.appendChild(row);
  });

  updateTotals();
}

function updateTotals() {
  let subtotal = 0;
  orderItems.forEach((item) => {
    const lineBase = item.basePrice || 0;
    const lineExtras = item.extrasTotal || 0;
    subtotal += (lineBase + lineExtras) * (item.qty || 1);
  });
  const subtotalEl = document.getElementById("subtotal");
  const totalEl = document.getElementById("total");
  if (subtotalEl) subtotalEl.textContent = formatPrice(subtotal);
  if (totalEl) totalEl.textContent = formatPrice(subtotal);
}

function calculateOrderTotal(items) {
  return items.reduce((sum, item) => {
    const base = item.basePrice || 0;
    const extras = item.extrasTotal || 0;
    return sum + (base + extras) * (item.qty || 1);
  }, 0);
}

function buildOrderRecord(paymentMethodOverride) {
  if (!orderItems.length) {
    throw new Error("No items in order");
  }

  let receiptNo = "";
  if (currentRegister) {
    const key = `posReceiptCounter_${currentRegister.id}`;
    const existing = Number(localStorage.getItem(key) || "0");
    const next = existing + 1;
    localStorage.setItem(key, String(next));
    receiptNo = String(next).padStart(4, "0");
  } else {
    receiptNo = "";
  }

  const paymentSelect = document.getElementById("payment-method");
  const paymentMethod =
    paymentMethodOverride || (paymentSelect ? paymentSelect.value : "cash");

  const now = new Date();
  return {
    id: `${now.getTime()}`,
    receiptNumber: receiptNo,
    createdAt: now.toISOString(),
    paymentMethod,
    registerId: currentRegister ? currentRegister.id : null,
    total: calculateOrderTotal(orderItems),
    items: orderItems.map((it) => ({
      name: it.name,
      qty: it.qty,
      basePrice: it.basePrice || 0,
      extrasTotal: it.extrasTotal || 0,
      details: it.details || "",
    })),
  };
}

async function sendOrderToBackend(orderRecord) {
  try {
    await apiFetch("/tickets", {
      method: "POST",
      body: JSON.stringify(orderRecord),
    });
  } catch (e) {
    console.error("Failed to sync order to backend", e);
  }
}

async function saveCurrentOrder() {
  if (!orderItems.length) {
    alert("No items in order to save.");
    return;
  }

  const orderRecord = buildOrderRecord();

  orderHistory.push(orderRecord);
  saveOrderHistory();

  await sendOrderToBackend(orderRecord);

  alert("Order saved.");
  clearOrder();
}

function exportOrdersToCSV() {
  if (!orderHistory.length) {
    alert("No saved orders to export.");
    return;
  }

  const header = [
    "order_id",
    "receipt_number",
    "date",
    "item_name",
    "qty",
    "base_price",
    "extras_total",
    "line_total",
    "order_total",
  ];

  const rows = [header];

  orderHistory.forEach((order) => {
    const orderTotal = order.total;
    order.items.forEach((item) => {
      const base = item.basePrice || 0;
      const extras = item.extrasTotal || 0;
      const lineTotal = (base + extras) * (item.qty || 1);
      rows.push([
        order.id,
        order.receiptNumber,
        order.createdAt,
        item.name,
        String(item.qty || 1),
        String(base),
        String(extras),
        String(lineTotal),
        String(orderTotal),
      ]);
    });
  });

  const csvContent = rows
    .map((cols) =>
      cols
        .map((value) => {
          const v = value.replace(/"/g, '""');
          return `"${v}"`;
        })
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "pos_orders.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function apiFetch(path, options = {}) {
  if (!API_BASE_URL) throw new Error("API_BASE_URL not set");
  const resp = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": API_KEY,
      ...(options.headers || {}),
    },
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`API error ${resp.status}: ${text}`);
  }
  return resp.json();
}

async function loadDashboard() {
  const panel = document.getElementById("dashboard-panel");
  if (!panel) return;
  panel.textContent = "Loading...";
  try {
    const registers = await apiFetch("/registers");
    const open = registers.find((r) => r.status === "OPEN");
    currentRegister = open || null;

    const wrapper = document.createElement("div");
    if (open) {
      const openedDate = new Date(open.opened_at);
      const p1 = document.createElement("p");
      p1.textContent = `Open register ID: ${open.id} (opened ${openedDate.toLocaleString()})`;
      const p2 = document.createElement("p");
      p2.textContent = `Opening amount: ${open.opening_amount ?? 0}`;
      const hint = document.createElement("p");
      hint.className = "muted";
      hint.textContent = "You can take orders while this register is open.";
      const btn = document.createElement("button");
      btn.className = "btn primary";
      btn.textContent = "Go to POS";
      btn.addEventListener("click", () => {
        const posBtn = document.querySelector('.top-nav-btn[data-view="pos"]');
        if (posBtn) posBtn.click();
      });
      wrapper.appendChild(p1);
      wrapper.appendChild(p2);
      wrapper.appendChild(hint);
      wrapper.appendChild(btn);

      const statsContainer = document.createElement("div");
      statsContainer.className = "dashboard-grid";
      statsContainer.id = "dashboard-stats";
      wrapper.appendChild(statsContainer);

      const historyContainer = document.createElement("div");
      historyContainer.id = "dashboard-history";
      historyContainer.style.marginTop = "10px";
      wrapper.appendChild(historyContainer);

      const chartsContainer = document.createElement("div");
      chartsContainer.id = "dashboard-charts";
      chartsContainer.className = "chart-section";
      wrapper.appendChild(chartsContainer);

      // Load stats and recent days for this register
      loadDashboardStats(open.id);
      loadDashboardLastDays(open.id);
    } else {
      const p = document.createElement("p");
      p.textContent = "No open register for today. Open a register to start selling.";
      const btn = document.createElement("button");
      btn.className = "btn primary";
      btn.textContent = "Open register";
      btn.addEventListener("click", async () => {
        const amount = Number(prompt("Opening cash amount?", 0));
        try {
          const reg = await apiFetch("/registers/open", {
            method: "POST",
            body: JSON.stringify({ openingAmount: isNaN(amount) ? null : amount }),
          });
          currentRegister = reg;
          alert("Register opened.");
          loadDashboard();
        } catch (e) {
          console.error(e);
          alert("Failed to open register.");
        }
      });
      wrapper.appendChild(p);
      wrapper.appendChild(btn);
    }
    panel.innerHTML = "";
    panel.appendChild(wrapper);
  } catch (e) {
    console.error(e);
    panel.textContent = "Failed to load dashboard.";
  }
}

async function loadDashboardStats(registerId) {
  const statsContainer = document.getElementById("dashboard-stats");
  if (!statsContainer) return;
  statsContainer.textContent = "Loading stats...";
  try {
    const summary = await apiFetch(`/registers/${registerId}/summary`);
    statsContainer.innerHTML = "";

    const makeCard = (title, value) => {
      const div = document.createElement("div");
      div.className = "dashboard-card";
      div.innerHTML = `
        <div class="dashboard-card-title">${title}</div>
        <div class="dashboard-card-value">${value}</div>
      `;
      return div;
    };

    const avgTicket =
      summary.ticketCount > 0 ? summary.salesTotal / summary.ticketCount : 0;

    statsContainer.appendChild(makeCard("Tickets", String(summary.ticketCount)));
    statsContainer.appendChild(
      makeCard("Sales", formatPrice(summary.salesTotal || 0))
    );
    statsContainer.appendChild(
      makeCard("Cash", formatPrice(summary.cashSales || 0))
    );
    statsContainer.appendChild(
      makeCard("Card", formatPrice(summary.cardSales || 0))
    );
    statsContainer.appendChild(
      makeCard("Refunds", formatPrice(Math.abs(summary.refundsTotal || 0)))
    );
    statsContainer.appendChild(
      makeCard("Items sold", String(summary.itemsSold || 0))
    );
    statsContainer.appendChild(
      makeCard("Avg ticket", formatPrice(avgTicket || 0))
    );

    statsContainer.appendChild(
      makeCard("Cash in", formatPrice(summary.cashIn || 0))
    );
    statsContainer.appendChild(
      makeCard("Cash out", formatPrice(summary.cashOut || 0))
    );
    statsContainer.appendChild(
      makeCard("Expected cash", formatPrice(summary.expectedCash || 0))
    );

    // Simple payment method bar chart
    const chartsContainer = document.getElementById("dashboard-charts");
    if (chartsContainer) {
      const totalSales = (summary.cashSales || 0) + (summary.cardSales || 0);
      chartsContainer.innerHTML = "";
      const title = document.createElement("div");
      title.className = "chart-title";
      title.textContent = "Sales by payment method";
      chartsContainer.appendChild(title);

      const addBar = (label, value, color) => {
        const row = document.createElement("div");
        row.className = "bar-chart-row";
        const lab = document.createElement("div");
        lab.className = "bar-chart-label";
        lab.textContent = label;
        const bar = document.createElement("div");
        bar.className = "bar-chart-bar";
        const fill = document.createElement("div");
        fill.className = "bar-chart-fill";
        fill.style.background = color;
        const pct = totalSales > 0 ? (value / totalSales) * 100 : 0;
        fill.style.width = `${pct}%`;
        bar.appendChild(fill);
        row.appendChild(lab);
        row.appendChild(bar);
        chartsContainer.appendChild(row);
      };

      addBar("Cash", summary.cashSales || 0, "#22c55e");
      addBar("Card", summary.cardSales || 0, "#3b82f6");
    }
  } catch (e) {
    console.error(e);
    statsContainer.textContent = "Failed to load stats.";
  }
}

async function loadDashboardLastDays(registerId) {
  const historyContainer = document.getElementById("dashboard-history");
  if (!historyContainer) return;
  historyContainer.textContent = "Loading recent days...";
  try {
    const tickets = await apiFetch(`/tickets?registerId=${registerId}`);
    if (!tickets.length) {
      historyContainer.textContent = "No history yet for this register.";
      return;
    }

    const byDay = new Map();
    tickets.forEach((t) => {
      const day = (t.created_at || "").slice(0, 10);
      if (!day) return;
      if (!byDay.has(day)) {
        byDay.set(day, {
          sales: 0,
          refunds: 0,
          tickets: 0,
        });
      }
      const entry = byDay.get(day);
      const total = t.total || 0;
      if (total < 0) {
        entry.refunds += total;
      } else {
        entry.sales += total;
        entry.tickets += 1;
      }
    });

    const days = Array.from(byDay.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .slice(0, 7);

    const table = document.createElement("table");
    table.className = "mini-table";
    const thead = document.createElement("thead");
    thead.innerHTML =
      "<tr><th>Date</th><th>Tickets</th><th>Sales</th><th>Refunds</th><th>Net</th></tr>";
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    days.forEach(([day, data]) => {
      const net = (data.sales || 0) + (data.refunds || 0);
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${day}</td>
        <td>${data.tickets}</td>
        <td>${formatPrice(data.sales || 0)}</td>
        <td>${formatPrice(Math.abs(data.refunds || 0))}</td>
        <td>${formatPrice(net)}</td>
      `;
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    historyContainer.innerHTML = "";
    historyContainer.appendChild(table);
  } catch (e) {
    console.error(e);
    historyContainer.textContent = "Failed to load recent days.";
  }
}

async function loadOrdersView() {
  const container = document.getElementById("orders-list");
  if (!container) return;
  if (!currentRegister) {
    container.textContent = "Open a register from the dashboard to see its orders.";
    return;
  }
  container.textContent = "Loading orders for current register...";
  try {
    const orders = await apiFetch(`/tickets?registerId=${currentRegister.id}`);
    window.__ordersCache = orders;
    renderOrdersTable();
  } catch (e) {
    console.error(e);
    container.textContent = "Failed to load orders.";
  }
}

function renderOrdersTable() {
  const container = document.getElementById("orders-list");
  if (!container) return;
  const orders = window.__ordersCache || [];
  const filterInput = document.getElementById("orders-filter");
  const term = (filterInput?.value || "").toLowerCase();

  const filtered = !term
    ? orders
    : orders.filter((o) => {
        const receipt = (o.receipt_number || "").toLowerCase();
        const date = (o.created_at || "").toLowerCase();
        return receipt.includes(term) || date.includes(term);
      });

  if (!filtered.length) {
    container.textContent = "No matching orders.";
    return;
  }

  const table = document.createElement("table");
  table.className = "orders-table mini-table";
  const thead = document.createElement("thead");
  thead.innerHTML =
    "<tr><th>ID</th><th>Receipt</th><th>Date</th><th>Total</th><th>Payment</th><th>Status</th><th>Type</th><th>Actions</th></tr>";
  table.appendChild(thead);
  const tbody = document.createElement("tbody");
  filtered.forEach((o) => {
    const tr = document.createElement("tr");
    const isRefund = (o.total || 0) < 0;
    const date = o.created_at ? new Date(o.created_at).toLocaleString() : "";
    tr.innerHTML = `
      <td>${o.id}</td>
      <td><strong>${o.receipt_number || ""}</strong></td>
      <td style="font-size: 11px; color: #6b7280;">${date}</td>
      <td style="${isRefund ? 'color: #ef4444;' : ''}"><strong>${o.total != null ? formatPrice(o.total) : ""}</strong></td>
      <td><span style="padding: 2px 6px; border-radius: 4px; font-size: 10px; background: ${o.payment_method === 'cash' ? '#dcfce7' : '#dbeafe'}; color: ${o.payment_method === 'cash' ? '#166534' : '#1e40af'};">${(o.payment_method || "").toUpperCase()}</span></td>
      <td><span style="font-size: 10px; color: #6b7280;">${o.status || ""}</span></td>
      <td><span style="font-size: 10px; color: #6b7280;">${o.type || "SALE"}</span></td>
      <td style="display: flex; gap: 4px; flex-wrap: wrap;">
        <button data-id="${o.id}" class="btn small view-btn">View</button>
        ${!isRefund ? `<button data-id="${o.id}" class="btn small print-btn" title="Print receipt">Print</button>` : ''}
        ${!isRefund ? `<button data-id="${o.id}" class="btn small refund-btn">Refund</button>` : ''}
      </td>
    `;
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  container.innerHTML = "";
  container.appendChild(table);

  container.querySelectorAll(".refund-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      if (!confirm(`Create refund for ticket #${id}?`)) return;
      try {
        await apiFetch(`/tickets/${id}/refund`, { method: "POST", body: JSON.stringify({}) });
        alert("Refund created.");
        loadOrdersView();
      } catch (e) {
        console.error(e);
        alert("Failed to create refund.");
      }
    });
  });

  container.querySelectorAll(".view-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      try {
        const details = await apiFetch(`/tickets/${id}`);
        openTicketDetails(details);
      } catch (e) {
        console.error(e);
        alert("Failed to load ticket details.");
      }
    });
  });

  container.querySelectorAll(".print-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      try {
        await openReceiptPopupForReprint(id);
      } catch (e) {
        console.error(e);
        alert("Failed to load receipt for printing.");
      }
    });
  });

  const filterInputEl = document.getElementById("orders-filter");
  if (filterInputEl && !filterInputEl.__bound) {
    filterInputEl.__bound = true;
    filterInputEl.addEventListener("input", () => {
      renderOrdersTable();
    });
  }
}

let historyDataCache = { registers: [], tickets: [], summaries: {} };

async function loadHistoryView() {
  const panel = document.getElementById("history-panel");
  if (!panel) return;
  panel.textContent = "Loading registers history...";
  try {
    const [registers, tickets] = await Promise.all([
      apiFetch("/registers"),
      apiFetch("/tickets"),
    ]);

    // Cache data for CSV export
    historyDataCache.registers = registers;
    historyDataCache.tickets = tickets;

    if (!registers.length) {
      panel.textContent = "No registers found.";
      return;
    }

    const byRegister = new Map();
    tickets.forEach((t) => {
      const regId = t.register_id;
      if (!regId) return;
      if (!byRegister.has(regId)) {
        byRegister.set(regId, {
          sales: 0,
          refunds: 0,
          tickets: 0,
        });
      }
      const entry = byRegister.get(regId);
      const total = t.total || 0;
      if (total < 0) {
        entry.refunds += total;
      } else {
        entry.sales += total;
        entry.tickets += 1;
      }
    });

    // Sort registers by opened_at desc
    const sortedRegs = [...registers].sort((a, b) =>
      a.opened_at < b.opened_at ? 1 : -1
    );

    const table = document.createElement("table");
    table.className = "mini-table";
    const thead = document.createElement("thead");
    thead.innerHTML =
      "<tr><th>Register</th><th>Opened</th><th>Closed</th><th>Tickets</th><th>Sales</th><th>Refunds</th><th>Net</th><th></th></tr>";
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    const summaries = {};
    try {
      await Promise.all(
        sortedRegs.map(async (reg) => {
          summaries[reg.id] = await apiFetch(`/registers/${reg.id}/summary`);
        })
      );
    } catch (e) {
      console.error("Failed to load some register summaries", e);
    }

    // Cache summaries for CSV export
    historyDataCache.summaries = summaries;

    // Calculate totals across all registers
    let totalTickets = 0;
    let totalSales = 0;
    let totalRefunds = 0;
    let totalAcaiSales = 0;
    let totalSobyaSales = 0;
    let totalSharedSales = 0;

    sortedRegs.forEach((reg) => {
      const stats = byRegister.get(reg.id) || {
        sales: 0,
        refunds: 0,
        tickets: 0,
      };
      const sum = summaries[reg.id] || {};
      
      totalTickets += stats.tickets || 0;
      totalSales += stats.sales || 0;
      // Refunds are stored as negative, so we sum them and take abs
      totalRefunds += Math.abs(stats.refunds || 0);
      totalAcaiSales += sum.acaiSales || 0;
      totalSobyaSales += sum.sobyaSales || 0;
      totalSharedSales += sum.sharedSales || 0;
    });

    // Calculate net: sales minus refunds (refunds are already positive after abs)
    const totalNet = totalSales - totalRefunds;
    const totalSharedHalf = totalSharedSales / 2;
    const totalAcaiOwner = totalAcaiSales + totalSharedHalf;
    const totalSobyaOwner = totalSobyaSales + totalSharedHalf;

    // Add total row at the top
    const totalRow = document.createElement("tr");
    totalRow.style.background = "#f9fafb";
    totalRow.style.borderTop = "2px solid #16a34a";
    totalRow.style.borderBottom = "2px solid #16a34a";
    totalRow.style.fontWeight = "600";
    totalRow.innerHTML = `
      <td style="color: #16a34a; font-size: 13px;"><strong>TOTAL FROM START</strong></td>
      <td style="color: #6b7280; font-size: 11px;">All registers</td>
      <td style="color: #6b7280; font-size: 11px;">-</td>
      <td><strong>${totalTickets}</strong></td>
      <td><strong>${formatPrice(totalSales)}</strong></td>
      <td><strong>${formatPrice(totalRefunds)}</strong></td>
      <td style="color: #16a34a;"><strong>${formatPrice(totalNet)}</strong></td>
      <td></td>
    `;
    tbody.appendChild(totalRow);

    // Add category breakdown row (expandable or visible)
    const categoryRow = document.createElement("tr");
    categoryRow.style.background = "#f3f4f6";
    categoryRow.style.borderBottom = "1px solid #e5e7eb";
    categoryRow.innerHTML = `
      <td colspan="8" style="padding: 12px; font-size: 11px;">
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px;">
          <div>
            <div style="color: #6b7280; margin-bottom: 2px;">Acai sales:</div>
            <strong style="color: #111827;">${formatPrice(totalAcaiSales)}</strong>
          </div>
          <div>
            <div style="color: #6b7280; margin-bottom: 2px;">Sobyaholic sales:</div>
            <strong style="color: #111827;">${formatPrice(totalSobyaSales)}</strong>
          </div>
          <div>
            <div style="color: #6b7280; margin-bottom: 2px;">Shared sales:</div>
            <strong style="color: #111827;">${formatPrice(totalSharedSales)}</strong>
          </div>
          <div>
            <div style="color: #6b7280; margin-bottom: 2px;">Owner totals:</div>
            <div style="font-size: 10px;">
              <span style="color: #16a34a;">Acai: ${formatPrice(totalAcaiOwner)}</span><br>
              <span style="color: #16a34a;">Sobyaholic: ${formatPrice(totalSobyaOwner)}</span>
            </div>
          </div>
        </div>
      </td>
    `;
    tbody.appendChild(categoryRow);

    sortedRegs.forEach((reg) => {
      const stats = byRegister.get(reg.id) || {
        sales: 0,
        refunds: 0,
        tickets: 0,
      };
      const sum = summaries[reg.id] || {};
      const net = (stats.sales || 0) + (stats.refunds || 0);
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${reg.id}</td>
        <td>${reg.opened_at || ""}</td>
        <td>${reg.closed_at || "-"}</td>
        <td>${stats.tickets}</td>
        <td>${formatPrice(stats.sales || 0)}</td>
        <td>${formatPrice(Math.abs(stats.refunds || 0))}</td>
        <td>${formatPrice(net)}</td>
        <td><button class="btn small view-reg-btn" data-reg-id="${reg.id}">View</button></td>
      `;
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    panel.innerHTML = "";
    panel.appendChild(table);

    panel.querySelectorAll(".view-reg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-reg-id"));
        openRegisterOrders(id, tickets, summaries[id]);
      });
    });
  } catch (e) {
    console.error(e);
    panel.textContent = "Failed to load history.";
  }
}

function openTicketDetails(details) {
  const template = document.getElementById("ticket-details-template");
  const node = template.content.firstElementChild.cloneNode(true);
  const backdrop = node;

  const ticket = details.ticket;
  const lines = details.lines || [];

  const metaDiv = node.querySelector("#ticket-details-meta");
  metaDiv.textContent = `Receipt ${ticket.receipt_number || ""} • ${
    ticket.payment_method || ""
  } • ${ticket.created_at || ""}`;

  const tbody = node.querySelector("#ticket-details-lines");
  tbody.innerHTML = "";
  let total = 0;
  lines.forEach((ln) => {
    const lineTotal = ln.line_total || 0;
    total += lineTotal;
    const tr = document.createElement("tr");
    const detailsText = ln.details ? ln.details.replace(/\n/g, ", ") : "";
    tr.innerHTML = `
      <td>${ln.item_name}</td>
      <td style="font-size: 11px; color: #6b7280;">${detailsText || "-"}</td>
      <td>${ln.qty}</td>
      <td>${formatPrice(lineTotal)}</td>
    `;
    tbody.appendChild(tr);
  });

  const totalEl = node.querySelector("#ticket-details-total");
  if (totalEl) {
    totalEl.textContent = formatPrice(total);
  }

  node.querySelector("#ticket-details-close").addEventListener("click", () => {
    document.body.removeChild(backdrop);
  });

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      document.body.removeChild(backdrop);
    }
  });

  document.body.appendChild(backdrop);
}

async function openRegisterOrders(registerId, allTickets, summary) {
  const template = document.getElementById("register-orders-template");
  const node = template.content.firstElementChild.cloneNode(true);
  const backdrop = node;
  const modal = node.querySelector(".modal");
  if (modal) modal.setAttribute("data-wide", "true");

  const tickets = (allTickets || []).filter((t) => t.register_id === registerId);

  node.querySelector("#register-orders-title").textContent =
    "Register " + registerId + " orders";

  // Fetch full summary if not provided
  if (!summary || !summary.acaiSales) {
    try {
      summary = await apiFetch(`/registers/${registerId}/summary`);
    } catch (e) {
      console.error("Failed to load register summary", e);
      summary = summary || {};
    }
  }

  const meta = node.querySelector("#register-orders-meta");
  const totalSales = tickets
    .filter((t) => t.total >= 0)
    .reduce((sum, t) => sum + (t.total || 0), 0);
  const refundsTotal = tickets
    .filter((t) => (t.total || 0) < 0)
    .reduce((sum, t) => sum + (t.total || 0), 0);
  const net = totalSales + refundsTotal;

  const opening = summary?.openingAmount || 0;
  const closing = summary?.closingAmount || 0;
  const cashSales = summary?.cashSales || 0;
  const cardSales = summary?.cardSales || 0;

  // Category sales breakdown
  const acaiSales = summary?.acaiSales || 0;
  const sobyaSales = summary?.sobyaSales || 0;
  const sharedSales = summary?.sharedSales || 0;
  const sharedHalf = sharedSales / 2;
  const acaiTotal = acaiSales + sharedHalf;
  const sobyaTotal = sobyaSales + sharedHalf;

  // Format date nicely
  const openedDate = summary?.openedAt 
    ? new Date(summary.openedAt).toLocaleString() 
    : "";

  // Create structured HTML instead of plain text
  meta.innerHTML = `
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px;">
      <div>
        <div style="font-size: 11px; color: #6b7280; margin-bottom: 4px;">Opened</div>
        <div style="font-weight: 500;">${openedDate}</div>
      </div>
      <div>
        <div style="font-size: 11px; color: #6b7280; margin-bottom: 4px;">Tickets</div>
        <div style="font-weight: 500;">${tickets.length}</div>
      </div>
    </div>
    
    <div style="border-top: 1px solid #e5e7eb; padding-top: 12px; margin-bottom: 12px;">
      <div style="font-size: 12px; font-weight: 600; color: #111827; margin-bottom: 8px;">SALES BREAKDOWN</div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px;">
        <div>
          <span style="color: #6b7280;">Acai sales:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(acaiSales)}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Sobyaholic sales:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(sobyaSales)}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Shared sales:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(sharedSales)}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Shared split:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(sharedHalf)} each</strong>
        </div>
      </div>
    </div>

    <div style="border-top: 1px solid #e5e7eb; padding-top: 12px; margin-bottom: 12px;">
      <div style="font-size: 12px; font-weight: 600; color: #111827; margin-bottom: 8px;">OWNER TOTALS</div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px;">
        <div>
          <span style="color: #6b7280;">Acai owner:</span>
          <strong style="margin-left: 8px; color: #16a34a; font-size: 13px;">${formatPrice(acaiTotal)}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Sobyaholic owner:</span>
          <strong style="margin-left: 8px; color: #16a34a; font-size: 13px;">${formatPrice(sobyaTotal)}</strong>
        </div>
      </div>
    </div>

    <div style="border-top: 1px solid #e5e7eb; padding-top: 12px;">
      <div style="font-size: 12px; font-weight: 600; color: #111827; margin-bottom: 8px;">SUMMARY</div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px;">
        <div>
          <span style="color: #6b7280;">Opening amount:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(opening)}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Closing amount:</span>
          <strong style="margin-left: 8px; color: #111827;">${summary?.status === "CLOSED" ? formatPrice(closing) : "-"}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Total sales:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(totalSales)}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Refunds:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(Math.abs(refundsTotal))}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Net:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(net)}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Cash sales:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(cashSales)}</strong>
        </div>
        <div>
          <span style="color: #6b7280;">Card sales:</span>
          <strong style="margin-left: 8px; color: #111827;">${formatPrice(cardSales)}</strong>
        </div>
      </div>
    </div>
  `;

  const wrapper = node.querySelector("#register-orders-table-wrapper");
  if (!tickets.length) {
    wrapper.innerHTML = '<div style="text-align: center; padding: 20px; color: #9ca3af;">No tickets for this register.</div>';
  } else {
    const table = document.createElement("table");
    table.className = "mini-table";
    const thead = document.createElement("thead");
    thead.innerHTML =
      "<tr><th>ID</th><th>Receipt</th><th>Date</th><th>Total</th><th>Payment</th><th>Type</th><th></th></tr>";
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    tickets
      .slice()
      .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
      .forEach((t) => {
        const tr = document.createElement("tr");
        const date = t.created_at ? new Date(t.created_at).toLocaleString() : "";
        const isRefund = (t.total || 0) < 0;
        const typeClass = t.type === "REFUND" ? "style='color: #ef4444;'" : "";
        tr.innerHTML = `
          <td>${t.id}</td>
          <td><strong>${t.receipt_number || ""}</strong></td>
          <td style="font-size: 11px; color: #6b7280;">${date}</td>
          <td ${typeClass}><strong>${t.total != null ? formatPrice(t.total) : ""}</strong></td>
          <td><span style="padding: 2px 6px; border-radius: 4px; font-size: 10px; background: ${t.payment_method === 'cash' ? '#dcfce7' : '#dbeafe'}; color: ${t.payment_method === 'cash' ? '#166534' : '#1e40af'};">${(t.payment_method || "").toUpperCase()}</span></td>
          <td><span style="font-size: 10px; color: #6b7280;">${t.type || "SALE"}</span></td>
          <td><button class="btn small view-btn" data-id="${t.id}">View</button></td>
        `;
        tbody.appendChild(tr);
      });
    table.appendChild(tbody);
    wrapper.innerHTML = "";
    wrapper.appendChild(table);

    wrapper.querySelectorAll(".view-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        try {
          const details = await apiFetch(`/tickets/${id}`);
          openTicketDetails(details);
        } catch (e) {
          console.error(e);
          alert("Failed to load ticket details.");
        }
      });
    });
  }

  node.querySelector("#register-orders-close").addEventListener("click", () => {
    document.body.removeChild(backdrop);
  });

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      document.body.removeChild(backdrop);
    }
  });

  document.body.appendChild(backdrop);
}

async function loadRegistersView() {
  const panel = document.getElementById("registers-panel");
  if (!panel) return;
  panel.textContent = "Loading registers...";
  try {
    const registers = await apiFetch("/registers");
    const open = registers.find((r) => r.status === "OPEN");
    currentRegister = open || currentRegister;
    const wrapper = document.createElement("div");
    if (open) {
      const div = document.createElement("div");
      div.innerHTML = `
        <p>Open register ID: <strong>${open.id}</strong></p>
        <p>Opened at: ${open.opened_at}</p>
        <p>Opening amount: ${open.opening_amount ?? ""}</p>
      `;
      const closeBtn = document.createElement("button");
      closeBtn.className = "btn primary";
      closeBtn.textContent = "Close Register";
      closeBtn.addEventListener("click", async () => {
        openCloseRegisterDialog(open);
      });
      wrapper.appendChild(div);
      wrapper.appendChild(closeBtn);

      const cashDiv = document.createElement("div");
      cashDiv.style.marginTop = "10px";
      cashDiv.innerHTML = `<p class="muted">Track cash movements for this register:</p>`;
      const inBtn = document.createElement("button");
      inBtn.className = "btn secondary";
      inBtn.textContent = "Cash in";
      inBtn.style.marginRight = "4px";
      inBtn.addEventListener("click", () => addCashMovement(open.id, "in"));
      const outBtn = document.createElement("button");
      outBtn.className = "btn secondary";
      outBtn.textContent = "Cash out";
      outBtn.addEventListener("click", () => addCashMovement(open.id, "out"));
      cashDiv.appendChild(inBtn);
      cashDiv.appendChild(outBtn);
      wrapper.appendChild(cashDiv);
    } else {
      const openBtn = document.createElement("button");
      openBtn.className = "btn primary";
      openBtn.textContent = "Open Register";
      openBtn.addEventListener("click", async () => {
        const amount = Number(prompt("Opening cash amount?", 0));
        try {
          await apiFetch("/registers/open", {
            method: "POST",
            body: JSON.stringify({ openingAmount: isNaN(amount) ? null : amount }),
          });
          alert("Register opened.");
          loadRegistersView();
        } catch (e) {
          console.error(e);
          alert("Failed to open register.");
        }
      });
      wrapper.appendChild(openBtn);
    }

    panel.innerHTML = "";
    panel.appendChild(wrapper);
  } catch (e) {
    console.error(e);
    panel.textContent = "Failed to load registers.";
  }
}

async function loadSettingsView() {
  const statusEl = document.getElementById("printer-status-msg");
  const debugEl = document.getElementById("printer-debug-msg");
  const hintEl = document.getElementById("printer-mac-hint");
  const checkBtn = document.getElementById("printer-check-btn");
  const vidInput = document.getElementById("printer-vid");
  const pidInput = document.getElementById("printer-pid");
  const saveConfigBtn = document.getElementById("printer-save-config-btn");
  const configStatusEl = document.getElementById("printer-config-status");
  if (!statusEl) return;

  function setStatus(msg, showHint) {
    statusEl.textContent = msg;
    statusEl.classList.remove("muted");
    if (hintEl) hintEl.style.display = showHint ? "block" : "none";
  }

  if (!window.electronAPI || typeof window.electronAPI.isPrinterAvailable !== "function") {
    setStatus("Printer settings are available in the Electron desktop app. Run: npm run electron", false);
    if (checkBtn) checkBtn.style.display = "none";
    if (debugEl) debugEl.textContent = "";
    return;
  }

  if (debugEl && window.electronAPI.getPrinterDebug) {
    try {
      const debug = await window.electronAPI.getPrinterDebug();
      const n = debug.count || 0;
      let txt = "USB devices (library): " + n;
      if (n > 0 && debug.list && debug.list[0]) {
        const [vid, pid] = debug.list[0];
        txt += " — first: Vendor ID 0x" + (vid != null ? Number(vid).toString(16) : "?") + ", Product ID 0x" + (pid != null ? Number(pid).toString(16) : "?");
      }
      if (debug.error) txt += " (" + debug.error + ")";
      debugEl.textContent = txt;
    } catch (e) {
      debugEl.textContent = "Debug: " + (e.message || "unknown");
    }
  }

  if (window.electronAPI.getPrinterConfig) {
    try {
      const config = await window.electronAPI.getPrinterConfig();
      if (config && vidInput && pidInput) {
        vidInput.value = config.vendorId != null ? config.vendorId.toString(16) : "";
        pidInput.value = config.productId != null ? config.productId.toString(16) : "";
      }
    } catch (e) {}
  }

  if (saveConfigBtn && vidInput && pidInput && configStatusEl && window.electronAPI.setPrinterConfig) {
    saveConfigBtn.onclick = async () => {
      const vid = (vidInput.value || "").trim().replace(/^0x/i, "") || "0";
      const pid = (pidInput.value || "").trim().replace(/^0x/i, "") || "0";
      const ok = await window.electronAPI.setPrinterConfig(vid, pid);
      configStatusEl.textContent = ok ? "Saved. Click Check printer above." : "Invalid Vendor ID or Product ID (use hex, e.g. 04b8 0e28).";
      if (ok) loadSettingsView();
    };
  }

  if (checkBtn) {
    checkBtn.style.display = "";
    checkBtn.onclick = async () => {
      checkBtn.disabled = true;
      statusEl.textContent = "Checking…";
      if (debugEl && window.electronAPI.getPrinterDebug) {
        try {
          const debug = await window.electronAPI.getPrinterDebug();
          debugEl.textContent = "USB devices (library): " + (debug.count || 0) + (debug.error ? " (" + debug.error + ")" : "");
        } catch (e) {}
      }
      try {
        const result = await window.electronAPI.isPrinterAvailable();
        if (result && result.available) {
          setStatus("USB thermal printer (58mm) detected. You can print receipts from POS or Orders.", false);
        } else {
          setStatus((result && result.error) || "No USB thermal printer found. Try Manual setup below.", true);
        }
      } catch (e) {
        setStatus("Could not check printer: " + (e.message || "Unknown error"), true);
      }
      checkBtn.disabled = false;
    };
  }

  statusEl.textContent = "Checking…";
  try {
    const result = await window.electronAPI.isPrinterAvailable();
    if (result && result.available) {
      setStatus("USB thermal printer (58mm) detected. You can print receipts from POS or Orders.", false);
    } else {
      setStatus((result && result.error) || "No USB thermal printer found. Try Manual setup below.", true);
    }
  } catch (e) {
    setStatus("Could not check printer: " + (e.message || "Unknown error"), true);
  }
}

async function openCloseRegisterDialog(register) {
  let summary;
  try {
    summary = await apiFetch(`/registers/${register.id}/summary`);
  } catch (e) {
    console.error(e);
    alert("Failed to load register summary.");
    return;
  }

  const template = document.getElementById("close-register-template");
  const node = template.content.firstElementChild.cloneNode(true);
  const backdrop = node;

  const info = node.querySelector("#close-reg-summary");
  
  // Calculate category sales with shared split
  const acaiSales = summary.acaiSales || 0;
  const sobyaSales = summary.sobyaSales || 0;
  const sharedSales = summary.sharedSales || 0;
  const sharedHalf = sharedSales / 2;
  
  const acaiTotal = acaiSales + sharedHalf;
  const sobyaTotal = sobyaSales + sharedHalf;
  
  const lines = [
    `Opened: ${summary.openedAt}`,
    `Tickets: ${summary.ticketCount}`,
    ``,
    `=== SALES BREAKDOWN ===`,
    `Acai sales: ${formatPrice(acaiSales)}`,
    `Sobyaholic sales: ${formatPrice(sobyaSales)}`,
    `Shared sales: ${formatPrice(sharedSales)}`,
    `Shared split (50/50): ${formatPrice(sharedHalf)} each`,
    ``,
    `=== OWNER TOTALS ===`,
    `Acai owner total: ${formatPrice(acaiTotal)}`,
    `Sobyaholic owner total: ${formatPrice(sobyaTotal)}`,
    ``,
    `=== SUMMARY ===`,
    `Total sales: ${formatPrice(summary.salesTotal || 0)}`,
    `Refunds: ${formatPrice(Math.abs(summary.refundsTotal || 0))}`,
    `Cash sales: ${formatPrice(summary.cashSales || 0)}`,
    `Card sales: ${formatPrice(summary.cardSales || 0)}`,
    `Cash in: ${formatPrice(summary.cashIn || 0)}`,
    `Cash out: ${formatPrice(summary.cashOut || 0)}`,
    `Expected cash: ${formatPrice(summary.expectedCash || 0)}`,
  ];
  info.textContent = lines.join("\n");

  const countedInput = node.querySelector("#close-reg-counted");
  countedInput.value = summary.expectedCash || 0;

  node.querySelector("#close-reg-cancel").addEventListener("click", () => {
    document.body.removeChild(backdrop);
  });

  node.querySelector("#close-reg-confirm").addEventListener("click", async () => {
    const counted = Number(countedInput.value);
    if (!isFinite(counted)) {
      alert("Invalid counted cash.");
      return;
    }
    try {
      await apiFetch(`/registers/${register.id}/close`, {
        method: "POST",
        body: JSON.stringify({ closingAmount: counted }),
      });
      alert("Register closed.");
      document.body.removeChild(backdrop);
      loadRegistersView();
      loadDashboard();
    } catch (e) {
      console.error(e);
      alert("Failed to close register.");
    }
  });

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      document.body.removeChild(backdrop);
    }
  });

  document.body.appendChild(backdrop);
}

async function addCashMovement(registerId, type) {
  const amountRaw = prompt(`Amount for cash ${type}:`);
  if (amountRaw == null) return;
  const amount = Number(amountRaw);
  if (!amount || !isFinite(amount) || amount <= 0) {
    alert("Invalid amount.");
    return;
  }
  const note = prompt("Note (optional):") || "";
  try {
    await apiFetch(`/registers/${registerId}/cash-movement`, {
      method: "POST",
      body: JSON.stringify({ type, amount, note }),
    });
    alert("Cash movement recorded.");
    loadRegistersView();
    if (currentRegister && currentRegister.id === registerId) {
      loadDashboard();
    }
  } catch (e) {
    console.error(e);
    alert("Failed to record cash movement.");
  }
}

async function handlePaymentAndPopup(method) {
  if (!orderItems.length) {
    alert("No items in order.");
    return;
  }
  if (!currentRegister) {
    alert("You must open today\u2019s register before taking payments.");
    const dashboardBtn = document.querySelector('.top-nav-btn[data-view="dashboard"]');
    if (dashboardBtn) dashboardBtn.click();
    return;
  }
  const snapshotItems = orderItems.map((it) => ({ ...it }));
  const orderRecord = buildOrderRecord(method);

  orderHistory.push(orderRecord);
  saveOrderHistory();
  await sendOrderToBackend(orderRecord);

  openReceiptPopup(orderRecord, snapshotItems);
  clearOrder();
}

function openReceiptPopup(orderRecord, items) {
  const template = document.getElementById("print-dialog-template");
  const node = template.content.firstElementChild.cloneNode(true);
  const backdrop = node;

  const summaryDiv = node.querySelector("#print-order-summary");
  const total = orderRecord.total || calculateOrderTotal(items);
  node.querySelector("#print-dialog-total").textContent = formatPrice(total);

  const lines = items.map((it) => {
    const details = it.details ? " (" + it.details.replace(/\n/g, ", ") + ")" : "";
    return `${it.qty} × ${it.name}${details}`;
  });
  lines.unshift(`Method: ${orderRecord.paymentMethod || "cash"}`);
  summaryDiv.textContent = lines.join("\n");

  node.querySelector("#print-dialog-cancel").addEventListener("click", () => {
    document.body.removeChild(backdrop);
  });

  node.querySelector("#print-dialog-print").addEventListener("click", async () => {
    document.body.removeChild(backdrop);
    await printReceiptFromRecord(orderRecord, items);
  });

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      document.body.removeChild(backdrop);
    }
  });

  document.body.appendChild(backdrop);
}

// Acai bowls dialog
function openAcaiDialog(bowl) {
  const template = document.getElementById("modifier-dialog-template");
  const node = template.content.firstElementChild.cloneNode(true);

  const backdrop = node;
  const modal = node.querySelector(".modal");
  node.querySelector("#modal-title").textContent = bowl.name;

  const baseInfo = node.querySelector("#base-info");
  baseInfo.innerHTML = `
    <div class="base-info-row"><strong>Size:</strong> ${bowl.size}</div>
    <div class="base-info-row"><strong>Base price:</strong> ${formatPrice(bowl.basePrice)}</div>
    <div class="base-info-row muted">Free toppings: ${bowl.freeToppings}. Extra topping ${formatPrice(
      CONFIG.extraToppingPrice
    )}. Offer: buy 2 extras, get 3rd free.</div>
  `;

  const modifiersContainer = node.querySelector("#modifiers-container");

  const group = document.createElement("div");
  group.className = "modifier-group";
  group.innerHTML = `
    <div class="modifier-group-title">Toppings</div>
    <div class="modifier-note">Tap to select toppings.</div>
    <div class="modifier-options"></div>
  `;
  const optionsDiv = group.querySelector(".modifier-options");

  const selected = new Set();

  CONFIG.acaiToppings.forEach((topping) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.innerHTML = `<span>${topping}</span><span class="free"></span><span class="price"></span>`;
    chip.addEventListener("click", () => {
      if (selected.has(topping)) {
        selected.delete(topping);
      } else {
        selected.add(topping);
      }
      updateChipStates();
      updateLineTotal();
    });
    optionsDiv.appendChild(chip);
  });

  modifiersContainer.appendChild(group);

  function calculateExtrasCost() {
    const totalSelected = selected.size;
    const paidCount = Math.max(totalSelected - bowl.freeToppings, 0);
    if (paidCount <= 0) return 0;
    // Offer: buy 2 extras, get 3rd free
    const payable = paidCount - Math.floor(paidCount / 3);
    return payable * CONFIG.extraToppingPrice;
  }

  function updateChipStates() {
    const chips = optionsDiv.querySelectorAll(".chip");
    const totalSelected = selected.size;
    const extras = Math.max(totalSelected - bowl.freeToppings, 0);

    chips.forEach((chip) => {
      const name = chip.querySelector("span").textContent;
      const isSelected = selected.has(name);
      chip.classList.toggle("active", isSelected);
      const freeSpan = chip.querySelector(".free");
      const priceSpan = chip.querySelector(".price");
      freeSpan.textContent = "";
      priceSpan.textContent = "";
      if (isSelected) {
        // Determine if this is within free toppings
        const index = Array.from(selected).indexOf(name);
        if (index > -1 && index < bowl.freeToppings) {
          freeSpan.textContent = "FREE";
        } else {
          priceSpan.textContent = `+${formatPrice(CONFIG.extraToppingPrice)}`;
        }
      }
    });

    const note = group.querySelector(".modifier-note");
    if (extras > 0) {
      note.textContent = `Selected: ${totalSelected}. Extras: ${extras}. Offer applied: buy 2 extras, get 3rd free.`;
    } else {
      note.textContent = "Tap to select toppings.";
    }
  }

  function updateLineTotal() {
    const extras = calculateExtrasCost();
    const total = bowl.basePrice + extras;
    node.querySelector("#modal-line-total").textContent = formatPrice(total);
  }

  updateChipStates();
  updateLineTotal();

  node.querySelector("#modal-cancel").addEventListener("click", () => {
    document.body.removeChild(backdrop);
  });

  node.querySelector("#modal-add").addEventListener("click", () => {
    const selectedArr = Array.from(selected);
    const extrasTotal = calculateExtrasCost();
    const detailsLines = [];
    if (selectedArr.length) {
      detailsLines.push(`Toppings: ${selectedArr.join(", ")}`);
    }
    const paidCount = Math.max(selectedArr.length - bowl.freeToppings, 0);
    if (paidCount > 0) {
      const freeFromOffer = Math.floor(paidCount / 3);
      if (freeFromOffer > 0) {
        detailsLines.push(
          `Offer: ${paidCount} paid extra toppings, ${freeFromOffer} free (3 for price of 2)`
        );
      }
    }
    addItemToOrder({
      name: bowl.name,
      basePrice: bowl.basePrice,
      extrasTotal,
      details: detailsLines.join("\n"),
      qty: 1,
    });
    document.body.removeChild(backdrop);
  });

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      document.body.removeChild(backdrop);
    }
  });

  document.body.appendChild(backdrop);
}

// Sobya dialog
function openSobyaDialog(drink) {
  const template = document.getElementById("modifier-dialog-template");
  const node = template.content.firstElementChild.cloneNode(true);

  const backdrop = node;
  node.querySelector("#modal-title").textContent = drink.name;

  const baseInfo = node.querySelector("#base-info");
  baseInfo.innerHTML = `
    <div class="base-info-row"><strong>Base price:</strong> ${formatPrice(drink.price)}</div>
    <div class="base-info-row muted">Add sauces to mix with sobyaholic.</div>
  `;

  const modifiersContainer = node.querySelector("#modifiers-container");
  const group = document.createElement("div");
  group.className = "modifier-group";
  group.innerHTML = `
    <div class="modifier-group-title">Sauces</div>
    <div class="modifier-note">Optional. Tap to add sauces.</div>
    <div class="modifier-options"></div>
  `;

  const optionsDiv = group.querySelector(".modifier-options");
  const selected = new Set();

  CONFIG.sobyaSauces.forEach((sauce) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.innerHTML = `<span>${sauce.name}</span><span class="price">+${formatPrice(
      sauce.price
    )}</span>`;
    chip.addEventListener("click", () => {
      if (selected.has(sauce.id)) {
        selected.delete(sauce.id);
      } else {
        selected.add(sauce.id);
      }
      chip.classList.toggle("active");
      updateLineTotal();
    });
    optionsDiv.appendChild(chip);
  });

  modifiersContainer.appendChild(group);

  function calculateExtrasCost() {
    let total = 0;
    CONFIG.sobyaSauces.forEach((sauce) => {
      if (selected.has(sauce.id)) total += sauce.price;
    });
    return total;
  }

  function updateLineTotal() {
    const extras = calculateExtrasCost();
    const total = drink.price + extras;
    node.querySelector("#modal-line-total").textContent = formatPrice(total);
    const note = group.querySelector(".modifier-note");
    if (selected.size > 0) {
      note.textContent = `Selected sauces: ${selected.size}`;
    } else {
      note.textContent = "Optional. Tap to add sauces.";
    }
  }

  updateLineTotal();

  node.querySelector("#modal-cancel").addEventListener("click", () => {
    document.body.removeChild(backdrop);
  });

  node.querySelector("#modal-add").addEventListener("click", () => {
    const extrasTotal = calculateExtrasCost();
    const selectedSauces = CONFIG.sobyaSauces
      .filter((s) => selected.has(s.id))
      .map((s) => s.name);
    const details = selectedSauces.length ? `Sauces: ${selectedSauces.join(", ")}` : "";
    addItemToOrder({
      name: drink.name,
      basePrice: drink.price,
      extrasTotal,
      details,
      qty: 1,
    });
    document.body.removeChild(backdrop);
  });

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      document.body.removeChild(backdrop);
    }
  });

  document.body.appendChild(backdrop);
}

async function openReceiptPopupForReprint(ticketId) {
  try {
    const details = await apiFetch(`/tickets/${ticketId}`);
    const ticket = details.ticket;
    const lines = details.lines || [];

    // Convert backend ticket_lines format to items format for printing
    const isRefund = (ticket.total || 0) < 0;
    const items = lines.map((line) => {
      const qty = Math.abs(line.qty || 1);
      const lineTotal = Math.abs(line.line_total || 0);
      const basePrice = line.base_price || 0;
      const extrasTotal = line.extras_total || 0;
      
      return {
        name: line.item_name || "",
        basePrice: basePrice,
        extrasTotal: extrasTotal,
        qty: qty,
        details: line.details || "",
        _lineTotal: lineTotal,
      };
    });

    // Create orderRecord format from ticket
    const orderRecord = {
      receiptNumber: ticket.receipt_number || "",
      createdAt: ticket.created_at || new Date().toISOString(),
      paymentMethod: ticket.payment_method || "cash",
      total: Math.abs(ticket.total || 0),
      type: ticket.type || "SALE",
    };

    // Use the same preview popup as ordering flow
    openReceiptPopup(orderRecord, items);
  } catch (e) {
    console.error("Failed to load receipt for reprint", e);
    throw e;
  }
}

/** Try to send receipt to ESC/POS printer via backend. Returns true if sent, false to fallback to browser print. */
async function sendReceiptToEscPosPrinter(orderRecord, items) {
  if (!API_BASE_URL) return false;
  let total = 0;
  const apiItems = (items || []).map((item) => {
    const qty = item.qty || 1;
    const lineTotal =
      item._lineTotal != null
        ? item._lineTotal
        : ((item.basePrice || 0) + (item.extrasTotal || 0)) * qty;
    total += lineTotal;
    return {
      name: item.name || "",
      details: item.details || "",
      qty,
      basePrice: item.basePrice || 0,
      extrasTotal: item.extrasTotal || 0,
      _lineTotal: lineTotal,
    };
  });
  const grandTotal = orderRecord.total != null ? orderRecord.total : total;
  try {
    const resp = await fetch(`${API_BASE_URL}/print-receipt`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": API_KEY },
      body: JSON.stringify({
        receiptNumber: orderRecord.receiptNumber || "",
        createdAt: orderRecord.createdAt || null,
        total: grandTotal,
        items: apiItems,
      }),
    });
    if (resp.ok) return true;
    return false;
  } catch (e) {
    return false;
  }
}

function escapeHtml(s) {
  if (s == null) return "";
  const t = String(s);
  return t
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function printReceiptFromRecord(orderRecord, items) {
  // Electron: print via USB ESC/POS only (no browser/CUPS)
  if (window.electronAPI && typeof window.electronAPI.printReceipt === "function") {
    try {
      const result = await window.electronAPI.printReceipt({ orderRecord, items });
      if (result && result.ok) return;
      alert(result && result.error ? result.error : "Receipt print failed.");
    } catch (e) {
      console.error("Electron print error:", e);
      alert("Receipt print failed: " + (e.message || "Unknown error"));
    }
    return;
  }

  const sentToPrinter = await sendReceiptToEscPosPrinter(orderRecord, items);
  if (sentToPrinter) {
    return;
  }

  let total = 0;
  const rows = (items || []).map((item) => {
    const qty = item.qty || 1;
    const lineTotal =
      item._lineTotal != null
        ? item._lineTotal
        : ((item.basePrice || 0) + (item.extrasTotal || 0)) * qty;
    total += lineTotal;
    const name = escapeHtml(item.name || "");
    const details = escapeHtml(item.details ? item.details.replace(/\n/g, ", ") : "");
    const price = formatPrice(lineTotal);
    return `<tr><td>${name}</td><td>${details}</td><td>${qty}</td><td>${price}</td></tr>`;
  });
  const grandTotal = orderRecord.total != null ? orderRecord.total : total;
  const receiptNo = escapeHtml(orderRecord.receiptNumber || "");
  let dateStr = "";
  try {
    const date = orderRecord.createdAt ? new Date(orderRecord.createdAt) : new Date();
    dateStr = isNaN(date.getTime()) ? new Date().toLocaleString() : date.toLocaleString();
  } catch (e) {
    dateStr = new Date().toLocaleString();
  }
  dateStr = escapeHtml(dateStr);
  const totalStr = escapeHtml(formatPrice(grandTotal));

  const receiptBody = `
    <div class="receipt">
      <div class="receipt-header">
        <div class="receipt-shop">
          <span>ACAI</span>
          <span class="receipt-x">X</span>
          <span>SOBYAHOLIC</span>
        </div>
      </div>
      <div class="receipt-order-number">#${receiptNo}</div>
      <div class="receipt-meta"><div class="meta-row"><span>${dateStr}</span></div></div>
      <div class="receipt-separator dotted"></div>
      <table class="receipt-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Toppings/Modifiers</th>
            <th>Qty</th>
            <th>Price</th>
          </tr>
        </thead>
        <tbody>${rows.join("")}</tbody>
      </table>
      <div class="receipt-separator dotted"></div>
      <div class="receipt-totals">
        <div class="row grand-total"><span>Total</span><strong>${totalStr}</strong></div>
      </div>
      <div class="receipt-separator dotted"></div>
      <div class="receipt-thankyou">THANK YOU</div>
    </div>`;

  const fullHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Receipt</title>
  <meta name="viewport" content="width=58mm">
  <style>
    body { margin: 0; padding: 8px; background: #f3f4f6; }
    .receipt {
      width: 58mm;
      max-width: 220px;
      padding: 4px 6px 6px;
      font-family: "Courier New", Courier, monospace;
      font-size: 10px;
      color: #000;
      background: #fff;
      box-sizing: border-box;
    }
    .receipt * { box-sizing: border-box; }
    .receipt-order-number {
      text-align: center;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 6px;
      margin-bottom: 4px;
      border: 2px solid #000;
      background: #fff;
    }
    .receipt-header { text-align: center; font-size: 9px; margin-bottom: 4px; }
    .receipt-shop {
      font-weight: 700;
      text-transform: uppercase;
      margin-bottom: 2px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      letter-spacing: 0.5px;
    }
    .receipt-shop > span:first-child,
    .receipt-shop > span:last-child { flex: 0 0 auto; }
    .receipt-x { font-weight: 700; font-size: 1.1em; flex: 0 0 auto; margin: 0 2px; }
    .receipt-meta { font-size: 9px; margin: 2px 0; text-align: center; }
    .receipt-meta .meta-row { display: flex; justify-content: center; }
    .receipt-separator { border-bottom: 1px dashed #999; margin: 2px 0; }
    .receipt-separator.dotted { border-bottom-style: dotted; }
    .receipt-table { width: 100%; border-collapse: collapse; font-size: 9px; margin-bottom: 4px; }
    .receipt-table th, .receipt-table td {
      border-bottom: 1px solid #ccc;
      padding: 2px 2px;
      text-align: left;
      font-size: 8px;
      line-height: 1.2;
    }
    .receipt-table th:nth-child(2), .receipt-table td:nth-child(2) {
      text-align: left; font-size: 7px; max-width: 70px;
      overflow: hidden; text-overflow: ellipsis;
    }
    .receipt-table th:nth-child(3), .receipt-table td:nth-child(3) { text-align: center; width: 22px; }
    .receipt-table th:nth-child(4), .receipt-table td:nth-child(4) { text-align: right; width: 38px; }
    .receipt-totals { font-size: 9px; margin-top: 2px; }
    .receipt-totals .row { display: flex; justify-content: space-between; margin-top: 1px; }
    .receipt-totals .row.grand-total { font-size: 11px; font-weight: 700; margin-top: 4px; }
    .receipt-thankyou { text-align: center; font-size: 9px; margin-top: 4px; font-weight: 600; }
    @media print {
      @page { size: 58mm auto; margin: 2mm; }
      body { margin: 0; padding: 0; background: none; }
      .receipt { width: 58mm !important; max-width: none !important; padding: 2mm 3mm !important; background: #fff !important; font-size: 9px !important; box-shadow: none !important; }
      .receipt-order-number { font-size: 10px !important; padding: 3px 4px !important; margin-bottom: 3px !important; }
      .receipt-header { font-size: 8px !important; }
      .receipt-shop { gap: 2px !important; }
      .receipt-meta { font-size: 8px !important; }
      .receipt-table, .receipt-table th, .receipt-table td { font-size: 7px !important; }
      .receipt-table th:nth-child(2), .receipt-table td:nth-child(2) { font-size: 6px !important; }
      .receipt-totals { font-size: 8px !important; }
      .receipt-totals .row.grand-total { font-size: 10px !important; }
      .receipt-thankyou { font-size: 8px !important; }
    }
  </style>
</head>
<body>${receiptBody}</body>
</html>`;

  try {
    // Print via hidden iframe — no popup, no Safari/file:// issues
    const iframe = document.createElement("iframe");
    iframe.setAttribute("id", "receipt-print-frame");
    iframe.style.cssText = "position:absolute;width:0;height:0;border:0;left:-9999px;top:0;";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(fullHtml);
    doc.close();

    setTimeout(function () {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (err) {
        console.error("Print error:", err);
        alert("Failed to print receipt.");
      }
      setTimeout(function () {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    }, 100);
  } catch (e) {
    console.error("Print error:", e);
    alert("Failed to print receipt. Check console for details.");
  }
}

async function exportHistoryToCSV() {
  try {
    // Ensure we have the latest data
    if (!historyDataCache.registers.length) {
      const [registers, tickets] = await Promise.all([
        apiFetch("/registers"),
        apiFetch("/tickets"),
      ]);
      historyDataCache.registers = registers;
      historyDataCache.tickets = tickets;
      
      const summaries = {};
      await Promise.all(
        registers.map(async (reg) => {
          summaries[reg.id] = await apiFetch(`/registers/${reg.id}/summary`);
        })
      );
      historyDataCache.summaries = summaries;
    }

    const registers = historyDataCache.registers;
    const tickets = historyDataCache.tickets;
    const summaries = historyDataCache.summaries;

    // Get all ticket lines with details for topping tracking
    const allTicketLines = [];
    await Promise.all(
      tickets.map(async (ticket) => {
        try {
          const details = await apiFetch(`/tickets/${ticket.id}`);
          if (details.lines) {
            details.lines.forEach((line) => {
              allTicketLines.push({
                ticketId: ticket.id,
                receiptNumber: ticket.receipt_number,
                registerId: ticket.register_id,
                date: ticket.created_at,
                paymentMethod: ticket.payment_method,
                type: ticket.type || "SALE",
                itemName: line.item_name,
                toppings: line.details || "",
                qty: line.qty,
                basePrice: line.base_price,
                extrasTotal: line.extras_total,
                lineTotal: line.line_total,
              });
            });
          }
        } catch (e) {
          console.error(`Failed to load ticket ${ticket.id}`, e);
        }
      })
    );

    // Build CSV content
    const csvRows = [];

    // Header row for register summary
    csvRows.push("=== REGISTER SUMMARY ===");
    csvRows.push(
      "Register ID,Opened,Closed,Status,Opening Amount,Closing Amount,Tickets,Sales,Refunds,Net Sales,Cash Sales,Card Sales,Items Sold,Avg Ticket,Cash In,Cash Out,Expected Cash"
    );

    // Sort registers by opened_at desc
    const sortedRegs = [...registers].sort((a, b) =>
      a.opened_at < b.opened_at ? 1 : -1
    );

    sortedRegs.forEach((reg) => {
      const summary = summaries[reg.id] || {};
      const stats = {
        sales: 0,
        refunds: 0,
        tickets: 0,
      };
      tickets.forEach((t) => {
        if (t.register_id === reg.id) {
          const total = t.total || 0;
          if (total < 0) {
            stats.refunds += total;
          } else {
            stats.sales += total;
            stats.tickets += 1;
          }
        }
      });
      const net = (stats.sales || 0) + (stats.refunds || 0);
      const avgTicket = stats.tickets > 0 ? stats.sales / stats.tickets : 0;

      csvRows.push(
        [
          reg.id,
          reg.opened_at || "",
          reg.closed_at || "",
          reg.status || "",
          summary.openingAmount || 0,
          summary.closingAmount || "",
          stats.tickets,
          stats.sales.toFixed(2),
          Math.abs(stats.refunds).toFixed(2),
          net.toFixed(2),
          (summary.cashSales || 0).toFixed(2),
          (summary.cardSales || 0).toFixed(2),
          summary.itemsSold || 0,
          avgTicket.toFixed(2),
          (summary.cashIn || 0).toFixed(2),
          (summary.cashOut || 0).toFixed(2),
          (summary.expectedCash || 0).toFixed(2),
        ].join(",")
      );
    });

    // Empty row
    csvRows.push("");
    csvRows.push("=== ORDER DETAILS WITH TOPPINGS ===");
    csvRows.push(
      "Ticket ID,Receipt Number,Register ID,Date,Payment Method,Type,Item Name,Toppings/Modifiers,Quantity,Base Price,Extras Total,Line Total"
    );

    // Sort ticket lines by date
    allTicketLines.sort((a, b) => (a.date < b.date ? -1 : 1));

    allTicketLines.forEach((line) => {
      const toppings = (line.toppings || "").replace(/"/g, '""').replace(/\n/g, ", ");
      csvRows.push(
        [
          line.ticketId,
          line.receiptNumber || "",
          line.registerId || "",
          line.date || "",
          line.paymentMethod || "",
          line.type,
          `"${(line.itemName || "").replace(/"/g, '""')}"`,
          `"${toppings}"`,
          line.qty,
          line.basePrice.toFixed(2),
          line.extrasTotal.toFixed(2),
          line.lineTotal.toFixed(2),
        ].join(",")
      );
    });

    // Empty row
    csvRows.push("");
    csvRows.push("=== TOPPING USAGE SUMMARY ===");
    csvRows.push("Topping,Usage Count");

    // Extract and count toppings
    const toppingCounts = new Map();
    allTicketLines.forEach((line) => {
      if (line.toppings) {
        // Parse toppings from details string
        // Format is usually "Toppings: Granola, Banana, Strawberry" or similar
        const toppingsText = line.toppings;
        
        // Look for "Toppings: " pattern
        const toppingsMatch = toppingsText.match(/toppings:\s*([^\n]+)/i);
        if (toppingsMatch) {
          const toppingsList = toppingsMatch[1]
            .split(",")
            .map((t) => t.trim())
            .filter((t) => t && !t.toLowerCase().includes("offer") && !t.toLowerCase().includes("paid"));
          toppingsList.forEach((topping) => {
            // Capitalize first letter of each word for consistency
            const formattedTopping = topping
              .split(" ")
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
              .join(" ");
            const count = toppingCounts.get(formattedTopping) || 0;
            toppingCounts.set(formattedTopping, count + line.qty);
          });
        } else {
          // Try to match against known toppings from CONFIG
          const lowerToppings = toppingsText.toLowerCase();
          CONFIG.acaiToppings.forEach((topping) => {
            if (lowerToppings.includes(topping.toLowerCase())) {
              const count = toppingCounts.get(topping) || 0;
              toppingCounts.set(topping, count + line.qty);
            }
          });
          
          // Also check for sauces
          CONFIG.sobyaSauces.forEach((sauce) => {
            if (lowerToppings.includes(sauce.name.toLowerCase())) {
              const count = toppingCounts.get(sauce.name) || 0;
              toppingCounts.set(sauce.name, count + line.qty);
            }
          });
        }
      }
    });

    // Sort toppings by usage count (desc)
    const sortedToppings = Array.from(toppingCounts.entries()).sort(
      (a, b) => b[1] - a[1]
    );

    sortedToppings.forEach(([topping, count]) => {
      csvRows.push(`"${topping}",${count}`);
    });

    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `pos_history_${new Date().toISOString().split("T")[0]}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (e) {
    console.error("Failed to export CSV", e);
    alert("Failed to export CSV. Check console for details.");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  init();
  
  // Set up CSV export button
  const exportBtn = document.getElementById("export-history-csv-btn");
  if (exportBtn) {
    exportBtn.addEventListener("click", exportHistoryToCSV);
  }
});

