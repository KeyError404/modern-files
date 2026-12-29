/* ============================================================
   Operations Management Hub — المنطق البرمجي الكامل
   يحمّل جميع الأسئلة والإجابات والرسائل من ./data/questions.json
============================================================ */

const STORAGE_KEY = 'pom_hub_quiz_state_v1';
const MCQ_STORAGE_KEY = 'pom_hub_mcq_state_v1';
const DATA_URL = './data/questions.json';

// البيانات التي يتم تحميلها ديناميكيًا من ملف JSON
let MCQ_QUESTIONS = [];
let QUESTIONS = [];
let CHEERS = ['عاش!', 'تمام كده!', 'ممتاز!'];
let MILESTONES = {};
let RIGHT_MILESTONES = {};

// حالة اختبار صح وغلط
let answers = {};
let correctCount = 0;
let wrongCount = 0;
let wrongStreak = 0;
let maxStreak = 0;
let rightStreak = 0;
let maxRightStreak = 0;
let isLocked = false;
let currentFilter = 'all';
let searchTerm = '';
let soundOn = true;
let animOn = true;
let autoNext = false;
let isNavigating = false;
let audioCtx = null;

// حالة اختبار الاختيار من متعدد
let mcqAnswers = {};
let mcqCorrectCount = 0;
let mcqWrongCount = 0;
let mcqWrongStreak = 0;
let mcqMaxStreak = 0;
let mcqRightStreak = 0;
let mcqMaxRightStreak = 0;

/* ============================================================
   تحميل ملف البيانات data/questions.json
============================================================ */
async function loadQuestionsData() {
  const response = await fetch(DATA_URL, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`فشل تحميل ملف البيانات (HTTP ${response.status})`);
  }
  const data = await response.json();

  if (!Array.isArray(data.tfQuestions) || !Array.isArray(data.mcqQuestions)) {
    throw new Error('بنية ملف questions.json غير مكتملة');
  }

  QUESTIONS = data.tfQuestions;
  MCQ_QUESTIONS = data.mcqQuestions;
  if (Array.isArray(data.cheers) && data.cheers.length) {
    CHEERS = data.cheers;
  }
  MILESTONES = data.wrongMilestones || {};
  RIGHT_MILESTONES = data.rightMilestones || {};
}

function showDataError(message) {
  const banner = document.getElementById('dataErrorBanner');
  if (banner) {
    banner.textContent = message;
    banner.classList.add('show');
  }
}

/* ============================================================
   حفظ واسترجاع الحالة من localStorage
============================================================ */
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      answers,
      correctCount,
      wrongCount,
      wrongStreak,
      maxStreak,
      rightStreak,
      maxRightStreak,
      isLocked,
      soundOn,
      animOn,
      autoNext
    }));
  } catch (e) {
    console.warn('تعذّر حفظ حالة اختبار صح وغلط:', e);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      answers = parsed.answers || {};
      correctCount = Number(parsed.correctCount) || 0;
      wrongCount = Number(parsed.wrongCount) || 0;
      wrongStreak = Number(parsed.wrongStreak) || 0;
      maxStreak = Number(parsed.maxStreak) || 0;
      rightStreak = Number(parsed.rightStreak) || 0;
      maxRightStreak = Number(parsed.maxRightStreak) || 0;
      isLocked = Boolean(parsed.isLocked);
      if (typeof parsed.soundOn === 'boolean') soundOn = parsed.soundOn;
      if (typeof parsed.animOn === 'boolean') animOn = parsed.animOn;
      if (typeof parsed.autoNext === 'boolean') autoNext = parsed.autoNext;
    }
  } catch (e) {
    console.warn('تعذّر استرجاع حالة اختبار صح وغلط:', e);
  }
}

function saveMcqState() {
  try {
    localStorage.setItem(MCQ_STORAGE_KEY, JSON.stringify({
      answers: mcqAnswers,
      correctCount: mcqCorrectCount,
      wrongCount: mcqWrongCount,
      wrongStreak: mcqWrongStreak,
      maxStreak: mcqMaxStreak,
      rightStreak: mcqRightStreak,
      maxRightStreak: mcqMaxRightStreak
    }));
  } catch (e) {
    console.warn('تعذّر حفظ حالة الاختيار من متعدد:', e);
  }
}

function loadMcqState() {
  try {
    const raw = localStorage.getItem(MCQ_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      mcqAnswers = parsed.answers || {};
      mcqCorrectCount = Number(parsed.correctCount) || 0;
      mcqWrongCount = Number(parsed.wrongCount) || 0;
      mcqWrongStreak = Number(parsed.wrongStreak) || 0;
      mcqMaxStreak = Number(parsed.maxStreak) || 0;
      mcqRightStreak = Number(parsed.rightStreak) || 0;
      mcqMaxRightStreak = Number(parsed.maxRightStreak) || 0;
    }
  } catch (e) {
    console.warn('تعذّر استرجاع حالة الاختيار من متعدد:', e);
  }
}

/* ============================================================
   المؤثرات الصوتية عبر Web Audio API (بدون ملفات صوت خارجية)
============================================================ */
function ensureAudio() {
  if (!soundOn) return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch (e) {
    return null;
  }
}

function playTone(freq, endFreq, dur, type = 'sine', vol = 0.14, delay = 0) {
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch (e) {
    // تجاهل أخطاء الصوت في المتصفحات المقيدة
  }
}

function sfxCardLaunch() {
  playTone(330, 660, 0.12, 'triangle', 0.14, 0);
  playTone(523, 1046, 0.22, 'triangle', 0.12, 0.07);
}

function sfxCorrect() {
  playTone(587, 880, 0.14, 'triangle', 0.14, 0);
  playTone(880, 1175, 0.2, 'triangle', 0.13, 0.08);
}

function sfxWrong() {
  playTone(220, 145, 0.22, 'sawtooth', 0.12, 0);
  playTone(170, 110, 0.26, 'sawtooth', 0.11, 0.1);
}

function sfxMilestone(level) {
  if (level === 3) {
    playTone(420, 260, 0.22, 'triangle', 0.16, 0);
    playTone(300, 480, 0.25, 'sine', 0.13, 0.16);
  } else if (level === 5) {
    playTone(300, 620, 0.18, 'square', 0.09, 0);
    playTone(620, 240, 0.28, 'square', 0.09, 0.16);
  } else if (level === 7) {
    playTone(150, 38, 0.55, 'sawtooth', 0.2, 0);
    playTone(90, 28, 0.65, 'square', 0.14, 0.06);
  } else if (level === 10) {
    playTone(523, 523, 0.12, 'triangle', 0.14, 0);
    playTone(659, 659, 0.12, 'triangle', 0.14, 0.11);
    playTone(784, 784, 0.14, 'triangle', 0.14, 0.22);
    playTone(1046, 1046, 0.35, 'triangle', 0.16, 0.34);
  } else if (level === 12) {
    for (let i = 0; i < 3; i++) {
      playTone(760, 520, 0.18, 'sawtooth', 0.11, i * 0.28);
      playTone(520, 760, 0.18, 'sawtooth', 0.11, i * 0.28 + 0.14);
    }
  } else if (level === 15) {
    playTone(130, 32, 0.85, 'sawtooth', 0.22, 0);
    playTone(220, 55, 0.55, 'square', 0.15, 0.2);
    playTone(180, 90, 0.18, 'square', 0.18, 1.3);
  }
}

function sfxRightMilestone(level) {
  if (level === 4) {
    playTone(392, 523, 0.14, 'triangle', 0.14, 0);
    playTone(523, 659, 0.14, 'triangle', 0.14, 0.1);
    playTone(659, 880, 0.24, 'sawtooth', 0.08, 0.2);
  } else if (level === 8) {
    playTone(440, 440, 0.1, 'triangle', 0.12, 0);
    playTone(554, 554, 0.1, 'triangle', 0.12, 0.11);
    playTone(659, 880, 0.28, 'triangle', 0.15, 0.22);
  } else if (level === 14) {
    playTone(262, 523, 0.2, 'sawtooth', 0.1, 0);
    playTone(392, 784, 0.22, 'sawtooth', 0.11, 0.12);
    playTone(523, 1046, 0.35, 'triangle', 0.16, 0.25);
  } else if (level === 18) {
    playTone(480, 920, 0.16, 'sine', 0.15, 0);
    playTone(920, 540, 0.16, 'sine', 0.14, 0.15);
    playTone(600, 1200, 0.24, 'triangle', 0.14, 0.3);
  } else if (level === 25) {
    playTone(220, 220, 0.2, 'square', 0.06, 0);
    playTone(208, 208, 0.2, 'square', 0.06, 0.22);
    playTone(196, 175, 0.36, 'sawtooth', 0.09, 0.44);
  } else if (level === 30) {
    playTone(220, 880, 0.25, 'sawtooth', 0.14, 0);
    playTone(880, 140, 0.28, 'square', 0.12, 0.18);
    playTone(523, 1568, 0.32, 'triangle', 0.15, 0.35);
  } else if (level === 40) {
    playTone(523, 523, 0.18, 'sine', 0.13, 0);
    playTone(659, 659, 0.18, 'sine', 0.13, 0.12);
    playTone(784, 784, 0.18, 'sine', 0.13, 0.24);
    playTone(1046, 1318, 0.45, 'triangle', 0.14, 0.36);
  } else if (level === 50) {
    [523, 659, 784, 1046, 1318].forEach((n, idx) => {
      playTone(n, n * 1.02, 0.28, idx % 2 === 0 ? 'triangle' : 'sawtooth', 0.1, idx * 0.09);
    });
  }
}

function safeConfetti(opts) {
  if (!animOn) return;
  if (typeof confetti === 'function') {
    try { confetti(opts); } catch (e) {}
  }
}

