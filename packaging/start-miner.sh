#!/usr/bin/env bash
# start-miner.sh — one-command MarsX solo-mining helper.
#
# Intended to live in the extracted marsx-linux-x86_64/ directory next to
# marsxd, marsx-cli, and marsx-stratum.py.
#
# What it does:
#   1. Checks that the node binaries, the Stratum bridge, and python3 exist.
#   2. Adds localhost RPC credentials to ~/.marsx/marsx.conf only when they
#      are missing. Existing rpcuser/rpcpassword values are reused as-is.
#   3. Starts marsxd if needed, waits for RPC, then waits until the node is
#      out of initial block download.
#   4. Uses a payout address you pass in, or loads/creates a local wallet
#      and prints a fresh marsx1... address.
#   5. Writes marsx-stratum.json and runs the Stratum bridge in the
#      foreground. Ctrl+C stops the bridge and leaves marsxd running.
#
# Usage:
#   ./start-miner.sh
#   ./start-miner.sh marsx1yourpayoutaddress...
#   ./start-miner.sh --payout marsx1yourpayoutaddress...
#   MARSX_PAYOUT_ADDRESS=marsx1... ./start-miner.sh
#
# Advanced flags: --help

# When this file is sourced by the test suite, skip "strict mode" so the
# caller's shell options stay intact. Direct execution always enables them.
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  set -euo pipefail
fi

# ---------------------------------------------------------------------------
# Defaults (mainnet). Override with flags or MARSX_* environment variables.
# ---------------------------------------------------------------------------
MARSX_DATADIR="${MARSX_DATADIR:-${HOME}/.marsx}"
MARSX_RPC_HOST="${MARSX_RPC_HOST:-127.0.0.1}"
MARSX_RPC_PORT="${MARSX_RPC_PORT:-37420}"
MARSX_STRATUM_PORT="${MARSX_STRATUM_PORT:-3433}"
MARSX_STRATUM_BIND="${MARSX_STRATUM_BIND:-}"
MARSX_SHARE_DIFFICULTY="${MARSX_SHARE_DIFFICULTY:-16384}"
MARSX_WALLET_NAME="${MARSX_WALLET_NAME:-miner}"
MARSX_PAYOUT_ADDRESS="${MARSX_PAYOUT_ADDRESS:-}"
MARSX_RPC_WAIT_SECONDS="${MARSX_RPC_WAIT_SECONDS:-180}"
MARSX_SYNC_POLL_SECONDS="${MARSX_SYNC_POLL_SECONDS:-5}"
MARSX_SKIP_SYNC="${MARSX_SKIP_SYNC:-0}"

SCRIPT_DIR=""
MARSXD=""
MARSX_CLI=""
STRATUM_PY=""
STRATUM_JSON=""
STRATUM_LOG=""
CONF_FILE=""
RPC_USER=""
RPC_PASSWORD=""
PAYOUT_ADDRESS=""
LAN_IP=""
STRATUM_PID=""
STARTED_DAEMON=0
CONF_CHANGED=0
WALLET_CREATED=0
WALLET_IN_USE=""

# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------
die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

info() {
  printf '%s\n' "$*"
}

warn() {
  printf 'warning: %s\n' "$*" >&2
}

have_cmd() {
  command -v "$1" >/dev/null 2>&1
}

is_truthy() {
  case "${1:-}" in
    1|true|TRUE|yes|YES|on|ON) return 0 ;;
    *) return 1 ;;
  esac
}

