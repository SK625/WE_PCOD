
const state = {
  currentPage: 'home',
  periods: [],           
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  quizAnswers: {},
  currentQuestion: 1,
  totalQuestions: 8,
  cycleRiskBonus: 0,
  riskScore: null,
};


document.addEventListener('DOMContentLoaded', () => {
  loadFromStorage();
  renderCalendar();
  updateStats();
  updateReminders();
  renderStepDots();
  setTodayAsDefault();
});


function saveToStorage() {
  localStorage.setItem('we_periods', JSON.stringify(state.periods));
  localStorage.setItem('we_quiz', JSON.stringify(state.quizAnswers));
  if (state.riskScore !== null) {
    localStorage.setItem('we_risk', state.riskScore);
  }
}

function loadFromStorage() {
  const p = localStorage.getItem('we_periods');
  const q = localStorage.getItem('we_quiz');
  const r = localStorage.getItem('we_risk');
  if (p) state.periods = JSON.parse(p);
  if (q) {
    state.quizAnswers = JSON.parse(q);
    
    Object.keys(state.quizAnswers).forEach(qId => {
      const ans = state.quizAnswers[qId];
      const card = document.getElementById(qId);
      if (card) {
        const btns = card.querySelectorAll('.option-btn');
        btns.forEach(btn => {
          if (btn.querySelector('.opt-text') && btn.querySelector('.opt-text').textContent === ans.label) {
            btn.classList.add('selected');
          }
        });
      }
    });
    
    const answered = Object.keys(state.quizAnswers).length;
    state.currentQuestion = Math.min(answered + 1, state.totalQuestions);
    updateQuizUI();
  }
  if (r) {
    state.riskScore = parseFloat(r);
    renderResults();
  }
}

function setTodayAsDefault() {
  const today = new Date().toISOString().split('T')[0];
  const startEl = document.getElementById('period-start');
  const endEl = document.getElementById('period-end');
  if (startEl && !startEl.value) startEl.value = today;
  if (endEl && !endEl.value) endEl.value = today;
}

function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));

  const pageEl = document.getElementById('page-' + page);
  const navEl = document.getElementById('nav-' + page);
  if (pageEl) pageEl.classList.add('active');
  if (navEl) navEl.classList.add('active');

  state.currentPage = page;
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (page === 'tracker') { renderCalendar(); updateStats(); updateReminders(); }
  if (page === 'results') renderResults();
  if (page === 'reminders') updateReminders();
}


const MONTHS = ['January','February','March','April','May','June',
                'July','August','September','October','November','December'];
const DAYS_SHORT = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

function prevMonth() {
  state.calMonth--;
  if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
  renderCalendar();
}

function nextMonth() {
  state.calMonth++;
  if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
  renderCalendar();
}

function renderCalendar() {
  const grid = document.getElementById('calendar-grid');
  const monthLabel = document.getElementById('cal-month-year');
  if (!grid || !monthLabel) return;

  monthLabel.textContent = `${MONTHS[state.calMonth]} ${state.calYear}`;

  grid.innerHTML = '';

  // Day name headers
  DAYS_SHORT.forEach(d => {
    const el = document.createElement('div');
    el.className = 'day-name';
    el.textContent = d;
    grid.appendChild(el);
  });

  const firstDay = new Date(state.calYear, state.calMonth, 1).getDay();
  const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();

  // Empty cells
  for (let i = 0; i < firstDay; i++) {
    const el = document.createElement('div');
    el.className = 'day empty';
    grid.appendChild(el);
  }

  const today = new Date();
  const predictions = getPredictions();
  const fertileDays = getFertileDays(predictions);

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = formatDate(state.calYear, state.calMonth, d);
    const el = document.createElement('div');
    el.className = 'day';
    el.textContent = d;

    
    if (isPeriodDay(dateStr)) el.classList.add('period');
    else if (predictions.predictedDays.includes(dateStr)) el.classList.add('predicted');
    else if (fertileDays.ovulation === dateStr) el.classList.add('ovulation');
    else if (fertileDays.days.includes(dateStr)) el.classList.add('fertile');

    
    if (d === today.getDate() && state.calMonth === today.getMonth() && state.calYear === today.getFullYear()) {
      el.classList.add('today');
    }

    el.onclick = () => togglePeriodDay(dateStr, el);
    grid.appendChild(el);
  }
}

