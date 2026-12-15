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

  const story = document.querySelector('[data-scene-story]');
  if (story && 'IntersectionObserver' in window) {
    const desktop = window.matchMedia('(min-width: 1000px)');
    const frames = [...story.querySelectorAll('[data-scene]')];
    let activeScene = 'discover';
    const setScene = name => {
      activeScene = name;
      for (const frame of frames) {
        const active = !desktop.matches || frame.dataset.scene === name;
        frame.classList.toggle('is-active', active);
        frame.setAttribute('aria-hidden', String(!active));
        frame.querySelectorAll('a').forEach(a => { a.tabIndex = active ? 0 : -1; });
      }
    };
    const configureStory = () => { story.classList.toggle('is-enhanced', desktop.matches); setScene(activeScene); };
    configureStory();
    desktop.addEventListener('change', configureStory);
    const sceneObserver = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a,b) => b.intersectionRatio - a.intersectionRatio);
      if (visible.length && desktop.matches) setScene(visible[0].target.dataset.sceneTarget);
    }, {rootMargin: '-25% 0px -30% 0px', threshold: [0, 0.2, 0.5]});
    story.querySelectorAll('[data-scene-target]').forEach(el => sceneObserver.observe(el));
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
