#!/usr/bin/env bash
# Remove the demo of a line (its containers, its network, its files):   bash .github/scripts/remove-demo.sh <line>
set -uo pipefail
LINE="${1:-0.65.8}"
case "${LINE}" in 0.65.8|0.64.10) ;; *) echo "No line ${LINE}: the demo has 0.65.8 and 0.64.10." ; exit 1 ;; esac
ROOT="$(cd "$(dirname "$0")/../.." && pwd)" ; TAG="${LINE//./-}" ; NAME="metabase-steps-${TAG}"
docker rm -f "${NAME}" "${NAME}-db" > /dev/null 2>&1 ; docker network rm "${NAME}-net" > /dev/null 2>&1
rm -rf "${ROOT}/demo-app/${TAG}"
echo "The demo of the business-intelligence app ${LINE} is removed."