function formatDate(y, m, d) {
  return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}

function isPeriodDay(dateStr) {
  for (const p of state.periods) {
    if (!p.start || !p.end) continue;
    const s = new Date(p.start);
    const e = new Date(p.end);
    const d = new Date(dateStr);
    // Normalize to date only
    s.setHours(0,0,0,0); e.setHours(0,0,0,0); d.setHours(0,0,0,0);
    if (d >= s && d <= e) return true;
  }
  return false;
}

function togglePeriodDay(dateStr, el) {
  
  const existingIdx = state.periods.findIndex(p => p.start === dateStr && p.end === dateStr);
  if (existingIdx >= 0) {
    state.periods.splice(existingIdx, 1);
    el.classList.remove('period');
    showToast(' Period day removed', '');
  } else if (!isPeriodDay(dateStr)) {
    state.periods.push({ start: dateStr, end: dateStr, flow: 'normal', symptoms: [] });
    el.classList.add('period');
    showToast(' Period day logged!', 'success');
  }
  saveToStorage();
  updateStats();
  renderCalendar();
  updateReminders();
}

function logPeriod() {
  const start = document.getElementById('period-start').value;
  const end = document.getElementById('period-end').value;
  const flow = document.getElementById('period-flow').value;

  if (!start) { showToast(' Please select a start date', 'warning'); return; }
  if (!end) { showToast(' Please select an end date', 'warning'); return; }
  if (new Date(end) < new Date(start)) { showToast(' End date must be after start date', 'warning'); return; }

  const symptoms = [];
  document.querySelectorAll('#symptom-checkboxes input:checked').forEach(cb => symptoms.push(cb.value));

  
  state.periods = state.periods.filter(p => {
    const ps = new Date(p.start), pe = new Date(p.end);
    const ns = new Date(start), ne = new Date(end);
    return !(ps <= ne && pe >= ns);
  });

  state.periods.push({ start, end, flow, symptoms });
  state.periods.sort((a, b) => new Date(a.start) - new Date(b.start));

  
  document.querySelectorAll('#symptom-checkboxes input').forEach(cb => cb.checked = false);

  saveToStorage();
  renderCalendar();
  updateStats();
  updateReminders();
  renderPeriodHistory();
  showToast(' Period logged successfully!', 'success');
}

function clearPeriods() {
  if (!confirm('Are you sure you want to clear all period data?')) return;
  state.periods = [];
  saveToStorage();
  renderCalendar();
  updateStats();
  updateReminders();
  renderPeriodHistory();
  showToast(' All period data cleared', '');
}

function getCycleLengths() {
  if (state.periods.length < 2) return [];
  const lengths = [];
  const sorted = [...state.periods].sort((a,b) => new Date(a.start) - new Date(b.start));
  for (let i = 1; i < sorted.length; i++) {
    const diff = Math.round((new Date(sorted[i].start) - new Date(sorted[i-1].start)) / (1000*60*60*24));
    if (diff > 0 && diff < 120) lengths.push(diff);
  }
  return lengths;
}

function getAvgCycleLength() {
  const lengths = getCycleLengths();
  if (lengths.length === 0) return null;
  return Math.round(lengths.reduce((a,b) => a+b, 0) / lengths.length);
}

function getAvgPeriodDuration() {
  if (state.periods.length === 0) return null;
  const durations = state.periods.map(p => {
    return Math.round((new Date(p.end) - new Date(p.start)) / (1000*60*60*24)) + 1;
  });
  return Math.round(durations.reduce((a,b) => a+b, 0) / durations.length);
}

