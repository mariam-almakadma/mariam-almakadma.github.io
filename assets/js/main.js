/* Portfolio interactions: language, theme, scroll reveals, counters, tilt, parallax, lightbox, email. */
(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const storage = {
    get: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
    set: (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage blocked: fine */ } },
  };
  const animate = (fn) => (document.startViewTransition && !reduceMotion.matches ? document.startViewTransition(fn) : (fn(), null));

  /* ---------- Language ---------- */
  const dicts = window.I18N || {};
  const en = (dicts.en ||= {});
  const attrPairs = (el) => el.dataset.i18nAttr.split(';').map((pair) => pair.split(':').map((s) => s.trim()));

  // English lives in the HTML: read it once so we can always switch back to it.
  document.querySelectorAll('[data-i18n]').forEach((el) => { en[el.dataset.i18n] ??= el.textContent.replace(/\s+/g, ' ').trim(); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { en[el.dataset.i18nHtml] ??= el.innerHTML.trim(); });
  document.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    attrPairs(el).forEach(([attr, key]) => { en[key] ??= el.getAttribute(attr); });
  });

  const languages = Object.keys(dicts);
  let lang = 'en';
  const t = (key) => dicts[lang]?.[key] ?? en[key] ?? '';

  // For whoever adds a language: list what it doesn't translate yet.
  languages.filter((code) => code !== 'en').forEach((code) => {
    const missing = Object.keys(en).filter((key) => !key.startsWith('_') && !(key in dicts[code]));
    if (missing.length) console.warn(`[i18n] "${code}" is missing ${missing.length} key(s):`, missing);
  });

  const switcher = document.querySelector('.lang-switch');
  const langButtons = languages.map((code) => {
    const meta = dicts[code]._meta || {};
    const button = document.createElement('button');
    button.type = 'button';
    button.lang = code;
    button.dataset.lang = code;
    button.textContent = meta.label || code.toUpperCase();
    button.setAttribute('aria-label', meta.name || code);
    button.addEventListener('click', () => { if (code !== lang) animate(() => applyLanguage(code, true)); });
    switcher.append(button);
    return button;
  });

  function applyLanguage(code, chosenByUser = false) {
    lang = dicts[code] ? code : 'en';
    root.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    document.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      attrPairs(el).forEach(([attr, key]) => el.setAttribute(attr, t(key)));
    });
    langButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.lang === lang)));
    const numberFormat = new Intl.NumberFormat(lang); // 1,000 in English, 1.000 in Danish
    document.querySelectorAll('[data-number]').forEach((el) => { el.textContent = numberFormat.format(Number(el.dataset.number)); });
    updateThemeButton();
    if (chosenByUser) {
      storage.set('lang', lang);
      const url = new URL(location.href);
      if (lang === 'en') url.searchParams.delete('lang');
      else url.searchParams.set('lang', lang);
      history.replaceState(history.state, '', url);
    }
  }

  /* ---------- Theme ---------- */
  const themeButton = document.querySelector('.theme-toggle');
  const themeColors = { light: '#fff9f3', dark: '#16132b' };
  const currentTheme = () => root.dataset.theme || (systemDark.matches ? 'dark' : 'light');

  function updateThemeButton() {
    const label = t(currentTheme() === 'dark' ? 'theme.toLight' : 'theme.toDark');
    themeButton.setAttribute('aria-label', label);
    themeButton.title = label;
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => { meta.content = themeColors[currentTheme()]; });
  }

  themeButton.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    const apply = () => { root.dataset.theme = next; storage.set('theme', next); updateThemeButton(); };
    if (!document.startViewTransition || reduceMotion.matches) { apply(); return; }

    // The new theme grows as a circle out of the toggle button.
    const box = themeButton.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('theme-vt');
    const transition = document.startViewTransition(apply);
    transition.ready.then(() => root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
    )).catch(() => {});
    transition.finished.finally(() => root.classList.remove('theme-vt'));
  });
  systemDark.addEventListener('change', updateThemeButton);

  /* ---------- Start: pick the language, then show the page ---------- */
  const fromUrl = new URLSearchParams(location.search).get('lang');
  const fromBrowser = (navigator.languages || [navigator.language]).map((l) => l.slice(0, 2).toLowerCase()).find((l) => dicts[l]);
  applyLanguage([fromUrl, storage.get('lang'), fromBrowser].find((code) => code && dicts[code]) || 'en');
  root.classList.remove('i18n-pending');

  /* ---------- Scroll reveal ---------- */
  document.querySelectorAll('[data-stagger]').forEach((group) => {
    const step = Number(group.dataset.stagger) || (group.classList.contains('chips') ? 35 : 90);
    [...group.children].forEach((child, i) => child.style.setProperty('--delay', `${i * step}ms`));
  });

  const revealables = document.querySelectorAll('.reveal');
  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    revealables.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    revealables.forEach((el) => revealObserver.observe(el));
  }

  /* ---------- Tilt toward the cursor + floating shapes (mouse/trackpad only) ---------- */
  if (finePointer.matches && !reduceMotion.matches) {
    document.querySelectorAll('.tilt').forEach((el) => {
      const max = Number(el.dataset.tilt) || 8;
      let box = null;
      let frame = 0;
      el.addEventListener('pointerenter', () => { box = el.getBoundingClientRect(); });
      el.addEventListener('pointermove', (event) => {
        box ||= el.getBoundingClientRect();
        const px = (event.clientX - box.left) / box.width;
        const py = (event.clientY - box.top) / box.height;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          el.classList.add('is-tilting');
          el.style.setProperty('--ry', `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
          el.style.setProperty('--rx', `${((0.5 - py) * 2 * max).toFixed(2)}deg`);
          el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
          el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
        });
      });
      el.addEventListener('pointerleave', () => {
        cancelAnimationFrame(frame);
        box = null;
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    });

    const shapes = document.querySelector('.hero-shapes');
    let target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let running = false;
    const follow = () => {
      current.x += (target.x - current.x) * 0.06;
      current.y += (target.y - current.y) * 0.06;
      shapes.style.setProperty('--px', current.x.toFixed(3));
      shapes.style.setProperty('--py', current.y.toFixed(3));
      running = Math.abs(target.x - current.x) + Math.abs(target.y - current.y) > 0.002;
      if (running) requestAnimationFrame(follow);
    };
    addEventListener('pointermove', (event) => {
      target = { x: (event.clientX / innerWidth - 0.5) * 2, y: (event.clientY / innerHeight - 0.5) * 2 };
      if (!running) { running = true; requestAnimationFrame(follow); }
    }, { passive: true });
  }

  /* ---------- Header shadow + current section in the nav ---------- */
  const header = document.querySelector('.site-header');
  const onScroll = () => header.classList.toggle('is-scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const navLinks = [...document.querySelectorAll('.nav-links a')];
  if ('IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((link) => {
          if (link.hash === `#${entry.target.id}`) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main section[id]').forEach((section) => sectionObserver.observe(section));
  }

  /* ---------- Email (assembled here so simple scrapers don't find it) ---------- */
  const emailText = document.getElementById('email-text');
  const address = `${emailText.dataset.u}@${emailText.dataset.d}`;
  emailText.textContent = address;

  const copyButton = document.getElementById('email-copy');
  if (navigator.clipboard && window.isSecureContext) {
    const copyLabel = copyButton.querySelector('.copy-label');
    let resetTimer = 0;
    copyButton.hidden = false;
    copyButton.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(address);
      } catch {
        return;
      }
      copyLabel.textContent = t('contact.copied');
      copyButton.classList.add('is-copied');
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyLabel.textContent = t('contact.copy');
        copyButton.classList.remove('is-copied');
      }, 2000);
    });
  }

  /* ---------- Screenshot lightbox ---------- */
  const lightbox = document.getElementById('lightbox');
  let lightboxImage = null;
  document.querySelectorAll('.zoom').forEach((button) => {
    button.addEventListener('click', () => {
      const image = button.querySelector('img');
      lightboxImage ||= lightbox.appendChild(document.createElement('img'));
      lightboxImage.src = image.currentSrc || image.src;
      lightboxImage.alt = image.alt;
      lightbox.showModal();
    });
  });
  lightbox.addEventListener('click', (event) => { if (event.target === lightbox) lightbox.close(); });
})();
