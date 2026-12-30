#!/usr/bin/env bash
# Obtain a fresh Gramps Web API access token for the current session.
#
# Usage:
#   export ACCESS_TOKEN="$(./gramps_auth.sh)"
#
# - If refresh_token.txt exists, it is used to get a new access token (valid 15 min).
# - If it does not exist, the script asks for a username and password (humans only),
#   logs in, saves the refresh token to refresh_token.txt (mode 600), then continues.
#   Credentials can also be given via GRAMPS_USERNAME / GRAMPS_PASSWORD.
#
# Only the access token is written to stdout; all messages go to stderr.
# This script only obtains tokens and never changes any data.
#
# Env overrides: GRAMPS_URL, REFRESH_TOKEN_FILE

set -euo pipefail

GRAMPS_URL="${GRAMPS_URL:-http://192.168.1.253:5000}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REFRESH_TOKEN_FILE="${REFRESH_TOKEN_FILE:-$SCRIPT_DIR/refresh_token.txt}"

err() { printf '%s\n' "$*" >&2; }

for cmd in curl jq; do
  command -v "$cmd" >/dev/null || { err "Error: '$cmd' is required."; exit 1; }
done

# POST to an endpoint; prints the body on HTTP 200, otherwise reports and fails.
post() {
  local url="$1"; shift
  local resp code body
  resp="$(curl -sS -m 15 -w '\n%{http_code}' -X POST "$@" "$url")" || {
    err "Error: cannot reach $url"; return 1; }
  code="${resp##*$'\n'}"
  body="${resp%$'\n'*}"
  if [[ "$code" == "429" ]]; then
    err "Error: rate limited by the server (HTTP 429). Wait a minute and try again."
    exit 1
  elif [[ "$code" != "200" ]]; then
    err "Error: $url returned HTTP $code"
    return 1
  fi
  printf '%s' "$body"
}

login() {
  local user="${GRAMPS_USERNAME:-}" pass="${GRAMPS_PASSWORD:-}"
  if [[ -z "$user" || -z "$pass" ]]; then
    if ! { : </dev/tty; } 2>/dev/null; then
      err "Error: $REFRESH_TOKEN_FILE not found and no terminal for login."
      err "Ask the human to provide a refresh token."
      exit 1
    fi
    [[ -n "$user" ]] || { printf 'Gramps Web username: ' >/dev/tty; read -r user </dev/tty; }
    [[ -n "$pass" ]] || { printf 'Password: ' >/dev/tty; read -rs pass </dev/tty; printf '\n' >/dev/tty; }
  fi

  local body refresh
  body="$(post "$GRAMPS_URL/api/token/" \
    -H 'Content-Type: application/json' \
    -d "$(jq -n --arg u "$user" --arg p "$pass" '{username: $u, password: $p}')")" || {
    err "Login failed (wrong username/password?)."; exit 1; }

  refresh="$(jq -r '.refresh_token // empty' <<<"$body")"
  [[ -n "$refresh" ]] || { err "Error: no refresh_token in login response."; exit 1; }

  (umask 077 && printf '%s\n' "$refresh" > "$REFRESH_TOKEN_FILE")
  err "Saved refresh token to $REFRESH_TOKEN_FILE"
}

[[ -s "$REFRESH_TOKEN_FILE" ]] || login

refresh="$(tr -d '[:space:]' < "$REFRESH_TOKEN_FILE")"
body="$(post "$GRAMPS_URL/api/token/refresh/" -H "Authorization: Bearer $refresh")" || {
  err "Refreshing failed. The refresh token may be revoked or invalid."
  err "Delete $REFRESH_TOKEN_FILE and log in again (humans), or ask the human for a new one (agents)."
  exit 1
}

access="$(jq -r '.access_token // empty' <<<"$body")"
[[ -n "$access" ]] || { err "Error: no access_token in refresh response."; exit 1; }

err "Access token obtained (valid 15 minutes)."
printf '%s\n' "$access"
