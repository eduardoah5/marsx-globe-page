#!/usr/bin/env bash
# Automated checks for packaging/start-miner.sh
# Uses mock marsxd / marsx-cli / marsx-stratum.py so the suite does not need
# a synced mainnet node.
set -euo pipefail

ROOT="$(cd -P "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_SRC="${ROOT}/packaging/start-miner.sh"
PASS=0
FAIL=0
WORKDIR=""

cleanup() {
  if [[ -n "${WORKDIR}" && -d "${WORKDIR}" ]]; then
    # Stop any mock daemon left behind by a test.
    if [[ -f "${WORKDIR}/home/.marsx/marsxd.pid" ]]; then
      pid="$(tr -d '[:space:]' < "${WORKDIR}/home/.marsx/marsxd.pid" || true)"
      if [[ "${pid}" =~ ^[0-9]+$ ]]; then
        kill "${pid}" 2>/dev/null || true
      fi
    fi
    rm -rf "${WORKDIR}"
  fi
}
trap cleanup EXIT

assert_eq() {
  local got="$1" want="$2" msg="$3"
  if [[ "$got" == "$want" ]]; then
    PASS=$((PASS + 1))
    printf 'ok  %s\n' "$msg"
  else
    FAIL=$((FAIL + 1))
    printf 'FAIL %s\n  got:  %s\n  want: %s\n' "$msg" "$got" "$want"
  fi
}

assert_contains() {
  local haystack="$1" needle="$2" msg="$3"
  if [[ "$haystack" == *"$needle"* ]]; then
    PASS=$((PASS + 1))
    printf 'ok  %s\n' "$msg"
  else
    FAIL=$((FAIL + 1))
    printf 'FAIL %s\n  missing: %s\n  in: %s\n' "$msg" "$needle" "$haystack"
  fi
}

assert_file_contains() {
  local file="$1" needle="$2" msg="$3"
  if [[ -f "$file" ]] && grep -Fq -- "$needle" "$file"; then
    PASS=$((PASS + 1))
    printf 'ok  %s\n' "$msg"
  else
    FAIL=$((FAIL + 1))
    printf 'FAIL %s\n  file %s missing %s\n' "$msg" "$file" "$needle"
  fi
}

assert_exit() {
  local want="$1" msg="$2"
  shift 2
  local got=0
  "$@" >/tmp/start-miner-test.out 2>/tmp/start-miner-test.err || got=$?
  if [[ "$got" -eq "$want" ]]; then
    PASS=$((PASS + 1))
    printf 'ok  %s\n' "$msg"
  else
    FAIL=$((FAIL + 1))
    printf 'FAIL %s\n  exit %s want %s\n  stdout: %s\n  stderr: %s\n' \
      "$msg" "$got" "$want" "$(cat /tmp/start-miner-test.out)" "$(cat /tmp/start-miner-test.err)"
  fi
}

stop_pid() {
  local pid="${1:-}"
  [[ "$pid" =~ ^[0-9]+$ ]] || return 0
  kill -TERM "$pid" 2>/dev/null || true
  local n=0
  while [[ "$n" -lt 20 ]] && kill -0 "$pid" 2>/dev/null; do
    sleep 0.1
    n=$((n + 1))
  done
  kill -KILL "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
}

setup_fixture() {
  if [[ -n "${WORKDIR}" && -d "${WORKDIR}" ]]; then
    if [[ -f "${WORKDIR}/home/.marsx/marsxd.pid" ]]; then
      stop_pid "$(tr -d '[:space:]' < "${WORKDIR}/home/.marsx/marsxd.pid" || true)"
    fi
    rm -rf "${WORKDIR}"
  fi
  WORKDIR="$(mktemp -d "${TMPDIR:-/tmp}/start-miner-test.XXXXXX")"
  mkdir -p "${WORKDIR}/node" "${WORKDIR}/home/.marsx" "${WORKDIR}/bin"
  cp "$SCRIPT_SRC" "${WORKDIR}/node/start-miner.sh"
  chmod 0755 "${WORKDIR}/node/start-miner.sh"

  cat > "${WORKDIR}/node/marsxd" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
datadir="${HOME}/.marsx"
rpcport=37420
daemon=0
for arg in "$@"; do
  case "$arg" in
    -datadir=*) datadir="${arg#-datadir=}" ;;
    -rpcport=*) rpcport="${arg#-rpcport=}" ;;
    -daemon) daemon=1 ;;
  esac
