// ================================================================
//  Firebase 설정 - 아래 값을 본인의 Firebase 프로젝트 정보로 교체하세요
// ================================================================
// const firebaseConfig = {
//   apiKey:            "YOUR_API_KEY",
//   authDomain:        "YOUR_PROJECT_ID.firebaseapp.com",
//   databaseURL:       "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com",
//   projectId:         "YOUR_PROJECT_ID",
//   storageBucket:     "YOUR_PROJECT_ID.appspot.com",
//   messagingSenderId: "YOUR_SENDER_ID",
//   appId:             "YOUR_APP_ID"
// };

const firebaseConfig = {
  apiKey: "AIzaSyCuUih-vF0olVjpnNA-Ct8omiMBjXn1R7A",
  authDomain: "myproject-f89ca.firebaseapp.com",
  databaseURL: "https://myproject-f89ca.firebaseio.com",
  projectId: "myproject-f89ca",
  storageBucket: "myproject-f89ca.firebasestorage.app",
  messagingSenderId: "603354519329",
  appId: "1:603354519329:web:fc2849be306c214e981060",
  measurementId: "G-TFK2L9DCJ7"
};

// ================================================================
//  선생님 비밀번호 - 원하는 값으로 변경하세요
// ================================================================
const TEACHER_PASSWORD = "0928";

// ================================================================
//  기본 샘플 문제 (선생님이 수정할 수 있습니다)
// ================================================================
const SAMPLE_QUESTIONS = [
  { text: "물의 화학식은 무엇인가요?",                              answer: "H2O" },
  { text: "지구 대기에서 가장 많은 비율을 차지하는 기체는?",         answer: "질소" },
  { text: "식물이 광합성을 할 때 흡수하는 기체는?",                  answer: "이산화탄소" },
  { text: "세포에서 에너지를 생산하는 소기관은?",                    answer: "미토콘드리아" },
  { text: "빛이 1초 동안 이동하는 거리(km)는?",                     answer: "30만km" },
  { text: "태양계에서 가장 큰 행성은?",                             answer: "목성" },
  { text: "금의 원소 기호는?",                                     answer: "Au" },
  { text: "전기 저항의 단위는?",                                    answer: "옴(Ω)" },
  { text: "지구의 자전 주기는?",                                    answer: "24시간" },
  { text: "DNA를 구성하는 당의 이름은?",                            answer: "디옥시리보스" },
];

// ================================================================
//  Firebase 초기화
// ================================================================
let db;
try {
  firebase.initializeApp(firebaseConfig);
  db = firebase.database();
} catch (e) {
  alert("Firebase 설정이 올바르지 않습니다. app.js의 firebaseConfig를 확인하세요.");
}

// ================================================================
//  모드 감지 (URL에 ?mode=teacher 가 있으면 선생님 모드)
// ================================================================
const isTeacher = new URLSearchParams(window.location.search).get('mode') === 'teacher';

// ================================================================
//  전역 상태
// ================================================================
let studentId   = null;
let studentName = null;
let myScore     = 0;
let hasSubmitted    = false;
let lastSeenQuestion = -1;
let currentQuestionIndex = 0;
let students = {};
let questions = [];
let questionCount = 0;

// ================================================================
//  앱 시작
// ================================================================
window.addEventListener('load', () => {
  if (!db) return;

  if (isTeacher) {
    show('teacher-app');
    show('teacher-login');
  } else {
    show('student-app');

    // 이전에 입장했던 학생인지 확인
    const savedId   = localStorage.getItem('quizStudentId');
    const savedName = localStorage.getItem('quizStudentName');
    if (savedId && savedName) {
      db.ref(`students/${savedId}`).once('value').then(snap => {
        if (snap.exists()) {
          studentId   = savedId;
          studentName = savedName;
          onStudentJoined();
        } else {
          show('student-login');
        }
      });
    } else {
      show('student-login');
    }
  }
});

// ================================================================
//  유틸리티
// ================================================================
function show(id) {
  document.getElementById(id).classList.remove('hidden');
}
function hide(id) {
  document.getElementById(id).classList.add('hidden');
}
function showTeacherScreen(id) {
  document.querySelectorAll('#teacher-app .screen').forEach(el => el.classList.add('hidden'));
  show(id);
}
function showStudentScreen(id) {
  document.querySelectorAll('#student-app .screen').forEach(el => el.classList.add('hidden'));
  show(id);
}
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2);
}
function getMedal(i) {
  return ['🥇', '🥈', '🥉'][i] ?? `${i + 1}위`;
}

// ================================================================
//  선생님 — 로그인
// ================================================================
function teacherLogin() {
  const pw = document.getElementById('teacher-pw').value;
  if (pw === TEACHER_PASSWORD) {
    showTeacherScreen('teacher-setup');
    initSetupForm();
  } else {
    show('login-error');
  }
}

