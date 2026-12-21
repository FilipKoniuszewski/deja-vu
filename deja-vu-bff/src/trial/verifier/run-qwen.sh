#!/bin/bash
# Single local run. Reuse the same output directory to resume finished batches.
set -eu
umask 077
cd "$(dirname "$0")"
root="$HOME/Library/Application Support/DejaVuTrials/qwen4"
output="${1:?Pass an absolute output directory}"
export PYTHONDONTWRITEBYTECODE=1
for attempt in {1..48}; do
  if ! pmset -g batt | grep -q 'AC Power'; then
    echo "$(date) Waiting for AC power"
  elif [[ $(sysctl -n kern.memorystatus_vm_pressure_level) -gt 2 ]]; then
    echo "$(date) Waiting for memory pressure to drop"
  else
    echo "$(date) Starting attempt $attempt"
    status=0
    taskpolicy -b "$root/venv/bin/python" -u qwen.py "$root" "$output" "${@:2}" || status=$?
    if [[ $status != 75 ]]; then exit "$status"; fi
  fi
  sleep 300
done
exit 75