done
mkdir -p "$datadir"
if [[ -f "${datadir}/marsxd.pid" ]]; then
  pid="$(tr -d '[:space:]' < "${datadir}/marsxd.pid" || true)"
  if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
    echo "MarsX already running" >&2
    exit 1
  fi
fi
# Record whether RPC credentials were present at start.
if [[ -f "${datadir}/marsx.conf" ]] && grep -q '^rpcuser=' "${datadir}/marsx.conf"; then
  echo loaded > "${datadir}/rpc-loaded"
else
  echo missing > "${datadir}/rpc-loaded"
fi
echo "$rpcport" > "${datadir}/rpcport"
if [[ "$daemon" -eq 1 ]]; then
  sleep 3600 >/dev/null 2>&1 &
  echo $! > "${datadir}/marsxd.pid"
  echo "MarsX starting"
  exit 0
fi
echo $$ > "${datadir}/marsxd.pid"
wait
EOF

  cat > "${WORKDIR}/node/marsx-cli" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
datadir="${HOME}/.marsx"
rpcuser=""
rpcpassword=""
wallet=""
args=()
set +u
while [[ $# -gt 0 ]]; do
  case "$1" in
    -datadir=*) datadir="${1#-datadir=}"; shift ;;
    -rpcport=*) shift ;;
    -rpcuser=*) rpcuser="${1#-rpcuser=}"; shift ;;
    -rpcpassword=*) rpcpassword="${1#-rpcpassword=}"; shift ;;
    -rpcwallet=*) wallet="${1#-rpcwallet=}"; shift ;;
    *) args+=("$1"); shift ;;
  esac
done
cmd="${args[0]:-}"

pid=""
if [[ -f "${datadir}/marsxd.pid" ]]; then
  pid="$(tr -d '[:space:]' < "${datadir}/marsxd.pid" || true)"
fi
running=0
if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
  running=1
fi

if [[ "$cmd" != "stop" && "$running" -ne 1 ]]; then
  echo "error: timeout on transient error: Could not connect to the server 127.0.0.1:37420" >&2
  exit 1
fi

conf_user=""
conf_password=""
if [[ -f "${datadir}/marsx.conf" ]]; then
  conf_user="$(awk -F= '/^rpcuser=/{print $2}' "${datadir}/marsx.conf" | tail -n1)"
  conf_password="$(awk -F= '/^rpcpassword=/{print $2}' "${datadir}/marsx.conf" | tail -n1)"
fi

if [[ -n "$rpcuser" || -n "$rpcpassword" ]]; then
  loaded="$(cat "${datadir}/rpc-loaded" 2>/dev/null || echo missing)"
  if [[ "$loaded" != "loaded" || "$rpcuser" != "$conf_user" || "$rpcpassword" != "$conf_password" ]]; then
    echo "error: Authorization failed: Incorrect rpcuser or rpcpassword" >&2
    exit 1
  fi
fi

state="${datadir}/wallet-state"
mkdir -p "$state"
touch "${state}/loaded" "${state}/ondisk"

case "$cmd" in
  getblockchaininfo)
    ibd="${MOCK_IBD:-false}"
    cat <<JSON
{
  "chain": "main",
  "blocks": 1488,
  "headers": 1488,
  "verificationprogress": 1,
  "initialblockdownload": ${ibd}
}
JSON
    ;;
  getconnectioncount)
    echo 3
    ;;
  listwallets)
    python3 -c 'import json,sys; print(json.dumps([line.strip() for line in open(sys.argv[1]) if line.strip()]))' "${state}/loaded"
    ;;
  listwalletdir)
    python3 -c '