function isCycleRegular() {
  const lengths = getCycleLengths();
  if (lengths.length === 0) return null;
  return lengths.every(l => l >= 21 && l <= 35);
}

function getPredictions() {
  const avgCycle = getAvgCycleLength();
  if (!avgCycle || state.periods.length === 0) return { predictedDays: [] };

  const sorted = [...state.periods].sort((a,b) => new Date(a.start) - new Date(b.start));
  const lastPeriodStart = new Date(sorted[sorted.length - 1].start);
  const avgDuration = getAvgPeriodDuration() || 5;

  const predictedDays = [];
  
  for (let cycle = 1; cycle <= 2; cycle++) {
    const predStart = new Date(lastPeriodStart);
    predStart.setDate(predStart.getDate() + avgCycle * cycle);
    for (let d = 0; d < avgDuration; d++) {
      const day = new Date(predStart);
      day.setDate(day.getDate() + d);
      predictedDays.push(day.toISOString().split('T')[0]);
    }
  }
  return { predictedDays, nextStart: new Date(lastPeriodStart.getTime() + avgCycle * 24*60*60*1000) };
}

function getFertileDays(predictions) {
  const avgCycle = getAvgCycleLength();
  if (!avgCycle || state.periods.length === 0) return { days: [], ovulation: null };

  const sorted = [...state.periods].sort((a,b) => new Date(a.start) - new Date(b.start));
  const lastStart = new Date(sorted[sorted.length - 1].start);

  const ovulationDate = new Date(lastStart);
  ovulationDate.setDate(ovulationDate.getDate() + avgCycle - 14);

  const fertileDays = [];
  for (let d = -5; d <= 1; d++) {
    const day = new Date(ovulationDate);
    day.setDate(day.getDate() + d);
    fertileDays.push(day.toISOString().split('T')[0]);
  }

  return { days: fertileDays, ovulation: ovulationDate.toISOString().split('T')[0] };
}

function daysUntilNextPeriod() {
  const predictions = getPredictions();
  if (!predictions.nextStart) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const diff = Math.round((predictions.nextStart - today) / (1000*60*60*24));
  return diff;
}


function updateStats() {
  const avgCycle = getAvgCycleLength();
  const avgDuration = getAvgPeriodDuration();
  const daysNext = daysUntilNextPeriod();
  const regular = isCycleRegular();

  document.getElementById('stat-cycle-length').textContent = avgCycle ? avgCycle + 'd' : '--';
  document.getElementById('stat-period-length').textContent = avgDuration ? avgDuration + 'd' : '--';
  document.getElementById('stat-logged-cycles').textContent = state.periods.length;

  if (daysNext !== null) {
    if (daysNext < 0) document.getElementById('stat-next-period').textContent = 'Due!';
    else if (daysNext === 0) document.getElementById('stat-next-period').textContent = 'Today';
    else document.getElementById('stat-next-period').textContent = daysNext + 'd';
  } else {
    document.getElementById('stat-next-period').textContent = '--';
  }

  const badge = document.getElementById('cycle-status-badge');
  if (getCycleLengths().length === 0) {
    badge.className = 'cycle-status insufficient';
    badge.textContent = ' Log at least 2 periods for cycle analysis';
  } else if (regular === true) {
    badge.className = 'cycle-status regular';
    badge.textContent = ` Your cycle appears regular (avg: ${avgCycle} days)`;
  } else {
    badge.className = 'cycle-status irregular';
    badge.textContent = ` Irregular cycle detected (avg: ${avgCycle} days) — consider a PCOD check`;
  }

  const banner = document.getElementById('cycle-analysis-banner');
  const lengths = getCycleLengths();
  if (lengths.length > 0) {
    banner.style.display = 'block';
    const irregular = lengths.filter(l => l < 21 || l > 35);
    const irregularPct = Math.round(irregular.length / lengths.length * 100);

    let html = '';
    if (irregular.length > 0) {
      html = `<div class="alert alert-warning"><span style="font-size:20px;">⚠️</span>
        <div><strong>Irregular cycles detected!</strong> ${irregular.length} out of ${lengths.length} cycle(s) fall outside the normal 21–35 day range.
        Irregular lengths: ${irregular.join(', ')} days. <strong>Consider taking the <a href="#" onclick="showPage('quiz')" style="color:inherit;">PCOD Risk Quiz</a>.</strong></div>
      </div>`;
      state.cycleRiskBonus = Math.min(irregularPct * 0.2, 15); 
    } else {
      html = `<div class="alert alert-success"><span style="font-size:20px;">✅</span>
        <div><strong>Regular cycles!</strong> All your logged cycles are within the normal 21–35 day range. Keep tracking consistently.</div>
      </div>`;
      state.cycleRiskBonus = 0;
    }
    banner.innerHTML = html;
  } else {
    banner.style.display = 'none';
  }

  renderPeriodHistory();
}

