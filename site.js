(() => {
  'use strict';
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = document.querySelector('#image-dialog');
  let imageTrigger;

  if (dialog && typeof dialog.showModal === 'function') {
    const image = dialog.querySelector('.dialog-image');
    document.addEventListener('click', event => {
      const link = event.target.closest('a[data-enlarge]');
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      imageTrigger = link;
      image.src = link.href;
      image.alt = link.querySelector('img')?.alt || link.closest('figure')?.querySelector('img')?.alt || 'Original S-Match product image';
      dialog.querySelector('#image-title').textContent = image.alt;
      dialog.querySelector('.original-link').href = link.href;
      dialog.showModal();
      document.body.classList.add('dialog-open');
    });
    dialog.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      document.body.classList.remove('dialog-open');
      imageTrigger?.focus({preventScroll: true});
    });
  }

  // Native scrolling, one batched progress read/write per animation frame.
  const progress = document.querySelector('.reading-progress span');
  let scrollFrame = 0;
  const paintProgress = () => {
    scrollFrame = 0;
    if (!progress) return;
    const extent = document.documentElement.scrollHeight - window.innerHeight;
    const fraction = extent > 0 ? Math.min(1, Math.max(0, window.scrollY / extent)) : 0;
    progress.style.transform = `scaleX(${fraction})`;
  };
  const queueProgress = () => { if (!scrollFrame) scrollFrame = window.requestAnimationFrame(paintProgress); };
  window.addEventListener('scroll', queueProgress, {passive: true});
  window.addEventListener('resize', queueProgress);
  paintProgress();

  // Static content is visible first. Enhancement only marks off-screen entries.
  let revealObserver;
  if ('IntersectionObserver' in window && !motion.matches) {
    revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove('pending');
        revealObserver.unobserve(entry.target);
      }
    }, {threshold: 0.08});
    const offscreen = [...document.querySelectorAll('.reveal')].filter(el => el.getBoundingClientRect().top > window.innerHeight);
    for (const el of offscreen) { el.classList.add('pending'); revealObserver.observe(el); }
  }
  motion.addEventListener('change', () => {
    if (motion.matches) {
      revealObserver?.disconnect();
      document.querySelectorAll('.pending').forEach(el => el.classList.remove('pending'));
    }
  });

  // One committed feature drives the image, panel, selector and count.
  // Vertical scrolling never selects a feature. No timers auto-advance it.
  const showcase = document.querySelector('[data-product-showcase]');
  if (showcase) {
    const cards = [...showcase.querySelectorAll('[data-scene]')];
    const panels = [...showcase.querySelectorAll('[data-feature-panel]')];
    const selectors = [...showcase.querySelectorAll('[data-feature]')];
    const stage = showcase.querySelector('.story-stage');
    const labels = ['Court Discovery', 'Court Booking'];
    let active = 0;
    let busy = false;
    let transitions = [];
    let gesture;
    let suppressClick = false;
    const imagesReady = Promise.all(cards.map(card => {
      const image = card.querySelector('img');
      image.loading = 'eager';
      image.draggable = false;
      card.querySelector('a').draggable = false;
      return image.decode ? image.decode().catch(() => {}) : Promise.resolve();
    }));
    const render = () => {
      const name = cards[active].dataset.scene;
      showcase.dataset.activeFeature = name;
      cards.forEach((card, i) => {
        card.classList.toggle('is-active', i === active);
        card.setAttribute('aria-hidden', String(i !== active));
        card.inert = i !== active;
        card.querySelector('a').tabIndex = i === active ? 0 : -1;
      });
      panels.forEach(panel => {
        const selected = panel.dataset.featurePanel === name;
        panel.classList.toggle('is-active', selected);
        panel.setAttribute('aria-hidden', String(!selected));
        panel.inert = !selected;
      });
      selectors.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.feature === name)));
      showcase.querySelector('[data-feature-count]').textContent = String(active + 1).padStart(2, '0');
      showcase.querySelector('.showcase-current').textContent = ` · ${labels[active]}`;
    };
    const select = async (target, direction) => {
      if (busy || target === active || target < 0 || target >= cards.length) return;
      busy = true;
      showcase.setAttribute('aria-busy', 'true');
      try {
        // Retain the current coherent feature until the adjacent image is decoded.
        await imagesReady;
        const previous = cards[active];
        active = target;
        render();
        const incoming = cards[active];
        const panel = panels[active];
        previous.classList.add('is-leaving');
        const reduced = motion.matches;
        const duration = reduced ? 140 : 600;
        const offset = 14;
        const timing = {duration, easing: 'cubic-bezier(.22,.72,.18,1)', fill: 'both'};
        const enter = reduced ? [{opacity: 0}, {opacity: 1}] : [
          {transform: `translateX(${direction * offset}%) scale(.92) rotate(${direction * 2.5}deg)`, opacity: .35},
          {transform: 'translateX(0) scale(1) rotate(0deg)', opacity: 1}
        ];
        const leave = reduced ? [{opacity: 1}, {opacity: 0}] : [
          {transform: 'translateX(0) scale(1) rotate(0deg)', opacity: 1},
          {transform: `translateX(${-direction * offset}%) scale(.96) rotate(${-direction * 1.5}deg)`, opacity: 0}
        ];
        transitions = [incoming.animate(enter, timing), previous.animate(leave, timing), panel.animate(
          reduced ? [{opacity: 0}, {opacity: 1}] : [{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'translateY(0)'}],
          {duration: reduced ? 140 : 350, easing: timing.easing, fill: 'both'}
        )];
        await Promise.all(transitions.map(animation => animation.finished.catch(() => {})));
      } finally {
        transitions.forEach(animation => animation.cancel());
        transitions = [];
        cards.forEach(card => card.classList.remove('is-leaving'));
        showcase.removeAttribute('aria-busy');
        busy = false;
      }
    };
    const move = direction => select((active + direction + cards.length) % cards.length, direction);
    showcase.classList.add('is-interactive');
    showcase.querySelectorAll('.showcase-selectors,.showcase-navigation,.showcase-hint').forEach(el => { el.hidden = false; });
    selectors.forEach((button, index) => button.addEventListener('click', () => select(index, index > active ? 1 : -1)));
    showcase.querySelector('[data-feature-prev]').addEventListener('click', () => move(-1));
    showcase.querySelector('[data-feature-next]').addEventListener('click', () => move(1));
    showcase.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        if (event.key === 'Home') select(0, -1);
        else if (event.key === 'End') select(cards.length - 1, 1);
        else move(event.key === 'ArrowRight' ? 1 : -1);
      }
    });
    stage.addEventListener('pointerdown', event => {
      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
      gesture = {id: event.pointerId, x: event.clientX, y: event.clientY};
    }, {passive: true});
    stage.addEventListener('pointerup', event => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      gesture = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy) * 1.4) return;
      suppressClick = true;
      move(dx < 0 ? 1 : -1);
      window.setTimeout(() => { suppressClick = false; }, 0);
    }, {passive: true});
    stage.addEventListener('pointercancel', () => { gesture = null; }, {passive: true});
    stage.addEventListener('click', event => {
      if (suppressClick) { event.preventDefault(); event.stopPropagation(); suppressClick = false; }
    }, true);
    motion.addEventListener('change', () => {
      if (motion.matches) transitions.forEach(animation => { try { animation.finish(); } catch (_) {} });
    });
    render();
  }

  for (const group of document.querySelectorAll('[data-view-group]')) {
    group.classList.add('is-enhanced');
    group.querySelector('.view-controls').hidden = false;
    const setView = name => {
      group.querySelectorAll('[data-view]').forEach(view => {
        const active = view.dataset.view === name;
        view.classList.toggle('is-active', active);
        view.setAttribute('aria-hidden', String(!active));
        view.querySelectorAll('a').forEach(a => { a.tabIndex = active ? 0 : -1; });
      });
      group.querySelectorAll('[data-view-target]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.viewTarget === name)));
    };
    group.querySelectorAll('[data-view-target]').forEach(button => button.addEventListener('click', () => setView(button.dataset.viewTarget)));
    setView('owner');
  }

  const gallery = document.querySelector('.marketing-gallery');
  const galleryNav = document.querySelector('.gallery-nav');
  if (gallery && galleryNav) {
    galleryNav.hidden = false;
    const previous = galleryNav.querySelector('[data-gallery-prev]');
    const next = galleryNav.querySelector('[data-gallery-next]');
    const update = () => {
      previous.disabled = gallery.scrollLeft < 2;
      next.disabled = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 3;
    };
    const move = direction => {
      const slide = gallery.querySelector('.marketing-slide');
      const distance = slide.getBoundingClientRect().width + parseFloat(getComputedStyle(gallery).gap);
      gallery.scrollBy({left: direction * distance, behavior: motion.matches ? 'auto' : 'smooth'});
    };
    previous.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    gallery.addEventListener('scroll', update, {passive: true});
    window.addEventListener('resize', update);
    window.addEventListener('load', update, {once: true});
    document.fonts?.ready.then(update);
    gallery.querySelectorAll('img').forEach(image => image.addEventListener('load', update));
    if ('ResizeObserver' in window) {
      const gallerySize = new ResizeObserver(update);
      gallerySize.observe(gallery);
      gallery.querySelectorAll('.marketing-slide').forEach(slide => gallerySize.observe(slide));
    }
    window.requestAnimationFrame(update);
    update();
  }

  const form = document.querySelector('.factor-form');
  if (form) {
    const inputs = [...form.querySelectorAll('input[data-weight]')];
    const updateScore = () => {
      let score = 0;
      for (const input of inputs) {
        const value = Math.min(100, Math.max(0, Number(input.value)));
        score += value * Number(input.dataset.weight) / 100;
        form.querySelector(`#value-${input.name}`).value = String(value);
      }
      document.querySelector('#weighted-result').value = score.toFixed(2);
    };
    form.querySelector('fieldset').disabled = false;
    form.addEventListener('input', updateScore);
    form.addEventListener('reset', () => window.requestAnimationFrame(updateScore));
    form.addEventListener('submit', event => event.preventDefault());
    updateScore();
  }

  // The poster remains a direct MP4 link without JS or native dialog support.
  // Source assignment and play() happen only inside the trusted Play interaction.
  const video = document.querySelector('#product-film');
  const filmDialog = document.querySelector('#film-dialog');
  const filmTriggers = [...document.querySelectorAll('[data-play-film]')];
  let filmTrigger;
  if (video?.dataset.src && filmDialog && typeof filmDialog.showModal === 'function') {
    const status = filmDialog.querySelector('.film-status');
    const openFilm = trigger => {
      filmTrigger = trigger;
      status.hidden = true;
      if (!video.getAttribute('src')) {
        if (video.dataset.poster) video.poster = video.dataset.poster;
        video.src = video.dataset.src;
      }
      if (video.ended) video.currentTime = 0;
      filmDialog.showModal();
      document.body.classList.add('dialog-open');
      const playback = video.play();
      playback?.catch(() => {
        if (!filmDialog.open) return;
        status.textContent = 'Use the video controls to start playback.';
        status.hidden = false;
      });
    };
    filmTriggers.forEach(trigger => {
      trigger.setAttribute('role', 'button');
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.setAttribute('aria-controls', 'film-dialog');
      trigger.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        openFilm(trigger);
      });
      trigger.addEventListener('keydown', event => {
        if (event.key === ' ') { event.preventDefault(); trigger.click(); }
      });
    });
    filmDialog.querySelector('.film-native-link a').addEventListener('click', () => video.pause());
    const closeFilm = () => { video.pause(); filmDialog.close(); };
    filmDialog.querySelector('.close-film').addEventListener('click', closeFilm);
    filmDialog.addEventListener('cancel', () => video.pause());
    filmDialog.addEventListener('close', () => {
      video.pause();
      document.body.classList.remove('dialog-open');
      filmTrigger?.focus({preventScroll: true});
    });
    filmDialog.addEventListener('click', event => { if (event.target === filmDialog) closeFilm(); });
    video.addEventListener('error', () => {
      if (!filmDialog.open) return;
      status.textContent = 'The film could not be loaded. Open the direct video link or try again.';
      status.hidden = false;
    });
    const fullscreen = filmDialog.querySelector('.film-fullscreen');
    if (typeof video.requestFullscreen === 'function' || typeof video.webkitEnterFullscreen === 'function') {
      fullscreen.hidden = false;
      fullscreen.addEventListener('click', () => {
        if (typeof video.requestFullscreen === 'function') {
          video.requestFullscreen().catch(() => {
            status.textContent = 'Use the native video controls for fullscreen playback.';
            status.hidden = false;
          });
        } else {
          try { video.webkitEnterFullscreen(); } catch (_) {
            status.textContent = 'Use the native video controls for fullscreen playback.';
            status.hidden = false;
          }
        }
      });
    }
  }
})();
