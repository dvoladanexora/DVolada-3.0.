# Dvolada Android native pilot — QA only
- Four isolated Flutter Android application IDs; no embedded WebView or browser route for the native screens.
- Visual changes: adaptive system chrome, responsive layouts, large-screen constraints and collapsible bottom navigation.
- The native notification bridge uses OneSignal QA's server-issued verified identity, role-specific authorization, explicit Android permission and persistent first-time-only customer onboarding. No REST key/JWT is stored in the repository. Logout opts out and clears the local subscription binding. No background application polling.
- Operations refreshes orders while the app is foregrounded; active view 15s, idle/error 60s, control 45s, menu/history manual, non-overlapping. Capabilities are fetched only on explicit navigation/actions or initial load.
- Release gates: verify the four isolated pilot application IDs' Firebase Android registration in the QA project; confirm native delivery while locked, sound and muted-channel behavior, account switching/logout, permission denial and first-run onboarding, all on real phones.
- The native CI builds isolated unsigned arm64 release artifacts, not installation packages. A stable pilot signing key and original signing certificate for a separately approved upgrade/migration must be secured before distribution; no signing key is committed.
- Native feature parity with existing web apps has not been certified. Complete flows such as restaurant menu management/cashier, courier GPS and Control administration still require parity tests/implementation. No production deployment implied.
- Verify web/PWA separate QA branch in phone, tablet and desktop viewports, light/dark, long data, keyboard, navigation and modal paths before promoting.
