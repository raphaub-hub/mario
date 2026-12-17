#!/usr/bin/env bash
set -euo pipefail

salle="${1:-accueil}"
case "$salle" in
  accueil|1|2|3|4|course|chateau|ville|arene) ;;
  *) printf 'Usage : %s [accueil|1|2|3|4]\n' "$0" >&2; exit 2 ;;
esac
dossier="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
if command -v chromium >/dev/null; then
  navigateur=chromium
elif command -v chromium-browser >/dev/null; then
  navigateur=chromium-browser
else
  printf '%s\n' 'Chromium est introuvable. Lancez ce script depuis Raspberry Pi OS Desktop avec Chromium.' >&2
  exit 1
fi
if ! command -v python3 >/dev/null; then
  printf '%s\n' 'Python 3 est requis pour construire le lien local.' >&2
  exit 1
fi
url="$(python3 -c 'from pathlib import Path; import sys; print(Path(sys.argv[1]).as_uri())' "$dossier/index.html")"
if [[ "$salle" != accueil ]]; then
  url="$url?salle=$salle"
fi
profil="${XDG_STATE_HOME:-$HOME/.local/state}/operation-mica/$salle"
exec "$navigateur" --user-data-dir="$profil" --no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required --kiosk "$url"
