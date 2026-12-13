'use strict';

const { contextBridge, ipcRenderer } = require('electron');
const { exposeDesktopBridge } = require('./desktop-bridge.cjs');

exposeDesktopBridge({ contextBridge, ipcRenderer });
