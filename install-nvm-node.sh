#!/bin/bash
set -euo pipefail

NVM_VERSION="v0.40.2"
NVM_INSTALL_URL="https://raw.githubusercontent.com/nvm-sh/nvm/${NVM_VERSION}/install.sh"
NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
NODE_VERSION="20"

load_nvm() {
  export NVM_DIR
  # shellcheck source=/dev/null
  source "$NVM_DIR/nvm.sh"
}

install_nvm() {
  if [[ -s "$NVM_DIR/nvm.sh" ]]; then
    echo "nvm is already installed at $NVM_DIR"
    return
  fi

  echo "Installing nvm ${NVM_VERSION}..."
  curl -fsSL "$NVM_INSTALL_URL" | bash

  if [[ ! -s "$NVM_DIR/nvm.sh" ]]; then
    echo "nvm install failed: $NVM_DIR/nvm.sh not found"
    exit 1
  fi

  echo "nvm installed. Shell profile (~/.zshrc or ~/.bashrc) was updated by the installer."
}

install_node() {
  if nvm ls "$NODE_VERSION" &>/dev/null; then
    echo "Node ${NODE_VERSION} is already installed"
  else
    echo "Installing Node ${NODE_VERSION}..."
    nvm install "$NODE_VERSION"
  fi

  nvm alias default "$NODE_VERSION" >/dev/null
  nvm use "$NODE_VERSION" >/dev/null
  
}

install_nvm
load_nvm
install_node
npm i --save-dev @dotenvx/dotenvx

echo "Done: node $(node -v), npm $(npm -v)"
