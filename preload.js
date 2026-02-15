const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  printReceipt: (orderData) => ipcRenderer.invoke("print-receipt", orderData),
  isPrinterAvailable: () => ipcRenderer.invoke("printer-check"),
  getPrinterDebug: () => ipcRenderer.invoke("printer-debug"),
  getPrinterConfig: () => ipcRenderer.invoke("get-printer-config"),
  setPrinterConfig: (vendorId, productId) => ipcRenderer.invoke("set-printer-config", vendorId, productId),
});
