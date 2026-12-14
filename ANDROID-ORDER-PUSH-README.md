# Android order push — Pruebas only

Branch: qa/dvolada-order-push-20261214. Baseline: d1fc4fdf44694ed2d61d9afced103ef6e4836a85.

Customer, restaurant and courier APKs are 1.0.6, code 7, with unchanged application IDs and original signing certificate. Each includes its registered Firebase client configuration, the original icon/logo, and Android channel Pedidos (dvolada-orders-v1, high importance, default notification sound, vibration, private lockscreen visibility).

The additive qa-android-order-push adapter wraps the CURRENT downloaded QA Worker entry, preserving Control 1.0.6, the bell, storefront updates and all bindings/secrets. It delegates only public-role 1.0.6 user agents through the published 1.0.5 native UI/identity adapter. Browser and Control user agents are untouched. It suppresses the legacy order drainer to ensure only one implementation sends, retaining Control's separate report drainer.

QA_ORDER_PUSH_ENABLED=true only on dvolada-qa. QA_PUSH_ALLOWED remains unset/disabled: this pilot targets Android, not browser subscriptions. Existing secret QA_ONESIGNAL_REST_API_KEY is reused server-side. No keys are embedded in client JS or APKs. The 28 old queued events were marked skipped before first activation, without notifying them retroactively.

Delivery mapping: newly created order -> active owner/manager/kitchen members of that restaurant; courier assignment offer -> currently assigned active courier; order status changes -> order customer. Aliases include role and authenticated user UUID, with signed OneSignal identity. Replaced/rejected courier offers are excluded. The provider payload contains generic text, no reporter/customer details, and a stable idempotency key for retry deduplication. Notification tap loads the authenticated app's own entry; arbitrary notification URLs are ignored.

75 backend tests and 16 native/helper/adapter tests passed. Each APK passed signature comparison against 1.0.5, package/version/Firebase resource checks, zip alignment, and pixel/byte checks of original icon and logo. Only customer/restaurant/courier release variants were assembled. Control APK and Oficial were not changed.

Use scripts/package-android-order-push.mjs with a fresh downloaded QA source. It preserves the single final export expression and appends a small adapter. Check both source and output hashes before upload; abort and repackage if live source changes. Never deploy the old baseline UI over newer QA changes.

Phone pilot remains PENDING: install over previous APKs, sign in separately, activate Android notifications in each panel, and permit them. With target phone locked and app in background, use another device to create order, change status and offer assignment; confirm sound once, correct recipient and tap opening the correct app. Test logout/account switches and replaced assignments. No real push receipt on a physical phone has been verified; do not label this proven until received. Do not force-stop apps during the background test.
