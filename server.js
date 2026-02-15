const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const net = require("net");
const sqlite3 = require("sqlite3").verbose();

const PORT = process.env.PORT || 4000;
const API_KEY = process.env.POS_API_KEY || "dev-key";
const DB_PATH = path.join(__dirname, "pos.db");
const PRINTER_IP = process.env.PRINTER_IP || "";
const PRINTER_PORT = parseInt(process.env.PRINTER_PORT || "9100", 10);

// ESC/POS commands — use raw bytes so encoding cannot corrupt them
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;
const CR = 0x0d;
const CRLF = Buffer.from([CR, LF]);

function rawBytes(...bytes) {
  return Buffer.from(bytes);
}

// All receipt text must be ASCII-only (0x20-0x7E) or printer shows garbage
function toAscii(s) {
  if (s == null) return "";
  return String(s)
    .replace(/[^\x20-\x7e]/g, " ")
    .trim()
    .slice(0, 48);
}

const RECEIPT_WIDTH = 32; // 58mm thermal ~32 chars

function center(text) {
  const t = toAscii(text).slice(0, RECEIPT_WIDTH);
  const pad = Math.max(0, Math.floor((RECEIPT_WIDTH - t.length) / 2));
  return " ".repeat(pad) + t;
}

function buildEscPosReceipt(payload) {
  const chunks = [];

  function add(str) {
    const ascii = String(str).replace(/[^\x20-\x7e]/g, " ");
    chunks.push(Buffer.from(ascii, "ascii"));
    chunks.push(CRLF);
  }

  // Initialize printer, select USA code page, then content
  chunks.push(rawBytes(ESC, 0x40)); // ESC @ init
  chunks.push(rawBytes(ESC, 0x74, 0)); // ESC t 0 — character table USA
  chunks.push(rawBytes(GS, 0x61, 1)); // GS a 1 — center
  chunks.push(rawBytes(ESC, 0x45, 1)); // ESC E 1 — bold on
  add("ACAI X SOBYAHOLIC");
  chunks.push(rawBytes(ESC, 0x45, 0)); // bold off
  add("");
  add("--------");
  add(center("#" + (payload.receiptNumber || "")));
  add("--------");
  add("");
  chunks.push(rawBytes(GS, 0x61, 0)); // left align
  const dateStr =
    payload.createdAt && !isNaN(new Date(payload.createdAt).getTime())
      ? new Date(payload.createdAt).toISOString().replace("T", " ").slice(0, 19)
      : new Date().toISOString().replace("T", " ").slice(0, 19);
  add(toAscii(dateStr).slice(0, RECEIPT_WIDTH));
  add("");
  add("Item              Qty   Price");
  add("-".repeat(RECEIPT_WIDTH));

  (payload.items || []).forEach((item) => {
    const name = toAscii(item.name || "").slice(0, 14);
    const qty = String(item.qty != null ? item.qty : 1).slice(0, 2);
    const lineTotal =
      typeof item._lineTotal === "number"
        ? item._lineTotal
        : ((item.basePrice || 0) + (item.extrasTotal || 0)) * (item.qty || 1);
    const priceStr = typeof lineTotal === "number" ? lineTotal.toFixed(2) : "0.00";
    const pricePad = " ".repeat(Math.max(0, 6 - priceStr.length));
    add(name + " ".repeat(Math.max(0, 14 - name.length)) + qty + " ".repeat(3) + pricePad + priceStr);
    if (item.details && String(item.details).trim()) {
      add("  " + toAscii(item.details).trim().slice(0, RECEIPT_WIDTH - 2));
    }
  });

  add("-".repeat(RECEIPT_WIDTH));
  chunks.push(rawBytes(GS, 0x61, 2)); // right align
  const totalStr = "Total: " + (typeof payload.total === "number" ? payload.total.toFixed(2) : "0.00");
  add(totalStr);
  chunks.push(rawBytes(GS, 0x61, 1)); // center
  add("");
  chunks.push(rawBytes(ESC, 0x64, 2)); // ESC d 2 — feed 2 lines
  add("THANK YOU");
  chunks.push(rawBytes(ESC, 0x64, 3)); // feed 3 lines
  chunks.push(rawBytes(GS, 0x56, 1)); // GS V 1 — partial cut

  return Buffer.concat(chunks);
}

