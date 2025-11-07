# GitHub Account Manager

A complete Electron application for managing multiple GitHub accounts with Git configurations. Easily switch between different GitHub accounts and automatically configure Git settings.

## Features

- ✅ Add, edit, and delete multiple GitHub accounts
- ✅ Store account information: username, email, SSH key path, remote URL, repo path, and tokens
- ✅ One-click account switcher that sets local or global Git config
- ✅ Auto-run Git commands (git config user.name, git config user.email, etc.)
- ✅ Display currently active account
- ✅ Show command preview before executing
- ✅ Encrypted storage for sensitive fields (SSH keys, tokens)
- ✅ Support for both local (repo-specific) and global Git configurations

## Installation

1. Install dependencies:
```bash
npm install
```

## Usage

### Development Mode

For development with hot reload:
```bash
npm run dev
```

### Production Mode

To run the built app:
```bash
npm start
```

Or build and run:
```bash
npm run build
npm start
```

## How It Works

### Account Management

1. **Add Account**: Click "Add New Account" and fill in the account details:
   - Username (required)
   - Email (required)
   - SSH Key Path (optional)
   - Remote URL (optional)
   - Default Repo Path (optional)
   - Personal Access Token (optional, encrypted)

2. **Edit Account**: Click the "Edit" button on any account to modify its details.

3. **Delete Account**: Click the "Delete" button to remove an account.

### Switching Accounts

1. **Set Repository Path** (optional): Enter a repository path in the "Repository Path" field. Leave empty to use global Git config.

2. **Switch Account**: Click the "Switch" button on any account to:
   - Set Git user.name and user.email
   - Update remote URL (if provided)
   - Apply changes to the specified repository or globally

3. **Preview Commands**: Click "Preview" to see the Git commands that will be executed before switching.

### Storage

All accounts are stored in `~/.github-manager/accounts.json` with sensitive fields (SSH keys, tokens) encrypted using AES encryption.

**Security Note**: By default, the app uses a default encryption key. For production use, set the `GITHUB_MANAGER_KEY` environment variable:

```bash
export GITHUB_MANAGER_KEY=your-secure-key-here
npm start
```

## Project Structure

```
Git-management/
├── main.js              # Electron main process
├── preload.js           # IPC bridge for secure communication
├── package.json         # Dependencies and scripts
├── tailwind.config.js   # Tailwind CSS configuration
├── postcss.config.js    # PostCSS configuration
├── public/
│   └── index.html       # HTML template
└── src/
    ├── index.js         # React entry point
    ├── index.css        # Global styles with Tailwind
    └── App.jsx          # Main React component
```

## Technologies Used

- **Electron**: Desktop application framework
- **React**: UI library
- **Tailwind CSS**: Utility-first CSS framework
- **crypto-js**: Encryption for sensitive data
- **Node.js**: File system and Git operations

## Requirements

- Node.js 12+ (Node.js 14+ recommended for best compatibility)
- npm or yarn
- Git installed on your system

**Note**: ESLint is disabled in the build process to ensure compatibility with older Node.js versions. The app will work with Node.js 12+, though Node.js 14+ is recommended for optimal performance.
