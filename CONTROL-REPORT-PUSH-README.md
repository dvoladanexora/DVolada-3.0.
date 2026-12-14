# Dvolada Control report push — QA only
Baseline for native files: Work commit d1fc4fdf44694ed2d61d9afced103ef6e4836a85.
Backend test base: combined Pruebas location/reports preview 3710a2bacb8301d616edeed130031d36c5dc728b.

2026-12-14 continuation (Pruebas only):
- Registered hn.nexora.dvoladacontrol in dvolada-pruebas. Firebase app ID:
  1:983581976667:android:f50061d76b9fec7762377e.
- Created the approved OneSignal QA REST key and stored it only in the
  QA_ONESIGNAL_REST_API_KEY secret of dvolada-qa. Never include its value here.
- Applied migration 0045 and wrapped the current live QA worker without
  rebuilding its published UI, preserving the transparent logos and report bell.
  QA_CONTROL_REPORT_PUSH_ENABLED is now true for the authorized physical-phone
  pilot. Order push and the other three APKs are unchanged.
- Added the Control-only Fallos de apps channel (sound, vibration, high importance,
  private lockscreen visibility). Provider payload selects that existing channel,
  Android only, generic content, and the report UUID for idempotency.
- Final Control-only compilation passed using the public client configuration
  supplied by the owner. Google Services resources in the signed APK match the
  registered Control Firebase app, project and sender ID. The signing certificate
  matches Control 1.0.3. Release assembly requires DVOLADA_FIREBASE_CLIENT_CONFIG.
  APK SHA256: f4944847e0df94beadae58da6ad9468ca9d750df828273ba01d46cd28e40e2bc.
  Package hn.nexora.dvoladacontrol; version 1.0.6, code 7. Original icon pixels
  and logo bytes verified unchanged; APK signature and zip alignment verified.
- Signing certificate SHA256 (unchanged):
  f882972a4fc3884f0096f3b3b68657778a9267274455fe627efdb906c2ee2add.
- Backend: 75 passing; adapter: 8 passing. No real Android phone was available.
  Background delivery, sound once, locked-screen privacy, tapping the report,
  logout/re-pairing and session expiry remain physical-device acceptance checks.

The package script accepts the original Work wrapper or its reviewed transparent
logo wrapper. It appends Control behavior outside the existing live entry and
emits a small .adapter.mjs for remote hash-checked uploads without replacing
concurrent QA changes. Always fetch a fresh live source before packaging.

Integrate the additive migration, server module, staging adapter, packager and native UI shim
on top of the preserved Work package-native-push-worker output. The adapter requires the
exact v1.0.5 Work wrapper marker and rewrites only Control 1.0.6's HTML to serve its pairing
endpoint and optional push UI, preserving old Control, the three order APKs and browser
routes. Run the backend test and the package smoke before upload. Keep feature flag off
until credentials and an authorized physical APK test are ready; require existing QA host,
Google-admin restriction, QA OneSignal identity verification/signing and QA REST key. Do
not use another environment's OneSignal identifiers, signing credentials or database.

Run Android preparation and use assembleControlRelease only after registering the unchanged
Control package (hn.nexora.dvoladacontrol) in the Dvolada Pruebas Firebase project; point
DVOLADA_FIREBASE_CLIENT_CONFIG to the public client configuration that includes it. Production
signing credentials must be provided by their approved owner outside the repo; the Control
Gradle flavor uses DVOLADA_CONTROL_KEYSTORE and DVOLADA_CONTROL_KEY_PASSWORD. Verify
the signing certificate fingerprint against the installed Control application before offering an
upgrade. The native candidate is not a compiled or signed APK. Confirm browser and Android
both show the new report; additionally verify one foreground/background/lock-screen push,
one receipt on replay, no cross-role delivery, logout and expired paired session, and tapping
a notification navigates to the validated ID; never include reporter information or details
in the provider payload. Existing reports are not notified retroactively.

Opt-in lives under Control > Mi acceso, not the shared browser. Pairing still expires after
8 hours; the operator confirms push consent again in a new session. The outbox retries
with same report UUID as provider idempotency key. It sends only for currently valid enrolled
native sessions for allowed active Control admins; old and revoked aliases are excluded.