function sendToPrinter(buffer) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(
      { host: PRINTER_IP, port: PRINTER_PORT },
      () => {
        socket.write(buffer, (err) => {
          socket.end();
          if (err) reject(err);
          else resolve();
        });
      }
    );
    socket.setTimeout(5000);
    socket.on("error", reject);
    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("Printer connection timeout"));
    });
  });
}

// Ensure DB file exists
if (!fs.existsSync(DB_PATH)) {
  fs.closeSync(fs.openSync(DB_PATH, "w"));
}

const db = new sqlite3.Database(DB_PATH);

db.serialize(() => {
  db.run(
    `CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT,
      receipt_number TEXT,
      created_at TEXT,
      total REAL,
      payment_method TEXT,
      status TEXT,
      type TEXT,
      refunded_ticket_id INTEGER,
      register_id INTEGER
    )`
  );

  db.run(
    `CREATE TABLE IF NOT EXISTS ticket_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      qty INTEGER NOT NULL,
      base_price REAL NOT NULL,
      extras_total REAL NOT NULL,
      line_total REAL NOT NULL,
      details TEXT,
      FOREIGN KEY(ticket_id) REFERENCES tickets(id)
    )`
  );

  db.run(
    `CREATE TABLE IF NOT EXISTS registers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      opened_at TEXT NOT NULL,
      closed_at TEXT,
      opening_amount REAL,
      closing_amount REAL,
      status TEXT NOT NULL
    )`
  );

  db.run(
    `CREATE TABLE IF NOT EXISTS cash_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      register_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(register_id) REFERENCES registers(id)
    )`
  );

  // Ensure register_id column exists on existing databases
  db.run(`ALTER TABLE tickets ADD COLUMN register_id INTEGER`, (err) => {
    if (err && !String(err.message).includes("duplicate column")) {
      console.error("Failed to add register_id column", err);
    }
  });
});

const app = express();
app.use(cors());
app.use(express.json());

// Simple API key middleware (similar idea to Loyverse OAuth token)
app.use("/api", (req, res, next) => {
  const key = req.headers["x-api-key"];
  if (!key || key !== API_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
});

// Health
app.get("/api/health", (req, res) => {
  res.json({ ok: true, db: true });
});

// Create ticket (order)
app.post("/api/tickets", (req, res) => {
  const payload = req.body;
  if (!payload || !Array.isArray(payload.items) || !payload.items.length) {
    return res.status(400).json({ error: "Invalid payload: items required" });
  }

  const receiptNumber = payload.receiptNumber || null;
  const createdAt = payload.createdAt || new Date().toISOString();
  const total = typeof payload.total === "number" ? payload.total : null;
  const externalId = payload.id || null;
  const paymentMethod = payload.paymentMethod || null;
  const status = payload.status || "CLOSED";
  const type = payload.type || "SALE";
  const refundedTicketId = payload.refundedTicketId || null;
  const registerId = payload.registerId || null;

  db.serialize(() => {
    db.run(
      `INSERT INTO tickets (external_id, receipt_number, created_at, total, payment_method, status, type, refunded_ticket_id, register_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        externalId,
        receiptNumber,
        createdAt,
        total,
        paymentMethod,
        status,
        type,
        refundedTicketId,
        registerId,
      ],
      function (err) {
        if (err) {
          console.error("Failed to insert ticket", err);
          return res.status(500).json({ error: "Failed to save ticket" });
        }
        const ticketId = this.lastID;

        const stmt = db.prepare(
          `INSERT INTO ticket_lines
           (ticket_id, item_name, qty, base_price, extras_total, line_total, details)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );

        try {
          payload.items.forEach((item) => {
            const qty = item.qty || 1;
            const base = item.basePrice || 0;
            const extras = item.extrasTotal || 0;
            const lineTotal = (base + extras) * qty;
            stmt.run([
              ticketId,
              item.name,
              qty,
              base,
              extras,
              lineTotal,
              item.details || null,
            ]);
          });
        } catch (e) {
          console.error("Failed to insert ticket lines", e);
          return res.status(500).json({ error: "Failed to save ticket lines" });
        } finally {
          stmt.finalize();
        }

        res.status(201).json({ id: ticketId, receiptNumber, createdAt, total });
      }
    );
  });
});

