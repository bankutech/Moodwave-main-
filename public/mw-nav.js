(() => {
  const header = document.querySelector('header.mw-header');
  const nav = header?.querySelector('nav.mw-nav');
  if (!header || !nav) return;

  nav.id = nav.id || 'mwPrimaryNav';

  let deferredInstall = null;
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

  const installBtn = document.createElement('button');
  installBtn.type = 'button';
  installBtn.className = 'mw-install-btn';
  installBtn.textContent = 'Install';
  installBtn.setAttribute('aria-label', 'Install MoodWave app');
  installBtn.hidden = isStandalone || !isIOS;
  if (!isStandalone) nav.append(installBtn);

  installBtn.addEventListener('click', async () => {
    if (deferredInstall) {
      const promptEvent = deferredInstall;
      deferredInstall = null;
      installBtn.hidden = true;
      try {
        await promptEvent.prompt();
        await promptEvent.userChoice;
      } catch {}
      return;
    }
    if (isIOS) {
      window.alert('To install MoodWave on iPhone or iPad, tap Share in Safari, then choose "Add to Home Screen".');
    }
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    if (isStandalone) return;
    deferredInstall = e;
    installBtn.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
    installBtn.hidden = true;
  });

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mw-menu-btn';
  btn.setAttribute('aria-label', 'Toggle navigation menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', nav.id);
  btn.innerHTML = '<span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>';
  header.append(btn);

  function setOpen(open) {
    nav.classList.toggle('is-open', open);
    btn.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
    header.classList.toggle('menu-open', open);
  }

  btn.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) {
      setOpen(false);
      btn.focus();
    }
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 900 && nav.classList.contains('is-open')) setOpen(false);
  });
})();