import json, sys
names = [line.strip() for line in open(sys.argv[1]) if line.strip()]
print(json.dumps({"wallets": [{"name": n} for n in names]}))
' "${state}/ondisk"
    ;;
  createwallet)
    name="${args[1]}"
    if grep -Fxq "$name" "${state}/ondisk"; then
      echo "Wallet ${name} already exists." >&2
      exit 1
    fi
    echo "$name" >> "${state}/ondisk"
    echo "$name" >> "${state}/loaded"
    printf '{"name":"%s"}\n' "$name"
    ;;
  loadwallet)
    name="${args[1]}"
    if ! grep -Fxq "$name" "${state}/ondisk"; then
      echo "Wallet ${name} not found." >&2
      exit 1
    fi
    if ! grep -Fxq "$name" "${state}/loaded"; then
      echo "$name" >> "${state}/loaded"
    fi
    printf '{"name":"%s"}\n' "$name"
    ;;
  getnewaddress)
    echo "marsx1qtestpayoutaddress00000000000000000002"
    ;;
  validateaddress)
    addr="${args[1]:-}"
    if [[ "$addr" == marsx1* ]]; then
      printf '{"isvalid":true,"address":"%s"}\n' "$addr"
    else
      printf '{"isvalid":false}\n'
    fi
    ;;
  stop)
    if [[ "$running" -eq 1 ]]; then
      kill "$pid" 2>/dev/null || true
      rm -f "${datadir}/marsxd.pid"
    fi
    echo "MarsX stopping"
    ;;
  *)
    echo "unknown mock command: $cmd" >&2
    exit 1
    ;;
esac
EOF

  cat > "${WORKDIR}/node/marsx-stratum.py" <<'EOF'
#!/usr/bin/env python3
import argparse, json, os, signal, sys, time
parser = argparse.ArgumentParser()
parser.add_argument("--config", required=True)
args = parser.parse_args()
with open(args.config, encoding="utf-8") as handle:
    cfg = json.load(handle)
print(
    "LISTEN stratum={}:{} difficulty={} mode=solo fee=0 auth=open rpc={} debug=no".format(
        cfg.get("stratum_bind", "0.0.0.0"),
        cfg.get("stratum_port", 3433),
        cfg.get("share_difficulty", 16384),
        cfg.get("rpc_port"),
    ),
    flush=True,
)
# Stay alive until SIGTERM/SIGINT so the helper can be interrupted.
stop = {"flag": False}

def _stop(signum, frame):
    stop["flag"] = True

signal.signal(signal.SIGTERM, _stop)
signal.signal(signal.SIGINT, _stop)
while not stop["flag"]:
    time.sleep(0.1)
sys.exit(0)
EOF

  chmod 0755 "${WORKDIR}/node/marsxd" "${WORKDIR}/node/marsx-cli" "${WORKDIR}/node/marsx-stratum.py"
}

run_helper() {
  # Usage: run_helper [args...]
  HOME="${WORKDIR}/home" \
  MARSX_SKIP_SYNC=1 \
  MARSX_STRATUM_PORT="${MARSX_STRATUM_PORT:-13433}" \
  MARSX_RPC_WAIT_SECONDS=10 \
  MARSX_SYNC_POLL_SECONDS=1 \
    "${WORKDIR}/node/start-miner.sh" "$@"
}

# ---------------------------------------------------------------------------
# Static checks
# ---------------------------------------------------------------------------
bash -n "$SCRIPT_SRC"
PASS=$((PASS + 1))
printf 'ok  bash -n start-miner.sh\n'

if command -v shellcheck >/dev/null 2>&1; then
  shellcheck -x "$SCRIPT_SRC"
  PASS=$((PASS + 1))
  printf 'ok  shellcheck start-miner.sh\n'
else
  printf 'skip shellcheck (not installed)\n'
fi

# ---------------------------------------------------------------------------
# --help and argument handling
# ---------------------------------------------------------------------------
setup_fixture
help_out="$("${WORKDIR}/node/start-miner.sh" --help)"
assert_contains "$help_out" "./start-miner.sh [payout-address]" "--help prints usage"

assert_exit 1 "unknown flag fails" \
  env HOME="${WORKDIR}/home" "${WORKDIR}/node/start-miner.sh" --not-a-real-flag

assert_exit 1 "extra positional argument fails" \
  env HOME="${WORKDIR}/home" "${WORKDIR}/node/start-miner.sh" marsx1aaa marsx1bbb

assert_exit 1 "--payout without a value fails" \
  env HOME="${WORKDIR}/home" "${WORKDIR}/node/start-miner.sh" --payout

# Source parse_args in a subshell to inspect the parsed payout address.
parsed="$(
  HOME="${WORKDIR}/home"
  # shellcheck disable=SC1090
  source "${WORKDIR}/node/start-miner.sh"
  parse_args --payout marsx1qfromflag
  printf '%s' "$MARSX_PAYOUT_ADDRESS"
)"
assert_eq "$parsed" "marsx1qfromflag" "--payout sets MARSX_PAYOUT_ADDRESS"

