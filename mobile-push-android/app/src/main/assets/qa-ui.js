(() => {
  'use strict';
  if (window !== window.top || location.origin !== 'https://dvolada-qa.dvoladanexora.workers.dev') return;
  if (window.__dvQaRefresh) return window.__dvQaRefresh();
  const bridge = window.DvoladaChrome;
  const send = value => { try { bridge.postMessage(value); } catch (_) {} };
  let theme, current, timer;
  function update(force) {
    if (!window.document?.documentElement) return;
    const value = document.documentElement.dataset.theme;
    if ((value === 'dark' || value === 'light') && (force || theme !== value)) {
      send(value);
      theme = value;
    }
    // This WebView has no verified app/domain association. Preserve password forms.
    for (const el of document.querySelectorAll('button,summary')) {
      if (!/^((?:Entrar|Ingresar) con huella o Face ID|Seguridad · Huella o Face ID|Activar huella o Face ID|Reemplazar llave)$/i.test(el.textContent.trim())) continue;
      const target = el.closest('details') || el;
      target.hidden = true;
      target.style.setProperty('display','none','important');
    }
    const btn = document.querySelector('button.dv-sound-request');
    if (!btn) { current = null; clearTimeout(timer); return; }
    if (btn === current && !force) return;
    current = btn;
    const label = btn.previousElementSibling?.querySelector('small');
    if (!label) return;
    btn.disabled = false;
    btn.textContent = 'Permiso y prueba de Android';
    btn.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      location.href = 'dvolada-native:notification-settings';
    };
    const info = btn.parentElement.querySelector('.dv-sound-disclaimer span');
    if (info) info.textContent = 'El bip-bip es una prueba local. Para vincular la cuenta, iniciá sesión y elegí Activar notificaciones de Android en tu cuenta.';
    clearTimeout(timer);
    if (!bridge || typeof window.DvoladaPush?.postMessage !== 'function') {
      label.textContent = 'Canal nativo no disponible. Actualizá Android System WebView.';
      return;
    }
    label.textContent = 'Consultando Android…';
    bridge.onmessage = e => {
      if (!btn.isConnected || current !== btn) return;
      let s;
      try { s = JSON.parse(e.data); } catch (_) { return; }
      if (typeof s.allowed !== 'boolean') return;
      clearTimeout(timer);
      label.textContent = (s.allowed ? 'Permiso y canal habilitados. ' : 'Permiso o canal desactivado. ') +
        (!s.sdk ? 'SDK no disponible.' : !s.registered ? 'Registro pendiente.' :
          !s.opted ? 'Dispositivo registrado, suscripción inactiva.' : 'Suscripción del dispositivo activa. Entrega sin verificar.');
    };
    timer = setTimeout(() => { label.textContent = 'No se pudo consultar el estado de Android.'; }, 4000);
    send('status');
  }
  window.__dvQaRefresh = () => update(true);
  const observer = new MutationObserver(() => update(false));
  observer.observe(document.documentElement,
    {childList:true, subtree:true, attributes:true, attributeFilter:['data-theme']});
  window.addEventListener('pagehide', e => {
    clearTimeout(timer);
    if (!e.persisted) observer.disconnect();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(true); });
  update(true);
})();
