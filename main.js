const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs').promises;
const { exec } = require('child_process');
const { promisify } = require('util');
const CryptoJS = require('crypto-js');
const os = require('os');

const execAsync = promisify(exec);
const ACCOUNTS_DIR = path.join(os.homedir(), '.github-manager');
const ACCOUNTS_FILE = path.join(ACCOUNTS_DIR, 'accounts.json');
const ENCRYPTION_KEY = process.env.GITHUB_MANAGER_KEY || 'default-key-change-in-production';

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Load the React app
  // Check if we're in development mode (when REACT_APP_DEV is set)
  if (process.env.REACT_APP_DEV === 'true') {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    // Production: load from build directory
    mainWindow.loadFile(path.join(__dirname, 'build', 'index.html'));
    // Open DevTools for debugging (remove in production if desired)
    mainWindow.webContents.openDevTools();
  }

  // Log when page is loaded
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('Page loaded successfully');
    mainWindow.webContents.executeJavaScript(`
      console.log('electronAPI available:', typeof window.electronAPI !== 'undefined');
      if (window.electronAPI) {
        console.log('electronAPI methods:', Object.keys(window.electronAPI));
      }
    `).catch(err => console.error('Error executing script:', err));
  });

  // Log any console messages from renderer
  mainWindow.webContents.on('console-message', (event, level, message) => {
    console.log(`[Renderer ${level}]:`, message);
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Encryption helpers
function encrypt(text) {
  return CryptoJS.AES.encrypt(text, ENCRYPTION_KEY).toString();
}

function decrypt(encryptedText) {
  try {
    const bytes = CryptoJS.AES.decrypt(encryptedText, ENCRYPTION_KEY);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch (error) {
    return encryptedText; // Return as-is if decryption fails (for backward compatibility)
  }
}

// Ensure accounts directory exists
async function ensureAccountsDir() {
  try {
    await fs.mkdir(ACCOUNTS_DIR, { recursive: true });
  } catch (error) {
    console.error('Error creating accounts directory:', error);
  }
}

// Read accounts from file
async function readAccounts() {
  await ensureAccountsDir();
  try {
    const data = await fs.readFile(ACCOUNTS_FILE, 'utf8');
    const accounts = JSON.parse(data);
    // Decrypt sensitive fields
    return accounts.map(account => ({
      ...account,
      sshKeyPath: account.sshKeyPath ? decrypt(account.sshKeyPath) : '',
      token: account.token ? decrypt(account.token) : '',
    }));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

// Write accounts to file
async function writeAccounts(accounts) {
  await ensureAccountsDir();
  // Encrypt sensitive fields
  const encryptedAccounts = accounts.map(account => ({
    ...account,
    sshKeyPath: account.sshKeyPath ? encrypt(account.sshKeyPath) : '',
    token: account.token ? encrypt(account.token) : '',
  }));
  await fs.writeFile(ACCOUNTS_FILE, JSON.stringify(encryptedAccounts, null, 2));
}

// IPC Handlers
ipcMain.handle('get-accounts', async () => {
  try {
    return await readAccounts();
  } catch (error) {
    console.error('Error reading accounts:', error);
    return [];
  }
});

ipcMain.handle('save-account', async (event, account) => {
  try {
    const accounts = await readAccounts();
    const existingIndex = accounts.findIndex(a => a.id === account.id);
    
    if (existingIndex >= 0) {
      accounts[existingIndex] = account;
    } else {
      accounts.push(account);
    }
    
    await writeAccounts(accounts);
    return { success: true };
  } catch (error) {
    console.error('Error saving account:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('delete-account', async (event, accountId) => {
  try {
    const accounts = await readAccounts();
    const filtered = accounts.filter(a => a.id !== accountId);
    await writeAccounts(filtered);
    return { success: true };
  } catch (error) {
    console.error('Error deleting account:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('switch-account', async (event, account, repoPath) => {
  try {
    const commands = [];
    const results = [];

    // Use provided repoPath, or account's default repoPath, or empty for global
    const targetRepoPath = repoPath || account.repoPath || '';

    if (targetRepoPath) {
      // Set local Git config
      if (account.username) {
        const cmd = `cd "${targetRepoPath}" && git config user.name "${account.username}"`;
        commands.push(cmd);
        try {
          const { stdout, stderr } = await execAsync(cmd);
          results.push({ command: cmd, success: true, output: stdout || stderr });
        } catch (error) {
          results.push({ command: cmd, success: false, error: error.message });
        }
      }

      if (account.email) {
        const cmd = `cd "${targetRepoPath}" && git config user.email "${account.email}"`;
        commands.push(cmd);
        try {
          const { stdout, stderr } = await execAsync(cmd);
          results.push({ command: cmd, success: true, output: stdout || stderr });
        } catch (error) {
          results.push({ command: cmd, success: false, error: error.message });
        }
      }

      // Update remote URL if provided
      if (account.remoteUrl) {
        // First check if remote exists
        try {
          await execAsync(`cd "${targetRepoPath}" && git remote get-url origin`);
          // Remote exists, update it
          const cmd = `cd "${targetRepoPath}" && git remote set-url origin "${account.remoteUrl}"`;
          commands.push(cmd);
          try {
            const { stdout, stderr } = await execAsync(cmd);
            results.push({ command: cmd, success: true, output: stdout || stderr });
          } catch (error) {
            results.push({ command: cmd, success: false, error: error.message });
          }
        } catch (error) {
          // Remote doesn't exist, add it
          const cmd = `cd "${targetRepoPath}" && git remote add origin "${account.remoteUrl}"`;
          commands.push(cmd);
          try {
            const { stdout, stderr } = await execAsync(cmd);
            results.push({ command: cmd, success: true, output: stdout || stderr });
          } catch (error) {
            results.push({ command: cmd, success: false, error: error.message });
          }
        }
      }
    } else {
      // Set global Git config if no repo path
      if (account.username) {
        const cmd = `git config --global user.name "${account.username}"`;
        commands.push(cmd);
        try {
          const { stdout, stderr } = await execAsync(cmd);
          results.push({ command: cmd, success: true, output: stdout || stderr });
        } catch (error) {
          results.push({ command: cmd, success: false, error: error.message });
        }
      }

      if (account.email) {
        const cmd = `git config --global user.email "${account.email}"`;
        commands.push(cmd);
        try {
          const { stdout, stderr } = await execAsync(cmd);
          results.push({ command: cmd, success: true, output: stdout || stderr });
        } catch (error) {
          results.push({ command: cmd, success: false, error: error.message });
        }
      }

    }

    return { success: true, commands, results };
  } catch (error) {
    console.error('Error switching account:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-current-git-config', async (event, repoPath) => {
  try {
    const config = {};
    
    if (repoPath) {
      try {
        const { stdout: name } = await execAsync(`cd "${repoPath}" && git config user.name`);
        config.username = name.trim();
      } catch (error) {
        config.username = null;
      }
      
      try {
        const { stdout: email } = await execAsync(`cd "${repoPath}" && git config user.email`);
        config.email = email.trim();
      } catch (error) {
        config.email = null;
      }
    } else {
      try {
        const { stdout: name } = await execAsync('git config --global user.name');
        config.username = name.trim();
      } catch (error) {
        config.username = null;
      }
      
      try {
        const { stdout: email } = await execAsync('git config --global user.email');
        config.email = email.trim();
      } catch (error) {
        config.email = null;
      }
    }
    
    return config;
  } catch (error) {
    console.error('Error getting Git config:', error);
    return { username: null, email: null };
  }
});

ipcMain.handle('preview-commands', async (event, account, repoPath) => {
  const commands = [];
  
  // Use provided repoPath, or account's default repoPath, or empty for global
  const targetRepoPath = repoPath || account.repoPath || '';
  
  if (targetRepoPath) {
    if (account.username) {
      commands.push(`cd "${targetRepoPath}" && git config user.name "${account.username}"`);
    }
    if (account.email) {
      commands.push(`cd "${targetRepoPath}" && git config user.email "${account.email}"`);
    }
    if (account.remoteUrl) {
      // Check if remote exists to show the right command
      try {
        await execAsync(`cd "${targetRepoPath}" && git remote get-url origin`);
        commands.push(`cd "${targetRepoPath}" && git remote set-url origin "${account.remoteUrl}"`);
      } catch (error) {
        commands.push(`cd "${targetRepoPath}" && git remote add origin "${account.remoteUrl}"`);
      }
    }
  } else {
    if (account.username) {
      commands.push(`git config --global user.name "${account.username}"`);
    }
    if (account.email) {
      commands.push(`git config --global user.email "${account.email}"`);
    }
  }
  
  return commands;
});