parsed="$(
  HOME="${WORKDIR}/home"
  # shellcheck disable=SC1090
  source "${WORKDIR}/node/start-miner.sh"
  parse_args marsx1qpositional
  printf '%s' "$MARSX_PAYOUT_ADDRESS"
)"
assert_eq "$parsed" "marsx1qpositional" "positional payout address is accepted"

parsed="$(
  HOME="${WORKDIR}/home"
  MARSX_PAYOUT_ADDRESS="marsx1qfromenv"
  # shellcheck disable=SC1090
  source "${WORKDIR}/node/start-miner.sh"
  parse_args
  printf '%s' "$MARSX_PAYOUT_ADDRESS"
)"
assert_eq "$parsed" "marsx1qfromenv" "environment payout address is kept when no CLI address is given"

# ---------------------------------------------------------------------------
# Missing prerequisites
# ---------------------------------------------------------------------------
setup_fixture
rm -f "${WORKDIR}/node/marsxd"
assert_exit 1 "missing marsxd fails" \
  env HOME="${WORKDIR}/home" "${WORKDIR}/node/start-miner.sh" --skip-sync
assert_contains "$(cat /tmp/start-miner-test.err)" "missing marsxd" "missing marsxd message is actionable"

setup_fixture
rm -f "${WORKDIR}/node/marsx-stratum.py"
assert_exit 1 "missing marsx-stratum.py fails" \
  env HOME="${WORKDIR}/home" "${WORKDIR}/node/start-miner.sh" --skip-sync

setup_fixture
# Hide python3 while leaving the rest of PATH intact.
mkdir -p "${WORKDIR}/nopython"
# Create a python3 that is not executable? Better: PATH with a stub dir first
# that does not include python3, plus copies of required tools.
for tool in bash env grep awk sed cat chmod mkdir mktemp rm mv tr tail wc seq sleep kill uname hostname date install python3; do
  :
done
# Build a PATH that contains every needed command except python3.
  needed=(bash env grep awk sed cat chmod mkdir mktemp rm mv cp tr tail wc seq sleep kill date uname hostname cut install openssl dirname readlink stat)
for tool in "${needed[@]}"; do
  src="$(command -v "$tool" || true)"
  if [[ -n "$src" ]]; then
    ln -sf "$src" "${WORKDIR}/nopython/${tool}"
  fi
done
# start-miner.sh uses /usr/bin/env bash via shebang; invoke with bash explicitly.
assert_exit 1 "missing python3 fails" \
  env HOME="${WORKDIR}/home" PATH="${WORKDIR}/nopython" \
    bash "${WORKDIR}/node/start-miner.sh" --skip-sync
assert_contains "$(cat /tmp/start-miner-test.err)" "python3 is required" "missing python3 message is actionable"

# ---------------------------------------------------------------------------
# Config generation and idempotency
# ---------------------------------------------------------------------------
setup_fixture
HOME="${WORKDIR}/home"
# shellcheck disable=SC1090
source "${WORKDIR}/node/start-miner.sh"
MARSX_DATADIR="${WORKDIR}/home/.marsx"
CONF_FILE="${MARSX_DATADIR}/marsx.conf"
ensure_rpc_credentials
assert_file_contains "$CONF_FILE" "rpcuser=" "generates rpcuser when marsx.conf is absent"
assert_file_contains "$CONF_FILE" "rpcpassword=" "generates rpcpassword when marsx.conf is absent"
mode="$(stat -c '%a' "$CONF_FILE")"
assert_eq "$mode" "600" "generated marsx.conf is chmod 600"
first_user="$(awk -F= '/^rpcuser=/{print $2}' "$CONF_FILE" | tail -n1)"
first_password="$(awk -F= '/^rpcpassword=/{print $2}' "$CONF_FILE" | tail -n1)"
ensure_rpc_credentials
second_user="$(awk -F= '/^rpcuser=/{print $2}' "$CONF_FILE" | tail -n1)"
second_password="$(awk -F= '/^rpcpassword=/{print $2}' "$CONF_FILE" | tail -n1)"
assert_eq "$second_user" "$first_user" "second run reuses generated rpcuser"
assert_eq "$second_password" "$first_password" "second run reuses generated rpcpassword"

