#!/usr/bin/env bash
# Run only on a trusted Android build computer with vendor repositories allowed.
set -euo pipefail
cd "$(dirname "$0")/.."
test ! -e android || { echo "Android already exists; not overwriting"; exit 3; }
command -v flutter >/dev/null
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
flutter create --no-pub --platforms=android --project-name=dvolada_cliente --org=hn.nexora.dvolada "$tmp/stage"
python3 - "$tmp/stage/android" <<'PY'
import sys
from pathlib import Path
p=Path(sys.argv[1])
apk=p/'app/build.gradle.kts'
s=apk.read_text()
old='applicationId = "hn.nexora.dvolada.dvolada_cliente"'
assert s.count(old)==1,s
apk.write_text(s.replace(old,'applicationId = "hn.nexora.dvolada.cliente.flutterpilot"'))
manifest=p/'app/src/main/AndroidManifest.xml'
s=manifest.read_text()
assert s.count('android:label="dvolada_cliente"')==1
s=s.replace('<application','<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n    <application',1)
s=s.replace('android:label="dvolada_cliente"','android:label="Dvolada Cliente (Piloto)" android:allowBackup="false" android:usesCleartextTraffic="false"')
manifest.write_text(s)
PY
python3 ../native-platform/prepare_push.py customer "$tmp/stage/android"
cp -R "$tmp/stage/android" ./android
echo 'Scaffold prepared with isolated pilot ID. Test before compiling any APK.'
