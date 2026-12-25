#!/usr/bin/env bash
# Rebuild downloads/marsx-linux-x86_64.tar.gz from the current archive plus
# the helper script and README in this directory.
#
# Does not upload a GitHub Release. After packing, update
# downloads/SHA256SUMS.txt and mining.html with the new SHA-256, then publish
# the tarball to the node-linux release only after review.
set -euo pipefail

ROOT="$(cd -P "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PACKAGING="${ROOT}/packaging"
SRC_TARBALL="${ROOT}/downloads/marsx-linux-x86_64.tar.gz"
OUT_TARBALL="${1:-${SRC_TARBALL}}"
WORKDIR="$(mktemp -d "${TMPDIR:-/tmp}/marsx-pack.XXXXXX")"

cleanup() {
  rm -rf "$WORKDIR"
}
trap cleanup EXIT

if [[ ! -f "$SRC_TARBALL" ]]; then
  printf 'error: missing source tarball: %s\n' "$SRC_TARBALL" >&2
  exit 1
fi
if [[ ! -f "${PACKAGING}/start-miner.sh" || ! -f "${PACKAGING}/README.txt" ]]; then
  printf 'error: packaging/start-miner.sh and packaging/README.txt are required\n' >&2
  exit 1
fi

tar -xzf "$SRC_TARBALL" -C "$WORKDIR"
DEST="${WORKDIR}/marsx-linux-x86_64"
if [[ ! -d "$DEST" ]]; then
  printf 'error: archive did not contain marsx-linux-x86_64/\n' >&2
  exit 1
fi

install -m 0755 "${PACKAGING}/start-miner.sh" "${DEST}/start-miner.sh"
install -m 0644 "${PACKAGING}/README.txt" "${DEST}/README.txt"

# Keep binaries executable even if a previous unpack lost the mode bits.
chmod 0755 "${DEST}/marsxd" "${DEST}/marsx-cli" "${DEST}/marsx-stratum.py" "${DEST}/start-miner.sh"
chmod 0644 "${DEST}/README.txt"

# Deterministic-ish gzip: use tar from the extracted tree.
tar -C "$WORKDIR" -czf "$OUT_TARBALL" marsx-linux-x86_64

printf 'Wrote %s\n' "$OUT_TARBALL"
printf 'SHA-256: '
sha256sum "$OUT_TARBALL"
printf '\nNext:\n'
printf '  sha256sum %s > %s/downloads/SHA256SUMS.txt\n' "$OUT_TARBALL" "$ROOT"
printf '  Then edit SHA256SUMS.txt so the filename column is marsx-linux-x86_64.tar.gz\n'
printf '  Update the checksum shown in mining.html to match.\n'
printf '  After review, replace the GitHub Release asset. Do not publish from this script.\n'
