#!/bin/bash
set -euo pipefail

RTK_INSTALL_URL="https://raw.githubusercontent.com/rtk-ai/rtk/refs/heads/master/install.sh"
LOCAL_BIN="$HOME/.local/bin"

install_via_curl() {
  echo "Installing rtk via official install script..."
  curl -fsSL "$RTK_INSTALL_URL" | sh
}

install_via_brew() {
  echo "Installing rtk via Homebrew..."
  brew install rtk
}

ensure_path() {
  if [[ ":$PATH:" != *":$LOCAL_BIN:"* ]]; then
    local shell_rc
    if [[ -n "${ZSH_VERSION:-}" ]] || [[ "${SHELL:-}" == *zsh* ]]; then
      shell_rc="$HOME/.zshrc"
    else
      shell_rc="$HOME/.bashrc"
    fi

    if ! grep -qF 'export PATH="$HOME/.local/bin:$PATH"' "$shell_rc" 2>/dev/null; then
      echo "Adding $LOCAL_BIN to PATH in $shell_rc"
      echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$shell_rc"
      echo "Run: source $shell_rc  (or open a new terminal)"
    fi

    export PATH="$LOCAL_BIN:$PATH"
  fi
}

if command -v rtk >/dev/null 2>&1; then
  echo "rtk is already installed: $(command -v rtk)"
  rtk --version 2>/dev/null || true
  exit 0
fi

case "$(uname -s)" in
  Darwin)
    if command -v brew >/dev/null 2>&1; then
      install_via_brew
    else
      install_via_curl
      ensure_path
    fi
    ;;
  Linux)
    install_via_curl
    ensure_path
    ;;
  *)
    echo "Unsupported OS: $(uname -s). Try: curl -fsSL $RTK_INSTALL_URL | sh"
    exit 1
    ;;
esac

if command -v rtk >/dev/null 2>&1; then
  echo "rtk installed successfully: $(rtk --version 2>/dev/null || echo "$(command -v rtk)")"
else
  echo "rtk install finished. If 'rtk' is not found, run: source ~/.zshrc (or ~/.bashrc)"
  exit 1
fi
