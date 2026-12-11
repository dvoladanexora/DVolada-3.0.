const fs=require('fs'),vm=require('vm'),assert=require('assert');const h=fs.readFileSync('app/src/main/assets/index.html','utf8');const blocks=[...h.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];assert(blocks.length>=2);for(const b of blocks)new vm.Script(b[1]);for(const name of ['startProductCamera','captureProductPhoto','pickProductPhoto','receiveDoviSpeech','speakDovi','writeDatabase'])assert(h.includes(name),name);console.log('JavaScript válido; controles de cámara, fotos, Dovi y guardado presentes');
for(const name of ['panelToggle','sidebarBackdrop','syncSidebar','closeMobileSidebar','dvolada-sidebar-collapsed'])assert(h.includes(name),name);console.log('Controles del panel lateral presentes');

for(const name of ['updatesPage','initializeUpdater','updateEvent','safeUpdate','rollbackSystemUpdate'])assert(h.includes(name),name);console.log('Actualizador presente');

for(const name of ['cloudPage','cloudLogin','cloudUpload','cloudDownload','cloudEvent','cloudMarkDirty'])assert(h.includes(name),name);console.log('Controles de Supabase presentes');

for(const name of ['requestScanCamera','configureScanFocus','applyScannedProductCode','scanProductImage','productBarcodeFile'])assert(h.includes(name),name);

for(const name of ['startNativeScan','receiveNativeBarcode','hasNativeScan'])assert(h.includes(name),name);

assert(h.includes('DvoladaAndroid.securitySettings()'));console.log('Acceso biométrico integrado en configuración');

for(const name of ['readLocalAccount','moduleAllowed','switchLocalAccount','adminOnly'])assert(h.includes(name),name);

for(const name of ['usersPage','shiftRequired','belongsToShift','shiftBanner','closedBy'])assert(h.includes(name),name);

for(const name of ['receiptLogo','THERMAL_PRINT_STYLE','receipt-total','voidReason'])assert(h.includes(name),name);

for(const name of ['doviCurrencyText','doviBusinessAnswer','askDoviGeneral','receiveDoviAI'])assert(h.includes(name),name);

for(const name of ['toggleDoviConversation','stopDoviConversation','doviVoiceFinished','receiveDoviNativeSpeech','listenDoviTurn','cleanDoviText'])assert(h.includes(name),name);

assert(h.includes('doviSuppressReply'));

for(const name of ['quickFloatToggle','quickFloatMenu','initializeQuickFloat','quickBounds','renderNetwork'])assert(h.includes(name),name);

for(const name of ['subscriptionPage','renderPayPal','paypalAction','receivePayPal'])assert(h.includes(name),name);

for(const name of ['embeddedNativeScan','syncNativeRapid','receiveRapidNativeCode','nativeRapidLifecycle','rapidCameraStart'])assert(h.includes(name),name);

for(const name of ['updateOverlay','maybeUpdatePopup','updatePopupAction','closeUpdatePopup'])assert(h.includes(name),name);

assert(h.includes('rapidScanBeep'));assert(h.includes('if(playSound)rapidBeep()'));

for(const name of ['manualMatches','addManualProduct','manualNoCode','Agregar manual','manualTotal'])assert(h.includes(name),name);

assert(h.includes('dvolada-brand-mark'));

for(const n of ['cashLockedPage','chooseCashEmployee','confirmCashClose','receiveCashAuth','closePasswordVerified','Vendedor'])assert(h.includes(n),n);

assert(h.includes('cashAuthPending'));assert(h.includes('cashOwn(cashCurrent())'));

for(const n of ['denominationCount','bankReconciliation','salePaymentPicker','viewCashArqueo'])assert(h.includes(n),n);

for(const n of ['orderReceiptPlan','orderReceivePanel','saveOrderReceive','previewOrderPdf','exportOrderPdf'])assert(h.includes(n),n);

for(const n of ['cloudCountdownText','cloudState.autoNative','Próximo respaldo'])assert(h.includes(n),n);

for(const n of ['cloudLoginRemember','refreshConnectionOnly','lastSendMode'])assert(h.includes(n),n);

for(const n of ['appearancePalettes','openAppearance','appearanceColors','Color personalizado','Colores fluorescentes','setAppearance'])assert(h.includes(n),n);
const appearanceSource=h.slice(h.indexOf('const appearancePalettes'),h.indexOf('function readAppearance'));const checks=new Function(appearanceSource+';return appearancePalettes.flatMap(([n,c])=>[false,true].map(d=>{let v=appearanceColors(c,d);return [themeContrast(v.a,v.fg),themeContrast(v.header,v.fg),themeContrast(v.p,v.card),themeContrast(v.p,v.bg)]}))')();assert(checks.length===36);assert(checks.every(x=>x.every(v=>v>=4.5)));

for(const n of ['removeDemoSafely','supplierRecoveryResult','recoverSupplierAt','Quitar demostración'])assert(h.includes(n),n);