// ================================================================
//  선생님 — 문제 설정 화면
// ================================================================
function initSetupForm() {
  questionCount = 0;
  const form = document.getElementById('questions-form');
  form.innerHTML = '';
  SAMPLE_QUESTIONS.forEach((_, i) => addQuestionRow(i));
  // 샘플 내용 채우기
  SAMPLE_QUESTIONS.forEach((q, i) => {
    const tEl = document.getElementById(`q-text-${i}`);
    const aEl = document.getElementById(`q-answer-${i}`);
    if (tEl) tEl.value = q.text;
    if (aEl) aEl.value = q.answer;
  });
}

function addQuestion() {
  addQuestionRow(questionCount);
}

function addQuestionRow(index) {
  const form = document.getElementById('questions-form');
  const div  = document.createElement('div');
  div.className = 'question-row';
  div.id = `q-row-${index}`;
  div.innerHTML = `
    <div class="q-number">${index + 1}</div>
    <input type="text"  id="q-text-${index}"   placeholder="문제를 입력하세요" class="q-text">
    <input type="text"  id="q-answer-${index}"  placeholder="정답"            class="q-answer">
  `;
  form.appendChild(div);
  questionCount = index + 1;
}

async function saveAndStart() {
  const qs = [];
  for (let i = 0; i < questionCount; i++) {
    const text   = document.getElementById(`q-text-${i}`)?.value?.trim();
    const answer = document.getElementById(`q-answer-${i}`)?.value?.trim();
    if (text && answer) qs.push({ text, answer });
  }
  if (qs.length === 0) {
    alert('문제를 최소 1개 이상 입력해주세요.');
    return;
  }

  questions = qs;

  // DB 초기화 및 게임 설정
  await db.ref('/').set({
    questions: qs,
    gameState: {
      phase:           'waiting',
      currentQuestion: -1,
      totalQuestions:  qs.length,
      correctAnswer:   null
    },
    students:       null,
    currentAnswers: null,
    revealedResults: null
  });

  currentQuestionIndex = 0;
  showTeacherScreen('teacher-control');
  initTeacherControl();
}

// ================================================================
//  선생님 — 퀴즈 진행 컨트롤
// ================================================================
function initTeacherControl() {
  document.getElementById('t-q-total').textContent = questions.length;
  loadTeacherQuestion();

  // 학생 목록 실시간 감지
  db.ref('students').on('value', snap => {
    students = snap.val() || {};
    document.getElementById('t-student-count').textContent = Object.keys(students).length;
    updateTeacherScoreboard();
  });

  // 답변 현황 실시간 감지
  db.ref('currentAnswers').on('value', snap => {
    renderTeacherAnswers(snap.val() || {});
  });
}

function loadTeacherQuestion() {
  const q = questions[currentQuestionIndex];
  document.getElementById('t-q-num').textContent        = currentQuestionIndex + 1;
  document.getElementById('t-question-text').textContent = q.text;
  document.getElementById('t-answer-text').textContent   = q.answer;

  show('btn-post-question');
  hide('btn-reveal');
  hide('btn-next');
  hide('btn-finish');
  document.getElementById('t-answers-container').innerHTML = '';
}

function renderTeacherAnswers(answers) {
  const container = document.getElementById('t-answers-container');
  const rows = Object.entries(students).map(([id, s]) => {
    const submitted = answers[id]?.hasAnswered;
    return `
      <div class="student-answer-row">
        <span class="student-name">${s.name}</span>
        <span class="answer-status ${submitted ? 'answered' : 'waiting'}">
          ${submitted ? '✅ 제출' : '⏳ 대기'}
        </span>
      </div>`;
  });
  container.innerHTML = rows.join('') || '<p style="color:#9ca3af;font-size:14px">접속한 학생이 없습니다.</p>';
}

function updateTeacherScoreboard() {
  const sorted = Object.values(students).sort((a, b) => (b.score || 0) - (a.score || 0));
  document.getElementById('score-list').innerHTML = sorted.map((s, i) => `
    <div class="score-row">
      <span>${getMedal(i)} ${s.name}</span>
      <span>${s.score || 0}점</span>
    </div>`).join('') || '<p style="color:#9ca3af;font-size:14px;text-align:center">-</p>';
}

async function postQuestion() {
  await db.ref('currentAnswers').remove();
  await db.ref('revealedResults').remove();
  await db.ref('gameState').update({
    phase:           'active',
    currentQuestion: currentQuestionIndex,
    correctAnswer:   null
  });

  hide('btn-post-question');
  show('btn-reveal');
}

