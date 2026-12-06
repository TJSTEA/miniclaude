// Guide extras: copy buttons on commands, table of contents, chapters fading in.

export function initCopyButtons(doc, announce) {
  for (const pre of doc.querySelectorAll('.chapter pre')) {
    const wrap = doc.createElement('div');
    wrap.className = 'code';
    pre.replaceWith(wrap);
    wrap.append(pre);
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.textContent = 'Kopieren';
    button.setAttribute('aria-label', 'Befehl kopieren');
    wrap.append(button);
    let timer = 0;
    button.addEventListener('click', async () => {
      const text = pre.textContent;
      const ok = await copyText(doc, text, pre);
      button.textContent = ok ? 'Kopiert' : 'Markiert';
      button.classList.toggle('is-done', ok);
      announce(ok ? 'Befehl kopiert' : 'Befehl markiert, mit Strg+C kopieren');
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.textContent = 'Kopieren';
        button.classList.remove('is-done');
      }, 1500);
    });
  }
}

async function copyText(doc, text, pre) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No clipboard access (e.g. not a secure context): select the text so it can be copied by hand.
    const range = doc.createRange();
    range.selectNodeContents(pre);
    const sel = doc.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    return false;
  }
}

export function initToc(doc, win) {
  const toc = doc.getElementById('toc');
  const wide = win.matchMedia('(min-width: 900px)');
  const sync = () => { toc.open = wide.matches; };
  sync();
  wide.addEventListener('change', sync);
  // On phones the list closes again after a jump.
  toc.addEventListener('click', (e) => {
    if (e.target.closest('a') && !wide.matches) toc.open = false;
  });

  const links = new Map([...toc.querySelectorAll('a')].map((a) => [a.hash.slice(1), a]));
  const observer = new win.IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const a of links.values()) a.removeAttribute('aria-current');
      links.get(entry.target.id)?.setAttribute('aria-current', 'true');
    }
  }, { rootMargin: '-20% 0px -70% 0px' });
  for (const id of links.keys()) {
    const el = doc.getElementById(id);
    if (el) observer.observe(el);
  }
}

export function initReveal(doc, win) {
  if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const observer = new win.IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const chapter of doc.querySelectorAll('.chapter')) {
    chapter.classList.add('reveal');
    observer.observe(chapter);
  }
}
