// Only the app's own bar and first screen get this. NEAR pages do not.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("near", {
  listen(change) {
    ipcRenderer.on("state", (_, state) => change(state));
    void ipcRenderer.invoke("ready");
  },
  update: () => ipcRenderer.invoke("update"),
  retry: () => ipcRenderer.invoke("retry"),
  move: () => ipcRenderer.invoke("move"),
  menu: () => ipcRenderer.invoke("menu"),
  choose: (address) => ipcRenderer.invoke("choose", address),
});