# Resolve the directory that contains this script, following one symlink hop
# so "./start-miner.sh" and a PATH invocation both find the bundled binaries.
resolve_script_dir() {
  local src="${BASH_SOURCE[0]}"
  local dir
  while [[ -L "$src" ]]; do
    dir="$(cd -P "$(dirname "$src")" && pwd)"
    src="$(readlink "$src")"
    [[ "$src" != /* ]] && src="${dir}/${src}"
  done
  SCRIPT_DIR="$(cd -P "$(dirname "$src")" && pwd)"
}

usage() {
  cat <<'EOF'
MarsX solo-mining helper

Usage:
  ./start-miner.sh [payout-address]
  ./start-miner.sh --payout <payout-address>

If you omit the payout address, the helper loads or creates a local wallet
named "miner" and prints a marsx1... address for block rewards.

Options:
  -p, --payout, --payout-address ADDR   Solo-mining payout address
      --wallet NAME                     Wallet name when generating an address
                                        (default: miner)
      --datadir DIR                     Node data directory (default: ~/.marsx)
      --rpc-port PORT                   marsxd RPC port (default: 37420)
      --stratum-port PORT               Stratum listen port (default: 3433)
      --stratum-bind IP                 Stratum bind address (default: LAN IP)
      --share-difficulty N              Share difficulty (default: 16384)
      --skip-sync                       Start the bridge before IBD finishes
  -h, --help                            Show this help

Environment:
  MARSX_PAYOUT_ADDRESS, MARSX_DATADIR, MARSX_RPC_PORT, MARSX_STRATUM_PORT,
  MARSX_STRATUM_BIND, MARSX_SHARE_DIFFICULTY, MARSX_WALLET_NAME,
  MARSX_SKIP_SYNC=1

Ctrl+C stops marsx-stratum.py. marsxd keeps running; stop it later with:
  ./marsx-cli stop
EOF
}

# ---------------------------------------------------------------------------
# Argument parsing
# ---------------------------------------------------------------------------
parse_args() {
  local positional=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      -h|--help)
        usage
        exit 0
        ;;
      -p|--payout|--payout-address)
        [[ $# -ge 2 ]] || die "$1 requires a MarsX payout address"
        MARSX_PAYOUT_ADDRESS="$2"
        shift 2
        ;;
      --wallet)
        [[ $# -ge 2 ]] || die "--wallet requires a wallet name"
        MARSX_WALLET_NAME="$2"
        shift 2
        ;;
      --datadir)
        [[ $# -ge 2 ]] || die "--datadir requires a directory"
        MARSX_DATADIR="$2"
        shift 2
        ;;
      --rpc-port)
        [[ $# -ge 2 ]] || die "--rpc-port requires a port number"
        MARSX_RPC_PORT="$2"
        shift 2
        ;;
      --stratum-port)
        [[ $# -ge 2 ]] || die "--stratum-port requires a port number"
        MARSX_STRATUM_PORT="$2"
        shift 2
        ;;
      --stratum-bind)
        [[ $# -ge 2 ]] || die "--stratum-bind requires an IP address"
        MARSX_STRATUM_BIND="$2"
        shift 2
        ;;
      --share-difficulty)
        [[ $# -ge 2 ]] || die "--share-difficulty requires a number"
        MARSX_SHARE_DIFFICULTY="$2"
        shift 2
        ;;
      --skip-sync)
        MARSX_SKIP_SYNC=1
        shift
        ;;
      --)
        shift
        break
        ;;
      -*)
        die "unknown option: $1 (try --help)"
        ;;
      *)
        if [[ -n "$positional" ]]; then
          die "unexpected extra argument: $1 (try --help)"
        fi
        positional="$1"
        shift
        ;;
    esac
  done

  if [[ $# -gt 0 ]]; then
    if [[ -n "$positional" || $# -gt 1 ]]; then
      die "unexpected extra argument: $1 (try --help)"
    fi
    positional="$1"
  fi

  if [[ -n "$positional" ]]; then
    if [[ -n "$MARSX_PAYOUT_ADDRESS" && "$MARSX_PAYOUT_ADDRESS" != "$positional" ]]; then
      die "payout address was given twice with different values"
    fi
    MARSX_PAYOUT_ADDRESS="$positional"
  fi
}

# ---------------------------------------------------------------------------
# Prerequisite checks
# ---------------------------------------------------------------------------
require_file() {
  local path="$1"
  local label="$2"
  if [[ ! -e "$path" ]]; then
    die "missing ${label}: ${path}
Run this script from the extracted marsx-linux-x86_64/ directory, next to marsxd, marsx-cli, and marsx-stratum.py."
  fi
}

check_prerequisites() {
  require_file "$MARSXD" "marsxd"
  require_file "$MARSX_CLI" "marsx-cli"
  require_file "$STRATUM_PY" "marsx-stratum.py"

  if [[ ! -x "$MARSXD" ]]; then
    die "marsxd is not executable: ${MARSXD}
Fix with: chmod +x ./marsxd ./marsx-cli"
  fi
  if [[ ! -x "$MARSX_CLI" ]]; then
    die "marsx-cli is not executable: ${MARSX_CLI}
Fix with: chmod +x ./marsxd ./marsx-cli"
  fi

  if ! have_cmd python3; then
    die "python3 is required (3.8 or newer) and was not found in PATH.
Install it with your package manager, for example:
  sudo apt-get update && sudo apt-get install -y python3"
  fi

  local py_ok
  py_ok="$(python3 -c 'import sys; print(1 if sys.version_info >= (3, 8) else 0)')"
  if [[ "$py_ok" != "1" ]]; then
    die "python3 3.8 or newer is required. Found: $(python3 --version 2>&1)"
  fi
}

# ---------------------------------------------------------------------------
# marsx.conf helpers
#
# Bitcoin Core config rules used here:
#   - blank lines and lines starting with # are ignored
#   - keys are case-sensitive
#   - an optional [main] section applies to mainnet
#   - includeconf= is followed one level deep
# ---------------------------------------------------------------------------
conf_strip() {
  local line="$1"
  line="${line#"${line%%[![:space:]]*}"}"
  line="${line%"${line##*[![:space:]]}"}"
  printf '%s' "$line"
}

# Print the value of KEY from FILE if the key is present (last uncommented
# assignment wins, matching Bitcoin Core). Empty value is still "present".
# Returns 1 if the key is absent.
conf_lookup() {
  local key="$1"
  local file="$2"
  local section="main"
  local current_section=""
  local line stripped k v found=1 value=""

  [[ -f "$file" ]] || return 1

  while IFS= read -r line || [[ -n "$line" ]]; do
    stripped="$(conf_strip "$line")"
    [[ -z "$stripped" || "$stripped" == \#* ]] && continue
    if [[ "$stripped" == \[*] ]]; then
      current_section="${stripped#[}"
      current_section="${current_section%]}"
      current_section="$(conf_strip "$current_section")"
      continue
    fi
    if [[ -n "$current_section" && "$current_section" != "$section" ]]; then
      continue
    fi
    [[ "$stripped" == *=* ]] || continue
    k="$(conf_strip "${stripped%%=*}")"
    v="$(conf_strip "${stripped#*=}")"
    if [[ "$k" == "$key" ]]; then
      found=0
      value="$v"
    fi
  done < "$file"

  if [[ "$found" -eq 0 ]]; then
    printf '%s' "$value"
    return 0
  fi
  return 1
}

# Search marsx.conf and a single includeconf= hop for KEY.
conf_get() {
  local key="$1"
  local file="$2"
  local value=""
  local included=""
  local include_path=""

  if value="$(conf_lookup "$key" "$file")"; then
    printf '%s' "$value"
    return 0
  fi

  if included="$(conf_lookup "includeconf" "$file")"; then
    if [[ "$included" == /* ]]; then
      include_path="$included"
    else
      include_path="$(dirname "$file")/${included}"
    fi
    if value="$(conf_lookup "$key" "$include_path")"; then
      printf '%s' "$value"
      return 0
    fi
  fi
  return 1
}

conf_has_key() {
  conf_get "$1" "$2" >/dev/null
}

random_hex() {
  local nbytes="${1:-24}"
  if have_cmd openssl; then
    openssl rand -hex "$nbytes"
  else
    python3 -c "import secrets; print(secrets.token_hex(${nbytes}))"
  fi
}

# Ensure ~/.marsx exists with private permissions.
ensure_datadir() {
  mkdir -p "$MARSX_DATADIR"
  chmod 700 "$MARSX_DATADIR" 2>/dev/null || true
}

# Decide whether RPC username/password are already configured.
# Prints: complete | missing | partial | rpcauth-only
rpc_cred_state() {
  local user="" password="" have_user=0 have_password=0 have_rpcauth=0

  if user="$(conf_get rpcuser "$CONF_FILE")"; then
    have_user=1
  fi
  if password="$(conf_get rpcpassword "$CONF_FILE")"; then
    have_password=1
  fi
  if conf_has_key rpcauth "$CONF_FILE"; then
    have_rpcauth=1
  fi

  if [[ "$have_user" -eq 1 && "$have_password" -eq 1 && -n "$user" && -n "$password" ]]; then
    printf 'complete'
    return 0
  fi
  if [[ "$have_user" -eq 1 || "$have_password" -eq 1 ]]; then
    printf 'partial'
    return 0
  fi
  if [[ "$have_rpcauth" -eq 1 ]]; then
    printf 'rpcauth-only'
    return 0
  fi
  printf 'missing'
}

# Append lines to marsx.conf without rewriting existing content.
append_conf_lines() {
  local tmp
  ensure_datadir
  tmp="$(mktemp "${MARSX_DATADIR}/marsx.conf.XXXXXX")"
  if [[ -f "$CONF_FILE" ]]; then
    cat "$CONF_FILE" > "$tmp"
    # Keep a trailing newline so appended keys start on their own line.
    if [[ -s "$tmp" ]] && [[ "$(tail -c 1 "$tmp" | wc -l)" -eq 0 ]]; then
      printf '\n' >> "$tmp"
    fi
  fi
  cat >> "$tmp"
  chmod 600 "$tmp"
  mv "$tmp" "$CONF_FILE"
  chmod 600 "$CONF_FILE"
  CONF_CHANGED=1
}

# Create RPC credentials only when they are absent. Never overwrite existing
# rpcuser/rpcpassword values.
ensure_rpc_credentials() {
  local state user password
  CONF_FILE="${MARSX_DATADIR}/marsx.conf"
  ensure_datadir
  state="$(rpc_cred_state)"

  case "$state" in
    complete)
      RPC_USER="$(conf_get rpcuser "$CONF_FILE")"
      RPC_PASSWORD="$(conf_get rpcpassword "$CONF_FILE")"
      chmod 600 "$CONF_FILE" 2>/dev/null || true
      info "Reusing existing RPC credentials from ${CONF_FILE}"
      ;;
    partial)
      die "${CONF_FILE} has rpcuser or rpcpassword, but not both.
Add the missing line yourself; this helper will not overwrite an existing config."
      ;;
    rpcauth-only)
      die "${CONF_FILE} uses rpcauth= but marsx-stratum.py needs rpcuser= and rpcpassword=.
Add rpcuser/rpcpassword without removing rpcauth, then re-run this script.
This helper will not overwrite an existing config."
      ;;
    missing)
      user="marsx$(random_hex 4)"
      password="$(random_hex 24)"
      {
        printf '\n# Added by start-miner.sh for localhost RPC (Stratum bridge).\n'
        printf '# Keep this file private. Do not expose RPC port %s.\n' "$MARSX_RPC_PORT"
        if ! conf_has_key server "$CONF_FILE"; then
          printf 'server=1\n'
        fi
        printf 'rpcuser=%s\n' "$user"
        printf 'rpcpassword=%s\n' "$password"
      } | append_conf_lines
      RPC_USER="$user"
      RPC_PASSWORD="$password"
      info "Wrote generated RPC credentials to ${CONF_FILE} (mode 600)"
      ;;
    *)
      die "internal error: unknown RPC credential state '${state}'"
      ;;
  esac
}

# ---------------------------------------------------------------------------
# Daemon / RPC
# ---------------------------------------------------------------------------
cli() {
  # Cookie auth is enough for local marsx-cli, even after rpcuser is set.
  "$MARSX_CLI" -datadir="$MARSX_DATADIR" -rpcport="$MARSX_RPC_PORT" "$@"
}

cli_rpc_auth() {
  "$MARSX_CLI" -datadir="$MARSX_DATADIR" -rpcport="$MARSX_RPC_PORT" \
    -rpcuser="$RPC_USER" -rpcpassword="$RPC_PASSWORD" "$@"
}

pid_is_running() {
  local pid_file="${MARSX_DATADIR}/marsxd.pid"
  local pid=""
  [[ -f "$pid_file" ]] || return 1
  pid="$(tr -d '[:space:]' < "$pid_file" || true)"
  [[ "$pid" =~ ^[0-9]+$ ]] || return 1
  kill -0 "$pid" 2>/dev/null
}

daemon_is_running() {
  if pid_is_running; then
    return 0
  fi
  # Fall back to RPC: a live node answers getblockchaininfo or a warmup error.
  local out=""
  if out="$(cli getblockchaininfo 2>&1)"; then
    return 0
  fi
  case "$out" in
    *"Loading"*|*"Verifying"*|*"Rewinding"*|*"Rescanning"*|*"RPC in warm-up"*|*"Could not connect"*|*"couldn't connect"*|*"timeout"*)
      # "Could not connect" means not running; warmup means running.
      case "$out" in
        *"Could not connect"*|*"couldn't connect"*|*"timeout on transient"*) return 1 ;;
        *) return 0 ;;
      esac
      ;;
  esac
  return 1
}

start_daemon() {
  info "Starting marsxd..."
  "$MARSXD" -datadir="$MARSX_DATADIR" -daemon -rpcport="$MARSX_RPC_PORT"
  STARTED_DAEMON=1
}

stop_daemon() {
  info "Stopping marsxd so new RPC credentials can load..."
  cli stop >/dev/null 2>&1 || true
  local n=0
  while [[ "$n" -lt 60 ]]; do
    if ! daemon_is_running; then
      return 0
    fi
    sleep 1
    n=$((n + 1))
  done
  die "marsxd did not stop within 60 seconds. Stop it with ./marsx-cli stop and re-run."
}

wait_for_rpc() {
  local n=0 out=""
  info "Waiting for marsxd RPC on ${MARSX_RPC_HOST}:${MARSX_RPC_PORT}..."
  while [[ "$n" -lt "$MARSX_RPC_WAIT_SECONDS" ]]; do
    if out="$(cli getblockchaininfo 2>/dev/null)"; then
      info "RPC is ready."
      return 0
    fi
    sleep 1
    n=$((n + 1))
  done
  die "marsxd RPC did not become ready within ${MARSX_RPC_WAIT_SECONDS}s.
Check ${MARSX_DATADIR}/debug.log and that port ${MARSX_RPC_PORT} is free."
}

# Confirm the bridge credentials actually work. If the node was started
# before rpcuser/rpcpassword were added, authentication fails until restart.
rpc_password_works() {
  cli_rpc_auth getblockchaininfo >/dev/null 2>&1
}

ensure_daemon() {
  local running=0
  if daemon_is_running; then
    running=1
    info "marsxd is already running."
  fi

  if [[ "$running" -eq 1 && "$CONF_CHANGED" -eq 1 ]]; then
    stop_daemon
    running=0
  fi

  if [[ "$running" -eq 0 ]]; then
    start_daemon
  fi

  wait_for_rpc

  if ! rpc_password_works; then
    warn "RPC username/password were not accepted; restarting marsxd to load ${CONF_FILE}."
    stop_daemon
    start_daemon
    wait_for_rpc
    if ! rpc_password_works; then
      die "marsxd is running but rejected rpcuser/rpcpassword from ${CONF_FILE}.
Confirm those lines are uncommented, then restart with ./marsx-cli stop && ./marsxd -daemon"
    fi
  fi
}

json_field() {
  # json_field FIELD  (reads JSON on stdin)
  python3 -c '
import json, sys
field = sys.argv[1]
data = json.load(sys.stdin)
value = data.get(field, "")
if isinstance(value, bool):
    print("true" if value else "false")
elif value is None:
    print("")
else:
    print(value)
' "$1"
}

print_sync_line() {
  local chain_json="$1"
  local peers="$2"
  local blocks headers progress ibd
  blocks="$(printf '%s' "$chain_json" | json_field blocks)"
  headers="$(printf '%s' "$chain_json" | json_field headers)"
  progress="$(printf '%s' "$chain_json" | json_field verificationprogress)"
  ibd="$(printf '%s' "$chain_json" | json_field initialblockdownload)"
  python3 -c '
import sys
blocks, headers, progress, ibd, peers = sys.argv[1:6]
try:
    pct = float(progress) * 100.0
    pct_s = f"{pct:.2f}%"
except ValueError:
    pct_s = progress
print(f"Sync: height={blocks} headers={headers} progress={pct_s} peers={peers} initialblockdownload={ibd}")
' "$blocks" "$headers" "$progress" "$ibd" "$peers"
}

wait_for_sync() {
  local chain_json peers ibd last_peer_warn=0 now
  if is_truthy "$MARSX_SKIP_SYNC"; then
    chain_json="$(cli getblockchaininfo)"
    peers="$(cli getconnectioncount 2>/dev/null || printf '0')"
    print_sync_line "$chain_json" "$peers"
    warn "Skipping the wait for initialblockdownload=false (--skip-sync)."
    return 0
  fi

  info "Waiting until the node finishes initial block download."
  info "You can leave this running; height and peer count update every ${MARSX_SYNC_POLL_SECONDS}s."
  while true; do
    chain_json="$(cli getblockchaininfo)"
    peers="$(cli getconnectioncount 2>/dev/null || printf '0')"
    print_sync_line "$chain_json" "$peers"
    ibd="$(printf '%s' "$chain_json" | json_field initialblockdownload)"
    if [[ "$ibd" == "false" ]]; then
      if [[ "${peers:-0}" -lt 1 ]]; then
        warn "Node reports synced but has 0 peers. The bridge needs at least one peer to hand out work."
      else
        info "Node is synced."
      fi
      return 0
    fi
    now="$(date +%s)"
    if [[ "${peers:-0}" -lt 1 && $((now - last_peer_warn)) -ge 60 ]]; then
      warn "No peers yet. marsxd needs outbound TCP 37421 (and inbound if you want to serve others)."
      last_peer_warn="$now"
    fi
    sleep "$MARSX_SYNC_POLL_SECONDS"
  done
}

# ---------------------------------------------------------------------------
# Wallet / payout address
# ---------------------------------------------------------------------------
wallet_loaded() {
  local name="$1"
  cli listwallets | python3 -c '
import json, sys
name = sys.argv[1]
wallets = json.load(sys.stdin)
sys.exit(0 if name in wallets else 1)
' "$name"
}

wallet_on_disk() {
  local name="$1"
  cli listwalletdir | python3 -c '
import json, sys
name = sys.argv[1]
data = json.load(sys.stdin)
for item in data.get("wallets", []):
    if isinstance(item, dict) and item.get("name") == name:
        sys.exit(0)
    if item == name:
        sys.exit(0)
sys.exit(1)
' "$name"
}

first_loaded_wallet() {
  cli listwallets | python3 -c '
import json, sys
wallets = json.load(sys.stdin)
print(wallets[0] if wallets else "")
'
}

ensure_wallet_loaded() {
  local name="$1"
  if wallet_loaded "$name"; then
    return 0
  fi
  if wallet_on_disk "$name"; then
    info "Loading wallet '${name}'..."
    cli loadwallet "$name" >/dev/null
    return 0
  fi
  return 1
}

validate_payout_address() {
  local addr="$1"
  local result
  result="$(cli validateaddress "$addr")"
  printf '%s' "$result" | python3 -c '
import json, sys
data = json.load(sys.stdin)
sys.exit(0 if data.get("isvalid") else 1)
' || die "payout address is not a valid MarsX address: ${addr}"
}

existing_stratum_payout() {
  [[ -f "$STRATUM_JSON" ]] || return 1
  python3 -c '
import json, sys
path = sys.argv[1]
try:
    with open(path, encoding="utf-8") as handle:
        data = json.load(handle)
except (OSError, json.JSONDecodeError):
    sys.exit(1)
addr = data.get("payout_address") or ""
if not addr or "PUT_YOUR" in addr:
    sys.exit(1)
print(addr)
' "$STRATUM_JSON"
}

resolve_payout_address() {
  local addr="" wallet="" generated=""

  if [[ -n "$MARSX_PAYOUT_ADDRESS" ]]; then
    validate_payout_address "$MARSX_PAYOUT_ADDRESS"
    PAYOUT_ADDRESS="$MARSX_PAYOUT_ADDRESS"
    info "Using payout address from the command line / environment:"
    info "  ${PAYOUT_ADDRESS}"
    return 0
  fi

  # Re-running the helper should keep paying the same address unless the
  # user passes a new one. A fresh getnewaddress on every restart would
  # scatter rewards across unused addresses.
  if addr="$(existing_stratum_payout)"; then
    if cli validateaddress "$addr" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin).get("isvalid") else 1)'; then
      PAYOUT_ADDRESS="$addr"
      info "Reusing payout address from ${STRATUM_JSON}:"
      info "  ${PAYOUT_ADDRESS}"
      return 0
    fi
  fi

  wallet="$MARSX_WALLET_NAME"
  if ensure_wallet_loaded "$wallet"; then
    :
  elif [[ -n "$(first_loaded_wallet)" ]]; then
    wallet="$(first_loaded_wallet)"
    info "Using already loaded wallet '${wallet}'."
  else
    info "Creating wallet '${wallet}'..."
    cli createwallet "$wallet" >/dev/null
    WALLET_CREATED=1
  fi
  WALLET_IN_USE="$wallet"

  generated="$(cli -rpcwallet="$wallet" getnewaddress "solo-mining" bech32)"
  generated="$(printf '%s' "$generated" | tr -d '[:space:]')"
  [[ -n "$generated" ]] || die "getnewaddress returned an empty address"
  validate_payout_address "$generated"
  PAYOUT_ADDRESS="$generated"

  info ""
  if [[ "$WALLET_CREATED" -eq 1 ]]; then
    info "Created wallet '${WALLET_IN_USE}' and generated a payout address:"
  else
    info "Generated a new payout address from wallet '${WALLET_IN_USE}':"
  fi
  info "  ${PAYOUT_ADDRESS}"
  info "Block rewards will be paid to this address."
  info "Back up the wallet before mining. Example:"
  info "  ./marsx-cli -datadir=${MARSX_DATADIR} -rpcwallet=${WALLET_IN_USE} backupwallet ${MARSX_DATADIR}/${WALLET_IN_USE}-backup.dat"
  info "Keep that backup private. Anyone with the wallet file can spend the coins."
  info ""
}

# ---------------------------------------------------------------------------
# Network / Stratum config
# ---------------------------------------------------------------------------
detect_lan_ip() {
  local ip=""
  if [[ -n "$MARSX_STRATUM_BIND" ]]; then
    printf '%s' "$MARSX_STRATUM_BIND"
    return 0
  fi
  if have_cmd ip; then
    ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{
      for (i = 1; i <= NF; i++) if ($i == "src") { print $(i + 1); exit }
    }')"
  fi
  if [[ -z "$ip" ]] && have_cmd hostname; then
    ip="$(hostname -I 2>/dev/null | awk '{ print $1 }')"
  fi
  if [[ -z "$ip" ]]; then
    ip="127.0.0.1"
  fi
  printf '%s' "$ip"
}

port_in_use() {
  local port="$1"
  python3 -c '
import socket, sys
port = int(sys.argv[1])
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.settimeout(0.4)
try:
    in_use = s.connect_ex(("127.0.0.1", port)) == 0
except OSError:
    in_use = False
finally:
    s.close()
sys.exit(0 if in_use else 1)
' "$port"
}

write_stratum_config() {
  local bind="$1"
  python3 - "$STRATUM_JSON" "$MARSX_RPC_HOST" "$MARSX_RPC_PORT" "$RPC_USER" "$RPC_PASSWORD" \
    "$PAYOUT_ADDRESS" "$bind" "$MARSX_STRATUM_PORT" "$MARSX_SHARE_DIFFICULTY" "$STRATUM_LOG" <<'PY'
import json, os, sys

path, rpc_host, rpc_port, rpc_user, rpc_password, payout, bind, port, difficulty, log_path = sys.argv[1:]
existing = {}
if os.path.isfile(path):
    try:
        with open(path, encoding="utf-8") as handle:
            loaded = json.load(handle)
        if isinstance(loaded, dict):
            existing = loaded
    except (OSError, json.JSONDecodeError):
        existing = {}

cfg = {
    "rpc_host": rpc_host,
    "rpc_port": int(rpc_port),
    "rpc_user": rpc_user,
    "rpc_password": rpc_password,
    "payout_address": payout,
    "stratum_bind": bind,
    "stratum_port": int(port),
    "share_difficulty": float(existing.get("share_difficulty", difficulty)),
    "log": existing.get("log", log_path),
}
# Preserve optional advanced keys the user may have added by hand.
for key in (
    "refresh_seconds",
    "miner_password",
    "debug",
    "payout_mode",
    "operator_fee_percent",
    "payout_window",
    "max_coinbase_outputs",
    "min_payout_satoshis",
):
    if key in existing:
        cfg[key] = existing[key]

tmp = path + ".tmp"
with open(tmp, "w", encoding="utf-8") as handle:
    json.dump(cfg, handle, indent=2)
    handle.write("\n")
os.chmod(tmp, 0o600)
os.replace(tmp, path)
os.chmod(path, 0o600)
PY
}

print_miner_summary() {
  local bind="$1"
  local url_host="$LAN_IP"
  # If we bound to a specific address, advertise that. Otherwise advertise
  # the detected LAN IP so an ASIC on the same network can reach us.
  if [[ "$bind" != "0.0.0.0" && "$bind" != "::" ]]; then
    url_host="$bind"
  fi

  cat <<EOF

============================================================
 MarsX solo mining is starting
============================================================
 Payout address : ${PAYOUT_ADDRESS}
 Stratum URL    : stratum+tcp://${url_host}:${MARSX_STRATUM_PORT}
 Worker example : ${PAYOUT_ADDRESS}.bitaxe
 Password       : x
 Bind           : ${bind}:${MARSX_STRATUM_PORT}
 Config         : ${STRATUM_JSON}
============================================================

Enter these values in your Bitaxe / Antminer / SHA-256 ASIC UI
(Pool 1; leave other pools empty):

  URL       stratum+tcp://${url_host}:${MARSX_STRATUM_PORT}
  Worker    ${PAYOUT_ADDRESS}.s9a
  Password  x

The worker name is only a label in solo mode. Coins always go to
the payout address above. Use a different suffix (.s9a, .bitaxe)
for each miner.

Keep TCP ${MARSX_STRATUM_PORT} on your LAN only. Do not port-forward
it to the internet.

Press Ctrl+C to stop the Stratum bridge. marsxd will keep running.
Stop the node later with: ./marsx-cli stop

EOF
}

# ---------------------------------------------------------------------------
# Bridge process and signals
# ---------------------------------------------------------------------------
cleanup_bridge() {
  local pid="${STRATUM_PID:-}"
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    info ""
    info "Stopping Stratum bridge (pid ${pid})..."
    kill -TERM "$pid" 2>/dev/null || true
    local n=0
    while [[ "$n" -lt 10 ]]; do
      if ! kill -0 "$pid" 2>/dev/null; then
        break
      fi
      sleep 0.2
      n=$((n + 1))
    done
    if kill -0 "$pid" 2>/dev/null; then
      kill -KILL "$pid" 2>/dev/null || true
    fi
    wait "$pid" 2>/dev/null || true
  fi
  STRATUM_PID=""
}

on_signal() {
  cleanup_bridge
  info "Stratum bridge stopped. marsxd is still running."
  if [[ "$STARTED_DAEMON" -eq 1 ]]; then
    info "This helper started the node earlier in this run."
  fi
  info "Stop the node with: ./marsx-cli stop"
  exit 0
}

start_bridge() {
  local bind="$1"
  if port_in_use "$MARSX_STRATUM_PORT"; then
    die "TCP port ${MARSX_STRATUM_PORT} is already in use.
Stop the other process (for example: pkill -f marsx-stratum.py) and re-run."
  fi

  print_miner_summary "$bind"
  info "Starting marsx-stratum.py..."
  python3 "$STRATUM_PY" --config "$STRATUM_JSON" &
  STRATUM_PID=$!

  # If the bridge dies immediately (bad RPC, invalid address, bind error,
  # or getblocktemplate while the node is still in IBD), surface that
  # instead of waiting forever.
  local n=0
  while [[ "$n" -lt 15 ]]; do
    if ! kill -0 "$STRATUM_PID" 2>/dev/null; then
      wait "$STRATUM_PID" || true
      STRATUM_PID=""
      die "marsx-stratum.py exited at startup. Check the messages above and ${STRATUM_LOG}.
On mainnet the node must finish initial block download and have at least one peer before the bridge can get work."
    fi
    sleep 0.2
    n=$((n + 1))
  done

  wait "$STRATUM_PID"
  local status=$?
  STRATUM_PID=""
  return "$status"
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
main() {
  parse_args "$@"
  resolve_script_dir

  MARSXD="${SCRIPT_DIR}/marsxd"
  MARSX_CLI="${SCRIPT_DIR}/marsx-cli"
  STRATUM_PY="${SCRIPT_DIR}/marsx-stratum.py"
  STRATUM_JSON="${SCRIPT_DIR}/marsx-stratum.json"
  STRATUM_LOG="${SCRIPT_DIR}/marsx-stratum.log"
  CONF_FILE="${MARSX_DATADIR}/marsx.conf"

  trap on_signal INT TERM

  info "MarsX solo-mining helper"
  info "Node directory : ${SCRIPT_DIR}"
  info "Data directory : ${MARSX_DATADIR}"
  info ""

  check_prerequisites
  ensure_rpc_credentials
  ensure_daemon
  wait_for_sync
  resolve_payout_address

  LAN_IP="$(detect_lan_ip)"
  local bind="${MARSX_STRATUM_BIND:-$LAN_IP}"
  write_stratum_config "$bind"
  start_bridge "$bind"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
