export const WHATSAPP_NUMBER = '919653945747';

export const LESSONS = [
  {
    id: 'trigonometry',
    category: 'mathematics',
    categoryLabel: 'Mathematics',
    level: 'Classes 9–10',
    title: 'Trigonometry & Identities Breakdown',
    thumbTitle: 'Trigonometric Identities',
    desc: 'Step-by-step approach to ratios, angles, and board-level identity proofs.',
    searchQuery: 'Class 10 Trigonometry identities full explanation',
    theme: 'ink',
    glyph: 'triangle',
  },
  {
    id: 'laws-of-motion',
    category: 'science',
    categoryLabel: 'Science',
    level: 'Classes 9–12',
    title: 'Newton’s Laws & Free Body Diagrams',
    thumbTitle: 'Motion & Forces',
    desc: 'Core physics intuition for forces, equilibrium, and clean numerical solving.',
    searchQuery: 'Physics Newton laws of motion free body diagrams lecture',
    theme: 'paper',
    glyph: 'atom',
  },
  {
    id: 'organic-foundations',
    category: 'science',
    categoryLabel: 'Science',
    level: 'Classes 11–12',
    title: 'Organic Chemistry Reaction Logic',
    thumbTitle: 'Organic Foundations',
    desc: 'Understanding functional groups and mechanisms instead of rote memorization.',
    searchQuery: 'Organic chemistry basics mechanisms Class 11 12',
    theme: 'slate',
    glyph: 'hex',
  },
  {
    id: 'competitive-strategy',
    category: 'exam-prep',
    categoryLabel: 'Exam Prep',
    level: 'Competitive Exams',
    title: 'Building Speed & Accuracy for Exams',
    thumbTitle: 'Competitive Prep',
    desc: 'Revision discipline, mock-paper review habits, and concept-first problem solving.',
    searchQuery: 'Competitive exam preparation strategy revision method',
    theme: 'orange',
    glyph: 'grid',
  },
];

export function buildWhatsAppMessage({ subject, level, mode }) {
  const safeSubject = String(subject || '').trim() || 'All Subjects';
  const safeLevel = String(level || '').trim() || 'Secondary (Classes 9–10)';
  const safeMode = String(mode || '').trim() || 'Home tuition';

  return `Hello Pioneer Academy, I would like to request a tutor for ${safeSubject} — ${safeLevel}. Preferred mode: ${safeMode}. Please share details on availability.`;
}