async function revealAnswer() {
  const q = questions[currentQuestionIndex];
  const snap = await db.ref('currentAnswers').once('value');
  const answers = snap.val() || {};

  const updates = {};
  const results = {};

  Object.entries(answers).forEach(([id, data]) => {
    const correct = data.answer?.trim().toLowerCase() === q.answer?.trim().toLowerCase();
    results[id] = { answer: data.answer, correct };
    if (correct && students[id]) {
      updates[`students/${id}/score`] = (students[id].score || 0) + 1;
    }
  });

  await db.ref().update(updates);
  await db.ref('revealedResults').set(results);
  await db.ref('gameState').update({
    phase:         'revealing',
    correctAnswer: q.answer
  });

  hide('btn-reveal');
  if (currentQuestionIndex >= questions.length - 1) {
    show('btn-finish');
  } else {
    show('btn-next');
  }
}

async function nextQuestion() {
  currentQuestionIndex++;
  hide('btn-next');
  loadTeacherQuestion();
}

async function finishQuiz() {
  await db.ref('gameState').update({ phase: 'finished' });
  showTeacherScreen('teacher-finished');

  const snap = await db.ref('students').once('value');
  const all = snap.val() || {};
  const sorted = Object.values(all).sort((a, b) => (b.score || 0) - (a.score || 0));

  document.getElementById('final-scores').innerHTML = sorted.map((s, i) => `
    <div class="final-score-row ${['first','second','third'][i] ?? ''}">
      <span class="rank">${getMedal(i)}</span>
      <span class="name">${s.name}</span>
      <span class="score">${s.score || 0}점</span>
    </div>`).join('');
}

async function resetQuiz() {
  await db.ref('/').remove();
  location.reload();
}

// ================================================================
//  학생 — 입장
// ================================================================
function studentJoin() {
  const name = document.getElementById('student-name').value.trim();
  const errEl = document.getElementById('join-error');
  errEl.classList.add('hidden');

  if (!name) {
    errEl.textContent = '이름을 입력해주세요.';
    errEl.classList.remove('hidden');
    return;
  }

  // 이미 같은 이름 있는지 확인
  db.ref('students').orderByChild('name').equalTo(name).once('value').then(snap => {
    if (snap.exists()) {
      errEl.textContent = '이미 같은 이름이 있습니다. 다른 이름을 사용해주세요.';
      errEl.classList.remove('hidden');
      return;
    }

    studentId   = localStorage.getItem('quizStudentId') || generateId();
    studentName = name;
    localStorage.setItem('quizStudentId', studentId);
    localStorage.setItem('quizStudentName', studentName);

    db.ref(`students/${studentId}`).set({
      name:     studentName,
      score:    0,
      joinedAt: firebase.database.ServerValue.TIMESTAMP
    }).then(onStudentJoined);
  });
}

function onStudentJoined() {
  document.getElementById('s-name-display').textContent = studentName;
  showStudentScreen('student-waiting');

  // 게임 상태 변화 감지
  db.ref('gameState').on('value', snap => {
    const state = snap.val();
    if (!state) return;
    handleGameState(state);
  });

  // 학생 목록 감지 (대기 화면)
  db.ref('students').on('value', snap => {
    students = snap.val() || {};
    renderJoinedList(students);
    // 내 점수 갱신
    const me = students[studentId];
    if (me) {
      myScore = me.score || 0;
      const el = document.getElementById('s-my-score');
      if (el) el.textContent = myScore;
    }
  });
}

// ================================================================
//  학생 — 게임 상태 처리
// ================================================================
function handleGameState(state) {
  switch (state.phase) {
    case 'waiting':
      showStudentScreen('student-waiting');
      break;

    case 'active':
      if (state.currentQuestion !== lastSeenQuestion) {
        lastSeenQuestion     = state.currentQuestion;
        currentQuestionIndex = state.currentQuestion;
        hasSubmitted         = false;
        showStudentQuestion(state.currentQuestion);
      }
      break;

    case 'revealing':
      showStudentResult(state);
      break;

    case 'finished':
      showStudentFinished();
      break;
  }
}

async function showStudentQuestion(qIndex) {
  const [qSnap, ansSnap] = await Promise.all([
    db.ref(`questions/${qIndex}`).once('value'),
    db.ref(`currentAnswers/${studentId}`).once('value')
  ]);

  const q              = qSnap.val();
  const existingAnswer = ansSnap.val();

  document.getElementById('s-q-num').textContent         = qIndex + 1;
  document.getElementById('s-question-text').textContent  = q.text;

  if (existingAnswer?.hasAnswered) {
    // 이미 제출했음 (새로고침 후 복원)
    hasSubmitted = true;
    hide('s-answer-section');
    show('s-submitted-msg');
    document.getElementById('s-my-answer-display').textContent = existingAnswer.answer;
  } else {
    hasSubmitted = false;
    const input = document.getElementById('s-answer-input');
    input.value    = '';
    input.disabled = false;
    document.getElementById('s-submit-btn').disabled = false;
    show('s-answer-section');
    hide('s-submitted-msg');
    input.focus();
  }

  document.getElementById('s-answers-display').innerHTML = '';
  showStudentScreen('student-question');

  // 실시간 답변 현황 (*** 표시)
  db.ref('currentAnswers').on('value', snap => {
    renderStudentAnswers(snap.val() || {});
  });
}

