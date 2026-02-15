# POS Electron + ESC/POS USB (80mm)

Run the POS as a desktop app with direct USB thermal receipt printing. No browser printing, no CUPS, no PDF.

## Folder structure

```
POS/
├── main.js           # Electron main process: window, IPC, ESC/POS print
├── preload.js        # Exposes window.electronAPI.printReceipt to renderer
├── index.html        # Your existing POS UI
├── pos.js            # POS logic; calls electronAPI.printReceipt when in Electron
├── styles.css
├── server.js         # Optional backend (run separately: npm run start)
├── package.json      # main: "main.js", scripts: electron, start
└── README-ELECTRON.md
```

## Install

```bash
cd /Users/yossefihab/Downloads/POS
npm install
```

On macOS, if `escpos-usb` / `usb` fails to build, install Xcode Command Line Tools:

```bash
xcode-select --install
```

## Run

1. **Backend (optional, for orders/history)** — in one terminal:
   ```bash
   npm run start
   ```
   Uses port 4000 by default. Set `PORT=4100` if your UI points to 4100.

2. **Electron app** — in another terminal:
   ```bash
   npm run electron
   ```

   Or open the app from the same folder; the UI will load `index.html` and the backend can be on localhost.

## How printing is triggered from the UI

- **After payment:** User completes an order and chooses payment method → dialog opens with order summary and a **“Print receipt”** button. Clicking it calls `printReceiptFromRecord(orderRecord, items)` in `pos.js`.
- **Reprint:** In the **Orders** tab, each order has a **Print** button. That loads the order and opens the same receipt dialog; **“Print receipt”** again calls `printReceiptFromRecord`.

When running inside Electron, `printReceiptFromRecord` uses **only** the USB printer:

```javascript
// In pos.js (already wired)
if (window.electronAPI && typeof window.electronAPI.printReceipt === "function") {
  const result = await window.electronAPI.printReceipt({ orderRecord, items });
  if (result.ok) return;
  alert(result.error);
  return;
}
```

So: **any time the user clicks “Print receipt” in the app**, it triggers `printReceipt(orderData)` in the main process and sends the receipt to the USB thermal printer.

## Receipt format (80mm)

- Centered: **ACAI X SOBYAHOLIC**
- Receipt # and date
- Separator line
- Left-aligned list: item name (padded) + line total price; optional details line per item
- Separator, then right-aligned **Total: X.XX**
- Centered **THANK YOU**
- Feed 3 lines, then **cut** (auto cut)

## API for main process

- **`printReceipt(orderData)`**  
  - `orderData.orderRecord`: `{ receiptNumber, createdAt, total, paymentMethod }`  
  - `orderData.items`: `[ { name, details, qty, basePrice, extrasTotal, _lineTotal } ]`  
  - Finds first USB ESC/POS printer, opens it, prints plain text receipt, feeds, cuts, closes.  
  - Returns `Promise<{ ok: boolean, error?: string }>`.

- **`findUsbPrinter()`**  
  - Uses `escpos-usb`’s `findPrinter()`; if it returns devices, uses the first `[vid, pid]` to create `new escpos.USB(vid, pid)`.

## macOS notes

- **USB access:** The first time you print, macOS may ask for permission to access the USB device. Allow it.
- **No dialogs:** Printing is done via Node (escpos + escpos-usb) only; the macOS print dialog and CUPS are not used.
- **No PDF / no browser:** The renderer never opens a print dialog or PDF; it only calls `window.electronAPI.printReceipt(...)`.
