const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("hmDesktop", {
  ask: (prompt) => ipcRenderer.invoke("hm:ask", prompt),
  hasKey: () => ipcRenderer.invoke("hm:hasKey"),
  setKey: (k) => ipcRenderer.invoke("hm:setKey", k),
  closeKey: () => ipcRenderer.invoke("hm:closeKey"),
  save: (name, bytes) => ipcRenderer.invoke("hm:save", name, bytes),
  info: () => ipcRenderer.invoke("hm:info"),
});
