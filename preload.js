const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getAccounts: () => ipcRenderer.invoke('get-accounts'),
  saveAccount: (account) => ipcRenderer.invoke('save-account', account),
  deleteAccount: (accountId) => ipcRenderer.invoke('delete-account', accountId),
  switchAccount: (account, repoPath) => ipcRenderer.invoke('switch-account', account, repoPath),
  getCurrentGitConfig: (repoPath) => ipcRenderer.invoke('get-current-git-config', repoPath),
  previewCommands: (account, repoPath) => ipcRenderer.invoke('preview-commands', account, repoPath),
});

