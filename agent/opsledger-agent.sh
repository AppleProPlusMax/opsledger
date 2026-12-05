#!/usr/bin/env bash
# OpsLedger lightweight read-only Linux host metrics agent
set -euo pipefail

OPSLEDGER_URL="${OPSLEDGER_URL:-http://127.0.0.1:3100}"
AGENT_TOKEN="${AGENT_TOKEN:-}"
HOST_KEY="${HOST_KEY:-$(hostname)}"
HOST_NAME="${HOST_NAME:-$(hostname)}"
REGION="${REGION:-腾讯云上海节点}"
INTERVAL="${INTERVAL:-15}"
ONCE=0

if [[ "${1:-}" == "--once" ]]; then
  ONCE=1
fi

if [[ -z "$AGENT_TOKEN" ]]; then
  echo "[OpsLedger Agent] Error: AGENT_TOKEN is required." >&2
  exit 1
fi

read_cpu() {
  awk '/^cpu / {
    idle = $5 + $6;
    total = 0;
    for (i=2; i<=NF; i++) total += $i;
    print idle, total;
  }' /proc/stat
}

read_net_bytes() {
  awk -F'[: ]+' 'NR>2 && $2 != "lo" { rx += $3; tx += $11 } END { printf "%.0f %.0f\n", rx, tx }' /proc/net/dev
}

collect_and_report() {
  local cpu1 cpu2 idle1 total1 idle2 total2 cpu_usage
  read -r idle1 total1 < <(read_cpu)
  local rx1 tx1 rx2 tx2
  read -r rx1 tx1 < <(read_net_bytes)
  sleep 1
  read -r idle2 total2 < <(read_cpu)
  read -r rx2 tx2 < <(read_net_bytes)

  local total_delta=$((total2 - total1))
  local idle_delta=$((idle2 - idle1))
  if (( total_delta > 0 )); then
    cpu_usage=$(awk -v t="$total_delta" -v i="$idle_delta" 'BEGIN { printf "%.1f", (t - i) * 100 / t }')
  else
    cpu_usage="0.0"
  fi

  local net_rx_kbps net_tx_kbps
  net_rx_kbps=$(awk -v a="$rx1" -v b="$rx2" 'BEGIN { d=b-a; if (d<0) d=0; printf "%.1f", d / 1024 }')
  net_tx_kbps=$(awk -v a="$tx1" -v b="$tx2" 'BEGIN { d=b-a; if (d<0) d=0; printf "%.1f", d / 1024 }')

  local mem_total_kb mem_avail_kb mem_total_mb mem_usage
  mem_total_kb=$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)
  mem_avail_kb=$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)
  mem_total_mb=$((mem_total_kb / 1024))
  mem_usage=$(awk -v t="$mem_total_kb" -v a="$mem_avail_kb" 'BEGIN { if (t>0) printf "%.1f", (t-a)*100/t; else print "0.0" }')

  local disk_total_gb disk_usage
  read -r disk_total_gb disk_usage < <(df -BG / | awk 'NR==2 { gsub(/G/,"",$2); gsub(/%/,"",$5); print $2, $5 }')

  local load_1m uptime_sec cpu_cores hostname_val ip_val os_val
  load_1m=$(awk '{print $1}' /proc/loadavg)
  uptime_sec=$(awk '{printf "%d", $1}' /proc/uptime)
  cpu_cores=$(nproc)
  hostname_val=$(hostname)
  ip_val=$(hostname -I 2>/dev/null | awk '{print $1}' || echo "127.0.0.1")
  os_val=$(awk -F= '/^PRETTY_NAME=/ { gsub(/"/,"",$2); print $2 }' /etc/os-release 2>/dev/null || uname -sr)

  local payload
  payload=$(cat <<EOF
{
  "host_key": "${HOST_KEY}",
  "name": "${HOST_NAME}",
  "hostname": "${hostname_val}",
  "ip": "${ip_val}",
  "region": "${REGION}",
  "os": "${os_val}",
  "cpu_cores": ${cpu_cores},
  "mem_total_mb": ${mem_total_mb},
  "disk_total_gb": ${disk_total_gb},
  "cpu_usage": ${cpu_usage},
  "mem_usage": ${mem_usage},
  "disk_usage": ${disk_usage},
  "load_1m": ${load_1m},
  "net_rx_kbps": ${net_rx_kbps},
  "net_tx_kbps": ${net_tx_kbps},
  "uptime_sec": ${uptime_sec}
}
EOF
)

  curl -fsS -m 5 -X POST "${OPSLEDGER_URL%/}/api/metrics/report" \
    -H "Content-Type: application/json" \
    -H "x-agent-token: ${AGENT_TOKEN}" \
    -d "${payload}" >/dev/null
}

if (( ONCE == 1 )); then
  collect_and_report
  echo "[OpsLedger Agent] Reported once to ${OPSLEDGER_URL}"
  exit 0
fi

echo "[OpsLedger Agent] Starting reporting loop (${INTERVAL}s) -> ${OPSLEDGER_URL}"
while true; do
  collect_and_report || echo "[OpsLedger Agent] Warning: report failed at $(date -Iseconds)" >&2
  sleep "$INTERVAL"
done