function renderPeriodHistory() {
  const card = document.getElementById('period-history-card');
  const list = document.getElementById('period-history-list');
  if (!card || !list) return;

  if (state.periods.length === 0) {
    card.style.display = 'none';
    return;
  }

  card.style.display = 'block';
  const sorted = [...state.periods].sort((a,b) => new Date(b.start) - new Date(a.start));
  const cycleLengths = getCycleLengths();

  list.innerHTML = sorted.map((p, i) => {
    const start = new Date(p.start);
    const end = new Date(p.end);
    const duration = Math.round((end - start) / (1000*60*60*24)) + 1;
    const cycleLen = cycleLengths[sorted.length - 2 - i];
    const flowEmoji = p.flow === 'light' ? '💧' : p.flow === 'heavy' ? '🔴' : '🩸';
    const regularBadge = cycleLen ? (cycleLen >= 21 && cycleLen <= 35
      ? `<span style="background:rgba(76,175,80,0.15);color:#2e7d32;padding:2px 8px;border-radius:20px;font-size:11px;font-weight:600;">✓ Regular (${cycleLen}d)</span>`
      : `<span style="background:rgba(244,67,54,0.15);color:#c62828;padding:2px 8px;border-radius:20px;font-size:11px;font-weight:600;">⚠ Irregular (${cycleLen}d)</span>`) : '';

    return `<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 0;border-bottom:1px solid #f0e6f5;gap:8px;flex-wrap:wrap;">
      <div>
        <strong style="font-size:14px;">${flowEmoji} ${start.toLocaleDateString('en-IN', {day:'numeric',month:'short',year:'numeric'})}</strong>
        ${end > start ? `<span style="color:var(--text-light);font-size:12px;"> → ${end.toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</span>` : ''}
        <div style="font-size:12px;color:var(--text-light);margin-top:3px;">${duration} day${duration>1?'s':''} · ${p.flow} flow
          ${p.symptoms && p.symptoms.length ? ' · ' + p.symptoms.join(', ') : ''}
        </div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">${regularBadge}
        <button onclick="deletePeriod(${state.periods.indexOf(p)})" style="background:rgba(244,67,54,0.1);color:#c62828;border:none;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;">🗑</button>
      </div>
    </div>`;
  }).join('');
}

function deletePeriod(idx) {
  state.periods.splice(idx, 1);
  saveToStorage();
  renderCalendar();
  updateStats();
  updateReminders();
  showToast('🗑️ Entry deleted', '');
}

// ===== QUIZ LOGIC =====
const questionWeights = {
  q1: 20, // missed periods – highest weight
  q2: 15,
  q3: 15,
  q4: 20, // facial hair – high weight
  q5: 15,
  q6: 15,
  q7: 20,
  q8: 20,
};

const MAX_QUIZ_SCORE = Object.values(questionWeights).reduce((a,b) => a+b, 0); // 140

function selectOption(event,qId, score, label) {
  const card = document.getElementById(qId);
  card.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
  event.currentTarget.classList.add('selected');

  state.quizAnswers[qId] = { score, label };
  saveToStorage();

  // Enable next button
  document.getElementById('quiz-next-btn').disabled = false;
  document.getElementById('quiz-next-btn').classList.remove('btn-disabled');
}

function quizNext() {
  const qId = 'q' + state.currentQuestion;
  if (!state.quizAnswers[qId]) {
    showToast('⚠️ Please select an answer to continue', 'warning');
    return;
  }

  if (state.currentQuestion < state.totalQuestions) {
    document.getElementById('q' + state.currentQuestion).classList.remove('active');
    state.currentQuestion++;
    document.getElementById('q' + state.currentQuestion).classList.add('active');
    updateQuizUI();
  } else {
    
    calculateAndShowResults();
  }
}

function quizPrev() {
  if (state.currentQuestion > 1) {
    document.getElementById('q' + state.currentQuestion).classList.remove('active');
    state.currentQuestion--;
    document.getElementById('q' + state.currentQuestion).classList.add('active');
    updateQuizUI();
  }
}

function updateQuizUI() {
  const total = state.totalQuestions;
  const cur = state.currentQuestion;
  const pct = Math.round(((cur - 1) / total) * 100);

  document.getElementById('quiz-progress').style.width = pct + '%';
  document.getElementById('quiz-step-label').textContent = `Question ${cur} of ${total}`;
  document.getElementById('quiz-pct-label').textContent = `${pct}% complete`;

  
  document.getElementById('quiz-prev-btn').style.display = cur > 1 ? 'inline-flex' : 'none';


  const nextBtn = document.getElementById('quiz-next-btn');
  nextBtn.textContent = cur === total ? '📊 View Results →' : 'Next →';

 
  const alreadyAnswered = !!state.quizAnswers['q' + cur];
  nextBtn.disabled = !alreadyAnswered;

  renderStepDots();
}

function renderStepDots() {
  const container = document.getElementById('quiz-step-dots');
  if (!container) return;
  let html = '';
  for (let i = 1; i <= state.totalQuestions; i++) {
    const answered = !!state.quizAnswers['q' + i];
    const active = i === state.currentQuestion;
    const color = answered ? 'var(--primary)' : '#e0d0e8';
    const size = active ? '14px' : '10px';
    html += `<span style="display:inline-block;width:${size};height:${size};border-radius:50%;background:${color};margin:0 3px;transition:all 0.3s;"></span>`;
  }
  container.innerHTML = html;
}

function calculateRiskScore() {
  let rawScore = 0;

  for (let i = 1; i <= state.totalQuestions; i++) {
    const ans = state.quizAnswers['q' + i];
    if (ans) rawScore += ans.score;
  }

  let pct = Math.round((rawScore / MAX_QUIZ_SCORE) * 100);

  pct = Math.min(pct + Math.round(state.cycleRiskBonus), 100);

  return pct;
}

function getRiskLevel(score) {
  if (score <= 30) return { level: 'low', label: '🟢 Low Risk', class: 'low', color: '#4caf50' };
  if (score <= 70) return { level: 'moderate', label: '🟡 Moderate Risk', class: 'moderate', color: '#ff9800' };
  return { level: 'high', label: '🔴 High Risk', class: 'high', color: '#f44336' };
}

function calculateAndShowResults() {
  state.riskScore = calculateRiskScore();
  saveToStorage();
  showPage('results');
  showToast('📊 PCOD Risk Score calculated!', 'success');
}


function renderResults() {
  if (state.riskScore === null) {
   
    const scoreNum = document.getElementById('score-num');
    if (scoreNum) scoreNum.textContent = '--';
    return;
  }

  const score = state.riskScore;
  const risk = getRiskLevel(score);

  const arc = document.getElementById('score-arc');
  const circumference = 534; 
  const offset = circumference - (score / 100) * circumference;
  if (arc) {
    arc.style.stroke = risk.color;
    setTimeout(() => { arc.style.strokeDashoffset = offset; }, 100);
  }

  const scoreNum = document.getElementById('score-num');
  if (scoreNum) {
    scoreNum.style.color = risk.color;
    animateNumber(scoreNum, 0, score, 1500, '%');
  }

  const badge = document.getElementById('risk-badge');
  const msg = document.getElementById('risk-message');
  if (badge) {
    badge.textContent = risk.label;
    badge.className = 'risk-badge ' + risk.class;
  }
  if (msg) msg.textContent = getRiskMessage(risk.level, score);

 
  renderSymptomBreakdown();

  
  renderAdvice(risk.level, score);

  const cycleContrib = document.getElementById('cycle-risk-contribution');
  if (cycleContrib) {
    if (state.cycleRiskBonus > 0) {
      cycleContrib.style.display = 'block';
      document.getElementById('cycle-risk-text').textContent =
        `Irregular cycle detected! This added ${Math.round(state.cycleRiskBonus)} points to your risk score. Regular tracking helps catch patterns early.`;
    } else if (getCycleLengths().length > 0) {
      cycleContrib.style.display = 'block';
      document.getElementById('cycle-risk-text').textContent =
        'Your cycle appears regular (21–35 days) — no additional risk from cycle irregularity.';
    } else {
      cycleContrib.style.display = 'none';
    }
  }
}

function animateNumber(el, from, to, duration, suffix = '') {
  const start = performance.now();
  const update = (time) => {
    const elapsed = time - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(from + (to - from) * eased) + suffix;
    if (progress < 1) requestAnimationFrame(update);
  };
  requestAnimationFrame(update);
}

function getRiskMessage(level, score) {
  if (level === 'low') return `Your score of ${score}% indicates a low risk of PCOD. Your symptoms are minimal. Continue maintaining a healthy lifestyle and track your cycle regularly. If symptoms change, reassess.`;
  if (level === 'moderate') return `Your score of ${score}% indicates a moderate risk of PCOD. Several symptoms suggest hormonal imbalance. We recommend lifestyle changes and consulting a gynaecologist for further evaluation.`;
  return `Your score of ${score}% indicates a high risk of PCOD. Multiple significant symptoms have been detected. Please consult a qualified gynaecologist as soon as possible for clinical evaluation and diagnosis.`;
}

function renderSymptomBreakdown() {
  const section = document.getElementById('symptom-breakdown');
  const barsEl = document.getElementById('symptom-bars');
  if (!section || !barsEl) return;

  const labels = {
    q1: 'Missed / Irregular Periods',
    q2: 'Weight Gain',
    q3: 'Acne',
    q4: 'Excessive Facial / Body Hair',
    q5: 'Hair Thinning / Loss',
    q6: 'Mood Swings / Anxiety',
    q7: 'Skin Darkening',
    q8: 'Family History'
  };

  const maxScores = { q1:20, q2:15, q3:15, q4:20, q5:15, q6:15, q7:20, q8:20 };

  let hasAny = false;
  let html = '';

  for (let i = 1; i <= 8; i++) {
    const qId = 'q' + i;
    const ans = state.quizAnswers[qId];
    if (!ans) continue;
    hasAny = true;
    const pct = Math.round((ans.score / maxScores[qId]) * 100);
    const color = pct >= 70 ? '#f44336' : pct >= 40 ? '#ff9800' : '#4caf50';

    html += `<div class="symptom-bar">
      <div class="symptom-bar-label">
        <span>${labels[qId]}</span>
        <span>${ans.label} (${pct}%)</span>
      </div>
      <div class="symptom-bar-track">
        <div class="symptom-bar-fill" style="width:0%;background:${color};" data-width="${pct}%"></div>
      </div>
    </div>`;
  }

  if (!hasAny) { section.style.display = 'none'; return; }

  barsEl.innerHTML = html;
  section.style.display = 'block';

  
  setTimeout(() => {
    document.querySelectorAll('.symptom-bar-fill[data-width]').forEach(bar => {
      bar.style.width = bar.dataset.width;
    });
  }, 200);
}

function renderAdvice(level, score) {
  const section = document.getElementById('advice-section');
  const grid = document.getElementById('advice-grid');
  if (!section || !grid) return;

  const adviceData = {
    low: [
      { icon: '🏃', title: 'Stay Active', desc: 'Keep up regular exercise – 30 mins of moderate activity daily maintains hormonal balance.', class: 'green' },
      { icon: '🥗', title: 'Balanced Diet', desc: 'Continue eating a low-GI, anti-inflammatory diet rich in whole grains and vegetables.', class: 'green' },
      { icon: '📅', title: 'Track Consistently', desc: 'Keep logging your period every month to catch any changes in your cycle pattern.', class: 'blue' },
      { icon: '😴', title: 'Quality Sleep', desc: 'Maintain 7-9 hours of quality sleep to support healthy hormone regulation.', class: 'purple' },
    ],
    moderate: [
      { icon: '👩‍⚕️', title: 'Consult a Doctor', desc: 'Schedule an appointment with a gynaecologist for a clinical evaluation and hormone panel.', class: '' },
      { icon: '🥦', title: 'Anti-Inflammatory Diet', desc: 'Eliminate refined sugar, processed foods and increase omega-3 intake to reduce inflammation.', class: 'green' },
      { icon: '🧘', title: 'Yoga & Stress Relief', desc: 'Practice daily yoga and mindfulness – they reduce cortisol and support hormonal balance.', class: 'orange' },
      { icon: '⚖️', title: 'Weight Management', desc: 'Even a 5-10% reduction in body weight can significantly improve PCOD symptoms.', class: 'blue' },
      { icon: '💊', title: 'Supplement Check', desc: 'Ask your doctor about Myo-Inositol, Vitamin D and Omega-3 supplements for PCOD.', class: 'purple' },
      { icon: '📋', title: 'Hormone Panel Test', desc: 'Request blood tests for LH, FSH, testosterone, insulin, and thyroid hormone levels.', class: '' },
    ],
    high: [
      { icon: '🚨', title: 'Seek Medical Help Now', desc: 'Consult a gynaecologist urgently. Multiple high-risk symptoms detected. Clinical diagnosis needed.', class: '' },
      { icon: '🩺', title: 'Ultrasound Scan', desc: 'A pelvic ultrasound can confirm polycystic ovaries. Ask your doctor to arrange this test.', class: 'orange' },
      { icon: '🔬', title: 'Full Hormone Panel', desc: 'Get comprehensive blood work: LH/FSH ratio, testosterone, DHEA, AMH, insulin, HbA1c, thyroid.', class: '' },
      { icon: '🥗', title: 'Strict Low-GI Diet', desc: 'Completely avoid refined carbs, sugar and dairy. Focus on protein, healthy fats and fibre.', class: 'green' },
      { icon: '💪', title: 'Exercise is Medicine', desc: 'Strength training + cardio 5x per week. Exercise is one of the most effective PCOD treatments.', class: 'orange' },
      { icon: '🧠', title: 'Mental Health Support', desc: 'High-risk PCOD significantly affects mental health. Consider speaking to a counsellor.', class: 'purple' },
      { icon: '💊', title: 'Medical Management', desc: 'Doctors may recommend metformin, birth control pills, or other hormonal therapies to manage symptoms.', class: 'blue' },
      { icon: '📓', title: 'Daily Symptom Journal', desc: 'Keep a daily log of symptoms, diet, exercise and mood to share with your doctor.', class: 'green' },
    ]
  };

  const cards = adviceData[level] || adviceData.moderate;
  grid.innerHTML = cards.map(c => `
    <div class="advice-card ${c.class}">
      <div class="advice-icon">${c.icon}</div>
      <h4>${c.title}</h4>
      <p>${c.desc}</p>
    </div>
  `).join('');
  section.style.display = 'block';
}


function updateReminders() {
  const list = document.getElementById('upcoming-reminders-list');
  if (!list) return;

  const items = [];
  const predictions = getPredictions();
  const today = new Date(); today.setHours(0,0,0,0);

  if (predictions.nextStart) {
    const nextDate = new Date(predictions.nextStart);
    nextDate.setHours(0,0,0,0);
    const diff = Math.round((nextDate - today) / (1000*60*60*24));

    if (diff >= 0 && diff <= 30) {
      items.push({
        icon: '🩸',
        title: 'Expected Period Start',
        date: nextDate.toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long' }),
        desc: diff === 0 ? 'Due today!' : `In ${diff} day${diff > 1 ? 's' : ''}`,
        color: diff <= 2 ? 'var(--primary)' : 'var(--text-medium)'
      });
    }
  }

  const fertile = getFertileDays(predictions);
  if (fertile.ovulation) {
    const ovDate = new Date(fertile.ovulation);
    ovDate.setHours(0,0,0,0);
    const diff = Math.round((ovDate - today) / (1000*60*60*24));
    if (diff >= 0 && diff <= 20) {
      items.push({
        icon: '🌿',
        title: 'Ovulation Day',
        date: ovDate.toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long' }),
        desc: diff === 0 ? 'Today!' : `In ${diff} day${diff > 1 ? 's' : ''}`,
        color: '#4caf50'
      });
    }
  }

  items.push({
    icon: '📋',
    title: 'Monthly PCOD Check',
    date: new Date(today.getFullYear(), today.getMonth() + 1, 1).toLocaleDateString('en-IN', { day:'numeric', month:'long' }),
    desc: 'Retake the PCOD risk questionnaire',
    color: '#9c27b0'
  });

  if (items.length === 0) {
    list.innerHTML = '<p style="color:var(--text-light);font-size:14px;">Log period data in the Tracker to see upcoming predictions here.</p>';
    return;
  }

  list.innerHTML = items.map(item => `
    <div style="display:flex;align-items:flex-start;gap:16px;padding:16px 0;border-bottom:1px solid #f0e6f5;">
      <div style="width:44px;height:44px;background:var(--gradient-soft);border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;">${item.icon}</div>
      <div>
        <div style="font-size:15px;font-weight:600;color:var(--text-dark);">${item.title}</div>
        <div style="font-size:13px;color:${item.color};font-weight:500;margin:2px 0;">${item.desc}</div>
        <div style="font-size:12px;color:var(--text-light);">${item.date}</div>
      </div>
    </div>
  `).join('');
}

function saveReminders() {
  showToast('🔔 Reminder settings saved!', 'success');
}

function testReminder() {
  showToast('🔔 Test reminder fired! (In a real app, this sends a notification)', 'success');
}

function saveGoal() {
  const goalText = document.getElementById('health-goal').value.trim();
  if (!goalText) { showToast('⚠️ Please enter a goal first', 'warning'); return; }

  document.getElementById('goal-text').textContent = goalText;
  document.getElementById('saved-goal').style.display = 'block';
  showToast('🎯 Goal saved!', 'success');
  localStorage.setItem('we_goal', goalText);
}

function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  const toastText = document.getElementById('toast-text');
  const toastIcon = document.getElementById('toast-icon');

  toastText.textContent = message;
  toast.className = 'toast' + (type ? ' ' + type : '');
  toast.classList.add('show');

  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => { toast.classList.remove('show'); }, 3000);
}

window.addEventListener('load', () => {
  const savedGoal = localStorage.getItem('we_goal');
  if (savedGoal) {
    const goalEl = document.getElementById('health-goal');
    const savedEl = document.getElementById('saved-goal');
    const textEl = document.getElementById('goal-text');
    if (goalEl) goalEl.value = savedGoal;
    if (savedEl) savedEl.style.display = 'block';
    if (textEl) textEl.textContent = savedGoal;
  }
});