// List tickets (optionally by date range)
app.get("/api/tickets", (req, res) => {
  const { from, to, registerId } = req.query;
  const params = [];
  let where = "";

  if (from) {
    where += (where ? " AND " : "WHERE ") + "created_at >= ?";
    params.push(from);
  }
  if (to) {
    where += (where ? " AND " : "WHERE ") + "created_at <= ?";
    params.push(to);
  }
  if (registerId) {
    where += (where ? " AND " : "WHERE ") + "register_id = ?";
    params.push(registerId);
  }

  db.all(
    `SELECT id, external_id, receipt_number, created_at, total, payment_method, status, type, refunded_ticket_id, register_id
     FROM tickets
     ${where}
     ORDER BY created_at DESC`,
    params,
    (err, rows) => {
      if (err) {
        console.error("Failed to fetch tickets", err);
        return res.status(500).json({ error: "Failed to fetch tickets" });
      }
      res.json(rows);
    }
  );
});

// Get single ticket with lines
app.get("/api/tickets/:id", (req, res) => {
  const ticketId = Number(req.params.id);
  if (!ticketId) return res.status(400).json({ error: "Invalid id" });

  db.get(
    `SELECT id, external_id, receipt_number, created_at, total, payment_method, status, type, refunded_ticket_id
     FROM tickets WHERE id = ?`,
    [ticketId],
    (err, ticket) => {
      if (err) {
        console.error("Failed to fetch ticket", err);
        return res.status(500).json({ error: "Failed to fetch ticket" });
      }
      if (!ticket) return res.status(404).json({ error: "Not found" });

      db.all(
        `SELECT item_name, qty, base_price, extras_total, line_total, details
         FROM ticket_lines WHERE ticket_id = ?`,
        [ticketId],
        (err2, lines) => {
          if (err2) {
            console.error("Failed to fetch ticket lines", err2);
            return res.status(500).json({ error: "Failed to fetch ticket lines" });
          }
          res.json({ ticket, lines });
        }
      );
    }
  );
});

// Update ticket basic fields (edit order header)
app.patch("/api/tickets/:id", (req, res) => {
  const ticketId = Number(req.params.id);
  if (!ticketId) return res.status(400).json({ error: "Invalid id" });
  const { receiptNumber, paymentMethod, status } = req.body || {};

  const fields = [];
  const params = [];
  if (receiptNumber !== undefined) {
    fields.push("receipt_number = ?");
    params.push(receiptNumber);
  }
  if (paymentMethod !== undefined) {
    fields.push("payment_method = ?");
    params.push(paymentMethod);
  }
  if (status !== undefined) {
    fields.push("status = ?");
    params.push(status);
  }
  if (!fields.length) return res.status(400).json({ error: "No fields to update" });

  params.push(ticketId);

  db.run(
    `UPDATE tickets SET ${fields.join(", ")} WHERE id = ?`,
    params,
    function (err) {
      if (err) {
        console.error("Failed to update ticket", err);
        return res.status(500).json({ error: "Failed to update ticket" });
      }
      res.json({ updated: this.changes > 0 });
    }
  );
});

