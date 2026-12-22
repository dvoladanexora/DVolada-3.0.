import sys, pathlib, shutil
role=sys.argv[1]
name={'restaurant':'Restaurantes','courier':'Repartidores','control':'Control'}[role]
base=pathlib.Path('android/app')
p=base/'build.gradle.kts'
s=p.read_text().replace('hn.nexora.dvolada.dvolada_cliente"','hn.nexora.dvolada.dvolada_cliente"')
import re
s,n=re.subn(r'applicationId = "[^"]+"','applicationId = "hn.nexora.dvolada.'+role+'.nativepilot"',s)
assert n==1
p.write_text(s.replace('signingConfig = signingConfigs.getByName("debug")',''))
m=base/'src/main/AndroidManifest.xml'
m.write_text(m.read_text().replace('<application','<uses-permission android:name="android.permission.INTERNET"/>\n    <application android:allowBackup="false" android:usesCleartextTraffic="false"',1).replace('android:label="dvolada_cliente"','android:label="Dvolada '+name+' (Piloto)"'))
if role=='courier':
 m.write_text(m.read_text().replace('<application','<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>\n    <application',1))
brand=pathlib.Path('../public/branding/v1.0.2')
for p in base.glob('src/main/res/mipmap-*/ic_launcher.png'):shutil.copyfile(brand/(role+'-icon.png'),p)
pathlib.Path('assets').mkdir(exist_ok=True)
shutil.copyfile(brand/(role+'-logo.png'),'assets/dvolada.png')

import subprocess
subprocess.run([sys.executable, "../native-platform/prepare_push.py", role, "android"], check=True)