/* ============================================================
   رسومات SVG الكرتونية لسلاسل الأخطاء والإجابات الصحيحة
============================================================ */
function getMascotSVG(level) {
  if (level === 3) {
    return `<svg viewBox="0 0 200 185" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(88,24) rotate(-14)" style="transform-origin:12px 24px; animation: wobbleMascot 1.3s ease-in-out infinite;">
        <polygon points="-24,26 -30,-6 -8,10 12,-14 32,10 52,-6 44,26" fill="#ffd43b" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="-30" cy="-8" r="5" fill="#d13f2c" stroke="#111" stroke-width="2.5"/>
        <circle cx="12" cy="-16" r="5.5" fill="#4cc9f0" stroke="#111" stroke-width="2.5"/>
        <circle cx="52" cy="-8" r="5" fill="#d13f2c" stroke="#111" stroke-width="2.5"/>
      </g>
      <circle cx="100" cy="106" r="54" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
      <circle cx="80" cy="96" r="13" fill="#fff" stroke="#111" stroke-width="3.5"/>
      <circle cx="120" cy="96" r="13" fill="#fff" stroke="#111" stroke-width="3.5"/>
      <circle cx="80" cy="97" r="5" fill="#111"/>
      <circle cx="120" cy="97" r="5" fill="#111"/>
      <path d="M66 76 Q80 66 92 76" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>
      <path d="M108 76 Q120 66 134 76" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="100" cy="130" rx="14" ry="12" fill="#d13f2c" stroke="#111" stroke-width="3.5"/>
      <path d="M144 66 Q154 82 144 88 Q134 82 144 66 Z" fill="#4cc9f0" stroke="#111" stroke-width="2.5" style="animation: sweatDrop 1.2s ease-in infinite;"/>
    </svg>`;
  }
  if (level === 5) {
    return `<svg viewBox="0 0 220 185" xmlns="http://www.w3.org/2000/svg">
      <g style="transform-origin:100px 98px; animation: wobbleMascot 1.6s ease-in-out infinite;">
        <path d="M46 66 Q88 22 148 56 Q156 68 134 72 Q96 58 46 66 Z" fill="#14213d" stroke="#111" stroke-width="4"/>
        <line x1="100" y1="36" x2="106" y2="20" stroke="#111" stroke-width="5" stroke-linecap="round"/>
        <circle cx="96" cy="102" r="52" fill="#ffd166" stroke="#111" stroke-width="4.5"/>
        <path d="M64 82 Q78 72 90 80" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="104" y1="84" x2="132" y2="82" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
        <ellipse cx="76" cy="96" rx="11" ry="6" fill="#fff" stroke="#111" stroke-width="3"/>
        <ellipse cx="116" cy="96" rx="11" ry="4" fill="#fff" stroke="#111" stroke-width="3"/>
        <circle cx="79" cy="96" r="3.8" fill="#111"/>
        <circle cx="119" cy="96" r="3.2" fill="#111"/>
        <path d="M74 126 Q98 132 118 120" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>
      </g>
      <g transform="translate(166,124) rotate(-14)">
        <ellipse cx="0" cy="0" rx="28" ry="20" fill="#fff3b0" stroke="#111" stroke-width="3.5"/>
        <circle cx="-12" cy="-6" r="5" fill="#d13f2c" stroke="#111" stroke-width="2"/>
        <circle cx="2" cy="-10" r="5" fill="#1b6b46" stroke="#111" stroke-width="2"/>
        <circle cx="14" cy="-2" r="5" fill="#1d4e89" stroke="#111" stroke-width="2"/>
        <circle cx="-4" cy="9" r="4.5" fill="#ffd166" stroke="#111" stroke-width="2"/>
      </g>
    </svg>`;
  }
  if (level === 7) {
    return `<svg viewBox="0 0 210 185" xmlns="http://www.w3.org/2000/svg">
      <g style="transform-origin:105px 30px; animation: orbitStars 2.5s linear infinite;">
        <text x="58" y="34" font-size="20">⭐</text>
        <text x="130" y="28" font-size="18">💥</text>
      </g>
      <circle cx="32" cy="90" r="12" fill="#fff" stroke="#111" stroke-width="2.5" style="animation: steamPuff 0.9s infinite;"/>
      <circle cx="176" cy="90" r="12" fill="#fff" stroke="#111" stroke-width="2.5" style="animation: steamPuff 0.9s 0.35s infinite;"/>
      <circle cx="105" cy="98" r="54" fill="#ffb703" stroke="#111" stroke-width="4.5"/>
      <path d="M62 84 Q78 70 94 84" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M116 84 Q132 70 148 84" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M72 114 Q105 152 138 114 Z" fill="#7a1c12" stroke="#111" stroke-width="4"/>
      <rect x="82" y="116" width="46" height="9" rx="3" fill="#fff"/>
      <g transform="translate(88,68) rotate(-14)" style="animation: wobbleMascot 0.9s infinite;">
        <rect x="0" y="18" width="44" height="36" rx="12" fill="#ffe66d" stroke="#111" stroke-width="3.5"/>
        <rect x="4" y="0" width="9" height="24" rx="4.5" fill="#ffe66d" stroke="#111" stroke-width="3"/>
        <rect x="14" y="-6" width="9" height="28" rx="4.5" fill="#ffe66d" stroke="#111" stroke-width="3"/>
        <rect x="24" y="-4" width="9" height="26" rx="4.5" fill="#ffe66d" stroke="#111" stroke-width="3"/>
        <rect x="34" y="2" width="9" height="22" rx="4.5" fill="#ffe66d" stroke="#111" stroke-width="3"/>
      </g>
    </svg>`;
  }
  if (level === 10) {
    return `<svg viewBox="0 0 240 185" xmlns="http://www.w3.org/2000/svg">
      <polygon points="80,48 114,12 128,50" fill="#d13f2c" stroke="#111" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="114" cy="11" r="7" fill="#ffe66d" stroke="#111" stroke-width="3"/>
      <circle cx="96" cy="100" r="52" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
      <circle cx="76" cy="92" r="10" fill="#fff" stroke="#111" stroke-width="3.5"/>
      <circle cx="78" cy="92" r="4.5" fill="#111"/>
      <path d="M106 92 Q116 82 126 92" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M68 118 Q96 146 124 118 Z" fill="#fff" stroke="#111" stroke-width="3.5"/>
      <g transform="translate(174,90) rotate(8)" style="animation: wobbleMascot 1.1s ease-in-out infinite;">
        <path d="M-22 -26 L22 -26 L16 10 Q0 24 -16 10 Z" fill="#ffd43b" stroke="#111" stroke-width="3.5"/>
        <rect x="-8" y="18" width="16" height="14" fill="#ffd43b" stroke="#111" stroke-width="3"/>
        <rect x="-18" y="31" width="36" height="11" rx="4" fill="#14213d" stroke="#111" stroke-width="3"/>
        <text x="0" y="-4" text-anchor="middle" font-family="IBM Plex Mono" font-size="11" font-weight="700" fill="#d13f2c">10x</text>
      </g>
      <g transform="translate(174,152) rotate(-8)">
        <rect x="-46" y="-16" width="92" height="32" rx="7" fill="#d9f3e5" stroke="#111" stroke-width="3"/>
        <text x="0" y="5" text-anchor="middle" font-family="Alexandria" font-size="12" font-weight="800" fill="#1b6b46">سمر مجاني 🎟</text>
      </g>
    </svg>`;
  }
  if (level === 12) {
    return `<svg viewBox="0 0 220 185" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(30,48) rotate(-22)" style="animation: floatPop 0.8s infinite alternate;">
        <rect x="-18" y="-12" width="36" height="24" rx="4" fill="#dcebff" stroke="#111" stroke-width="3"/>
        <line x1="0" y1="-12" x2="0" y2="12" stroke="#111" stroke-width="2.5"/>
      </g>
      <g transform="translate(186,44) rotate(20)" style="animation: floatPop 0.9s infinite alternate;">
        <rect x="-18" y="-12" width="36" height="24" rx="4" fill="#fde0dc" stroke="#111" stroke-width="3"/>
        <line x1="0" y1="-12" x2="0" y2="12" stroke="#111" stroke-width="2.5"/>
      </g>
      <circle cx="110" cy="98" r="54" fill="#ff756b" stroke="#111" stroke-width="4.5"/>
      <path d="M144 50 L150 60 L160 58 M148 70 L152 64 L160 70" fill="none" stroke="#111" stroke-width="3.5" stroke-linecap="round" style="transform-origin:152px 60px; animation: veinPulse 0.45s infinite;"/>
      <rect x="70" y="78" width="32" height="24" rx="5" fill="#fff" stroke="#14213d" stroke-width="5"/>
      <rect x="118" y="78" width="32" height="24" rx="5" fill="#fff" stroke="#14213d" stroke-width="5"/>
      <line x1="102" y1="88" x2="118" y2="88" stroke="#14213d" stroke-width="5"/>
      <circle cx="88" cy="90" r="5" fill="#111"/>
      <circle cx="132" cy="90" r="5" fill="#111"/>
      <line x1="68" y1="68" x2="102" y2="78" stroke="#111" stroke-width="6" stroke-linecap="round"/>
      <line x1="152" y1="68" x2="118" y2="78" stroke="#111" stroke-width="6" stroke-linecap="round"/>
      <path d="M78 118 L142 118 Q136 148 110 148 Q84 148 78 118 Z" fill="#111" stroke="#111" stroke-width="3"/>
      <rect x="88" y="120" width="44" height="9" rx="3" fill="#fff"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 210 185" xmlns="http://www.w3.org/2000/svg">
    <circle cx="105" cy="90" r="66" fill="none" stroke="#d13f2c" stroke-width="4" stroke-dasharray="10 6" style="transform-origin:105px 90px; animation: spinSpiral 4s linear infinite;"/>
    <circle cx="105" cy="86" r="52" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
    <path d="M68 26 L94 20" stroke="#111" stroke-width="5" stroke-linecap="round"/>
    <path d="M116 20 L142 26" stroke="#111" stroke-width="5" stroke-linecap="round"/>
    <g stroke="#d13f2c" stroke-width="5" stroke-linecap="round">
      <line x1="76" y1="68" x2="94" y2="86"/><line x1="94" y1="68" x2="76" y2="86"/>
      <line x1="116" y1="68" x2="134" y2="86"/><line x1="134" y1="68" x2="116" y2="86"/>
    </g>
    <rect x="76" y="102" width="58" height="62" rx="22" fill="#7a1c12" stroke="#111" stroke-width="4"/>
    <rect x="82" y="106" width="46" height="10" rx="4" fill="#fff"/>
    <ellipse cx="105" cy="152" rx="18" ry="10" fill="#ff6b81"/>
  </svg>`;
}

function getRightMascotSVG(level) {
  if (level === 4) {
    return `<svg viewBox="0 0 220 190" xmlns="http://www.w3.org/2000/svg">
      <g style="transform-origin:110px 150px; animation: flameFlicker 0.42s ease-in-out infinite alternate;">
        <path d="M52 146 Q30 92 72 64 Q66 28 110 8 Q154 28 148 64 Q190 92 168 146 Q142 174 110 170 Q78 174 52 146 Z" fill="#ff5400" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
        <path d="M68 142 Q54 96 86 76 Q84 44 110 26 Q136 44 134 76 Q166 96 152 142 Z" fill="#ff9e00" stroke="#111" stroke-width="2.5"/>
      </g>
      <circle cx="110" cy="108" r="46" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
      <path d="M78 88 L98 96" stroke="#111" stroke-width="5" stroke-linecap="round"/>
      <path d="M142 88 L122 96" stroke="#111" stroke-width="5" stroke-linecap="round"/>
      <circle cx="92" cy="102" r="9" fill="#fff" stroke="#111" stroke-width="3"/>
      <circle cx="128" cy="102" r="9" fill="#fff" stroke="#111" stroke-width="3"/>
      <circle cx="92" cy="102" r="4.5" fill="#d13f2c"/>
      <circle cx="128" cy="102" r="4.5" fill="#d13f2c"/>
      <path d="M84 124 Q110 150 136 124 Z" fill="#fff" stroke="#111" stroke-width="3.5"/>
      <text x="36" y="48" font-size="22" style="animation: sparkTwinkle 0.8s infinite;">🔥</text>
      <text x="164" y="48" font-size="22" style="animation: sparkTwinkle 0.8s 0.3s infinite;">🔥</text>
    </svg>`;
  }
  if (level === 8) {
    return `<svg viewBox="0 0 220 185" xmlns="http://www.w3.org/2000/svg">
      <circle cx="110" cy="96" r="54" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
      <path d="M118 62 Q132 50 146 62" fill="none" stroke="#111" stroke-width="5" stroke-linecap="round"/>
      <path d="M62 78 L104 78 L100 104 Q82 112 66 102 Z" fill="#14213d" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
      <path d="M116 78 L158 78 L154 102 Q138 112 120 104 Z" fill="#14213d" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
      <line x1="104" y1="84" x2="116" y2="84" stroke="#111" stroke-width="5"/>
      <line x1="72" y1="82" x2="82" y2="100" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity="0.8"/>
      <line x1="126" y1="82" x2="136" y2="100" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity="0.8"/>
      <path d="M84 126 Q114 134 136 116" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <g style="transform-origin:170px 44px; animation: sparkTwinkle 1.1s infinite;">
        <path d="M170 28 L174 40 L186 44 L174 48 L170 60 L166 48 L154 44 L166 40 Z" fill="#ffd43b" stroke="#111" stroke-width="2.5"/>
      </g>
      <g style="transform-origin:42px 58px; animation: sparkTwinkle 1.1s 0.4s infinite;">
        <path d="M42 46 L45 55 L54 58 L45 61 L42 70 L39 61 L30 58 L39 55 Z" fill="#4cc9f0" stroke="#111" stroke-width="2.2"/>
      </g>
    </svg>`;
  }
  if (level === 14) {
    return `<svg viewBox="0 0 260 190" xmlns="http://www.w3.org/2000/svg">
      <g style="transform-origin:130px 150px; animation: flameFlicker 0.34s ease-in-out infinite alternate;">
        <path d="M56 154 Q26 90 76 58 Q74 18 130 6 Q186 18 184 58 Q234 90 204 154 Z" fill="#d13f2c" stroke="#111" stroke-width="4"/>
        <path d="M78 148 Q56 96 96 68 Q94 34 130 22 Q166 34 164 68 Q204 96 182 148 Z" fill="#ff9f1c" stroke="#111" stroke-width="3"/>
      </g>
      <g style="transform-origin:78px 132px; animation: muscleFlexL 0.75s ease-in-out infinite;">
        <path d="M78 130 L42 130 Q18 128 20 96 L28 66 Q38 56 48 66 L44 92 Q66 78 78 106 Z" fill="#ffe66d" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
        <path d="M40 100 Q52 90 64 102" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g style="transform-origin:182px 132px; animation: muscleFlexR 0.75s ease-in-out infinite;">
        <path d="M182 130 L218 130 Q242 128 240 96 L232 66 Q222 56 212 66 L216 92 Q194 78 182 106 Z" fill="#ffe66d" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
        <path d="M220 100 Q208 90 196 102" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"/>
      </g>
      <circle cx="130" cy="108" r="46" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
      <rect x="86" y="72" width="88" height="16" rx="5" fill="#14213d" stroke="#111" stroke-width="3"/>
      <text x="130" y="84" text-anchor="middle" font-family="IBM Plex Mono" font-size="11" font-weight="700" fill="#ffe66d">A+ BEAST</text>
      <path d="M98 98 L118 104 M162 98 L142 104" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="110" cy="108" r="6" fill="#fff" stroke="#111" stroke-width="2.5"/>
      <circle cx="150" cy="108" r="6" fill="#fff" stroke="#111" stroke-width="2.5"/>
      <path d="M100 124 L160 124 Q152 146 130 146 Q108 146 100 124 Z" fill="#fff" stroke="#111" stroke-width="3.5"/>
    </svg>`;
  }
  if (level === 18) {
    return `<svg viewBox="0 0 220 185" xmlns="http://www.w3.org/2000/svg">
      <text x="26" y="54" font-family="IBM Plex Mono" font-size="34" font-weight="700" fill="#d13f2c" style="animation: floatPop 0.7s infinite alternate;">!</text>
      <text x="172" y="54" font-family="IBM Plex Mono" font-size="34" font-weight="700" fill="#1d4e89" style="animation: floatPop 0.7s 0.25s infinite alternate;">?</text>
      <circle cx="110" cy="98" r="52" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
      <circle cx="88" cy="88" r="16" fill="#fff" stroke="#111" stroke-width="3.5"/>
      <circle cx="132" cy="88" r="16" fill="#fff" stroke="#111" stroke-width="3.5"/>
      <circle cx="88" cy="88" r="4.5" fill="#111"/>
      <circle cx="132" cy="88" r="4.5" fill="#111"/>
      <path d="M72 64 Q88 50 104 62" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M116 62 Q132 50 148 64" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <ellipse cx="110" cy="128" rx="18" ry="20" fill="#7a1c12" stroke="#111" stroke-width="3.5"/>
      <ellipse cx="58" cy="116" rx="14" ry="22" transform="rotate(-14 58 116)" fill="#ffd166" stroke="#111" stroke-width="3.5"/>
      <ellipse cx="162" cy="116" rx="14" ry="22" transform="rotate(14 162 116)" fill="#ffd166" stroke="#111" stroke-width="3.5"/>
    </svg>`;
  }
  if (level === 25) {
    return `<svg viewBox="0 0 230 190" xmlns="http://www.w3.org/2000/svg">
      <circle cx="106" cy="108" r="48" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
      <path d="M52 76 Q106 20 160 76 Z" fill="#8d5524" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
      <path d="M44 76 Q74 62 106 76 Q138 62 168 76 Q138 88 106 76 Q74 88 44 76 Z" fill="#c68642" stroke="#111" stroke-width="3.5"/>
      <circle cx="106" cy="36" r="6" fill="#14213d" stroke="#111" stroke-width="2.5"/>
      <line x1="72" y1="88" x2="100" y2="96" stroke="#111" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="86" cy="102" rx="10" ry="5" fill="#fff" stroke="#111" stroke-width="3"/>
      <circle cx="90" cy="102" r="3.5" fill="#111"/>
      <circle cx="128" cy="102" r="13" fill="#fff" stroke="#111" stroke-width="3"/>
      <circle cx="132" cy="102" r="6.5" fill="#111"/>
      <path d="M84 134 Q102 126 120 134" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <g style="transform-origin:152px 136px; animation: wobbleMascot 1.4s ease-in-out infinite;">
        <circle cx="130" cy="102" r="24" fill="rgba(155,246,255,0.42)" stroke="#14213d" stroke-width="5"/>
        <line x1="147" y1="120" x2="176" y2="152" stroke="#111" stroke-width="11" stroke-linecap="round"/>
        <line x1="147" y1="120" x2="176" y2="152" stroke="#8d5524" stroke-width="5" stroke-linecap="round"/>
      </g>
      <text x="180" y="64" font-family="IBM Plex Mono" font-size="24" font-weight="700" fill="#d13f2c" style="animation: sparkTwinkle 0.9s infinite;">???</text>
    </svg>`;
  }
  if (level === 30) {
    return `<svg viewBox="0 0 230 190" xmlns="http://www.w3.org/2000/svg">
      <polygon points="36,34 18,84 40,84 22,138 66,74 44,74" fill="#ffe66d" stroke="#111" stroke-width="3" style="animation: boltFlash 0.45s infinite;"/>
      <polygon points="196,34 176,84 198,84 180,138 224,74 202,74" fill="#00bbf9" stroke="#111" stroke-width="3" style="animation: boltFlash 0.45s 0.2s infinite;"/>
      <path d="M62 84 L48 48 L80 62 L88 18 L108 54 L120 12 L134 52 L158 24 L154 62 L182 48 L166 84" fill="#14213d" stroke="#111" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="115" cy="108" r="48" fill="#ffb703" stroke="#111" stroke-width="4.5"/>
      <circle cx="92" cy="96" r="18" fill="#fff" stroke="#d13f2c" stroke-width="4"/>
      <circle cx="138" cy="96" r="18" fill="#fff" stroke="#d13f2c" stroke-width="4"/>
      <circle cx="92" cy="96" r="4" fill="#111"/>
      <circle cx="138" cy="96" r="4" fill="#111"/>
      <rect x="88" y="120" width="54" height="50" rx="18" fill="#7a1c12" stroke="#111" stroke-width="4"/>
      <rect x="94" y="124" width="42" height="9" rx="3" fill="#fff"/>
      <text x="115" y="185" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="700" fill="#14213d">1000 IQ?</text>
    </svg>`;
  }
  if (level === 40) {
    return `<svg viewBox="0 0 230 185" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="115" cy="34" rx="44" ry="11" fill="none" stroke="#ffd43b" stroke-width="7"/>
      <ellipse cx="115" cy="34" rx="44" ry="11" fill="none" stroke="#111" stroke-width="2.5"/>
      <g style="transform-origin:164px 90px; animation: ribbonWave 1.1s ease-in-out infinite;">
        <path d="M164 88 Q194 78 208 98 L194 106 Q178 96 164 98 Z" fill="#14213d" stroke="#111" stroke-width="3"/>
        <path d="M164 92 Q186 112 204 126 L186 130 Q174 114 162 100 Z" fill="#d13f2c" stroke="#111" stroke-width="3"/>
      </g>
      <circle cx="115" cy="98" r="52" fill="#ffe66d" stroke="#111" stroke-width="4.5"/>
      <rect x="61" y="76" width="108" height="28" rx="8" fill="#14213d" stroke="#111" stroke-width="3.5"/>
      <text x="115" y="95" text-anchor="middle" font-family="Alexandria" font-size="12" font-weight="800" fill="#ffe66d">بدون نظر ✓</text>
      <path d="M88 126 Q115 144 142 126" fill="none" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>
      <text x="26" y="70" font-size="22" style="animation: sparkTwinkle 1s infinite;">✅</text>
      <text x="174" y="56" font-size="20" style="animation: sparkTwinkle 1s 0.4s infinite;">✨</text>
    </svg>`;
  }
  return `<svg viewBox="0 0 240 195" xmlns="http://www.w3.org/2000/svg">
    <g style="transform-origin:120px 128px; animation: spinSpiral 8s linear infinite;">
      <ellipse cx="120" cy="128" rx="92" ry="26" fill="none" stroke="#00bbf9" stroke-width="3.5" stroke-dasharray="10 6"/>
    </g>
    <circle cx="120" cy="134" r="46" fill="#1d4e89" stroke="#111" stroke-width="4.5"/>
    <path d="M88 118 Q108 106 118 124 Q108 144 92 142 Z" fill="#52b788" stroke="#111" stroke-width="2.5"/>
    <path d="M130 112 Q152 118 156 140 Q138 158 126 142 Z" fill="#52b788" stroke="#111" stroke-width="2.5"/>
    <path d="M104 156 Q120 152 132 164 L118 176 Z" fill="#52b788" stroke="#111" stroke-width="2.2"/>
    <g style="transform-origin:120px 66px; animation: brainPulse 1.1s ease-in-out infinite;">
      <path d="M78 72 C62 72 60 44 82 40 C86 22 112 20 120 34 C128 20 154 22 158 40 C180 44 178 72 162 72 C158 88 134 90 120 82 C106 90 82 88 78 72 Z" fill="#ff9ebb" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
      <path d="M98 44 Q112 52 104 66 M142 44 Q128 52 136 66 M120 34 L120 80" fill="none" stroke="#c9184a" stroke-width="3" stroke-linecap="round"/>
      <polygon points="94,28 90,6 108,18 120,0 132,18 150,6 146,28" fill="#ffd43b" stroke="#111" stroke-width="3.5" stroke-linejoin="round"/>
    </g>
    <text x="24" y="54" font-size="22" style="animation: sparkTwinkle 0.8s infinite;">⚡</text>
    <text x="194" y="54" font-size="22" style="animation: sparkTwinkle 0.8s 0.3s infinite;">⚡</text>
    <text x="36" y="168" font-size="20" style="animation: sparkTwinkle 1s 0.2s infinite;">👑</text>
    <text x="186" y="168" font-size="20" style="animation: sparkTwinkle 1s 0.5s infinite;">✨</text>
  </svg>`;
}

/* ============================================================
   تحديث إحصائيات الصفحة الرئيسية وشريط الاختبارات
============================================================ */
function updateHubStats() {
  const tfTotal = QUESTIONS.length;
  const mcqTotal = MCQ_QUESTIONS.length;
  const solved = Object.keys(answers).length;
  const mcqSolved = Object.keys(mcqAnswers).length;
  const totalQuestions = tfTotal + mcqTotal;
  const totalSolved = solved + mcqSolved;
  const totalCorrect = correctCount + mcqCorrectCount;
  const acc = totalSolved ? Math.round((totalCorrect / totalSolved) * 100) : 0;
  const pct = tfTotal ? Math.round((solved / tfTotal) * 100) : 0;
  const mcqPct = mcqTotal ? Math.round((mcqSolved / mcqTotal) * 100) : 0;

  document.getElementById('hubHdrSolved').textContent = `${totalSolved}/${totalQuestions}`;
  document.getElementById('hubHdrAcc').textContent = `${acc}%`;
  document.getElementById('hubProgressText').textContent = `تمت الإجابة على ${solved} من ${tfTotal} سؤال`;
  document.getElementById('hubProgressMini').textContent = `✓ ${correctCount} · ✗ ${wrongCount}`;
  document.getElementById('hubMiniFill').style.width = `${pct}%`;

  document.getElementById('hubMcqProgressText').textContent = `تمت الإجابة على ${mcqSolved} من ${mcqTotal} أسئلة`;
  document.getElementById('hubMcqProgressMini').textContent = `✓ ${mcqCorrectCount} · ✗ ${mcqWrongCount}`;
  document.getElementById('hubMcqMiniFill').style.width = `${mcqPct}%`;

  const mcqStatusEl = document.getElementById('hubMcqStatus');
  const mcqStatusText = document.getElementById('hubMcqStatusText');
  const mcqCtaText = document.getElementById('hubMcqCtaText');
  if (mcqStatusEl && mcqStatusText && mcqCtaText) {
    mcqStatusEl.className = 'status-badge';
    if (mcqTotal > 0 && mcqSolved >= mcqTotal) {
      mcqStatusText.textContent = `مكتمل (${mcqCorrectCount}/${mcqTotal}) ✓`;
      mcqCtaText.textContent = 'مراجعة النتيجة والأسئلة';
    } else if (mcqSolved > 0) {
      mcqStatusEl.classList.add('in-progress');
      mcqStatusText.textContent = 'جاري الحل';
      mcqCtaText.textContent = 'استكمل الاختبار الاختاري';
    } else {
      mcqStatusEl.classList.add('in-progress');
      mcqStatusText.textContent = 'جاهز للبدء';
      mcqCtaText.textContent = 'ابدأ الاختبار الاختاري الآن';
    }
  }

  const statusEl = document.getElementById('hubCardStatus');
  const statusText = document.getElementById('hubCardStatusText');
  const ctaText = document.getElementById('hubCtaText');
  statusEl.className = 'status-badge';

  if (isLocked) {
    statusEl.classList.add('locked');
    statusText.textContent = 'مقفل 🔒';
    ctaText.textContent = 'عرض الاختبار / فتح القفل';
  } else if (tfTotal > 0 && solved >= tfTotal) {
    statusText.textContent = 'مكتمل ✓';
    ctaText.textContent = 'مراجعة النتيجة والأسئلة';
  } else if (solved > 0) {
    statusEl.classList.add('in-progress');
    statusText.textContent = 'جاري الحل';
    ctaText.textContent = 'استكمل الاختبار';
  } else {
    statusText.textContent = 'جاهز للبدء';
    ctaText.textContent = 'ابدأ الاختبار الآن';
  }
}

function updateHUD() {
  const tfTotal = QUESTIONS.length;
  const answered = Object.keys(answers).length;
  const remaining = Math.max(0, tfTotal - answered);
  const pct = tfTotal ? (answered / tfTotal) * 100 : 0;

  document.getElementById('progressBar').style.width = `${pct}%`;
  document.getElementById('hdrCorrect').textContent = correctCount;
  document.getElementById('hdrWrong').textContent = wrongCount;
  document.getElementById('hdrRightStreak').textContent = rightStreak;
  document.getElementById('hdrStreak').textContent = `${wrongStreak}/15`;

  document.getElementById('metaTotal').textContent = tfTotal;
  document.getElementById('metaAnswered').textContent = answered;
  document.getElementById('metaRemaining').textContent = remaining;
  document.getElementById('metaMaxRightStreak').textContent = maxRightStreak;
  document.getElementById('metaMaxStreak').textContent = maxStreak;

  const fAll = document.getElementById('fAll');
  if (fAll) fAll.textContent = tfTotal;
  document.getElementById('fUnanswered').textContent = remaining;
  document.getElementById('fRight').textContent = correctCount;
  document.getElementById('fWrong').textContent = wrongCount;

  const soundBtn = document.getElementById('soundToggleBtn');
  soundBtn.textContent = soundOn ? '🔊 الصوت: شغال' : '🔇 الصوت: مكتوم';
  soundBtn.classList.toggle('is-on', soundOn);

  const autoBtn = document.getElementById('autoNextBtn');
  autoBtn.textContent = autoNext ? '⏭ التنقل التلقائي: شغال' : '⏭ التنقل التلقائي: متوقف';
  autoBtn.classList.toggle('is-on', autoNext);

  const mcqSoundBtn = document.getElementById('mcqSoundToggleBtn');
  if (mcqSoundBtn) {
    mcqSoundBtn.textContent = soundOn ? '🔊 الصوت: شغال' : '🔇 الصوت: مكتوم';
    mcqSoundBtn.classList.toggle('is-on', soundOn);
  }
  const mcqAutoBtn = document.getElementById('mcqAutoNextBtn');
  if (mcqAutoBtn) {
    mcqAutoBtn.textContent = autoNext ? '⏭ التنقل التلقائي: شغال' : '⏭ التنقل التلقائي: متوقف';
    mcqAutoBtn.classList.toggle('is-on', autoNext);
  }

  applyAnimMode();
  syncSettingsModal();

  const rPill = document.getElementById('pillRightStreak');
  if (rPill) {
    rPill.classList.remove('r-heat-1', 'r-heat-2', 'r-heat-3', 'r-heat-4');
    if (rightStreak >= 14) rPill.classList.add('r-heat-4');
    else if (rightStreak >= 8) rPill.classList.add('r-heat-3');
    else if (rightStreak >= 4) rPill.classList.add('r-heat-2');
    else if (rightStreak >= 2) rPill.classList.add('r-heat-1');
  }

  const pill = document.getElementById('pillStreak');
  pill.classList.remove('heat-1', 'heat-2', 'heat-3', 'heat-4');
  if (wrongStreak >= 10) pill.classList.add('heat-4');
  else if (wrongStreak >= 7) pill.classList.add('heat-3');
  else if (wrongStreak >= 4) pill.classList.add('heat-2');
  else if (wrongStreak >= 2) pill.classList.add('heat-1');

  document.getElementById('sumScore').textContent = `${correctCount} / ${tfTotal}`;
  const scorePct = answered && tfTotal ? Math.round((correctCount / tfTotal) * 100) : 0;
  document.getElementById('sumPct').textContent = `${scorePct}%`;
  document.getElementById('sumWrong').textContent = wrongCount;
  document.getElementById('sumMaxStreak').textContent = maxStreak;

  if (tfTotal > 0 && answered === tfTotal) {
    const titleEl = document.getElementById('summaryTitle');
    const subEl = document.getElementById('summarySubtitle');
    if (scorePct >= 90) {
      titleEl.textContent = '👑 يا برنس الدفعة! أداء أسطوري!';
      subEl.textContent = 'مستوى يشرّف والله، ادخل الامتحان وإنت حاطط رجل على رجل.';
    } else if (scorePct >= 75) {
      titleEl.textContent = '🔥 ممتاز جدًا! شوية مراجعة وهتقفل!';
      subEl.textContent = 'راجع بس الأسئلة الحمراء اللي غلطت فيها وهتبقى في السليم.';
    } else if (scorePct >= 50) {
      titleEl.textContent = '😅 على الحافة يا فنان!';
      subEl.textContent = 'نجحت بس محتاجين لفة سريعة على الملزمة قبل اللجنة.';
    } else {
      titleEl.textContent = '📚 واضح إنك كنت بتجرب الحظ!';
      subEl.textContent = 'ولا يهمك، عيد الاختبار بعد ما تقرأ الملزمة وهتشوف الفرق.';
    }
  }
  updateHubStats();
}

function popCounter(id, isShake = false) {
  if (!animOn || typeof gsap === 'undefined') return;
  const el = document.getElementById(id);
  if (!el) return;
  if (isShake) {
    gsap.fromTo(el, { x: -6 }, { x: 0, duration: 0.4, ease: 'elastic.out(2, 0.25)', clearProps: 'transform' });
  } else {
    gsap.fromTo(el, { scale: 1.3 }, { scale: 1, duration: 0.42, ease: 'back.out(2.2)', clearProps: 'transform' });
  }
}

/* ============================================================
   إدارة الأنيميشن والإعدادات
============================================================ */
function applyAnimMode() {
  document.body.classList.toggle('no-anim', !animOn);
  ['animToggleBtn', 'mcqAnimToggleBtn', 'hubAnimToggleBtn'].forEach(btnId => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.textContent = animOn ? '✨ الأنيميشن: شغال' : '🚫 الأنيميشن: متوقف';
    btn.classList.toggle('is-on', animOn);
    btn.classList.toggle('is-off', !animOn);
  });
  syncSettingsModal();
}

