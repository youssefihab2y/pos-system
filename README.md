## Pop-up POS (Acai / Sobya / Shared)

Browser-based POS with a small backend inspired by Loyverse tickets API.

### 1. Frontend (what you already use)

- Open `index.html` directly in your browser (Chrome/Edge/Safari).
- Works on Windows or macOS.
- Features:
  - Product groups: Acai bowls, acai smoothies, Sobya drinks, Shared items.
  - Modifiers: acai toppings with free count + buy-2-get-3rd-free offer, Sobya sauces.
  - Cart, quantity controls, printable receipt.
  - Save Order + Export to Excel (CSV) from the browser.

### 2. Backend (Loyverse-style tickets)

Backend stack:

- Node.js + Express
- SQLite (file `pos.db` in the same folder)
- Simple API key auth (header: `x-api-key`)

#### Install and run

In a terminal:

```bash
cd /Users/yossefihab/Downloads/POS
npm install
npm start
```

This starts the backend on `http://localhost:4000`.

#### API key

- Frontend uses: `API_KEY = "dev-key"` (set in `pos.js`).
- Backend uses: `POS_API_KEY` environment variable (or defaults to `dev-key`).

To override in production:

```bash
POS_API_KEY="your-secret-key" PORT=4000 npm start
```

and update `API_KEY` in `pos.js` to the same value.

### 3. How data flows (similar to Loyverse)

1. You build an order in the browser.
2. When you click **Save Order**:
   - Order is stored locally in the browser (for quick CSV export).
   - The same order is POSTed to the backend as a **ticket** with its **lines**.
3. You can query the backend later to analyze sales.

#### Endpoints

- `GET /api/health`  
  Check that the server and DB are running.

- `POST /api/tickets`  
  Creates a ticket (order) and ticket lines, similar to Loyverse tickets.

  Headers:

  - `Content-Type: application/json`
  - `x-api-key: dev-key` (or your key)

  Body shape (what the POS sends):

  ```json
  {
    "id": "1739123456789",
    "receiptNumber": "0001",
    "createdAt": "2026-02-09T18:00:00.000Z",
    "total": 200,
    "items": [
      {
        "name": "Acai Bowl - Small",
        "qty": 1,
        "basePrice": 80,
        "extrasTotal": 30,
        "details": "Toppings: Granola, Banana, Nutella"
      }
    ]
  }
  ```

- `GET /api/tickets?from=YYYY-MM-DD&to=YYYY-MM-DD`  
  Returns a list of tickets with `id, external_id, receipt_number, created_at, total`.

- `GET /api/reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD`  
  Returns aggregated sales by item:

  ```json
  [
    { "itemName": "Acai Bowl - Small", "totalQty": 10, "totalAmount": 1200 }
  ]
  ```

You can load these APIs into tools like Excel, Power BI, or any BI tool for deeper analysis, similar to how you'd use Loyverse exports.

