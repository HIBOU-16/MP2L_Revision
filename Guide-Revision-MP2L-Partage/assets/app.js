/* ===== Révision Master MP2L — Interactivité partagée ===== */
(function () {
  const STORAGE_THEME = 'mp2l_theme';
  const STORAGE_PROGRESS = 'mp2l_progress_v1';

  // ---- Theme ----
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('themeToggle');
    if (btn) btn.textContent = theme === 'dark' ? '☀️ Clair' : '🌙 Sombre';
  }
  const savedTheme = localStorage.getItem(STORAGE_THEME) || 'light';
  applyTheme(savedTheme);

  // ---- Progress storage ----
  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(STORAGE_PROGRESS) || '{}'); }
    catch { return {}; }
  }
  function saveProgress(obj) {
    localStorage.setItem(STORAGE_PROGRESS, JSON.stringify(obj));
  }

  // Expose helper for index.html
  window.MP2L = {
    getProgress: loadProgress,
    getSubjectStats(subjectKey, totalExpected) {
      const p = loadProgress();
      let mastered = 0, review = 0;
      for (const [k, v] of Object.entries(p)) {
        if (k.startsWith(subjectKey + ':')) {
          if (v === 'ok') mastered++;
          if (v === 'review') review++;
        }
      }
      return { mastered, review, total: totalExpected || 0 };
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    // Theme toggle
    const themeBtn = document.getElementById('themeToggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        localStorage.setItem(STORAGE_THEME, next);
        applyTheme(next);
      });
    }

    // Lightbox for images
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = `<button class="lightbox-close" aria-label="Fermer">✕</button><img alt=""><div class="lightbox-cap"></div>`;
    document.body.appendChild(lb);
    const lbImg = lb.querySelector('img');
    const lbCap = lb.querySelector('.lightbox-cap');
    function openLB(src, cap) {
      lbImg.src = src;
      lbCap.textContent = cap || '';
      lb.classList.add('open');
    }
    function closeLB() { lb.classList.remove('open'); lbImg.src = ''; }
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('lightbox-close')) closeLB(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLB(); });

    document.querySelectorAll('[data-lightbox]').forEach(el => {
      el.addEventListener('click', () => {
        const img = el.tagName === 'IMG' ? el : el.querySelector('img');
        const cap = el.getAttribute('data-caption') || (el.querySelector('figcaption')?.textContent) || img?.alt || '';
        if (img) openLB(img.src, cap);
      });
    });

    // ---- Subject page features ----
    const cards = Array.from(document.querySelectorAll('.q-card[data-qid]'));
    if (!cards.length) return;

    const subjectKey = document.body.getAttribute('data-subject') || 'subj';
    let progress = loadProgress();
    let activeYear = 'all';
    let activeTheme = 'all';
    let activeStatus = 'all';

    function updateProgressUI() {
      let ok = 0, rev = 0;
      cards.forEach(c => {
        const id = subjectKey + ':' + c.dataset.qid;
        const st = progress[id];
        c.classList.toggle('is-mastered', st === 'ok');
        c.classList.toggle('is-review', st === 'review');
        const bOk = c.querySelector('.btn-mark-ok');
        const bRev = c.querySelector('.btn-mark-rev');
        if (bOk) bOk.classList.toggle('is-on', st === 'ok');
        if (bRev) bRev.classList.toggle('is-on', st === 'review');
        if (st === 'ok') ok++;
        if (st === 'review') rev++;
      });
      const pct = cards.length ? Math.round((ok / cards.length) * 100) : 0;
      const bar = document.getElementById('subjectProgressBar');
      const txt = document.getElementById('subjectProgressText');
      if (bar) bar.style.width = pct + '%';
      if (txt) txt.textContent = `${ok} / ${cards.length} maîtrisées (${pct} %) · ${rev} à revoir`;
    }

    // Per-card buttons
    cards.forEach(c => {
      const qid = subjectKey + ':' + c.dataset.qid;
      const ans = c.querySelector('.q-answer-wrap');
      const tog = c.querySelector('.btn-toggle-ans');
      if (tog && ans) {
        tog.addEventListener('click', () => {
          const hidden = ans.classList.toggle('is-hidden');
          tog.textContent = hidden ? '👁 Voir la réponse' : '🙈 Masquer';
        });
      }
      const bOk = c.querySelector('.btn-mark-ok');
      const bRev = c.querySelector('.btn-mark-rev');
      if (bOk) bOk.addEventListener('click', () => {
        progress[qid] = progress[qid] === 'ok' ? '' : 'ok';
        saveProgress(progress);
        updateProgressUI();
        applyFilters();
      });
      if (bRev) bRev.addEventListener('click', () => {
        progress[qid] = progress[qid] === 'review' ? '' : 'review';
        saveProgress(progress);
        updateProgressUI();
        applyFilters();
      });
    });

    // Global show / hide all answers
    const hideAllBtn = document.getElementById('hideAllBtn');
    const showAllBtn = document.getElementById('showAllBtn');
    if (hideAllBtn) hideAllBtn.addEventListener('click', () => {
      cards.forEach(c => {
        c.querySelector('.q-answer-wrap')?.classList.add('is-hidden');
        const t = c.querySelector('.btn-toggle-ans');
        if (t) t.textContent = '👁 Voir la réponse';
      });
    });
    if (showAllBtn) showAllBtn.addEventListener('click', () => {
      cards.forEach(c => {
        c.querySelector('.q-answer-wrap')?.classList.remove('is-hidden');
        const t = c.querySelector('.btn-toggle-ans');
        if (t) t.textContent = '🙈 Masquer';
      });
    });

    // Filters & search
    const searchInput = document.getElementById('searchInput');
    const countEl = document.getElementById('filterCount');
    const emptyEl = document.getElementById('emptyState');

    function applyFilters() {
      const q = (searchInput?.value || '').trim().toLowerCase();
      let visible = 0;
      cards.forEach(c => {
        const y = c.dataset.year || '';
        const t = (c.dataset.theme || '').split(',');
        const st = progress[subjectKey + ':' + c.dataset.qid] || 'none';
        const matchY = activeYear === 'all' || y === activeYear;
        const matchT = activeTheme === 'all' || t.includes(activeTheme);
        const matchS = activeStatus === 'all'
          || (activeStatus === 'ok' && st === 'ok')
          || (activeStatus === 'review' && st === 'review')
          || (activeStatus === 'todo' && st !== 'ok');
        const matchQ = !q || c.textContent.toLowerCase().includes(q);
        const show = matchY && matchT && matchS && matchQ;
        c.style.display = show ? '' : 'none';
        if (show) visible++;
      });
      // Hide empty exam groups
      document.querySelectorAll('.exam-group').forEach(g => {
        const any = Array.from(g.querySelectorAll('.q-card')).some(c => c.style.display !== 'none');
        g.style.display = any ? '' : 'none';
      });
      if (countEl) countEl.textContent = `${visible} / ${cards.length} question(s) affichée(s)`;
      if (emptyEl) emptyEl.style.display = visible === 0 ? 'block' : 'none';
    }

    document.querySelectorAll('.chip[data-filter-year]').forEach(ch => {
      ch.addEventListener('click', () => {
        document.querySelectorAll('.chip[data-filter-year]').forEach(x => x.classList.remove('active'));
        ch.classList.add('active');
        activeYear = ch.dataset.filterYear;
        applyFilters();
      });
    });
    document.querySelectorAll('.chip[data-filter-theme]').forEach(ch => {
      ch.addEventListener('click', () => {
        document.querySelectorAll('.chip[data-filter-theme]').forEach(x => x.classList.remove('active'));
        ch.classList.add('active');
        activeTheme = ch.dataset.filterTheme;
        applyFilters();
      });
    });
    document.querySelectorAll('.chip[data-filter-status]').forEach(ch => {
      ch.addEventListener('click', () => {
        document.querySelectorAll('.chip[data-filter-status]').forEach(x => x.classList.remove('active'));
        ch.classList.add('active');
        activeStatus = ch.dataset.filterStatus;
        applyFilters();
      });
    });
    if (searchInput) searchInput.addEventListener('input', applyFilters);

    const resetBtn = document.getElementById('resetFiltersBtn');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      activeYear = 'all'; activeTheme = 'all'; activeStatus = 'all';
      if (searchInput) searchInput.value = '';
      document.querySelectorAll('.chip').forEach(ch => {
        const isAll = ch.dataset.filterYear === 'all' || ch.dataset.filterTheme === 'all' || ch.dataset.filterStatus === 'all';
        ch.classList.toggle('active', isAll);
      });
      applyFilters();
    });

    updateProgressUI();
    applyFilters();
  });
})();
