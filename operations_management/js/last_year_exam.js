(function () {
  const DATA_URL = './data/last_year_exam.json';
  const STORAGE_KEY = 'om_last_year_exam_v1';
  const SETTINGS_KEY = 'om_last_year_settings_v1';

  const card = document.getElementById('cardLastYear');
  const view = document.getElementById('lastYearView');
  const hubView = document.getElementById('hubView');
  const pageWrapper = document.getElementById('pageWrapper');
  if (!card || !view) return;

  const listEl = document.getElementById('lyList');
  const summaryEl = document.getElementById('lySummary');
  const cardBadgeEl = document.getElementById('lyCardBadge');
  const progressFillEl = document.getElementById('lyProgressFill');
  const progressTextEl = document.getElementById('lyProgressText');
  const correctEl = document.getElementById('lyCorrect');
  const wrongEl = document.getElementById('lyWrong');
  const rsEl = document.getElementById('lyRightStreak');
  const wsEl = document.getElementById('lyWrongStreak');
  const backBtn = document.getElementById('lyBackBtn');
  const resetBtn = document.getElementById('lyResetBtn');
  const settingsBtn = document.getElementById('lySettingsBtn');
  const modal = document.getElementById('lySettingsModal');
  const closeModalBtn = document.getElementById('lyCloseModal');
  const toggleAnim = document.getElementById('lyToggleAnim');
  const toggleSound = document.getElementById('lyToggleSound');
  const toggleScroll = document.getElementById('lyToggleScroll');
  const filterBtns = Array.from(document.querySelectorAll('.ly-filter-btn'));

  let questions = [];
  let currentFilter = 'all';
  let loaded = false;
  let audioCtx = null;

  let savedSnapshot = null;

  let state = loadJSON(STORAGE_KEY, {
    answers: {},
    rightStreak: 0,
    wrongStreak: 0
  });

  let settings = loadJSON(SETTINGS_KEY, {
    animations: true,
    sound: true,
    autoScroll: true
  });

  if (toggleAnim) toggleAnim.checked = !!settings.animations;
  if (toggleSound) toggleSound.checked = !!settings.sound;
  if (toggleScroll) toggleScroll.checked = !!settings.autoScroll;

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
    } catch {
      return fallback;
    }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
  }

  function playTone(isCorrect) {
    if (!settings.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = isCorrect ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(isCorrect ? 520 : 210, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(isCorrect ? 760 : 120, audioCtx.currentTime + 0.16);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.19);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.2);
    } catch {}
  }

  function getStats() {
    let correct = 0;
    let wrong = 0;
    questions.forEach((q) => {
      const picked = state.answers[q.id];
      if (picked === undefined) return;
      if (picked === q.answer) correct++;
      else wrong++;
    });
    return { correct, wrong, answered: correct + wrong, total: questions.length };
  }

  function updateUIStats() {
    const total = questions.length || 30;
    const { correct, wrong, answered } = getStats();
    const pct = total ? Math.round((answered / total) * 100) : 0;

    if (cardBadgeEl) cardBadgeEl.textContent = `${answered} / ${total}`;
    if (correctEl) correctEl.textContent = correct;
    if (wrongEl) wrongEl.textContent = wrong;
    if (rsEl) rsEl.textContent = state.rightStreak;
    if (wsEl) wsEl.textContent = state.wrongStreak;
    if (progressFillEl) progressFillEl.style.width = `${pct}%`;
    if (progressTextEl) progressTextEl.textContent = `تمت الإجابة على ${answered} من ${total} سؤال (${pct}%)`;

    if (summaryEl) {
      if (questions.length && answered === total) {
        const acc = Math.round((correct / total) * 100);
        summaryEl.hidden = false;
        summaryEl.innerHTML = '';

        const h2 = document.createElement('h2');
        h2.textContent = acc >= 80
          ? 'ممتاز! جاهز للامتحان 🎉'
          : acc >= 50
            ? 'مستوى كويس، راجع الأخطاء 💪'
            : 'محتاج مراجعة تانية على المنهج 📚';

        const p = document.createElement('p');
        p.textContent = `نتيجتك: ${correct} صح و ${wrong} غلط من أصل ${total} سؤال (${acc}%)`;

        const acts = document.createElement('div');
        acts.className = 'ly-summary-actions';

        const rBtn = document.createElement('button');
        rBtn.type = 'button';
        rBtn.className = 'ly-ans-btn';
        rBtn.textContent = '↻ إعادة الاختبار';
        rBtn.addEventListener('click', resetExam);

        const bBtn = document.createElement('button');
        bBtn.type = 'button';
        bBtn.className = 'ly-ans-btn';
        bBtn.textContent = '← العودة للهاب';
        bBtn.addEventListener('click', closeView);

        acts.append(rBtn, bBtn);
        summaryEl.append(h2, p, acts);
      } else {
        summaryEl.hidden = true;
      }
    }
  }

  function renderQuestions() {
    if (!listEl) return;
    listEl.innerHTML = '';

    const filtered = questions.filter((q) => {
      const picked = state.answers[q.id];
      if (currentFilter === 'wrong') return picked !== undefined && picked !== q.answer;
      if (currentFilter === 'unanswered') return picked === undefined;
      return true;
    });

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'ly-empty';
      empty.textContent = currentFilter === 'wrong'
        ? 'مفيش أخطاء في الفلتر ده حالياً.'
        : 'تمت الإجابة على كل الأسئلة.';
      listEl.appendChild(empty);
      return;
    }

    filtered.forEach((q) => {
      const picked = state.answers[q.id];
      const answered = picked !== undefined;
      const isRight = answered && picked === q.answer;

      const qCard = document.createElement('article');
      qCard.className = 'ly-q-card' + (answered ? (isRight ? ' is-correct' : ' is-wrong') : '');
      qCard.dataset.qid = q.id;

      const row = document.createElement('div');
      row.className = 'ly-q-row';

      const body = document.createElement('div');
      body.className = 'ly-q-body';

      const num = document.createElement('span');
      num.className = 'ly-q-num';
      num.textContent = q.id;

      const text = document.createElement('p');
      text.className = 'ly-q-text';
      text.textContent = q.text;

      body.append(num, text);

      const btns = document.createElement('div');
      btns.className = 'ly-q-btns';

      const trueBtn = document.createElement('button');
      trueBtn.type = 'button';
      trueBtn.className = 'ly-ans-btn';
      trueBtn.textContent = '✓ صح';
      trueBtn.disabled = answered;

      const falseBtn = document.createElement('button');
      falseBtn.type = 'button';
      falseBtn.className = 'ly-ans-btn';
      falseBtn.textContent = '✗ غلط';
      falseBtn.disabled = answered;

      if (answered) {
        if (picked === true) trueBtn.classList.add(isRight ? 'pick-ok' : 'pick-err');
        if (picked === false) falseBtn.classList.add(isRight ? 'pick-ok' : 'pick-err');
        if (!isRight) {
          if (q.answer === true) trueBtn.classList.add('reveal-ok');
          else falseBtn.classList.add('reveal-ok');
        }
      } else {
        trueBtn.addEventListener('click', () => handleAnswer(q, true));
        falseBtn.addEventListener('click', () => handleAnswer(q, false));
      }

      btns.append(trueBtn, falseBtn);
      row.append(body, btns);
      qCard.appendChild(row);

      if (answered) {
        const fb = document.createElement('div');
        fb.className = 'ly-feedback ' + (isRight ? 'ok' : 'err');
        fb.textContent = (isRight ? '✓ إجابة صحيحة — ' : `✗ إجابة خاطئة (الصحيح: ${q.answer ? 'صح' : 'غلط'}) — `) + (q.note || '');
        qCard.appendChild(fb);
      }

      listEl.appendChild(qCard);
    });
  }

  function handleAnswer(q, choice) {
    if (state.answers[q.id] !== undefined) return;
    state.answers[q.id] = choice;

    const isRight = choice === q.answer;
    if (isRight) {
      state.rightStreak += 1;
      state.wrongStreak = 0;
    } else {
      state.wrongStreak += 1;
      state.rightStreak = 0;
    }

    saveState();
    playTone(isRight);
    updateUIStats();
    renderQuestions();

    if (settings.animations) {
      const updatedCard = listEl.querySelector(`[data-qid="${q.id}"]`);
      if (updatedCard) updatedCard.classList.add('ly-pop');
    }

    if (settings.autoScroll && currentFilter === 'all') {
      const nextUnanswered = questions.find((item) => state.answers[item.id] === undefined && item.id > q.id);
      if (nextUnanswered) {
        setTimeout(() => {
          const nextEl = listEl.querySelector(`[data-qid="${nextUnanswered.id}"]`);
          if (nextEl) nextEl.scrollIntoView({ behavior: settings.animations ? 'smooth' : 'auto', block: 'center' });
        }, 280);
      }
    }
  }

  async function ensureData() {
    if (loaded) return;
    try {
      const res = await fetch(DATA_URL);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      questions = Array.isArray(data.questions) ? data.questions : [];
      loaded = true;
      updateUIStats();
      renderQuestions();
    } catch (err) {
      if (listEl) {
        listEl.innerHTML = `<div class="ly-empty">تعذّر تحميل ملف البيانات <code>${DATA_URL}</code>. تأكد من وجود الملف ومن تشغيل المشروع عبر Live Server أو خادم محلي.</div>`;
      }
    }
  }

  async function openView() {
    if (view.classList.contains('is-open')) return;

    const useWrapper = !!(pageWrapper && hubView && pageWrapper.contains(hubView) && !pageWrapper.contains(view));
    if (useWrapper) {
      savedSnapshot = {
        mode: 'wrapper',
        display: pageWrapper.style.display
      };
      pageWrapper.style.display = 'none';
    } else {
      const views = ['hubView', 'quizView', 'mcqView'].map((id) => {
        const el = document.getElementById(id);
        if (!el) return null;
        const item = {
          el,
          display: el.style.display,
          hadActive: el.classList.contains('active')
        };
        el.classList.remove('active');
        el.style.display = 'none';
        return item;
      }).filter(Boolean);
      savedSnapshot = { mode: 'views', views };
    }

    view.classList.add('is-open');
    window.scrollTo({ top: 0, behavior: settings.animations ? 'smooth' : 'auto' });
    await ensureData();
  }

  function closeView() {
    view.classList.remove('is-open');
    if (savedSnapshot) {
      if (savedSnapshot.mode === 'wrapper' && pageWrapper) {
        pageWrapper.style.display = savedSnapshot.display;
      } else if (savedSnapshot.mode === 'views') {
        savedSnapshot.views.forEach(({ el, display, hadActive }) => {
          el.style.display = display;
          if (hadActive) el.classList.add('active');
        });
      }
      savedSnapshot = null;
    }
    window.scrollTo({ top: 0, behavior: settings.animations ? 'smooth' : 'auto' });
  }

  function resetExam() {
    state = { answers: {}, rightStreak: 0, wrongStreak: 0 };
    saveState();
    currentFilter = 'all';
    filterBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.filter === 'all'));
    updateUIStats();
    renderQuestions();
    window.scrollTo({ top: 0, behavior: settings.animations ? 'smooth' : 'auto' });
  }

  function openModal() {
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  card.addEventListener('click', openView);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openView();
    }
  });

  if (backBtn) backBtn.addEventListener('click', closeView);
  if (resetBtn) resetBtn.addEventListener('click', resetExam);
  if (settingsBtn) settingsBtn.addEventListener('click', openModal);
  if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && modal.classList.contains('open')) closeModal();
  });

  if (toggleAnim) {
    toggleAnim.addEventListener('change', () => {
      settings.animations = toggleAnim.checked;
      saveSettings();
    });
  }
  if (toggleSound) {
    toggleSound.addEventListener('change', () => {
      settings.sound = toggleSound.checked;
      saveSettings();
    });
  }
  if (toggleScroll) {
    toggleScroll.addEventListener('change', () => {
      settings.autoScroll = toggleScroll.checked;
      saveSettings();
    });
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter || 'all';
      filterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      renderQuestions();
    });
  });

  ensureData();
})();