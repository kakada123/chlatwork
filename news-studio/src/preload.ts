import { contextBridge, ipcRenderer } from "electron";
import type { Invoke } from "./contracts.ts";
const invoke: Invoke = (arg) => ipcRenderer.invoke("studio", arg);
contextBridge.exposeInMainWorld("studio", invoke);
