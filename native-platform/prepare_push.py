from pathlib import Path
import sys, shutil
role=sys.argv[1]
base=Path(sys.argv[2]).resolve()/'app'
shared=Path(__file__).resolve().parent
assert role in ('customer','restaurant','courier','control')
p=base/'build.gradle.kts'
s=p.read_text()
for anchor in ['android {','defaultConfig {','compileOptions {']:
    assert s.count(anchor)==1, anchor
s=s.replace('android {','android {\n    buildFeatures { buildConfig = true }',1)
s=s.replace('defaultConfig {','defaultConfig {\n        buildConfigField("String", "ROLE", "\\"'+role+'\\"")\n        buildConfigField("String", "ONESIGNAL_APP_ID", "\\"c16481f6-d40e-4e07-bb2e-e8d9ebb406f2\\"")',1)
s=s.replace('compileOptions {','compileOptions {\n        isCoreLibraryDesugaringEnabled = true',1)
s=s.replace('minSdk = flutter.minSdkVersion','minSdk = maxOf(flutter.minSdkVersion, 23)')
s+='\ndependencies {\n    implementation("com.onesignal:core:5.11.1")\n    implementation("com.onesignal:notifications:5.11.1")\n    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")\n}\n'
p.write_text(s)
main=base/'src/main'
m=main/'AndroidManifest.xml'
s=m.read_text()
assert '${applicationName}' in s
s=s.replace('${applicationName}', '.PushApplication')
s=s.replace('<application','<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    <application',1)
s=s.replace('</application>','    <meta-data android:name="com.onesignal.suppressLaunchURLs" android:value="true"/>\n        <meta-data android:name="com.onesignal.NotificationServiceExtension" android:value="hn.nexora.dvolada.dvolada_cliente.OrderChirpExtension"/>\n    </application>',1)
m.write_text(s)
for old in main.glob('kotlin/**/MainActivity.kt'):
    old.unlink()
dest=main/'java/hn/nexora/dvolada/dvolada_cliente'
dest.mkdir(parents=True,exist_ok=True)
for name in ['MainActivity.java','PushApplication.java']:
    shutil.copyfile(shared/name,dest/name)
legacy=shared.parent/'mobile-push-android/app/src/main'
text=(legacy/'java/hn/nexora/dvolada/mobile/OrderChirpExtension.java').read_text()
(dest/'OrderChirpExtension.java').write_text(text.replace('package hn.nexora.dvolada.mobile;','package hn.nexora.dvolada.dvolada_cliente;'))
raw=main/'res/raw'
raw.mkdir(parents=True,exist_ok=True)
sounds=list((legacy/'res/raw').glob('dvolada_bip_bip.*'))
assert len(sounds)==1, 'Missing notification sound'
for sound in sounds:
    shutil.copyfile(sound,raw/sound.name)