function syncSettingsModal() {
  const mAnim = document.getElementById('modalAnimToggleBtn');
  if (mAnim) {
    mAnim.textContent = animOn ? 'شغال ✓' : 'متوقف ✕';
    mAnim.classList.toggle('is-on', animOn);
    mAnim.classList.toggle('is-off', !animOn);
  }
  const mSound = document.getElementById('modalSoundToggleBtn');
  if (mSound) {
    mSound.textContent = soundOn ? 'شغال ✓' : 'مكتوم ✕';
    mSound.classList.toggle('is-on', soundOn);
    mSound.classList.toggle('is-off', !soundOn);
  }
  const mAuto = document.getElementById('modalAutoNextBtn');
  if (mAuto) {
    mAuto.textContent = autoNext ? 'شغال ✓' : 'متوقف ✕';
    mAuto.classList.toggle('is-on', autoNext);
    mAuto.classList.toggle('is-off', !autoNext);
  }
}

function openSettingsModal() {
  syncSettingsModal();
  const modal = document.getElementById('settingsModal');
  if (modal) modal.classList.add('open');
}

function closeSettingsModal() {
  const modal = document.getElementById('settingsModal');
  if (modal) modal.classList.remove('open');
}

function toggleAnimations() {
  animOn = !animOn;
  saveState();
  applyAnimMode();
}

