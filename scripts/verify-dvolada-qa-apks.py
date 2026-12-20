"""Validate Dvolada QA 1.0.9 with the new Nexora test certificate. Clean installation required after 1.0.8."""
import hashlib, json, os, re, subprocess, sys
from pathlib import Path

PACKAGES = {
    "hn.nexora.dvolada.cliente.pruebas": "Cliente",
    "hn.nexora.dvolada.restaurantes.pruebas": "Restaurantes",
    "hn.nexora.dvolada.repartidores.pruebas": "Repartidores",
    "hn.nexora.dvoladacontrol": "Control",
}
CERT = "39f489eac6d8116b4e72d9ef3f6821494f9c8869c4c297c0106787e9ea6f178e"
tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0"
source = Path(sys.argv[1])
out = Path(sys.argv[2])
validated = {}
def run(tool, *args):
    return subprocess.check_output([str(tools / tool), *map(str, args)], text=True)
for apk in sorted(source.rglob("*.apk")):
    info = run("aapt", "dump", "badging", apk)
    match = re.search(r"package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'", info)
    if not match:
        raise SystemExit(f"Manifest unreadable: {apk.name}")
    package, code, version = match.groups()
    if package not in PACKAGES or package in validated or (code, version) != ("10", "1.0.9") or "application-debuggable" in info:
        raise SystemExit(f"Wrong or duplicate package/version: {apk.name}")
    certs = re.findall(r"certificate SHA-256 digest: ([a-fA-F0-9]+)", run("apksigner", "verify", "--verbose", "--print-certs", apk))
    if [x.lower() for x in certs] != [CERT]:
        raise SystemExit(f"Unexpected QA signing certificate: {package}")
    run("zipalign", "-c", "-P", "16", "4", apk)
    validated[package] = apk
if set(validated) != set(PACKAGES):
    raise SystemExit("Expected exactly four validated APK packages")
out.mkdir(parents=True, exist_ok=False)
report = []
for package, apk in validated.items():
    name = f"Dvolada-{PACKAGES[package]}-1.0.9-pruebas.apk"
    data = apk.read_bytes()
    (out / name).write_bytes(data)
    report.append({"package": package, "versionName": "1.0.9", "versionCode": 10, "certificate": CERT, "file": name, "sha256": hashlib.sha256(data).hexdigest()})
(out / "Verificacion-APK-1.0.9.json").write_text(json.dumps(report, indent=2) + "\n")
(out / "SHA256SUMS.txt").write_text("".join(f"{x['sha256']}  {x['file']}\n" for x in report))
print("Verified four APKs: version, packages, signature, alignment and SHA-256.")
