#!/usr/bin/env python3
"""Build three signed online role APKs without writing private keys to the repo."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlparse
from xml.sax.saxutils import escape
import zipfile

parser = argparse.ArgumentParser(description=__doc__)
for option in ['build-tools', 'android-jar', 'ecj', 'keystore', 'out-dir']:
    parser.add_argument('--' + option, required=True)
parser.add_argument('--key-alias', default='control')
parser.add_argument('--role', choices=['all', 'customer', 'restaurant', 'courier'], default='all')
args = parser.parse_args()
if not os.environ.get('DVOLADA_ANDROID_KEY_PASSWORD'):
    parser.error('Set DVOLADA_ANDROID_KEY_PASSWORD for the existing private signing key.')

root = Path(__file__).resolve().parent
tools = Path(args.build_tools).resolve()
android = Path(args.android_jar).resolve()
out = Path(args.out_dir).resolve()
out.mkdir(parents=True, exist_ok=True)
origin = 'https://dvolada-qa.dvoladanexora.workers.dev'
apps = json.loads((root / 'apps.json').read_text())

def run(*cmd):
    subprocess.run([str(part) for part in cmd], check=True)

for app in apps:
    if args.role != 'all' and args.role != app['role']:
        continue
    url = origin + app['path'] + '?native=1.0.4'
    assert urlparse(url).scheme == 'https' and urlparse(url).hostname == urlparse(origin).hostname
    work = out / 'android-build' / app['slug']
    if work.exists():
        shutil.rmtree(work)
    for directory in ['classes', 'dex', 'res/drawable-nodpi', 'src']:
        (work / directory).mkdir(parents=True, exist_ok=True)
    values = {'NAME': app['name'], 'DESCRIPTION': app['description'], 'COLOR': app['color'], 'START_URL': url, 'ROLE': app['role']}
    source = 'package hn.nexora.dvolada.mobile;\nfinal class AppConfig {\n'
    source += '\n'.join(' static final String ' + key + '=' + json.dumps(value, ensure_ascii=True) + ';' for key, value in values.items())
    (work / 'src/AppConfig.java').write_text(source + '\n}\n')
    # Package the existing original Dvolada mark without redrawing it.
    shutil.copyfile(root.parent / ('public/branding/v1.0.2/' + app['role'] + '-icon.png'), work / 'res/drawable-nodpi/app_icon.png')
    manifest = '''<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="%s" android:versionCode="5" android:versionName="1.0.4">
 <uses-sdk android:minSdkVersion="23" android:targetSdkVersion="36"/>
 <uses-permission android:name="android.permission.INTERNET"/>
 <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
 <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/><uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/><queries><package android:name="com.whatsapp"/><package android:name="com.whatsapp.w4b"/></queries>
 <application android:label="%s (Pruebas)" android:icon="@drawable/app_icon" android:roundIcon="@drawable/app_icon" android:theme="@android:style/Theme.Material.Light.NoActionBar" android:enableOnBackInvokedCallback="false" android:allowBackup="false" android:usesCleartextTraffic="false" android:debuggable="false" android:supportsRtl="true">
  <activity android:name="hn.nexora.dvolada.mobile.MainActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity>
 </application>
</manifest>''' % (app['package'], escape(app['name']))
    (work / 'AndroidManifest.xml').write_text(manifest)
    run('java', '-jar', args.ecj, '-source', '1.8', '-target', '1.8', '-proc:none', '-bootclasspath', android, '-d', work / 'classes', root / 'MainActivity.java', work / 'src/AppConfig.java', *sorted((root.parent / 'android-shared/src').glob('**/*.java')))
    run('java', '-cp', tools / 'lib/d8.jar', 'com.android.tools.r8.D8', '--lib', android, '--min-api', '23', '--output', work / 'dex', *sorted((work / 'classes').glob('**/*.class')))
    run(tools / 'aapt2', 'compile', '--dir', work / 'res', '-o', work / 'resources.zip')
    unsigned = work / 'unsigned.apk'
    run(tools / 'aapt2', 'link', '-o', unsigned, '-I', android, '--manifest', work / 'AndroidManifest.xml', work / 'resources.zip')
    with zipfile.ZipFile(unsigned, 'a', compression=zipfile.ZIP_DEFLATED) as archive:
        archive.write(work / 'dex/classes.dex', 'classes.dex')
        archive.write(root.parent / ('public/branding/v1.0.2/' + app['role'] + '-logo.png'), 'assets/app_logo.png')
    aligned = work / 'aligned.apk'
    run(tools / 'zipalign', '-f', '-P', '16', '4', unsigned, aligned)
    apk = out / ('Dvolada-' + app['file'] + '-1.0.4-pruebas.apk')
    run('java', '-jar', tools / 'lib/apksigner.jar', 'sign', '--ks', args.keystore, '--ks-key-alias', args.key_alias, '--ks-pass', 'env:DVOLADA_ANDROID_KEY_PASSWORD', '--key-pass', 'env:DVOLADA_ANDROID_KEY_PASSWORD', '--out', apk, aligned)
    run('java', '-jar', tools / 'lib/apksigner.jar', 'verify', '--verbose', '--print-certs', apk)
    run(tools / 'zipalign', '-c', '-P', '16', '4', apk)
    print('BUILT', apk, flush=True)
