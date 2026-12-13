#!/usr/bin/env python3
"""Build a dedicated Control APK from the Android SDK, ECJ and a private keystore.
Keys and passwords must stay outside this repository. No debug key is generated.
"""
import argparse,os,pathlib,shutil,subprocess,zipfile
p=argparse.ArgumentParser();p.add_argument('--build-tools',required=True);p.add_argument('--android-jar',required=True);p.add_argument('--ecj',required=True);p.add_argument('--keystore',required=True);p.add_argument('--alias',default='control');p.add_argument('--out',required=True);args=p.parse_args()
root=pathlib.Path(__file__).resolve().parent;out=pathlib.Path(args.out).resolve();work=out.parent/'control-build';work.mkdir(parents=True,exist_ok=True)
tools=pathlib.Path(args.build_tools).resolve();android=str(pathlib.Path(args.android_jar).resolve())
def run(*cmd):subprocess.run(list(map(str,cmd)),check=True)
classes=work/'classes';classes.mkdir(exist_ok=True);dex=work/'dex';dex.mkdir(exist_ok=True)
run('java','-jar',args.ecj,'-source','1.8','-target','1.8','-proc:none','-bootclasspath',android,'-d',classes,*root.glob('src/**/*.java'),*(root.parent/'android-shared/src').glob('**/*.java'))
run('java','-cp',tools/'lib/d8.jar','com.android.tools.r8.D8','--lib',android,'--min-api','23','--output',dex,*classes.glob('**/*.class'))
resource_dir=work/'res'/'drawable-nodpi';resource_dir.mkdir(parents=True,exist_ok=True)
shutil.copyfile(root.parent/'public/branding/v1.0.2/control-icon.png',resource_dir/'control_icon.png')
resources=work/'resources.zip';run(tools/'aapt2','compile','--dir',work/'res','-o',resources)
unsigned=work/'unsigned.apk';run(tools/'aapt2','link','-o',unsigned,'-I',android,'--manifest',root/'AndroidManifest.xml',resources)
with zipfile.ZipFile(unsigned,'a',compression=zipfile.ZIP_DEFLATED) as z:
 z.write(dex/'classes.dex','classes.dex')
 z.write(root.parent/'public/branding/v1.0.2/control-logo.png','assets/app_logo.png')
aligned=work/'aligned.apk';run(tools/'zipalign','-f','-P','16','4',unsigned,aligned)
run('java','-jar',tools/'lib/apksigner.jar','sign','--ks',args.keystore,'--ks-key-alias',args.alias,'--ks-pass','env:DVOLADA_CONTROL_KEY_PASSWORD','--key-pass','env:DVOLADA_CONTROL_KEY_PASSWORD','--out',out,aligned)
run('java','-jar',tools/'lib/apksigner.jar','verify','--verbose','--print-certs',out)
run(tools/'zipalign','-c','-P','16','4',out)
print(out)