function renderStudentAnswers(answers) {
  const container = document.getElementById('s-answers-display');
  if (!container) return;
  const rows = Object.entries(answers).map(([id, data]) => {
    const name = students[id]?.name || '?';
    const isMe = id === studentId;
    return `
      <div class="answer-row ${isMe ? 'my-answer' : ''}">
        <span>${name}${isMe ? ' (나)' : ''}</span>
        <span class="masked-answer">${isMe ? data.answer : '***'}</span>
      </div>`;
  });
  container.innerHTML = rows.join('') || '';
}

async function submitAnswer() {
  const answer = document.getElementById('s-answer-input').value.trim();
  if (!answer) {
    alert('답을 입력해주세요.');
    return;
  }
  if (hasSubmitted) return;

  hasSubmitted = true;
  document.getElementById('s-answer-input').disabled     = true;
  document.getElementById('s-submit-btn').disabled       = true;

  await db.ref(`currentAnswers/${studentId}`).set({
    answer:      answer,
    hasAnswered: true,
    submittedAt: firebase.database.ServerValue.TIMESTAMP
  });

  hide('s-answer-section');
  show('s-submitted-msg');
  document.getElementById('s-my-answer-display').textContent = answer;
}

async function showStudentResult(state) {
  const qIndex = state.currentQuestion ?? currentQuestionIndex;
  const [resultsSnap, qSnap, studSnap] = await Promise.all([
    db.ref('revealedResults').once('value'),
    db.ref(`questions/${qIndex}`).once('value'),
    db.ref('students').once('value')
  ]);

  const results    = resultsSnap.val() || {};
  const q          = qSnap.val();
  const allStudents = studSnap.val() || {};

  document.getElementById('s-result-question').textContent = q?.text ?? '';
  document.getElementById('s-correct-answer').textContent  = state.correctAnswer ?? '';

  // 내 결과 배지
  const myResult = results[studentId];
  const badge    = document.getElementById('s-result-badge');
  if (myResult?.correct) {
    badge.innerHTML = '<div class="correct-badge">🎉 정답!</div>';
  } else if (myResult) {
    badge.innerHTML = `<div class="wrong-badge">❌ 오답<br><small>내 답: ${myResult.answer}</small></div>`;
  } else {
    badge.innerHTML = '<div class="no-answer-badge">⏰ 미제출</div>';
  }

  // 정답자 목록
  const correctNames = Object.entries(results)
    .filter(([, r]) => r.correct)
    .map(([id]) => allStudents[id]?.name ?? '?');

  document.getElementById('s-correct-students').innerHTML =
    correctNames.length > 0
      ? correctNames.map(n => `<span class="correct-student">${n}</span>`).join('')
      : '<p style="color:#9ca3af;font-size:14px">정답자가 없습니다.</p>';

  // 순위판
  const sorted = Object.values(allStudents).sort((a, b) => (b.score || 0) - (a.score || 0));
  document.getElementById('s-score-list').innerHTML = sorted.map((s, i) => `
    <div class="score-row ${s.name === studentName ? 'my-score' : ''}">
      <span>${getMedal(i)} ${s.name}</span>
      <span>${s.score || 0}점</span>
    </div>`).join('');

  showStudentScreen('student-result');
}

async function showStudentFinished() {
  const snap = await db.ref('students').once('value');
  const all  = snap.val() || {};
  const sorted = Object.values(all).sort((a, b) => (b.score || 0) - (a.score || 0));

  document.getElementById('s-final-scores').innerHTML = sorted.map((s, i) => `
    <div class="final-score-row ${['first','second','third'][i] ?? ''}">
      <span class="rank">${getMedal(i)}</span>
      <span class="name ${s.name === studentName ? 'my-name' : ''}">${s.name}</span>
      <span class="score">${s.score || 0}점</span>
    </div>`).join('');

  showStudentScreen('student-finished');
}

function renderJoinedList(all) {
  const list = Object.values(all);
  const countEl = document.getElementById('s-joined-count');
  const listEl  = document.getElementById('s-joined-list');
  if (countEl) countEl.textContent = list.length;
  if (listEl)  listEl.innerHTML    = list.map(s => `<span class="student-chip">${s.name}</span>`).join('');
}
