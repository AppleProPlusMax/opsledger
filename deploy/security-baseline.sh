#!/usr/bin/env bash
# OpsLedger Ubuntu/Debian Security Baseline Check & Hardening Helper
# Default mode is read-only audit (--check). Pass --apply to enforce changes safely.
set -euo pipefail

APPLY=0
if [[ "${1:-}" == "--apply" ]]; then
  APPLY=1
fi

echo "=== OpsLedger Security Baseline Audit (apply=${APPLY}) ==="

echo "[1/6] Checking SSH configuration..."
grep -E "^(PermitRootLogin|PasswordAuthentication|Port)" /etc/ssh/sshd_config || true
if (( APPLY == 1 )); then
  echo "  -> Reminder: Only disable PasswordAuthentication after confirming SSH key login works!"
fi

echo "[2/6] Checking UFW firewall..."
if command -v ufw >/dev/null 2>&1; then
  ufw status verbose || true
  if (( APPLY == 1 )); then
    ufw allow OpenSSH
    ufw allow 80/tcp
    ufw allow 443/tcp
    ufw --force enable
  fi
else
  echo "  -> ufw not installed (install via: apt-get install -y ufw)"
fi

echo "[3/6] Checking Fail2ban intrusion prevention..."
if command -v fail2ban-client >/dev/null 2>&1; then
  fail2ban-client status sshd || true
else
  echo "  -> fail2ban not installed"
  if (( APPLY == 1 )); then
    apt-get update -qq && apt-get install -y fail2ban
    systemctl enable --now fail2ban
  fi
fi

echo "[4/6] Checking ClamAV antivirus..."
if command -v clamscan >/dev/null 2>&1; then
  clamscan --version
else
  echo "  -> clamav not installed (install via: apt-get install -y clamav clamav-daemon)"
fi

echo "[5/6] Checking listening ports..."
ss -tulnp || netstat -tulnp || true

echo "[6/6] Checking system journal usage & upgrades..."
journalctl --disk-usage || true
apt list --upgradable 2>/dev/null | head -n 15 || true

echo "=== Audit finished ==="
