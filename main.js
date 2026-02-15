const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

const PRINTER_CONFIG_PATH = path.join(app.getPath("userData"), "printer-config.json");

function getPrinterConfig() {
  try {
    const raw = fs.readFileSync(PRINTER_CONFIG_PATH, "utf8");
    const j = JSON.parse(raw);
    const vid = j.vendorId != null ? (typeof j.vendorId === "number" ? j.vendorId : parseInt(String(j.vendorId).replace(/^0x/i, ""), 16)) : null;
    const pid = j.productId != null ? (typeof j.productId === "number" ? j.productId : parseInt(String(j.productId).replace(/^0x/i, ""), 16)) : null;
    if (vid != null && !isNaN(vid) && pid != null && !isNaN(pid)) return { vendorId: vid, productId: pid };
  } catch (e) {}
  return null;
}

function setPrinterConfig(vendorId, productId) {
  try {
    const vid = typeof vendorId === "string" ? parseInt(String(vendorId).replace(/^0x/i, ""), 16) : Number(vendorId);
    const pid = typeof productId === "string" ? parseInt(String(productId).replace(/^0x/i, ""), 16) : Number(productId);
    if (isNaN(vid) || isNaN(pid)) return false;
    const dir = path.dirname(PRINTER_CONFIG_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(PRINTER_CONFIG_PATH, JSON.stringify({ vendorId: vid, productId: pid }, null, 2), "utf8");
    return true;
  } catch (e) {
    console.error("setPrinterConfig", e);
    return false;
  }
}

// ESC/POS USB printing (only required in main process)
let escpos = null;
let escposUSB = null;

function loadEscpos() {
  if (escpos) return { escpos, escposUSB };
  try {
    escpos = require("escpos");
    escposUSB = require("escpos-usb");
    escpos.USB = escposUSB;
    return { escpos, escposUSB };
  } catch (e) {
    console.error("ESC/POS modules not available:", e.message);
    return { escpos: null, escposUSB: null };
  }
}

/** Get raw list from findPrinter() for debug */
function getPrinterDebug() {
  const { escposUSB: U } = loadEscpos();
  if (!U || typeof U.findPrinter !== "function") return { list: [], count: 0 };
  try {
    const list = U.findPrinter();
    return { list: list || [], count: (list && list.length) || 0 };
  } catch (e) {
    return { list: [], count: 0, error: e.message };
  }
}

/**
 * Find first available USB ESC/POS printer (config first, then auto-detect).
 * @returns {object|null} USB device or null
 */
function findUsbPrinter() {
  const { escpos: E, escposUSB: U } = loadEscpos();
  if (!E || !U) return null;
  const config = getPrinterConfig();
  if (config) {
    try {
      return new E.USB(config.vendorId, config.productId);
    } catch (e) {
      console.error("findUsbPrinter config failed:", e);
    }
  }
  try {
    if (typeof U.findPrinter === "function") {
      const list = U.findPrinter();
      if (list && list.length > 0) {
        const [vid, pid] = list[0];
        return new E.USB(vid, pid);
      }
    }
    return new E.USB();
  } catch (e) {
    console.error("findUsbPrinter error:", e);
    return null;
  }
}

/**
 * Print receipt to USB thermal printer (80mm, plain text, feed + cut).
 * @param {object} orderData - { orderRecord: { receiptNumber, createdAt, total, paymentMethod }, items: [ { name, details, qty, basePrice, extrasTotal, _lineTotal } ] }
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
function printReceipt(orderData) {
  return new Promise((resolve) => {
    const device = findUsbPrinter();
    if (!device) {
      resolve({ ok: false, error: "No USB thermal printer found. Plug in an ESC/POS printer." });
      return;
    }

    const orderRecord = orderData.orderRecord || {};
    const items = orderData.items || [];
    const receiptNumber = orderRecord.receiptNumber || "";
    const total = orderRecord.total != null ? orderRecord.total : 0;
    let dateStr = "";
    try {
      const d = orderRecord.createdAt ? new Date(orderRecord.createdAt) : new Date();
      dateStr = isNaN(d.getTime()) ? new Date().toISOString().slice(0, 19) : d.toISOString().slice(0, 19);
    } catch (e) {
      dateStr = new Date().toISOString().slice(0, 19);
    }

    const { escpos: E } = loadEscpos();
    if (!E) {
      resolve({ ok: false, error: "ESC/POS not loaded." });
      return;
    }

    const printer = new E.Printer(device);

    device.open(function (err) {
      if (err) {
        resolve({ ok: false, error: err.message || "Failed to open printer." });
        return;
      }

      try {
        printer
          .font("a")
          .align("ct")
          .style("b")
          .size(1, 1)
          .text("ACAI X SOBYAHOLIC")
          .style("normal")
          .size(1, 1)
          .text("")
          .text("#" + receiptNumber)
          .text(dateStr)
          .text("--------------------------------".slice(0, 32))
          .align("lt")
          .text("");

        const WIDTH = 32; // 58mm thermal
        items.forEach((item) => {
          const qty = item.qty != null ? item.qty : 1;
          const lineTotal =
            item._lineTotal != null
              ? item._lineTotal
              : ((item.basePrice || 0) + (item.extrasTotal || 0)) * qty;
          const name = (item.name || "").slice(0, WIDTH - 8);
          const priceStr = typeof lineTotal === "number" ? lineTotal.toFixed(2) : "0.00";
          const line = name.padEnd(WIDTH - priceStr.length) + priceStr;
          printer.text(line);
          if (item.details && String(item.details).trim()) {
            printer.text("  " + String(item.details).trim().slice(0, WIDTH - 2));
          }
        });

        printer
          .text("--------------------------------".slice(0, WIDTH))
          .align("rt")
          .text("Total: " + (typeof total === "number" ? total.toFixed(2) : "0.00"))
          .align("ct")
          .feed(2)
          .text("THANK YOU")
          .feed(3)
          .cut()
          .close();

        resolve({ ok: true });
      } catch (e) {
        try {
          printer.close();
        } catch (_) {}
        resolve({ ok: false, error: e.message || "Print failed." });
      }
    });
  });
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "index.html"));

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  app.quit();
});

ipcMain.handle("print-receipt", async (_event, orderData) => {
  return printReceipt(orderData);
});

ipcMain.handle("printer-check", async () => {
  const { escpos: E } = loadEscpos();
  if (!E) return { available: false, error: "ESC/POS modules not loaded." };

  const device = findUsbPrinter();
  if (!device) {
    const config = getPrinterConfig();
    if (config) {
      return { available: false, error: "Could not open printer with saved Vendor ID / Product ID. Check the values in Manual setup below." };
    }
    return {
      available: false,
      error: "No ESC/POS printer found. Use Manual setup below with your printer's Vendor ID and Product ID from System Information → USB.",
    };
  }

  return new Promise((resolve) => {
    device.open(function (err) {
      if (err) {
        const msg = err.message || String(err);
        resolve({
          available: false,
          error: msg + (msg.includes("access") || msg.includes("ACCESS") ? " Allow USB access if macOS asked." : ""),
        });
        return;
      }
      try {
        const printer = new E.Printer(device);
        printer.close();
      } catch (e) {
        resolve({ available: false, error: e.message || "Open failed" });
        return;
      }
      resolve({ available: true });
    });
  });
});

ipcMain.handle("printer-debug", () => getPrinterDebug());
ipcMain.handle("get-printer-config", () => getPrinterConfig());
ipcMain.handle("set-printer-config", (_e, vendorId, productId) => setPrinterConfig(vendorId, productId));
