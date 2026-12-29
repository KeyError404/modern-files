/* امتحان السنة اللي فاتت: يستخدم نفس أصوات وأنيميشن وإعدادات app.js */
(function () {
  const KEY = 'om_last_year_exam_v1';
  const $ = (id) => document.getElementById(id);
  let questions = [];
  let filter = 'all';
  let state = { answers: {}, rightStreak: 0, wrongStreak: 0 };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const picked = (q) => state.answers[q.id];

  function updateStats() {
    const total = questions.length || 30;
    const done = questions.filter((q) => picked(q) !== undefined);
    const right = done.filter((q) => picked(q) === q.answer).length;
    $('lyCorrect').textContent = right;
    $('lyWrong').textContent = done.length - right;
    $('lyRightStreak').textContent = state.rightStreak;
    $('lyWrongStreak').textContent = state.wrongStreak;
    $('lyCardBadge').textContent = `${done.length} / ${total}`;
    $('lyProgressText').textContent = `تمت الإجابة على ${done.length} من ${total} سؤال`;
    $('lyProgressBar').style.width = `${(done.length / total) * 100}%`;

    const finished = done.length === total;
    $('lySummary').style.display = finished ? 'block' : 'none';
    if (finished) {
      const pct = Math.round((right / total) * 100);
      $('lySummaryTitle').textContent = pct >= 80 ? 'ممتاز! جاهز للامتحان 🎉' : pct >= 50 ? 'مستوى كويس، راجع الأخطاء 💪' : 'محتاج مراجعة تانية 📚';
      $('lySummaryText').textContent = `${right} صح من ${total} (${pct}%)`;
    }
  }

  function render() {
    updateStats();
    const list = questions.filter((q) => {
      const p = picked(q);
      if (filter === 'unanswered') return p === undefined;
      if (filter === 'right') return p === q.answer;
      if (filter === 'wrong') return p !== undefined && p !== q.answer;
      return true;
    });

    $('lyList').innerHTML = list.map((q) => {
      const p = picked(q);
      const done = p !== undefined;
      const ok = p === q.answer;
      const cls = (val) => 'tf-btn ' + (val ? 'btn-true' : 'btn-false')
        + (done && p === val ? (ok ? ' chosen-right' : ' chosen-wrong') : '')
        + (done && !ok && q.answer === val ? ' hint-right' : '');
      const btn = (val, label) => `<button type="button" class="${cls(val)}" data-id="${q.id}" data-val="${val}" ${done ? 'disabled' : ''}>${label}</button>`;
      const anim = animOn ? 'animate__animated animate__fadeInUp animate__faster' : '';
      const feedback = !done ? '' : `<div class="q-feedback ${ok ? 'right' : 'wrong'} show ${anim}">
        ${ok ? `✓ إجابة صحيحة! — ${CHEERS[q.id % CHEERS.length]}` : `✗ إجابة خاطئة! الصحيح: <strong>${q.answer ? 'صح ✓' : 'غلط ✗'}</strong>`}
        <span class="fb-note">${q.note || ''}</span></div>`;
      return `<article class="q-card ${done ? (ok ? 'answered-right' : 'answered-wrong') : ''}" id="ly-card-${q.id}">
        <div class="q-main-row">
          <div class="q-content"><span class="q-badge">س ${String(q.id).padStart(2, '0')}</span><div class="q-text">${q.text}</div></div>
          <div class="q-buttons">${btn(true, '<span>✓</span> صح')}${btn(false, '<span>✗</span> غلط')}</div>
        </div>${feedback}</article>`;
    }).join('') || '<p style="text-align:center">مفيش أسئلة في الفلتر ده.</p>';
  }

  function answer(id, val, btn) {
    const q = questions.find((x) => x.id === id);
    if (!q || picked(q) !== undefined) return;
    const r = btn.getBoundingClientRect();
    const ok = val === q.answer;
    state.answers[id] = val;
    state.rightStreak = ok ? state.rightStreak + 1 : 0;
    state.wrongStreak = ok ? 0 : state.wrongStreak + 1;
    save();
    render();

    if (ok) {
      sfxCorrect();
      popCounter('pilllyCorrect');
      popCounter('pilllyRightStreak');
      safeConfetti({ particleCount: 28, spread: 55, origin: { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight } });
    } else {
      sfxWrong();
      popCounter('pilllyWrong', true);
      popCounter('pilllyWrongStreak', true);
      const card = $(`ly-card-${id}`);
      if (card && animOn && typeof gsap !== 'undefined') {
        gsap.fromTo(card, { x: -10 }, { x: 0, duration: 0.48, ease: 'elastic.out(2.2, 0.22)', clearProps: 'transform' });
      }
    }

    if (animOn && ok && RIGHT_MILESTONES[state.rightStreak]) {
      setTimeout(() => showRightStreakOverlay(state.rightStreak), 220);
    } else if (animOn && !ok && [3, 5, 7, 10, 12].includes(state.wrongStreak)) {
      // true = من غير قفل الصفحة
      setTimeout(() => showStreakOverlay(state.wrongStreak, true), 220);
    } else if (autoNext) {
      const next = questions.find((x) => x.id > id && picked(x) === undefined);
      if (next) setTimeout(() => $(`ly-card-${next.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 620);
    }
  }

  $('lyList').addEventListener('click', (e) => {
    const b = e.target.closest('.tf-btn');
    if (b) answer(Number(b.dataset.id), b.dataset.val === 'true', b);
  });
  $('lyFilters').addEventListener('click', (e) => {
    const b = e.target.closest('.filter-pill');
    if (!b) return;
    filter = b.dataset.filter;
    $('lyFilters').querySelectorAll('.filter-pill').forEach((x) => x.classList.toggle('active', x === b));
    render();
  });
  function reset() {
    state = { answers: {}, rightStreak: 0, wrongStreak: 0 };
    save();
    render();
    scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('lyResetBtn').addEventListener('click', reset);
  $('lyAgainBtn').addEventListener('click', reset);

  window.renderLy = render;
  bindHubCardLaunch('cardLastYear', 'ly');

  fetch('./data/last_year_exam.json')
    .then((res) => { if (!res.ok) throw new Error(res.status); return res.json(); })
    .then((data) => { questions = data.questions; render(); })
    .catch(() => { $('lyList').textContent = 'تعذّر تحميل data/last_year_exam.json'; });
})();
