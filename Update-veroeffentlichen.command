#!/bin/zsh
# Veröffentlicht per Doppelklick ein Update der Abnehm-App.
# Die App holt es sich beim nächsten Öffnen von selbst – ohne neue APK.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"

echo "Abnehm-App: Update veröffentlichen"
echo "=================================="
echo
echo "Was ist neu? Pro Zeile eine Neuerung, leere Zeile = fertig."
notes=()
while true; do
  read "line?• "
  [[ -z "$line" ]] && break
  notes+=("$line")
done
echo
npx tsc -b && npx vitest run --silent && node scripts/release.mjs "${notes[@]}"
status=$?
echo
if [ $status -eq 0 ]; then
  echo "Fertig. Die App spielt das Update beim nächsten Öffnen ein. Du kannst dieses Fenster schließen."
else
  echo "Das hat nicht geklappt. Die Meldungen oben sagen, woran es lag."
fi
read -k 1 "?Beliebige Taste drücken … "
exit $status