setup_fixture
mkdir -p "${WORKDIR}/home/.marsx"
cat > "${WORKDIR}/home/.marsx/marsx.conf" <<'EOF'
# existing operator config
txindex=1
rpcuser=already-set
rpcpassword=keep-this-secret
listen=1
EOF
chmod 644 "${WORKDIR}/home/.marsx/marsx.conf"
HOME="${WORKDIR}/home"
# shellcheck disable=SC1090
source "${WORKDIR}/node/start-miner.sh"
MARSX_DATADIR="${WORKDIR}/home/.marsx"
CONF_FILE="${MARSX_DATADIR}/marsx.conf"
ensure_rpc_credentials
assert_eq "$RPC_USER" "already-set" "reuses existing rpcuser"
assert_eq "$RPC_PASSWORD" "keep-this-secret" "reuses existing rpcpassword"
assert_file_contains "$CONF_FILE" "txindex=1" "does not clobber unrelated marsx.conf keys"
assert_file_contains "$CONF_FILE" "listen=1" "preserves existing listen= setting"
# Must not append a second rpcuser line.
user_lines="$(grep -c '^rpcuser=' "$CONF_FILE")"
assert_eq "$user_lines" "1" "does not append a second rpcuser when credentials already exist"

setup_fixture
mkdir -p "${WORKDIR}/home/.marsx"
cat > "${WORKDIR}/home/.marsx/marsx.conf" <<'EOF'
rpcuser=only-user
EOF
HOME="${WORKDIR}/home"
# shellcheck disable=SC1090
source "${WORKDIR}/node/start-miner.sh"
MARSX_DATADIR="${WORKDIR}/home/.marsx"
CONF_FILE="${MARSX_DATADIR}/marsx.conf"
assert_exit 1 "partial RPC credentials fail instead of being overwritten" \
  bash -c 'source "$1"; MARSX_DATADIR="$2"; CONF_FILE="$2/marsx.conf"; ensure_rpc_credentials' \
  _ "${WORKDIR}/node/start-miner.sh" "${WORKDIR}/home/.marsx"
assert_file_contains "$CONF_FILE" "rpcuser=only-user" "partial config is left unchanged"

setup_fixture
mkdir -p "${WORKDIR}/home/.marsx"
cat > "${WORKDIR}/home/.marsx/marsx.conf" <<'EOF'
# comment
[test]
rpcuser=testnet-user
rpcpassword=testnet-password
[main]
foo=bar
EOF
HOME="${WORKDIR}/home"
# shellcheck disable=SC1090
source "${WORKDIR}/node/start-miner.sh"
MARSX_DATADIR="${WORKDIR}/home/.marsx"
CONF_FILE="${MARSX_DATADIR}/marsx.conf"
state="$(rpc_cred_state)"
assert_eq "$state" "missing" "testnet-section RPC credentials are ignored on mainnet"
ensure_rpc_credentials
assert_file_contains "$CONF_FILE" "foo=bar" "appending credentials keeps existing [main] keys"
main_user="$(
  # After generation, lookup should see the newly appended keys (no section).
  conf_get rpcuser "$CONF_FILE"
)"
if [[ "$main_user" == "testnet-user" ]]; then
  FAIL=$((FAIL + 1))
  printf 'FAIL generated credentials must not reuse the [test] rpcuser\n'
else
  PASS=$((PASS + 1))
  printf 'ok  generated credentials are distinct from the [test] section\n'
fi

# ---------------------------------------------------------------------------
# End-to-end helper with mocks: config, wallet, stratum summary, Ctrl+C
# ---------------------------------------------------------------------------
setup_fixture
out_file="${WORKDIR}/helper.out"
set +e
HOME="${WORKDIR}/home" \
MARSX_SKIP_SYNC=1 \
MARSX_STRATUM_PORT=13433 \
MARSX_RPC_WAIT_SECONDS=10 \
  "${WORKDIR}/node/start-miner.sh" >"$out_file" 2>&1 &
helper_pid=$!
set -e

# Wait until the helper prints the miner summary / starts the mock bridge.
ready=0
for _ in $(seq 1 50); do
  if grep -q 'Stratum URL' "$out_file" 2>/dev/null; then
    ready=1
    break
  fi
  if ! kill -0 "$helper_pid" 2>/dev/null; then
    break
  fi
  sleep 0.2
