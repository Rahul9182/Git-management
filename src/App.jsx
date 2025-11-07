import React, { useState, useEffect } from 'react';

function App() {
  const [accounts, setAccounts] = useState([]);
  const [editingAccount, setEditingAccount] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [currentConfig, setCurrentConfig] = useState({ username: null, email: null });
  const [repoPath, setRepoPath] = useState('');
  const [previewCommands, setPreviewCommands] = useState([]);
  const [showPreview, setShowPreview] = useState(false);
  const [activeAccount, setActiveAccount] = useState(null);
  const [commandResults, setCommandResults] = useState([]);
  const [importMessage, setImportMessage] = useState('');

  const [formData, setFormData] = useState({
    id: '',
    username: '',
    email: '',
    sshKeyPath: '',
    remoteUrl: '',
    repoPath: '',
    token: '',
  });

  useEffect(() => {
    // Check if electronAPI is available
    if (!window.electronAPI) {
      console.error('electronAPI is not available. Make sure preload.js is loaded correctly.');
      return;
    }
    initializeApp();
  }, []);

  useEffect(() => {
    if (window.electronAPI) {
      loadCurrentConfig();
    }
  }, [repoPath, accounts]);

  const initializeApp = async () => {
    // First load existing accounts
    const loadedAccounts = await loadAccounts();
    // Then load current Git config
    await loadCurrentConfig();
    // Finally, check if we need to auto-import existing Git config
    // Pass loaded accounts to avoid race condition
    await autoImportGitConfig(loadedAccounts);
  };

  const loadAccounts = async () => {
    if (!window.electronAPI) {
      console.error('electronAPI is not available');
      return;
    }
    try {
      const data = await window.electronAPI.getAccounts();
      setAccounts(data);
      return data;
    } catch (error) {
      console.error('Error loading accounts:', error);
      return [];
    }
  };

  const loadCurrentConfig = async () => {
    if (!window.electronAPI) {
      console.error('electronAPI is not available');
      return;
    }
    try {
      const config = await window.electronAPI.getCurrentGitConfig(repoPath || null);
      setCurrentConfig(config);
      
      // Find matching account
      const matchingAccount = accounts.find(
        acc => acc.username === config.username && acc.email === config.email
      );
      setActiveAccount(matchingAccount || null);
      return config;
    } catch (error) {
      console.error('Error loading current config:', error);
      return { username: null, email: null };
    }
  };

  const autoImportGitConfig = async (existingAccountsList = null) => {
    if (!window.electronAPI) {
      return;
    }

    try {
      // Get current Git config (global)
      const config = await window.electronAPI.getCurrentGitConfig(null);
      
      // Check if we have valid Git config (username and email)
      if (!config.username || !config.email) {
        console.log('No Git config found to import');
        return;
      }

      // Use provided accounts list or fetch fresh one
      const existingAccounts = existingAccountsList || await window.electronAPI.getAccounts();
      const accountExists = existingAccounts.some(
        acc => acc.username === config.username && acc.email === config.email
      );

      // If account doesn't exist, automatically create it
      if (!accountExists) {
        const newAccount = {
          id: Date.now().toString(),
          username: config.username,
          email: config.email,
          sshKeyPath: '',
          remoteUrl: '',
          repoPath: '',
          token: '',
        };

        await window.electronAPI.saveAccount(newAccount);
        // Reload accounts to show the new one
        await loadAccounts();
        setImportMessage(`Auto-imported Git config: ${newAccount.username} (${newAccount.email})`);
        console.log('Auto-imported Git config as new account:', newAccount.username);
        
        // Clear message after 5 seconds
        setTimeout(() => setImportMessage(''), 5000);
      }
    } catch (error) {
      console.error('Error auto-importing Git config:', error);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    const accountData = {
      ...formData,
      id: formData.id || Date.now().toString(),
    };

    try {
      await window.electronAPI.saveAccount(accountData);
      await loadAccounts();
      resetForm();
    } catch (error) {
      console.error('Error saving account:', error);
      alert('Error saving account: ' + error.message);
    }
  };

  const handleEdit = (account) => {
    setFormData(account);
    setEditingAccount(account.id);
    setShowForm(true);
  };

  const handleDelete = async (accountId) => {
    if (window.confirm('Are you sure you want to delete this account?')) {
      try {
        await window.electronAPI.deleteAccount(accountId);
        await loadAccounts();
        if (activeAccount?.id === accountId) {
          setActiveAccount(null);
        }
      } catch (error) {
        console.error('Error deleting account:', error);
        alert('Error deleting account: ' + error.message);
      }
    }
  };

  const handleSwitchAccount = async (account) => {
    // Use the repo path from input field (if provided), otherwise pass empty string
    // The backend will use account.repoPath if repoPath is empty
    const providedRepoPath = repoPath || '';
    
    try {
      const result = await window.electronAPI.switchAccount(account, providedRepoPath);
      setCommandResults(result.results || []);
      
      if (result.success) {
        setActiveAccount(account);
        // Update repo path display if account has a default repo path and no repo path was provided
        if (account.repoPath && !repoPath) {
          setRepoPath(account.repoPath);
        }
        await loadCurrentConfig();
        
        // Show detailed success message with command results
        const hasErrors = result.results?.some(r => !r.success);
        if (hasErrors) {
          alert('Account switched, but some commands failed. Check the command results below.');
        } else {
          alert('Account switched successfully!');
        }
      } else {
        alert('Error switching account: ' + result.error);
      }
    } catch (error) {
      console.error('Error switching account:', error);
      alert('Error switching account: ' + error.message);
    }
  };

  const handlePreview = async (account) => {
    // Use the repo path from input field (if provided), otherwise pass empty string
    // The backend will use account.repoPath if repoPath is empty
    const providedRepoPath = repoPath || '';
    try {
      const commands = await window.electronAPI.previewCommands(account, providedRepoPath);
      setPreviewCommands(commands);
      setShowPreview(true);
    } catch (error) {
      console.error('Error previewing commands:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      id: '',
      username: '',
      email: '',
      sshKeyPath: '',
      remoteUrl: '',
      repoPath: '',
      token: '',
    });
    setEditingAccount(null);
    setShowForm(false);
  };

  const handleImportCurrentConfig = async () => {
    if (!window.electronAPI) {
      return;
    }

    try {
      // Get current Git config (global)
      const config = await window.electronAPI.getCurrentGitConfig(repoPath || null);
      
      // Check if we have valid Git config
      if (!config.username || !config.email) {
        alert('No Git configuration found. Please set Git username and email first.');
        return;
      }

      // Check if this account already exists
      const existingAccounts = await window.electronAPI.getAccounts();
      const accountExists = existingAccounts.some(
        acc => acc.username === config.username && acc.email === config.email
      );

      if (accountExists) {
        alert('This Git configuration is already saved as an account.');
        return;
      }

      // Create new account from current Git config
      const newAccount = {
        id: Date.now().toString(),
        username: config.username,
        email: config.email,
        sshKeyPath: '',
        remoteUrl: '',
        repoPath: repoPath || '',
        token: '',
      };

      await window.electronAPI.saveAccount(newAccount);
      await loadAccounts();
      setImportMessage(`Imported Git config: ${newAccount.username} (${newAccount.email})`);
      
      // Clear message after 5 seconds
      setTimeout(() => setImportMessage(''), 5000);
    } catch (error) {
      console.error('Error importing Git config:', error);
      alert('Error importing Git config: ' + error.message);
    }
  };

  // Show error if electronAPI is not available
  if (!window.electronAPI) {
    return (
      <div className="min-h-screen bg-red-50 p-6 flex items-center justify-center">
        <div className="bg-white rounded-lg shadow-lg p-8 max-w-md">
          <h1 className="text-2xl font-bold text-red-900 mb-4">Error</h1>
          <p className="text-red-700 mb-2">electronAPI is not available.</p>
          <p className="text-sm text-gray-600">Please check the browser console for more details.</p>
          <p className="text-sm text-gray-600 mt-4">Make sure preload.js is loaded correctly in main.js</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">GitHub Account Manager</h1>
        <p className="text-gray-600 mb-6">Manage multiple GitHub accounts and switch Git configurations easily</p>

        {/* Current Git Config Display */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <h2 className="text-lg font-semibold text-blue-900 mb-2">Current Git Configuration</h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="font-medium text-blue-800">Username:</span>
              <span className="ml-2 text-blue-600">{currentConfig.username || 'Not set'}</span>
            </div>
            <div>
              <span className="font-medium text-blue-800">Email:</span>
              <span className="ml-2 text-blue-600">{currentConfig.email || 'Not set'}</span>
            </div>
          </div>
          {activeAccount && (
            <div className="mt-2 text-sm">
              <span className="font-medium text-blue-800">Active Account:</span>
              <span className="ml-2 text-blue-600">{activeAccount.username} ({activeAccount.email})</span>
            </div>
          )}
        </div>

        {/* Import Message */}
        {importMessage && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4">
            <p className="text-green-800 text-sm">{importMessage}</p>
          </div>
        )}

        {/* Repo Path Input */}
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Repository Path (optional - leave empty for global config)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={repoPath}
              onChange={(e) => setRepoPath(e.target.value)}
              placeholder="/path/to/repo or leave empty for global"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleImportCurrentConfig}
              className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 whitespace-nowrap"
              title="Import current Git config as a new account"
            >
              Import Current Config
            </button>
          </div>
        </div>

        {/* Add/Edit Form */}
        {showForm && (
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">
              {editingAccount ? 'Edit Account' : 'Add New Account'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    name="username"
                    value={formData.username}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  SSH Key Path
                </label>
                <input
                  type="text"
                  name="sshKeyPath"
                  value={formData.sshKeyPath}
                  onChange={handleInputChange}
                  placeholder="~/.ssh/id_rsa"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Remote URL
                </label>
                <input
                  type="text"
                  name="remoteUrl"
                  value={formData.remoteUrl}
                  onChange={handleInputChange}
                  placeholder="git@github.com:username/repo.git"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Default Repo Path (used when switching accounts if no repo path is specified)
                </label>
                <input
                  type="text"
                  name="repoPath"
                  value={formData.repoPath}
                  onChange={handleInputChange}
                  placeholder="/home/user/projects/my-repo (absolute path)"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  This path will be used when switching to this account. The remote URL will be set in this repository.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Personal Access Token (optional)
                </label>
                <input
                  type="password"
                  name="token"
                  value={formData.token}
                  onChange={handleInputChange}
                  placeholder="ghp_xxxxxxxxxxxx"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {editingAccount ? 'Update' : 'Add'} Account
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-500"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Add Account Button */}
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="mb-6 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500"
          >
            + Add New Account
          </button>
        )}

        {/* Accounts List */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">Saved Accounts</h2>
          </div>
          {accounts.length === 0 ? (
            <div className="p-6 text-center text-gray-500">
              No accounts saved. Click "Add New Account" to get started.
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {accounts.map((account) => (
                <div key={account.id} className="p-6 hover:bg-gray-50">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-semibold text-gray-900">
                          {account.username}
                        </h3>
                        {activeAccount?.id === account.id && (
                          <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-sm text-gray-600 mb-3">
                        <div>
                          <span className="font-medium">Email:</span> {account.email}
                        </div>
                        {account.sshKeyPath && (
                          <div>
                            <span className="font-medium">SSH Key:</span> {account.sshKeyPath}
                          </div>
                        )}
                        {account.remoteUrl && (
                          <div>
                            <span className="font-medium">Remote URL:</span> {account.remoteUrl}
                          </div>
                        )}
                        {account.repoPath && (
                          <div>
                            <span className="font-medium">Repo Path:</span> {account.repoPath}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2 ml-4">
                      <button
                        onClick={() => handlePreview(account)}
                        className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500"
                      >
                        Preview
                      </button>
                      <button
                        onClick={() => handleSwitchAccount(account)}
                        className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        Switch
                      </button>
                      <button
                        onClick={() => handleEdit(account)}
                        className="px-3 py-1 text-sm bg-yellow-600 text-white rounded hover:bg-yellow-700 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(account.id)}
                        className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Command Preview Modal */}
        {showPreview && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl p-6 max-w-2xl w-full mx-4">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Command Preview</h2>
              <div className="bg-gray-900 text-green-400 p-4 rounded-md font-mono text-sm mb-4 overflow-x-auto">
                {previewCommands.map((cmd, idx) => (
                  <div key={idx} className="mb-2">
                    {cmd}
                  </div>
                ))}
              </div>
              <button
                onClick={() => setShowPreview(false)}
                className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* Command Results */}
        {commandResults.length > 0 && (
          <div className="mt-6 bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Command Results</h2>
            <div className="space-y-2">
              {commandResults.map((result, idx) => (
                <div key={idx} className={`p-3 rounded-md ${result.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                  <div className="font-mono text-sm mb-1">{result.command}</div>
                  {result.success ? (
                    <div className="text-sm text-green-700">{result.output || 'Success'}</div>
                  ) : (
                    <div className="text-sm text-red-700">{result.error}</div>
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={() => setCommandResults([])}
              className="mt-4 px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500"
            >
              Clear Results
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;