function toggleSound() {
  soundOn = !soundOn;
  saveState();
  updateHUD();
}

function toggleAutoNext() {
  autoNext = !autoNext;
  saveState();
  updateHUD();
}

/* ============================================================
   التنقل بين الشاشات مع الستارة السينمائية
============================================================ */
function setActiveViewInstant(viewName) {
  const hub = document.getElementById('hubView');
  const quiz = document.getElementById('quizView');
  const mcq = document.getElementById('mcqView');
  const ly = document.getElementById('lyView');
  ly.classList.remove('active-view');
  hub.classList.remove('active-view');
  quiz.classList.remove('active-view');
  mcq.classList.remove('active-view');
  document.body.classList.remove('page-locked');
  document.getElementById('lockOverlay').classList.remove('open');

  if (viewName === 'quiz') {
    quiz.classList.add('active-view');
    if (location.hash !== '#quiz') history.replaceState(null, '', '#quiz');
    if (isLocked) triggerLockScreen();
  } else if (viewName === 'mcq') {
    mcq.classList.add('active-view');
    if (location.hash !== '#mcq') history.replaceState(null, '', '#mcq');
    updateMcqHUD();
    renderMcqQuestions();
  } else if (viewName === 'ly') {
    ly.classList.add('active-view');
    if (location.hash !== '#ly') history.replaceState(null, '', '#ly');
    window.renderLy?.();
  } else {
    hub.classList.add('active-view');
    if (location.hash !== '#hub') history.replaceState(null, '', '#hub');
    updateHubStats();
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function navigateTo(viewName) {
  if (isNavigating) return;
  isNavigating = true;

  const curtain = document.getElementById('transitionCurtain');
  const strips = curtain.querySelectorAll('.curtain-strip');
  const labelWrap = document.getElementById('curtainLabelWrap');
  const labelText = document.getElementById('curtainText');
  labelText.textContent = viewName === 'ly'
    ? 'جارٍ فتح: امتحان السنة اللي فاتت'
    : viewName === 'quiz'
    ? 'جارٍ فتح: أسئلة صح وغلط لمادة إدارة الإنتاج والعمليات'
    : viewName === 'mcq'
      ? 'جارٍ فتح: أسئلة اختيار من متعدد لمادة إدارة الإنتاج والعمليات'
      : 'جارٍ العودة إلى: إدارة الإنتاج والعمليات';

  if (!animOn || typeof gsap === 'undefined') {
    setActiveViewInstant(viewName);
    isNavigating = false;
    return;
  }

  curtain.classList.add('is-active');
  const tl = gsap.timeline({
    onComplete: () => {
      curtain.classList.remove('is-active');
      isNavigating = false;
    }
  });

  const fromX = viewName === 'hub' ? '-100%' : '100%';
  const toX = viewName === 'hub' ? '100%' : '-100%';

  tl.set(strips, { x: fromX })
    .set(labelWrap, { opacity: 0, scale: 0.9 })
    .to(strips, { x: '0%', duration: 0.38, stagger: 0.06, ease: 'power3.inOut' })
    .to(labelWrap, { opacity: 1, scale: 1, duration: 0.2, ease: 'back.out(1.7)' }, '-=0.14')
    .add(() => setActiveViewInstant(viewName))
    .to(labelWrap, { opacity: 0, scale: 0.94, duration: 0.16 }, '+=0.22')
    .to(strips, { x: toX, duration: 0.38, stagger: { amount: 0.12, from: 'end' }, ease: 'power3.inOut' });
}

function bindHubCardLaunch(cardId, targetView) {
  const card = document.getElementById(cardId);
  if (!card) return;
  const launch = (ev) => {
    if (isNavigating) return;
    sfxCardLaunch();
    if (!animOn) {
      navigateTo(targetView);
      return;
    }
    card.classList.add('is-pressing');

    const rect = card.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 0.45;
    const ripple = document.createElement('span');
    ripple.className = 'card-ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    const clientX = (ev && typeof ev.clientX === 'number' && ev.clientX > 0) ? ev.clientX : rect.left + rect.width / 2;
    const clientY = (ev && typeof ev.clientY === 'number' && ev.clientY > 0) ? ev.clientY : rect.top + rect.height / 2;
    ripple.style.left = `${clientX - rect.left - size / 2}px`;
    ripple.style.top = `${clientY - rect.top - size / 2}px`;
    card.appendChild(ripple);
    setTimeout(() => ripple.remove(), 600);

    safeConfetti({
      particleCount: 30,
      spread: 60,
      origin: {
        x: Math.min(0.95, Math.max(0.05, clientX / window.innerWidth)),
        y: Math.min(0.95, Math.max(0.05, clientY / window.innerHeight))
      },
      colors: targetView === 'mcq' ? ['#1d4e89', '#0f4c5c', '#ffe66d', '#fff'] : ['#d13f2c', '#14213d', '#ffe66d', '#1b6b46']
    });

    setTimeout(() => {
      card.classList.remove('is-pressing');
      navigateTo(targetView);
    }, 210);
  };

  card.addEventListener('click', launch);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      launch(e);
    }
  });
}