done
helper_out="$(cat "$out_file" 2>/dev/null || true)"
if [[ "$ready" -ne 1 ]]; then
  FAIL=$((FAIL + 1))
  printf 'FAIL helper did not reach the miner summary\n%s\n' "$helper_out"
else
  PASS=$((PASS + 1))
  printf 'ok  helper reaches the miner summary with mock binaries\n'
fi
assert_contains "$helper_out" "stratum+tcp://" "summary includes a stratum URL"
assert_contains "$helper_out" "marsx1qtestpayoutaddress00000000000000000002" "summary includes the generated payout address"
assert_file_contains "${WORKDIR}/home/.marsx/marsx.conf" "rpcuser=" "end-to-end run writes marsx.conf"
assert_file_contains "${WORKDIR}/node/marsx-stratum.json" "payout_address" "end-to-end run writes marsx-stratum.json"
json_mode="$(stat -c '%a' "${WORKDIR}/node/marsx-stratum.json")"
assert_eq "$json_mode" "600" "marsx-stratum.json is chmod 600"

# Idempotent restart: existing credentials and previous payout address stay put.
saved_user="$(awk -F= '/^rpcuser=/{print $2}' "${WORKDIR}/home/.marsx/marsx.conf" | tail -n1)"
# Background jobs in a non-interactive test shell ignore SIGINT, so stop with
# SIGTERM. The helper traps both INT and TERM. Interactive Ctrl+C still sends INT.
stop_pid "$helper_pid"

set +e
HOME="${WORKDIR}/home" \
MARSX_SKIP_SYNC=1 \
MARSX_STRATUM_PORT=13433 \
MARSX_RPC_WAIT_SECONDS=10 \
  "${WORKDIR}/node/start-miner.sh" >"$out_file" 2>&1 &
helper_pid=$!
set -e
ready=0
for _ in $(seq 1 50); do
  if grep -q 'Stratum URL' "$out_file" 2>/dev/null; then
    ready=1
    break
  fi
  sleep 0.2
done
helper_out="$(cat "$out_file" 2>/dev/null || true)"
assert_contains "$helper_out" "Reusing existing RPC credentials" "second run reuses marsx.conf credentials"
assert_contains "$helper_out" "Reusing payout address" "second run reuses the previous payout address"
reused_user="$(awk -F= '/^rpcuser=/{print $2}' "${WORKDIR}/home/.marsx/marsx.conf" | tail -n1)"
assert_eq "$reused_user" "$saved_user" "second run does not rotate rpcuser"
stop_pid "$helper_pid"

# Explicit payout address skips wallet generation.
setup_fixture
out_file="${WORKDIR}/helper.out"
set +e
HOME="${WORKDIR}/home" \
MARSX_SKIP_SYNC=1 \
MARSX_STRATUM_PORT=13434 \
MARSX_RPC_WAIT_SECONDS=10 \
  "${WORKDIR}/node/start-miner.sh" --payout marsx1qexplicitpayoutaddress000000000000001 \
  >"$out_file" 2>&1 &
helper_pid=$!
set -e
ready=0
for _ in $(seq 1 50); do
  if grep -q 'Stratum URL' "$out_file" 2>/dev/null; then
    ready=1
    break
  fi
  sleep 0.2
done
helper_out="$(cat "$out_file" 2>/dev/null || true)"
assert_contains "$helper_out" "marsx1qexplicitpayoutaddress000000000000001" "explicit --payout address is used"
if grep -q 'Creating wallet' "$out_file"; then
  FAIL=$((FAIL + 1))
  printf 'FAIL explicit payout should not create a wallet\n'
else
  PASS=$((PASS + 1))
  printf 'ok  explicit payout skips wallet creation\n'
fi
stop_pid "$helper_pid"

# Stopping the helper should leave marsxd running.
if [[ -f "${WORKDIR}/home/.marsx/marsxd.pid" ]]; then
  mock_pid="$(tr -d '[:space:]' < "${WORKDIR}/home/.marsx/marsxd.pid")"
  if kill -0 "$mock_pid" 2>/dev/null; then
    PASS=$((PASS + 1))
    printf 'ok  marsxd mock is still running after helper interrupt\n'
    kill "$mock_pid" 2>/dev/null || true
  else
    FAIL=$((FAIL + 1))
    printf 'FAIL marsxd mock was stopped by helper interrupt\n'
  fi
fi

printf '\n%d passed, %d failed\n' "$PASS" "$FAIL"
if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi
