#!/usr/bin/env bash
# Read-only QA gate. Does not start, reset, change or unlock the emulator.
set -euo pipefail
adb_bin="${ADB:-${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb}"
serial="${1:-emulator-5554}"
adb() { "$adb_bin" -s "$serial" "$@"; }
boot="$(adb shell getprop sys.boot_completed | tr -d '\r\n')"
sdk="$(adb shell getprop ro.build.version.sdk | tr -d '\r\n')"
service="$(adb shell service check car_service | tr -d '\r\n')"
printf 'Android SDK: %s\nBoot completed: %s\n%s\n' "$sdk" "$boot" "$service"
if [[ "$boot" != 1 || "$service" != 'Service car_service: found' ]]; then
  printf 'NOT READY: Wait for the vehicle service; do not bypass the app safety screen.\n' >&2
  exit 2
fi
printf 'READY for further manual QA (not a guarantee of signal, rendering or touch readiness).\n'