function setupHubCard() {
  bindHubCardLaunch('hubQuizCard', 'quiz');
  bindHubCardLaunch('hubMcqCard', 'mcq');
}

/* ============================================================
   منطق اختبار صح وغلط (82 سؤال)
============================================================ */
function renderQuestions() {
  const list = document.getElementById('questionsList');
  if (!list) return;
  const term = searchTerm.trim().toLowerCase();

  const filtered = QUESTIONS.filter(q => {
    const chosen = answers[q.id];
    const isAnswered = chosen !== undefined;
    const isRight = isAnswered && chosen === q.ans;
    const isWrong = isAnswered && chosen !== q.ans;

    if (currentFilter === 'unanswered' && isAnswered) return false;
    if (currentFilter === 'right' && !isRight) return false;
    if (currentFilter === 'wrong' && !isWrong) return false;

    if (term) {
      const hay = `${q.id} س${q.id} ${q.text}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">لا توجد أسئلة مطابقة للفلتر أو البحث الحالي.</div>`;
    return;
  }

  list.innerHTML = filtered.map(q => {
    const chosen = answers[q.id];
    const isAnswered = chosen !== undefined;
    const isRight = isAnswered && chosen === q.ans;
    const cardState = isAnswered ? (isRight ? 'answered-right' : 'answered-wrong') : '';
    const conflictCls = q.conflict ? 'is-conflict-card' : '';
    const qNum = String(q.id).padStart(2, '0');

    let trueClass = 'tf-btn btn-true';
    let falseClass = 'tf-btn btn-false';
    if (isAnswered) {
      if (chosen === true) trueClass += isRight ? ' chosen-right' : ' chosen-wrong';
      if (chosen === false) falseClass += isRight ? ' chosen-right' : ' chosen-wrong';
      if (!isRight && q.ans === true) trueClass += ' hint-right';
      if (!isRight && q.ans === false) falseClass += ' hint-right';
    }

    let feedbackHtml = '';
    if (isAnswered) {
      const animCls = animOn ? 'animate__animated animate__fadeInUp animate__faster' : '';
      if (isRight) {
        const cheer = CHEERS[q.id % CHEERS.length];
        feedbackHtml = `<div class="q-feedback right show ${animCls}">
          ✓ إجابة صحيحة! — <span>${cheer}</span>
          ${q.note ? `<span class="fb-note">${q.note}</span>` : ''}
        </div>`;
      } else {
        const rightLabel = q.ans ? '(صح ✓)' : '(غلط ✗)';
        feedbackHtml = `<div class="q-feedback wrong show ${animCls}">
          ✗ إجابة خاطئة! — الإجابة الصحيحة هي: <strong>${rightLabel}</strong>
          ${q.note ? `<span class="fb-note">${q.note}</span>` : ''}
        </div>`;
      }
    }

    const conflictBadge = q.conflict ? `<span class="conflict-pill">⚠ تعارض س8/س17</span>` : '';

    return `
      <article class="q-card ${cardState} ${conflictCls}" id="q-card-${q.id}">
        <div class="q-main-row">
          <div class="q-content">
            <span class="q-badge">س ${qNum}</span>
            <div class="q-text">${q.text}${conflictBadge}</div>
          </div>
          <div class="q-buttons">
            <button type="button" class="${trueClass}" ${isAnswered ? 'disabled' : ''} onclick="answerQuestion(${q.id}, true, this)">
              <span>✓</span> صح
            </button>
            <button type="button" class="${falseClass}" ${isAnswered ? 'disabled' : ''} onclick="answerQuestion(${q.id}, false, this)">
              <span>✗</span> غلط
            </button>
          </div>
        </div>
        ${feedbackHtml}
      </article>
    `;
  }).join('');
}

function answerQuestion(id, chosenVal, btnEl) {
  if (isLocked || answers[id] !== undefined) return;
  const q = QUESTIONS.find(item => item.id === id);
  if (!q) return;

  answers[id] = chosenVal;
  const isRight = chosenVal === q.ans;

  const rect = btnEl.getBoundingClientRect();
  const originX = (rect.left + rect.width / 2) / window.innerWidth;
  const originY = (rect.top + rect.height / 2) / window.innerHeight;

  if (isRight) {
    correctCount++;
    wrongStreak = 0;
    rightStreak++;
    if (rightStreak > maxRightStreak) maxRightStreak = rightStreak;
    sfxCorrect();
    popCounter('pillCorrect', false);
    popCounter('pillRightStreak', false);
    safeConfetti({
      particleCount: 28,
      spread: 55,
      origin: { x: originX, y: originY },
      colors: ['#1b6b46', '#52b788', '#ffe66d', '#fff']
    });
  } else {
    wrongCount++;
    wrongStreak++;
    rightStreak = 0;
    if (wrongStreak > maxStreak) maxStreak = wrongStreak;
    sfxWrong();
    popCounter('pillWrong', true);
    popCounter('pillStreak', true);
  }

  saveState();
  updateHUD();
  renderQuestions();

  const cardEl = document.getElementById(`q-card-${id}`);
  if (!isRight && animOn && cardEl && typeof gsap !== 'undefined') {
    gsap.fromTo(cardEl, { x: -10 }, { x: 0, duration: 0.48, ease: 'elastic.out(2.2, 0.22)', clearProps: 'transform' });
  }

  if (isRight && animOn && RIGHT_MILESTONES[String(rightStreak)]) {
    setTimeout(() => showRightStreakOverlay(rightStreak, false), 220);
    return;
  }

  if (!isRight && MILESTONES[String(wrongStreak)]) {
    if (animOn) {
      setTimeout(() => showStreakOverlay(wrongStreak, false), 220);
    } else if (wrongStreak === 15) {
      isLocked = true;
      saveState();
      updateHubStats();
      triggerLockScreen();
    }
    return;
  }

  if (autoNext) {
    setTimeout(() => jumpToNextAfter(id), 620);
  }
}

function jumpToNextAfter(id) {
  const next = QUESTIONS.find(q => q.id > id && answers[q.id] === undefined);
  if (!next) return;
  const el = document.getElementById(`q-card-${next.id}`);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function jumpToFirstUnanswered() {
  const first = QUESTIONS.find(q => answers[q.id] === undefined);
  if (!first) return;
  if (currentFilter !== 'all' && currentFilter !== 'unanswered') setFilter('all');
  setTimeout(() => {
    const el = document.getElementById(`q-card-${first.id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 60);
}

function setFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll('.filter-pill').forEach(p => {
    p.classList.toggle('active', p.dataset.filter === filter);
  });
  renderQuestions();
}

function resetQuiz() {
  answers = {};
  correctCount = 0;
  wrongCount = 0;
  wrongStreak = 0;
  maxStreak = 0;
  rightStreak = 0;
  maxRightStreak = 0;
  isLocked = false;
  currentFilter = 'all';
  searchTerm = '';
  const searchEl = document.getElementById('searchInput');
  if (searchEl) searchEl.value = '';
  document.querySelectorAll('.filter-pill').forEach(p => {
    p.classList.toggle('active', p.dataset.filter === 'all');
  });
  document.getElementById('summaryTitle').textContent = 'ملخص نتيجتك في الاختبار';
  document.getElementById('summarySubtitle').textContent = 'أجب عن جميع الأسئلة الـ 82 ليظهر تقييمك النهائي الكوميدي!';
  document.getElementById('lockOverlay').classList.remove('open');
  document.body.classList.remove('page-locked');
  saveState();
  updateHUD();
  renderQuestions();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function unlockAndReset() {
  resetQuiz();
}

function backToHubFromLock() {
  document.getElementById('lockOverlay').classList.remove('open');
  document.body.classList.remove('page-locked');
  navigateTo('hub');
}

/* ============================================================
   نوافذ سلاسل الإجابات الصحيحة والأخطاء المتتالية
============================================================ */
function showRightStreakOverlay(level, isPreview = false) {
  const data = RIGHT_MILESTONES[String(level)];
  if (!data) return;

  const overlay = document.getElementById('streakOverlay');
  const card = document.getElementById('overlayCard');
  const rays = document.getElementById('fxRays');
  const siren = document.getElementById('fxSiren');
  const fireBorder = document.getElementById('fxFireBorder');
  const bursts = document.getElementById('fxBursts');
  const closeBtn = document.getElementById('overlayCloseBtn');

  document.getElementById('overlayBadge').textContent = data.badge;
  document.getElementById('overlayMascot').innerHTML = getRightMascotSVG(level);
  document.getElementById('overlayTitle').textContent = data.title;
  document.getElementById('overlaySub').textContent = data.sub;
  closeBtn.textContent = data.btn;
  closeBtn.style.display = 'inline-block';

  rays.className = `fx-rays ${data.rays}`;
  rays.style.opacity = '1';
  siren.style.display = 'none';
  if (fireBorder) {
    fireBorder.className = `fx-fire-border${data.isCosmic ? ' is-cosmic' : ''}`;
    fireBorder.style.display = data.fireBorder ? 'block' : 'none';
  }

  bursts.innerHTML = (data.pops || []).map(p => {
    const pos = Object.entries(p)
      .filter(([k]) => ['top', 'bottom', 'left', 'right'].includes(k))
      .map(([k, v]) => `${k}:${v}`).join(';');
    return `<div class="comic-pop" style="${pos}; background:${p.bg};">${p.text}</div>`;
  }).join('');

  const themeCls = `is-right-theme${data.fireBorder ? ' is-fire-card' : ''}`;
  card.className = `overlay-card ${themeCls}${(animOn || isPreview) ? ` animate__animated ${data.anim}` : ''}`;
  overlay.classList.add('open');
  sfxRightMilestone(level);

  if (level === 4) {
    safeConfetti({ particleCount: 90, spread: 85, origin: { y: 0.6 }, colors: ['#ff5400', '#ff9e00', '#ffe66d', '#d13f2c'] });
  } else if (level === 8) {
    safeConfetti({ particleCount: 70, angle: 60, spread: 60, origin: { x: 0, y: 0.6 }, colors: ['#ffd43b', '#14213d', '#4cc9f0', '#fff'] });
    safeConfetti({ particleCount: 70, angle: 120, spread: 60, origin: { x: 1, y: 0.6 }, colors: ['#ffd43b', '#14213d', '#4cc9f0', '#fff'] });
  } else if (level === 14) {
    safeConfetti({ particleCount: 140, spread: 120, origin: { y: 0.5 }, colors: ['#ff5400', '#ffd43b', '#d13f2c', '#fff'] });
  } else if (level === 18) {
    safeConfetti({ particleCount: 95, spread: 95, origin: { y: 0.55 }, colors: ['#ffe66d', '#1b6b46', '#4cc9f0', '#ff756b'] });
  } else if (level === 25) {
    safeConfetti({ particleCount: 90, spread: 80, origin: { y: 0.45 }, colors: ['#14213d', '#c77dff', '#ffe66d', '#fff'] });
  } else if (level === 30) {
    if (animOn && typeof gsap !== 'undefined') {
      gsap.fromTo('#pageWrapper', { x: -16 }, { x: 0, duration: 0.55, ease: 'elastic.out(2.6, 0.18)', clearProps: 'transform,filter' });
    }
    safeConfetti({ particleCount: 150, spread: 130, origin: { y: 0.5 }, colors: ['#ffe66d', '#00bbf9', '#ff2a2a', '#fff'] });
  } else if (level === 40) {
    safeConfetti({ particleCount: 130, spread: 100, origin: { y: 0.5 }, colors: ['#1b6b46', '#52b788', '#ffd43b', '#fff'] });
  } else if (level === 50) {
    const end = Date.now() + 1800;
    (function frame() {
      if (!animOn) return;
      safeConfetti({ particleCount: 7, angle: 60, spread: 60, origin: { x: 0 }, colors: ['#00bbf9', '#ffd43b', '#9b5de5', '#fff'] });
      safeConfetti({ particleCount: 7, angle: 120, spread: 60, origin: { x: 1 }, colors: ['#00bbf9', '#ffd43b', '#9b5de5', '#fff'] });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
  }
}

function showStreakOverlay(level, isPreview = false) {
  const data = MILESTONES[String(level)];
  if (!data) return;

  const overlay = document.getElementById('streakOverlay');
  const card = document.getElementById('overlayCard');
  const rays = document.getElementById('fxRays');
  const siren = document.getElementById('fxSiren');
  const fireBorder = document.getElementById('fxFireBorder');
  const bursts = document.getElementById('fxBursts');
  const closeBtn = document.getElementById('overlayCloseBtn');

  document.getElementById('overlayBadge').textContent = data.badge;
  document.getElementById('overlayMascot').innerHTML = getMascotSVG(level);
  document.getElementById('overlayTitle').textContent = data.title;
  document.getElementById('overlaySub').textContent = data.sub;
  closeBtn.textContent = isPreview && level === 15 ? 'إنهاء المعاينة والعودة للاختبار' : data.btn;
  closeBtn.style.display = (!isPreview && level === 15) ? 'none' : 'inline-block';

  rays.className = `fx-rays ${data.rays}`;
  rays.style.opacity = '1';
  siren.style.display = (level === 12 || level === 15) ? 'block' : 'none';
  if (fireBorder) fireBorder.style.display = 'none';

  bursts.innerHTML = (data.pops || []).map(p => {
    const pos = Object.entries(p)
      .filter(([k]) => ['top', 'bottom', 'left', 'right'].includes(k))
      .map(([k, v]) => `${k}:${v}`).join(';');
    return `<div class="comic-pop" style="${pos}; background:${p.bg};">${p.text}</div>`;
  }).join('');

  card.className = `overlay-card${(animOn || isPreview) ? ` animate__animated ${data.anim}` : ''}`;
  overlay.classList.add('open');
  sfxMilestone(level);

  if (level === 3) {
    safeConfetti({ particleCount: 70, spread: 80, origin: { y: 0.55 }, colors: ['#ffe66d', '#4cc9f0', '#fff', '#d13f2c'] });
  } else if (level === 5) {
    safeConfetti({ particleCount: 55, angle: 60, spread: 60, origin: { x: 0, y: 0.65 } });
    safeConfetti({ particleCount: 55, angle: 120, spread: 60, origin: { x: 1, y: 0.65 } });
  } else if (level === 7) {
    if (animOn && typeof gsap !== 'undefined') {
      gsap.fromTo('#pageWrapper', { x: -14 }, { x: 0, duration: 0.55, ease: 'elastic.out(2.5, 0.18)', clearProps: 'transform,filter' });
    }
    safeConfetti({ particleCount: 110, spread: 110, origin: { y: 0.5 }, colors: ['#ff756b', '#ff9f1c', '#ffe66d', '#111'] });
  } else if (level === 10) {
    const end = Date.now() + 1400;
    (function frame() {
      if (!animOn) return;
      safeConfetti({ particleCount: 6, angle: 60, spread: 55, origin: { x: 0 }, colors: ['#ffd43b', '#d13f2c', '#fff'] });
      safeConfetti({ particleCount: 6, angle: 120, spread: 55, origin: { x: 1 }, colors: ['#ffd43b', '#d13f2c', '#fff'] });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
  } else if (level === 12) {
    if (animOn && typeof gsap !== 'undefined') {
      gsap.fromTo(card, { x: -18 }, { x: 0, duration: 0.65, ease: 'elastic.out(3, 0.15)', clearProps: 'transform' });
    }
    safeConfetti({ particleCount: 140, spread: 125, origin: { y: 0.4 }, colors: ['#d13f2c', '#111', '#ff756b', '#ffe66d'] });
  } else if (level === 15) {
    const flash = document.getElementById('fxFlash');
    if (animOn && typeof gsap !== 'undefined') {
      gsap.fromTo(flash, { opacity: 0.95 }, { opacity: 0, duration: 0.75, ease: 'power2.out' });
      gsap.fromTo('#pageWrapper', { x: -20, y: 10 }, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(3, 0.16)', clearProps: 'transform,filter' });
    }
    safeConfetti({ particleCount: 180, spread: 150, origin: { y: 0.5 }, colors: ['#ff2a2a', '#ff9f1c', '#ffe66d', '#111'] });

    if (!isPreview) {
      isLocked = true;
      saveState();
      updateHubStats();
      setTimeout(() => {
        closeStreakOverlay();
        triggerLockScreen();
      }, 2350);
    }
  }
}

function closeStreakOverlay() {
  document.getElementById('streakOverlay').classList.remove('open');
  document.getElementById('fxSiren').style.display = 'none';
  const fireBorder = document.getElementById('fxFireBorder');
  if (fireBorder) fireBorder.style.display = 'none';
  document.getElementById('fxRays').style.opacity = '0';
  document.getElementById('overlayCard').classList.remove('is-right-theme', 'is-fire-card');
}

function triggerLockScreen() {
  document.getElementById('lockCorrect').textContent = correctCount;
  document.getElementById('lockWrong').textContent = wrongCount;
  document.getElementById('lockStreak').textContent = maxStreak;
  document.getElementById('lockMascot').innerHTML = getMascotSVG(15);

  const lock = document.getElementById('lockOverlay');
  const lockCard = document.getElementById('lockCard');
  lock.classList.add('open');
  document.body.classList.add('page-locked');

  if (animOn && typeof gsap !== 'undefined' && lockCard) {
    gsap.fromTo(lockCard, { y: '-110%', scale: 0.9 }, { y: '0%', scale: 1, duration: 0.72, ease: 'bounce.out', clearProps: 'transform' });
  }
}

/* ============================================================
   منطق اختبار الاختيار من متعدد (10 أسئلة)
============================================================ */
function updateMcqHUD() {
  const mcqTotal = MCQ_QUESTIONS.length;
  const answered = Object.keys(mcqAnswers).length;
  const pct = mcqTotal ? (answered / mcqTotal) * 100 : 0;
  const scorePct = answered && mcqTotal ? Math.round((mcqCorrectCount / mcqTotal) * 100) : 0;

  document.getElementById('mcqProgressBar').style.width = `${pct}%`;
  document.getElementById('mcqHdrProgress').textContent = `${answered} / ${mcqTotal}`;
  document.getElementById('mcqHdrCorrect').textContent = mcqCorrectCount;
  document.getElementById('mcqHdrWrong').textContent = mcqWrongCount;
  document.getElementById('mcqHdrRightStreak').textContent = mcqRightStreak;
  document.getElementById('mcqHdrStreak').textContent = `${mcqWrongStreak}/${mcqTotal}`;

  const rPill = document.getElementById('mcqPillRightStreak');
  if (rPill) {
    rPill.classList.remove('r-heat-1', 'r-heat-2', 'r-heat-3', 'r-heat-4');
    if (mcqRightStreak >= 8) rPill.classList.add('r-heat-3');
    else if (mcqRightStreak >= 4) rPill.classList.add('r-heat-2');
    else if (mcqRightStreak >= 2) rPill.classList.add('r-heat-1');
  }

  const pill = document.getElementById('mcqPillStreak');
  if (pill) {
    pill.classList.remove('heat-1', 'heat-2', 'heat-3', 'heat-4');
    if (mcqWrongStreak >= 7) pill.classList.add('heat-4');
    else if (mcqWrongStreak >= 5) pill.classList.add('heat-3');
    else if (mcqWrongStreak >= 3) pill.classList.add('heat-2');
    else if (mcqWrongStreak >= 2) pill.classList.add('heat-1');
  }

  const summaryCard = document.getElementById('mcqSummaryCard');
  if (summaryCard) {
    if (mcqTotal > 0 && answered === mcqTotal) {
      summaryCard.style.display = 'block';
      document.getElementById('mcqSumScore').textContent = `${mcqCorrectCount} / ${mcqTotal}`;
      document.getElementById('mcqSumPct').textContent = `${scorePct}%`;
      document.getElementById('mcqSumCorrect').textContent = mcqCorrectCount;
      document.getElementById('mcqSumWrong').textContent = mcqWrongCount;

      const titleEl = document.getElementById('mcqSummaryTitle');
      const subEl = document.getElementById('mcqSummarySubtitle');
      if (scorePct >= 90) {
        titleEl.textContent = '👑 يا برنس! قفّلت الاختيار من متعدد!';
        subEl.textContent = 'مستوى ممتاز جدًا، إجاباتك كلها دقيقة وواضحة.';
      } else if (scorePct >= 70) {
        titleEl.textContent = '🔥 أداء رائع جدًا!';
        subEl.textContent = 'راجع بس الأسئلة الحمراء وهتبقى جاهز 100%.';
      } else if (scorePct >= 50) {
        titleEl.textContent = '😅 كويس بس محتاج مراجعة بسيطة!';
        subEl.textContent = 'عيد الاختبار تاني بعد قراءة سريعة للتعريفات.';
      } else {
        titleEl.textContent = '📚 اقرأ الملزمة وجرّب تاني!';
        subEl.textContent = 'ولا يهمك، التكرار هيثبت الإجابات الصح بسرعة.';
      }
    } else {
      summaryCard.style.display = 'none';
    }
  }

  updateHubStats();
}

function renderMcqQuestions() {
  const list = document.getElementById('mcqQuestionsList');
  if (!list) return;

  if (!MCQ_QUESTIONS.length) {
    list.innerHTML = `<div class="empty-state">لا توجد أسئلة متاحة حاليًا.</div>`;
    return;
  }

  list.innerHTML = MCQ_QUESTIONS.map(q => {
    const chosen = mcqAnswers[q.id];
    const isAnswered = chosen !== undefined;
    const isRight = isAnswered && chosen === q.ans;
    const cardState = isAnswered ? (isRight ? 'answered-right' : 'answered-wrong') : '';
    const qNum = String(q.id).padStart(2, '0');

    const optsHtml = q.options.map(opt => {
      let cls = 'mcq-opt-btn';
      if (isAnswered) {
        if (chosen === opt.key) cls += isRight ? ' chosen-right' : ' chosen-wrong';
        else if (!isRight && opt.key === q.ans) cls += ' hint-right';
      }
      return `
        <button type="button" class="${cls}" ${isAnswered ? 'disabled' : ''} onclick="answerMcqQuestion(${q.id}, '${opt.key}', this)">
          <span class="mcq-opt-letter">${opt.key}</span>
          <span>${opt.text}</span>
        </button>
      `;
    }).join('');

    let feedbackHtml = '';
    if (isAnswered) {
      const animCls = animOn ? 'animate__animated animate__fadeInUp animate__faster' : '';
      if (isRight) {
        const cheer = CHEERS[q.id % CHEERS.length];
        feedbackHtml = `<div class="q-feedback right show ${animCls}">
          ✓ إجابة صحيحة! — <span>${cheer}</span>
        </div>`;
      } else {
        feedbackHtml = `<div class="q-feedback wrong show ${animCls}">
          ✗ إجابة خاطئة! — الإجابة الصحيحة هي: <strong>(${q.ansLabel})</strong>
        </div>`;
      }
    }

    return `
      <article class="q-card ${cardState}" id="mcq-card-${q.id}">
        <div class="q-content">
          <span class="q-badge">س ${qNum}</span>
          <div class="q-text">${q.text}</div>
        </div>
        <div class="mcq-options-grid">${optsHtml}</div>
        ${feedbackHtml}
      </article>
    `;
  }).join('');
}

function answerMcqQuestion(id, chosenKey, btnEl) {
  if (mcqAnswers[id] !== undefined) return;
  const q = MCQ_QUESTIONS.find(item => item.id === id);
  if (!q) return;

  mcqAnswers[id] = chosenKey;
  const isRight = chosenKey === q.ans;

  const rect = btnEl.getBoundingClientRect();
  const originX = (rect.left + rect.width / 2) / window.innerWidth;
  const originY = (rect.top + rect.height / 2) / window.innerHeight;

  if (isRight) {
    mcqCorrectCount++;
    mcqWrongStreak = 0;
    mcqRightStreak++;
    if (mcqRightStreak > mcqMaxRightStreak) mcqMaxRightStreak = mcqRightStreak;
    sfxCorrect();
    popCounter('mcqPillCorrect', false);
    popCounter('mcqPillRightStreak', false);
    safeConfetti({
      particleCount: 28,
      spread: 55,
      origin: { x: originX, y: originY },
      colors: ['#1b6b46', '#52b788', '#ffe66d', '#fff']
    });
  } else {
    mcqWrongCount++;
    mcqWrongStreak++;
    mcqRightStreak = 0;
    if (mcqWrongStreak > mcqMaxStreak) mcqMaxStreak = mcqWrongStreak;
    sfxWrong();
    popCounter('mcqPillWrong', true);
    popCounter('mcqPillStreak', true);
  }

  saveMcqState();
  updateMcqHUD();
  renderMcqQuestions();

  const cardEl = document.getElementById(`mcq-card-${id}`);
  if (!isRight && animOn && cardEl && typeof gsap !== 'undefined') {
    gsap.fromTo(cardEl, { x: -10 }, { x: 0, duration: 0.48, ease: 'elastic.out(2.2, 0.22)', clearProps: 'transform' });
  }

  if (isRight && animOn && [4, 8].includes(mcqRightStreak)) {
    setTimeout(() => showRightStreakOverlay(mcqRightStreak, false), 220);
    return;
  }

  if (!isRight && animOn && [3, 5, 7, 10].includes(mcqWrongStreak)) {
    setTimeout(() => showStreakOverlay(mcqWrongStreak, true), 220);
    return;
  }

  if (autoNext) {
    setTimeout(() => jumpToNextMcqAfter(id), 620);
  }
}

function jumpToNextMcqAfter(id) {
  const next = MCQ_QUESTIONS.find(q => q.id > id && mcqAnswers[q.id] === undefined);
  if (!next) return;
  const el = document.getElementById(`mcq-card-${next.id}`);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetMcqQuiz() {
  mcqAnswers = {};
  mcqCorrectCount = 0;
  mcqWrongCount = 0;
  mcqWrongStreak = 0;
  mcqMaxStreak = 0;
  mcqRightStreak = 0;
  mcqMaxRightStreak = 0;
  saveMcqState();
  updateMcqHUD();
  renderMcqQuestions();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ============================================================
   تهيئة التطبيق وربط الأحداث
============================================================ */
function setupEventListeners() {
  const searchEl = document.getElementById('searchInput');
  if (searchEl) {
    searchEl.addEventListener('input', function () {
      searchTerm = this.value;
      renderQuestions();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSettingsModal();
  });
}

async function initApp() {
  try {
    loadState();
    loadMcqState();
    applyAnimMode();
    setupHubCard();
    setupEventListeners();

    await loadQuestionsData();

    updateHUD();
    updateMcqHUD();
    renderQuestions();
    renderMcqQuestions();

    if (location.hash === '#quiz') {
      setActiveViewInstant('quiz');
    } else if (location.hash === '#mcq') {
      setActiveViewInstant('mcq');
    } else if (location.hash === '#ly') {
      setActiveViewInstant('ly');
    } else {
      setActiveViewInstant('hub');
    }
  } catch (err) {
    console.error('Initialization error:', err);
    showDataError(
      '⚠ تعذّر تحميل ملف الأسئلة (data/questions.json). تأكد من تشغيل المشروع عبر خادم محلي (مثل Live Server في VS Code أو python -m http.server) لأن المتصفح يمنع قراءة ملفات JSON عند فتح index.html مباشرة.'
    );
    const hub = document.getElementById('hubView');
    if (hub) hub.classList.add('active-view');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
