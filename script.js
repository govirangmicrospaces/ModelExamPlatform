// Core logic for exam platform
let questions = [];
let answers = {};
let currentIdx = 0;
let examState = { mcq: [], tf: [], fib: [], match: [] };
let timerInterval = null;
let timerDuration = 60;
let timerRemaining = 0;
let settings = {
  shuffleQuestions: false,
  shuffleOptions: false,
  showExplanations: true,
  fontSize: 'medium'
};

function byId(id) { return document.getElementById(id); }
function showScreen(id) {
  for (let e of document.querySelectorAll('.screen')) e.classList.remove('active');
  byId(id).classList.add('active');
}

function loadCSV(file, type) {
  const reader = new FileReader();
  reader.onload = function(e) {
    const lines = e.target.result.split('\\n').filter(Boolean).map(l => l.split(','));
    // CSV header mapping
    if (type === 'mcq') examState.mcq = lines.slice(1).map(([q,a,b,c,d,ans,exp],i) => ({
      id: 'mcq-' + i, type, q, options:[a,b,c,d], ans, exp
    }));
    if (type === 'tf') examState.tf = lines.slice(1).map(([q,ans,exp],i) => ({
      id: 'tf-' + i, type, q, options:['True','False'], ans, exp
    }));
    if (type === 'fib') examState.fib = lines.slice(1).map(([q,ans,exp],i) => ({
      id: 'fib-' + i, type, q, ans, exp
    }));
    if (type === 'match') examState.match = lines.slice(1).map(([left,right,exp],i) => ({
      id: 'match-' + i, type, left, right, exp
    }));
    byId(type + 'Status').textContent = `${lines.length-1} questions loaded`;
    updateStartBtn();
  };
  reader.readAsText(file);
}

function updateStartBtn() {
  byId('startExam').disabled = !(examState.mcq.length || examState.tf.length || examState.fib.length || examState.match.length);
}

byId('mcqFile').onchange = e => loadCSV(e.target.files[0],'mcq');
byId('tfFile').onchange = e => loadCSV(e.target.files[0],'tf');
byId('fibFile').onchange = e => loadCSV(e.target.files[0],'fib');
byId('matchFile').onchange = e => loadCSV(e.target.files[0],'match');

byId('startExam').onclick = startExam;

function startExam() {
  // Compose all questions
  questions = [];
  questions = questions.concat(examState.mcq,examState.tf,examState.fib,examState.match);
  if (settings.shuffleQuestions) questions = questions.sort(()=>Math.random()-0.5);
  currentIdx = 0; answers = {};
  timerDuration = Number(byId('examTimer').value);
  timerRemaining = timerDuration*60;
  showScreen('examScreen');
  renderQuestion();
  renderNavigator();
  startTimer();
}

function startTimer() {
  clearInterval(timerInterval);
  function tick() {
    if (--timerRemaining < 0) {
      submitExam();
      clearInterval(timerInterval);
      return;
    }
    byId('timeRemaining').textContent = `${Math.floor(timerRemaining/60)}:${('0'+(timerRemaining%60)).slice(-2)}`;
  }
  timerInterval = setInterval(tick,1000);
  tick();
}

function renderQuestion() {
  let q = questions[currentIdx];
  byId('currentQuestion').textContent = `Question ${currentIdx+1}`;
  byId('totalQuestions').textContent = `of ${questions.length}`;
  byId('progressFill').style.width = `${((currentIdx+1)/questions.length)*100}%`;
  byId('questionTitle').textContent = (q.type==='fib')?'Fill in the Blank': (q.type==='match')?'Match the Following': (q.type==='tf')?'True/False':'MCQ';
  byId('questionText').textContent = q.q || q.left || '';
  let optsHtml = '';
  if (q.type==='mcq' || q.type==='tf') {
    let opts = q.options.slice();
    if (settings.shuffleOptions && q.type==='mcq') opts.sort(()=>Math.random()-0.5);
    optsHtml = opts.map((opt,i) => `<label><input type=\"radio\" name=\"option\" value=\"${String.fromCharCode(65+i)}\" ${answers[q.id]===String.fromCharCode(65+i)?'checked':''}>${opt}</label>`).join('');
  }
  if (q.type==='fib') {
    optsHtml = `<input type=\"text\" name=\"fibAnswer\" value=\"${answers[q.id]||''}\" class=\"blank-input\">`;
  }
  if (q.type==='match') {
    let left = q.left, right = q.right;
    optsHtml = `<div class=\"match-block\"><span>${left}</span> <select name=\"matchAns\"><option value=\"\">Select</option><option value=\"${right}\">${right}</option></select></div>`;
  }
  byId('questionOptions').innerHTML = optsHtml;
  byId('markForReview').checked = !!answers[q.id+'_review'];
}

byId('prevBtn').onclick = () => { if(currentIdx>0) {currentIdx--;renderQuestion();renderNavigator();}};
byId('nextBtn').onclick = () => { if(currentIdx<questions.length-1){currentIdx++;renderQuestion();renderNavigator();}};
byId('reviewBtn').onclick = () => byId('questionNavigator').style.display = 'flex';
byId('closeNavigator').onclick = () => byId('questionNavigator').style.display = 'none';

byId('markForReview').onchange = (e)=>{ answers[questions[currentIdx].id+'_review']=e.target.checked; renderNavigator(); };

