#!/usr/bin/env python3
"""Prepare original brand resources; never handles server-side credentials."""
from pathlib import Path
import shutil
root = Path(__file__).resolve().parent
for role in ['customer','restaurant','courier','control']:
    target = root / 'app/src' / role
    (target / 'res/drawable-nodpi').mkdir(parents=True, exist_ok=True)
    (target / 'assets').mkdir(parents=True, exist_ok=True)
    original = root.parent / 'public/branding/v1.0.2'
    shutil.copyfile(original / (role + '-icon.png'), target / 'res/drawable-nodpi/app_icon.png')
    shutil.copyfile(original / (role + '-logo.png'), target / 'assets/app_logo.png')
print('Three original role icons and native logos prepared.')