// Refund a ticket: create negative ticket and mark original
app.post("/api/tickets/:id/refund", (req, res) => {
  const ticketId = Number(req.params.id);
  if (!ticketId) return res.status(400).json({ error: "Invalid id" });

  db.get(
    `SELECT id, external_id, receipt_number, created_at, total, payment_method, register_id
     FROM tickets WHERE id = ?`,
    [ticketId],
    (err, ticket) => {
      if (err) {
        console.error("Failed to fetch ticket", err);
        return res.status(500).json({ error: "Failed to fetch ticket" });
      }
      if (!ticket) return res.status(404).json({ error: "Not found" });

      db.all(
        `SELECT item_name, qty, base_price, extras_total, line_total, details
         FROM ticket_lines WHERE ticket_id = ?`,
        [ticketId],
        (err2, lines) => {
          if (err2) {
            console.error("Failed to fetch ticket lines", err2);
            return res.status(500).json({ error: "Failed to fetch ticket lines" });
          }
          if (!lines.length) return res.status(400).json({ error: "No lines to refund" });

          const refundTotal = -Math.abs(ticket.total || 0);
          const now = new Date().toISOString();

          db.serialize(() => {
            db.run(
              `INSERT INTO tickets (external_id, receipt_number, created_at, total, payment_method, status, type, refunded_ticket_id, register_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                `refund-of-${ticket.id}`,
                `${ticket.receipt_number || ""}-R`,
                now,
                refundTotal,
                ticket.payment_method,
                "CLOSED",
                "REFUND",
                ticket.id,
                ticket.register_id || null,
              ],
              function (err3) {
                if (err3) {
                  console.error("Failed to insert refund ticket", err3);
                  return res.status(500).json({ error: "Failed to create refund" });
                }
                const refundId = this.lastID;

                const stmt = db.prepare(
                  `INSERT INTO ticket_lines
                   (ticket_id, item_name, qty, base_price, extras_total, line_total, details)
                   VALUES (?, ?, ?, ?, ?, ?, ?)`
                );
                try {
                  lines.forEach((ln) => {
                    stmt.run([
                      refundId,
                      ln.item_name,
                      -Math.abs(ln.qty),
                      ln.base_price,
                      ln.extras_total,
                      -Math.abs(ln.line_total),
                      ln.details,
                    ]);
                  });
                } catch (e) {
                  console.error("Failed to insert refund lines", e);
                  return res.status(500).json({ error: "Failed to create refund lines" });
                } finally {
                  stmt.finalize();
                }

                db.run(
                  `UPDATE tickets SET status = 'REFUNDED' WHERE id = ?`,
                  [ticket.id],
                  (err4) => {
                    if (err4) {
                      console.error("Failed to mark ticket refunded", err4);
                    }
                    res.status(201).json({ id: refundId, refundedTicketId: ticket.id });
                  }
                );
              }
            );
          });
        }
      );
    }
  );
});

// Registers
app.post("/api/registers/open", (req, res) => {
  const openingAmount =
    req.body && typeof req.body.openingAmount === "number" ? req.body.openingAmount : null;
  const openedAt = new Date().toISOString();
  db.run(
    `INSERT INTO registers (opened_at, opening_amount, status)
     VALUES (?, ?, 'OPEN')`,
    [openedAt, openingAmount],
    function (err) {
      if (err) {
        console.error("Failed to open register", err);
        return res.status(500).json({ error: "Failed to open register" });
      }
      res.status(201).json({ id: this.lastID, openedAt, openingAmount });
    }
  );
});

app.post("/api/registers/:id/close", (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  const closingAmount =
    req.body && typeof req.body.closingAmount === "number" ? req.body.closingAmount : null;
  const closedAt = new Date().toISOString();

  db.run(
    `UPDATE registers
     SET closed_at = ?, closing_amount = ?, status = 'CLOSED'
     WHERE id = ?`,
    [closedAt, closingAmount, id],
    function (err) {
      if (err) {
        console.error("Failed to close register", err);
        return res.status(500).json({ error: "Failed to close register" });
      }
      res.json({ updated: this.changes > 0, closedAt, closingAmount });
    }
  );
});

app.get("/api/registers", (req, res) => {
  const { status } = req.query;
  const params = [];
  let where = "";
  if (status) {
    where = "WHERE status = ?";
    params.push(status);
  }
  db.all(
    `SELECT id, opened_at, closed_at, opening_amount, closing_amount, status
     FROM registers
     ${where}
     ORDER BY opened_at DESC`,
    params,
    (err, rows) => {
      if (err) {
        console.error("Failed to fetch registers", err);
        return res.status(500).json({ error: "Failed to fetch registers" });
      }
      res.json(rows);
    }
  );
});

// Register summary (per register_id across its lifetime)
app.get("/api/registers/:id/summary", (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });

  const summary = {};

  db.get(
    `SELECT opened_at, opening_amount, closing_amount, status
     FROM registers
     WHERE id = ?`,
    [id],
    (err, reg) => {
      if (err) {
        console.error("Failed to fetch register", err);
        return res.status(500).json({ error: "Failed to fetch register" });
      }
      if (!reg) return res.status(404).json({ error: "Register not found" });

      summary.openedAt = reg.opened_at;
      summary.openingAmount = reg.opening_amount || 0;
      summary.closingAmount = reg.closing_amount || 0;
      summary.status = reg.status;

      db.get(
        `SELECT
            COUNT(*) AS ticketCount,
            SUM(CASE WHEN total >= 0 THEN total ELSE 0 END) AS salesTotal,
            SUM(CASE WHEN total < 0 THEN total ELSE 0 END) AS refundsTotal,
            SUM(CASE WHEN total >= 0 AND payment_method = 'cash' THEN total ELSE 0 END) AS cashSales,
            SUM(CASE WHEN total >= 0 AND payment_method = 'card' THEN total ELSE 0 END) AS cardSales,
            SUM(CASE WHEN total < 0 AND payment_method = 'cash' THEN total ELSE 0 END) AS cashRefunds
         FROM tickets
         WHERE register_id = ?`,
        [id],
        (err2, row) => {
          if (err2) {
            console.error("Failed to compute ticket summary", err2);
            return res.status(500).json({ error: "Failed to compute summary" });
          }
          summary.ticketCount = row?.ticketCount || 0;
          summary.salesTotal = row?.salesTotal || 0;
          summary.refundsTotal = row?.refundsTotal || 0;
          summary.cashSales = row?.cashSales || 0;
          summary.cardSales = row?.cardSales || 0;
          summary.cashRefunds = row?.cashRefunds || 0;

          db.get(
            `SELECT SUM(qty) AS itemsSold
             FROM ticket_lines
             WHERE ticket_id IN (SELECT id FROM tickets WHERE register_id = ? AND total >= 0)`,
            [id],
            (err3, row2) => {
              if (err3) {
                console.error("Failed to compute items summary", err3);
                return res.status(500).json({ error: "Failed to compute summary" });
              }
              summary.itemsSold = row2?.itemsSold || 0;

              // Calculate sales by category
              // Note: refunds have negative line_total values in ticket_lines
              db.all(
                `SELECT 
                    tl.item_name,
                    SUM(CASE WHEN t.total >= 0 THEN tl.line_total ELSE 0 END) AS salesTotal,
                    SUM(CASE WHEN t.total < 0 THEN ABS(tl.line_total) ELSE 0 END) AS refundsTotal
                 FROM ticket_lines tl
                 JOIN tickets t ON t.id = tl.ticket_id
                 WHERE t.register_id = ?
                 GROUP BY tl.item_name`,
                [id],
                (err4, lines) => {
                  if (err4) {
                    console.error("Failed to compute category sales", err4);
                    summary.acaiSales = 0;
                    summary.sobyaSales = 0;
                    summary.sharedSales = 0;
                  } else {
                    // Categorize items
                    let acaiSales = 0;
                    let sobyaSales = 0;
                    let sharedSales = 0;

                    const sharedItemNames = ['water', 'pepsi', '7up', 'sprite'];

                    if (lines && lines.length > 0) {
                      lines.forEach((line) => {
                        const itemName = (line.item_name || '').toLowerCase().trim();
                        // Handle SQLite returning numbers as strings or numbers
                        const sales = typeof line.salesTotal === 'number' ? line.salesTotal : parseFloat(line.salesTotal) || 0;
                        const refunds = typeof line.refundsTotal === 'number' ? line.refundsTotal : parseFloat(line.refundsTotal) || 0;
                        const net = sales - refunds;

                        // Check for shared items first (most specific)
                        const isShared = sharedItemNames.some(name => 
                          itemName.includes(name)
                        );

                        if (isShared) {
                          sharedSales += net;
                        } else if (itemName.includes('acai') || itemName.includes('smoothie')) {
                          // Acai items: bowls, smoothies
                          acaiSales += net;
                      } else if (itemName.includes('sobya') || itemName.includes('sobyaholic')) {
                        // Sobyaholic drinks
                        sobyaSales += net;
                        } else {
                          // Default to shared if unclear
                          sharedSales += net;
                        }
                      });
                    }

                    summary.acaiSales = acaiSales || 0;
                    summary.sobyaSales = sobyaSales || 0;
                    summary.sharedSales = sharedSales || 0;
                  }

                  db.get(
                    `SELECT
                        SUM(CASE WHEN type = 'in' THEN amount ELSE 0 END) AS cashIn,
                        SUM(CASE WHEN type = 'out' THEN amount ELSE 0 END) AS cashOut,
                        SUM(CASE WHEN type = 'correction' THEN amount ELSE 0 END) AS cashCorrection
                     FROM cash_movements
                     WHERE register_id = ?`,
                    [id],
                    (err5, row3) => {
                      if (err5) {
                        console.error("Failed to compute cash movements", err5);
                        return res
                          .status(500)
                          .json({ error: "Failed to compute cash movements" });
                      }
                      summary.cashIn = row3?.cashIn || 0;
                      summary.cashOut = row3?.cashOut || 0;
                      summary.cashCorrection = row3?.cashCorrection || 0;

                      const opening = summary.openingAmount || 0;
                      const expectedCash =
                        opening +
                        summary.cashSales +
                        summary.cashIn -
                        summary.cashOut +
                        summary.cashCorrection +
                        (summary.cashRefunds || 0);
                      summary.expectedCash = expectedCash;

                      res.json(summary);
                    }
                  );
                }
              );
            }
          );
        }
      );
    }
  );
});

// Cash movement for a register
app.post("/api/registers/:id/cash-movement", (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id" });
  const { type, amount, note } = req.body || {};
  if (!type || !["in", "out", "correction"].includes(type)) {
    return res.status(400).json({ error: "Invalid type" });
  }
  const amt = Number(amount);
  if (!amt || !isFinite(amt) || amt <= 0) {
    return res.status(400).json({ error: "Invalid amount" });
  }
  const createdAt = new Date().toISOString();

  db.run(
    `INSERT INTO cash_movements (register_id, type, amount, note, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, type, amt, note || null, createdAt],
    function (err) {
      if (err) {
        console.error("Failed to insert cash movement", err);
        return res.status(500).json({ error: "Failed to insert cash movement" });
      }
      res.status(201).json({ id: this.lastID, register_id: id, type, amount: amt, note, createdAt });
    }
  );
});

// Simple sales report by item
app.get("/api/reports/sales", (req, res) => {
  const { from, to } = req.query;
  const params = [];
  let where = "";

  if (from) {
    where += (where ? " AND " : "WHERE ") + "t.created_at >= ?";
    params.push(from);
  }
  if (to) {
    where += (where ? " AND " : "WHERE ") + "t.created_at <= ?";
    params.push(to);
  }

  const sql = `
    SELECT
      l.item_name AS itemName,
      SUM(l.qty) AS totalQty,
      SUM(l.line_total) AS totalAmount
    FROM ticket_lines l
    JOIN tickets t ON t.id = l.ticket_id
    ${where}
    GROUP BY l.item_name
    ORDER BY totalAmount DESC
  `;

  db.all(sql, params, (err, rows) => {
    if (err) {
      console.error("Failed to fetch sales report", err);
      return res.status(500).json({ error: "Failed to fetch sales report" });
    }
    res.json(rows);
  });
});

// Direct ESC/POS print to 58mm thermal (avoids Safari/browser print issues)
app.post("/api/print-receipt", (req, res) => {
  if (!PRINTER_IP) {
    return res.status(501).json({
      error: "Printer not configured",
      hint: "Set PRINTER_IP (and optional PRINTER_PORT) to your receipt printer IP",
    });
  }
  const payload = req.body;
  if (!payload) {
    return res.status(400).json({ error: "Missing receipt payload" });
  }
  try {
    const buffer = buildEscPosReceipt({
      receiptNumber: payload.receiptNumber,
      createdAt: payload.createdAt,
      total: payload.total,
      items: Array.isArray(payload.items) ? payload.items : [],
    });
    sendToPrinter(buffer)
      .then(() => res.json({ ok: true, message: "Sent to printer" }))
      .catch((err) => {
        console.error("Printer error:", err);
        res.status(502).json({ error: "Printer error", detail: err.message });
      });
  } catch (e) {
    console.error("Build receipt error:", e);
    res.status(500).json({ error: "Failed to build receipt", detail: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`POS backend listening on http://localhost:${PORT}`);
  if (PRINTER_IP) {
    console.log(`ESC/POS receipt printer: ${PRINTER_IP}:${PRINTER_PORT}`);
  }
});