byId('questionOptions').onchange = (e)=>{
  let q=questions[currentIdx];
  if(q.type==='mcq'||q.type==='tf') answers[q.id]=e.target.value;
  if(q.type==='fib') answers[q.id]=e.target.value;
  if(q.type==='match') answers[q.id]=e.target.value;
  renderNavigator();
};

function renderNavigator() {
  let html = '';
  for(let i=0;i<questions.length;i++){
    let qid = questions[i].id;
    let classes = ['grid-button'];
    if (i === currentIdx) classes.push('current');
    else if (answers[qid+'_review']) classes.push('marked');
    else if (answers[qid]) classes.push('answered');
    else classes.push('unanswered');
    html += `<button class=\"${classes.join(' ')}\" onclick=\"jumpTo(${i})\">${i+1}</button>`;
  }
  byId('questionGrid').innerHTML = html;
}
window.jumpTo = function(idx) {
  currentIdx = idx;
  renderQuestion();
  renderNavigator();
};

byId('submitExam').onclick = submitExam;
function submitExam() {
  clearInterval(timerInterval);
  let correct = 0, attempted = 0;
  let breakdown = {};
  for(let q of questions){
    let ans = answers[q.id];
    let right = false;
    if(q.type==='mcq'||q.type==='tf') right = ans && ans.toUpperCase()===q.ans.toUpperCase();
    if(q.type==='fib') right = ans && ans.trim().toLowerCase()===q.ans.trim().toLowerCase();
    if(q.type==='match') right = ans && ans.trim().toLowerCase()===q.right.trim().toLowerCase();
    if(ans) attempted++;
    if(right) correct++;
    breakdown[q.type]=breakdown[q.type]||{total:0,correct:0};
    breakdown[q.type].total++;
    if(right) breakdown[q.type].correct++;
  }
  byId('totalScore').textContent = correct;
  byId('correctAnswers').textContent = correct;
  byId('totalAttempted').textContent = attempted;
  byId('timeTaken').textContent = `${timerDuration*60-timerRemaining < 60 ? (timerDuration*60-timerRemaining)+'s' : Math.floor((timerDuration*60-timerRemaining)/60)+'m'}`;
  let breakdownHtml = '';
  Object.keys(breakdown).forEach(t=>{
    breakdownHtml += `<div class=\"breakdown-row\"><span>${t.toUpperCase()}</span><span>${breakdown[t].correct}/${breakdown[t].total} correct</span></div>`;
  });
  byId('subjectBreakdown').innerHTML = breakdownHtml;
  showScreen('resultsScreen');
}

byId('reviewAnswers').onclick = function() {
  showScreen('examScreen');
};

byId('exportResults').onclick = function() {
  let result = {
    score: byId('totalScore').textContent,
    correct: byId('correctAnswers').textContent,
    attempted: byId('totalAttempted').textContent,
    time: byId('timeTaken').textContent,
    breakdown: byId('subjectBreakdown').textContent
  };
  const blob = new Blob([JSON.stringify(result,null,2)], {type: 'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'exam_results.json';
  a.click();
};

byId('startNewExam').onclick = function() {
  showScreen('welcomeScreen'); window.location.reload();
};

byId('settingsBtn').onclick = function(){byId('settingsModal').style.display='flex';};
byId('closeSettings').onclick = function(){byId('settingsModal').style.display='none';};

// Load sample CSVs
function downloadSample(type){
  let samples = {
    mcq: `Question,Option A,Option B,Option C,Option D,Correct Answer,Explanation
What is the capital of France?,London,Berlin,Paris,Madrid,C,Paris is the capital and largest city of France.
Which planet is known as the Red Planet?,Venus,Mars,Jupiter,Saturn,B,Mars appears red due to iron oxide on its surface.`,
    tf: `Question,Correct Answer,Explanation
The Earth is flat.,False,The Earth is approximately spherical in shape.
Water boils at 100°C at sea level.,True,At standard atmospheric pressure, water boils at 100°C (212°F).`,
    fib: `Question,Answer,Explanation
The chemical symbol for water is ___.,H2O,Water consists of two hydrogen atoms and one oxygen atom.
The largest mammal in the world is the ___.,blue whale,Blue whales can grow up to 100 feet long and weigh up to 200 tons.`,
    match: `Left Item,Right Item,Explanation
Apple,Fruit,Apple is a type of fruit that grows on trees.
Paris,France,Paris is the capital city of France.`
  };
  const blob = new Blob([samples[type]], {type: 'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `sample_${type}.csv`;
  a.click();
}
byId('downloadMcqSample').onclick = () => downloadSample('mcq');
byId('downloadTfSample').onclick = () => downloadSample('tf');
byId('downloadFibSample').onclick = () => downloadSample('fib');
byId('downloadMatchSample').onclick = () => downloadSample('match');

byId('fontSize').onchange = function(e){
  document.body.style.fontSize = e.target.value==='small'? '15px':e.target.value==='large'? '18px':'16px';
  settings.fontSize = e.target.value;
};
byId('shuffleQuestions').onchange = e=>settings.shuffleQuestions=e.target.checked;
byId('shuffleOptions').onchange = e=>settings.shuffleOptions=e.target.checked;
byId('showExplanations').onchange = e=>settings.showExplanations=e.target.checked;

// PWA: Register Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('mcq-exam-service-worker.js');
}