export function buildWhatsAppUrl(selection) {
  const text = buildWhatsAppMessage(selection);
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function buildYouTubeSearchUrl(query) {
  const clean = String(query || '').trim() || 'Pioneer Academy Pritm Nagar';
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(clean)}`;
}

export function parseYouTubeVideoId(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  // Accept bare 11-character video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
    return raw;
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  let id = null;

  if (host === 'youtu.be') {
    id = parsed.pathname.split('/').filter(Boolean)[0] || null;
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      id = parsed.searchParams.get('v');
    } else {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live')) {
        id = parts[1];
      }
    }
  }

  return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
}

function getThumbGlyphSvg(kind, isPaper) {
  const stroke = isPaper ? '#0B1F3A' : '#FFFFFF';
  if (kind === 'triangle') {
    return `<svg class="thumb-svg" viewBox="0 0 120 120" fill="none" aria-hidden="true"><polygon points="16,104 104,104 16,16" stroke="${stroke}" stroke-width="3"/><polygon points="32,88 70,88 32,50" stroke="${stroke}" stroke-width="2"/></svg>`;
  }
  if (kind === 'atom') {
    return `<svg class="thumb-svg" viewBox="0 0 120 120" fill="none" aria-hidden="true"><ellipse cx="60" cy="60" rx="46" ry="18" transform="rotate(-30 60 60)" stroke="${stroke}" stroke-width="2.5"/><ellipse cx="60" cy="60" rx="46" ry="18" transform="rotate(30 60 60)" stroke="${stroke}" stroke-width="2.5"/><circle cx="60" cy="60" r="9" fill="${stroke}"/></svg>`;
  }
  if (kind === 'hex') {
    return `<svg class="thumb-svg" viewBox="0 0 120 120" fill="none" aria-hidden="true"><polygon points="60,12 102,36 102,84 60,108 18,84 18,36" stroke="${stroke}" stroke-width="2.5"/><polygon points="60,28 88,44 88,76 60,92 32,76 32,44" stroke="${stroke}" stroke-width="1.8"/></svg>`;
  }
  return `<svg class="thumb-svg" viewBox="0 0 120 120" fill="none" aria-hidden="true"><path d="M20 20h80v80H20zM20 60h80M60 20v80" stroke="${stroke}" stroke-width="2.2"/><circle cx="80" cy="40" r="10" stroke="${stroke}" stroke-width="2.2"/></svg>`;
}

function initHeaderScroll() {
  const header = document.getElementById('site-header');
  const hero = document.getElementById('hero');
  if (!header || !hero) return;

  const update = () => {
    const threshold = Math.max(hero.offsetHeight - 96, 200);
    header.classList.toggle('is-scrolled', window.scrollY > threshold);
  };

  update();
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update, { passive: true });
}

function initTiltCards(reducedMotion) {
  if (reducedMotion) return;
  const cards = document.querySelectorAll('[data-tilt]');
  const maxTilt = 6.5;

  cards.forEach((card) => {
    const reset = () => {
      card.classList.remove('is-tilting');
      card.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg)';
    };

    const handleMove = (e) => {
      if (e.pointerType === 'touch') return;
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
      const py = (e.clientY - rect.top) / Math.max(rect.height, 1);
      const rotY = (px - 0.5) * 2 * maxTilt;
      const rotX = (0.5 - py) * 2 * maxTilt;

      card.classList.add('is-tilting');
      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      card.style.transform = `perspective(900px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-2px)`;
    };

    card.addEventListener('pointermove', handleMove);
    card.addEventListener('pointerleave', reset);
    card.addEventListener('pointercancel', reset);
    card.addEventListener('blur', reset);
  });
}

function initTutorFinder() {
  const form = document.getElementById('tutor-form');
  const subjectEl = document.getElementById('tutor-subject');
  const levelEl = document.getElementById('tutor-level');
  const previewEl = document.getElementById('tutor-message-preview');
  const waBtn = document.getElementById('tutor-whatsapp-link');
  const stickyWaBtn = document.getElementById('sticky-whatsapp-link');

  if (!form || !subjectEl || !levelEl || !previewEl || !waBtn) return null;

  const update = () => {
    const checkedMode = form.querySelector('input[name="mode"]:checked');
    const selection = {
      subject: subjectEl.value,
      level: levelEl.value,
      mode: checkedMode ? checkedMode.value : 'Home tuition',
    };

    const message = buildWhatsAppMessage(selection);
    const url = buildWhatsAppUrl(selection);

    previewEl.textContent = message;
    waBtn.setAttribute('href', url);
    if (stickyWaBtn) {
      stickyWaBtn.setAttribute('href', url);
    }
  };

  form.addEventListener('change', update);
  subjectEl.addEventListener('input', update);
  levelEl.addEventListener('input', update);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    update();
  });

  update();

  return ({ subject, level }) => {
    if (subject) subjectEl.value = subject;
    if (level) levelEl.value = level;
    update();
  };
}

function initCourseTrackButtons(applySelection) {
  const buttons = document.querySelectorAll('[data-select-track]');
  const tutorSection = document.getElementById('find-a-tutor');
  if (!buttons.length || !applySelection) return;

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      applySelection({
        subject: btn.getAttribute('data-subject'),
        level: btn.getAttribute('data-level'),
      });
      tutorSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function initVideoLibrary() {
  const grid = document.getElementById('video-grid');
  const tabs = document.querySelectorAll('[data-video-filter]');
  const dialog = document.getElementById('video-dialog');
  const closeBtn = document.getElementById('video-dialog-close');
  const titleEl = document.getElementById('video-dialog-title');
  const metaEl = document.getElementById('video-dialog-meta');
  const placeholderEl = document.getElementById('video-dialog-placeholder');
  const iframeEl = document.getElementById('video-dialog-iframe');
  const urlForm = document.getElementById('video-url-form');
  const urlInput = document.getElementById('video-url-input');
  const urlError = document.getElementById('video-url-error');
  const ytLink = document.getElementById('video-dialog-youtube');
  const waLink = document.getElementById('video-dialog-whatsapp');

  if (!grid) return;

  const customUrls = new Map();
  let activeLessonId = null;

  const renderEmbedState = (videoId) => {
    if (!iframeEl || !placeholderEl) return;
    if (videoId) {
      iframeEl.src = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
      iframeEl.hidden = false;
      placeholderEl.hidden = true;
    } else {
      iframeEl.src = '';
      iframeEl.hidden = true;
      placeholderEl.hidden = false;
    }
  };

  const openLessonDialog = (lesson) => {
    if (!dialog) return;
    activeLessonId = lesson.id;
    titleEl.textContent = lesson.title;
    metaEl.textContent = `${lesson.categoryLabel} · ${lesson.level}`;
    ytLink.setAttribute('href', buildYouTubeSearchUrl(lesson.searchQuery));
    waLink.setAttribute(
      'href',
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
        `Hello Pioneer Academy, I saw "${lesson.title}" on your website concept and would like guidance for ${lesson.level}.`
      )}`
    );

    if (urlError) {
      urlError.textContent = '';
      urlError.hidden = true;
    }

    const savedUrl = customUrls.get(lesson.id) || '';
    if (urlInput) urlInput.value = savedUrl;
    const savedId = parseYouTubeVideoId(savedUrl);
    renderEmbedState(savedId);

    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  };

  const closeLessonDialog = () => {
    renderEmbedState(null);
    activeLessonId = null;
    if (dialog?.open && typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog?.removeAttribute('open');
    }
  };

  const renderCards = (filter) => {
    const items = filter === 'all' ? LESSONS : LESSONS.filter((l) => l.category === filter);
    grid.innerHTML = '';

    items.forEach((lesson) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'video-card';
      card.setAttribute('data-lesson-id', lesson.id);

      const isPaper = lesson.theme === 'paper';
      card.innerHTML = `
        <div class="video-thumb video-thumb--${lesson.theme}">
          ${getThumbGlyphSvg(lesson.glyph, isPaper)}
          <div class="thumb-top">
            <span>${lesson.categoryLabel}</span>
            <span>YouTube preview</span>
          </div>
          <div class="thumb-bottom">
            <span class="thumb-label">${lesson.thumbTitle}</span>
            <span class="play-disc" aria-hidden="true">
              <svg viewBox="0 0 16 16" fill="currentColor">
                <path d="M4 2.5l9 5.5-9 5.5V2.5z"/>
              </svg>
            </span>
          </div>
        </div>
        <div class="video-info">
          <p class="video-meta">${lesson.categoryLabel} <span aria-hidden="true">·</span> ${lesson.level}</p>
          <h3 class="video-title">${lesson.title}</h3>
          <p class="video-desc">${lesson.desc}</p>
        </div>
      `;

      card.addEventListener('click', () => openLessonDialog(lesson));
      grid.appendChild(card);
    });
  };

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const filter = tab.getAttribute('data-video-filter') || 'all';
      tabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderCards(filter);
    });
  });

  closeBtn?.addEventListener('click', closeLessonDialog);
  dialog?.addEventListener('click', (e) => {
    if (e.target === dialog) closeLessonDialog();
  });
  dialog?.addEventListener('cancel', () => {
    renderEmbedState(null);
    activeLessonId = null;
  });

  urlForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = urlInput?.value || '';
    const videoId = parseYouTubeVideoId(raw);
    if (!videoId) {
      if (urlError) {
        urlError.textContent = 'Enter a valid YouTube link (youtube.com/watch?v=... or youtu.be/...).';
        urlError.hidden = false;
      }
      renderEmbedState(null);
      return;
    }

    if (urlError) {
      urlError.textContent = '';
      urlError.hidden = true;
    }
    if (activeLessonId) {
      customUrls.set(activeLessonId, raw.trim());
    }
    renderEmbedState(videoId);
    ytLink?.setAttribute('href', `https://www.youtube.com/watch?v=${videoId}`);
  });

  renderCards('all');
}

