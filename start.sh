#!/usr/bin/env bash

# AeroLink V2 Server Startup Assistant
# This script loads Node environment, validates dependencies, and boots the server.

echo "============================================="
echo "   ⚡ AeroLink V2 URL Shortener Startup ⚡   "
echo "============================================="

# Resolve absolute path to project directory
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR" || exit 1

# Try to load NVM (Node Version Manager) if installed
if [ -f "$HOME/.nvm/nvm.sh" ]; then
    echo "🔍 Loading NVM (Node Version Manager)..."
    source "$HOME/.nvm/nvm.sh"
fi

# Check Node.js and NPM
if ! command -v node &> /dev/null; then
    echo "❌ Node.js could not be found in your path."
    echo "Please ensure Node.js is installed."
    exit 1
fi

echo "✅ Node.js version: $(node -v)"
echo "✅ npm version:    $(npm -v)"

# Install dependencies if node_modules folder doesn't exist
if [ ! -d "node_modules" ]; then
    echo "📦 node_modules folder not found. Running npm install..."
    npm install
    if [ $? -eq 0 ]; then
        echo "✅ Dependencies installed successfully!"
    else
        echo "❌ Dependency installation failed. Please check error logs or run 'npm install' manually."
        exit 1
    fi
fi

# Run Express server
echo "🚀 Booting AeroLink V2 server..."
node server.js
