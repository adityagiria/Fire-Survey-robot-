#!/usr/bin/env bash
# Runs the rover firmware's command/watchdog/obstacle logic on this computer with simulated pins and clock.
# Needs only g++. Usage: firmware/test/run.sh
set -euo pipefail
cd "$(dirname "$0")"
out="$(mktemp -d)"
g++ -std=c++17 -I. -Wall -o "$out/fwtest" test.cpp
"$out/fwtest"