function initAnimations(reducedMotion) {
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (reducedMotion || !gsap) {
    document.documentElement.classList.remove('has-gsap');
    return;
  }

  document.documentElement.classList.add('has-gsap');

  gsap.from('.hero-copy > *, .hero-facts', {
    y: 20,
    opacity: 0,
    duration: 0.68,
    stagger: 0.07,
    ease: 'power3.out',
    clearProps: 'transform,opacity',
  });

  if (ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);

    document.querySelectorAll('.reveal').forEach((el) => {
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: 0.62,
        ease: 'power3.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: el,
          start: 'top 88%',
          once: true,
        },
      });
    });
  } else {
    document.querySelectorAll('.reveal').forEach((el) => {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const reducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  initHeaderScroll();
  initTiltCards(reducedMotion);
  const applySelection = initTutorFinder();
  initCourseTrackButtons(applySelection);
  initVideoLibrary();
  initAnimations(reducedMotion);

  const stageEl = document.getElementById('hero-stage');
  const canvasWrapEl = document.getElementById('hero-canvas-wrap');
  const fallbackEl = document.getElementById('hero-fallback');

  import('./scene.js')
    .then(({ initHeroScene }) => {
      initHeroScene({ stageEl, canvasWrapEl, fallbackEl });
    })
    .catch(() => {
      if (fallbackEl) fallbackEl.hidden = false;
      if (stageEl) stageEl.setAttribute('data-scene-state', 'fallback');
    });
}
