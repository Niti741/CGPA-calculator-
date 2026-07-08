// AuraGPA Application Core Logic

// Default States
const DEFAULT_PRESETS = {
  'scale-4-0': {
    'A': 4.0, 'A-': 3.7, 'B+': 3.3, 'B': 3.0, 'B-': 2.7, 'C+': 2.3, 'C': 2.0, 'C-': 1.7, 'D+': 1.3, 'D': 1.0, 'F': 0.0
  },
  'scale-4-3': {
    'A+': 4.3, 'A': 4.0, 'A-': 3.7, 'B+': 3.3, 'B': 3.0, 'B-': 2.7, 'C+': 2.3, 'C': 2.0, 'C-': 1.7, 'D+': 1.3, 'D': 1.0, 'F': 0.0
  },
  'scale-5-0': {
    'A': 5.0, 'B': 4.0, 'C': 3.0, 'D': 2.0, 'E': 1.0, 'F': 0.0
  },
  'scale-10-0': {
    'O': 10.0, 'A+': 9.0, 'A': 8.0, 'B+': 7.0, 'B': 6.0, 'C': 5.0, 'P': 4.0, 'F': 0.0
  }
};

const INITIAL_STATE = {
  settings: {
    activeScale: 'scale-4-0',
    weightGpa: true,
    gradeMappings: { ...DEFAULT_PRESETS['scale-4-0'] }
  },
  semesters: [
    {
      id: 'sem_initial_1',
      name: 'Fall Semester',
      collapsed: false,
      courses: [
        { id: 'course_1_1', name: 'Data Structures', credits: 4, grade: 'A' },
        { id: 'course_1_2', name: 'Database Management', credits: 3, grade: 'B+' },
        { id: 'course_1_3', name: 'Discrete Mathematics', credits: 3, grade: 'A-' }
      ]
    },
    {
      id: 'sem_initial_2',
      name: 'Spring Semester',
      collapsed: false,
      courses: [
        { id: 'course_2_1', name: 'Algorithm Analysis', credits: 4, grade: 'A-' },
        { id: 'course_2_2', name: 'Operating Systems', credits: 4, grade: 'B' },
        { id: 'course_2_3', name: 'Technical Writing', credits: 2, grade: 'A' }
      ]
    }
  ],
  simulatedSemesters: []
};

// Application State
let appState = null;
let gpaChartInstance = null;

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  initNavigation();
  initHeader();
  initSettingsPanel();
  initGlobalActions();
  initSimulatorPanel();
  renderApp();
  
  // Initial slide simulator sync
  updateSimulatedSemestersUI();
});

// Load state from local storage
function loadState() {
  const saved = localStorage.getItem('auragpa_state');
  if (saved) {
    try {
      appState = JSON.parse(saved);
      // Backfill missing properties if any
      if (!appState.settings) appState.settings = { ...INITIAL_STATE.settings };
      if (!appState.semesters) appState.semesters = [];
      if (!appState.simulatedSemesters) appState.simulatedSemesters = [];
    } catch (e) {
      console.error('Error parsing saved state, initializing fresh.', e);
      appState = JSON.parse(JSON.stringify(INITIAL_STATE));
    }
  } else {
    // Clone initial state
    appState = JSON.parse(JSON.stringify(INITIAL_STATE));
  }
}

// Save state to local storage
function saveState() {
  localStorage.setItem('auragpa_state', JSON.stringify(appState));
}

// Render the entire application based on state
function renderApp() {
  renderSemestersList();
  renderDashboard();
  lucide.createIcons();
}

// Helper to generate unique IDs
function generateId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// --- NAVIGATION SYSTEM ---
function initNavigation() {
  const navBtns = document.querySelectorAll('.nav-btn');
  const tabContents = document.querySelectorAll('.tab-content');
  
  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.getAttribute('data-tab');
      
      navBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      
      btn.classList.add('active');
      document.getElementById(tabId).classList.add('active');
      
      // Hook: Refit chart on tab switch to avoid sizing glitches
      if (tabId === 'dashboard') {
        setTimeout(renderChart, 50);
      }
      
      // Update simulated sliders values if they switched to simulator tab
      if (tabId === 'simulator') {
        syncSimulatorBaseValues();
        updateSliderSimulatorCalculations();
      }
    });
  });

  // Manage semesters text button on dashboard
  const goToCalcBtn = document.getElementById('go-to-calc-btn');
  if (goToCalcBtn) {
    goToCalcBtn.addEventListener('click', () => {
      document.getElementById('nav-calc-btn').click();
    });
  }
}

// --- HEADER SYSTEM ---
function initHeader() {
  // Set greeting with random encouraging academic quote
  const greetings = [
    "Ready to excel, Scholar?",
    "Every credit counts!",
    "Your academic radar is ready.",
    "Let's map out your success!",
    "Track, plan, and achieve."
  ];
  const randomGreeting = greetings[Math.floor(Math.random() * greetings.length)];
  document.getElementById('greeting-text').innerText = randomGreeting;

  // Set date string
  const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  const today = new Date();
  document.getElementById('header-date').innerText = `Today is ${today.toLocaleDateString('en-US', options)}`;
}

// --- CALCULATOR ENGINE ---

// Get max grade point of current scale
function getMaxGradePoint() {
  const points = Object.values(appState.settings.gradeMappings);
  if (points.length === 0) return 4.0;
  return Math.max(...points);
}

// Calculate GPA of a single semester
function calculateSemesterGPA(semester) {
  let totalPoints = 0;
  let totalCredits = 0;
  
  semester.courses.forEach(course => {
    const credits = parseFloat(course.credits);
    const grade = course.grade;
    const isCustom = grade === 'CUSTOM';
    
    // Skip if credits are invalid or 0
    if (isNaN(credits) || credits <= 0) return;
    
    let gradePoint = 0;
    if (isCustom) {
      gradePoint = parseFloat(course.customPoints);
      if (isNaN(gradePoint)) gradePoint = 0;
    } else {
      if (appState.settings.gradeMappings[grade] === undefined) return; // Skip if grade not in mappings (e.g. Audit, Pass/Fail)
      gradePoint = appState.settings.gradeMappings[grade];
    }
    
    if (appState.settings.weightGpa) {
      totalPoints += gradePoint * credits;
      totalCredits += credits;
    } else {
      totalPoints += gradePoint;
      totalCredits += 1;
    }
  });
  
  return {
    gpa: totalCredits > 0 ? (totalPoints / totalCredits) : 0,
    credits: totalCredits
  };
}

// Calculate CGPA across all semesters
function calculateCGPA() {
  let grandTotalPoints = 0;
  let grandTotalCredits = 0;
  
  appState.semesters.forEach(sem => {
    sem.courses.forEach(course => {
      const credits = parseFloat(course.credits);
      const grade = course.grade;
      const isCustom = grade === 'CUSTOM';
      
      if (isNaN(credits) || credits <= 0) return;
      
      let gradePoint = 0;
      if (isCustom) {
        gradePoint = parseFloat(course.customPoints);
        if (isNaN(gradePoint)) gradePoint = 0;
      } else {
        if (appState.settings.gradeMappings[grade] === undefined) return;
        gradePoint = appState.settings.gradeMappings[grade];
      }
      
      if (appState.settings.weightGpa) {
        grandTotalPoints += gradePoint * credits;
        grandTotalCredits += credits;
      } else {
        grandTotalPoints += gradePoint;
        grandTotalCredits += 1;
      }
    });
  });
  
  return {
    cgpa: grandTotalCredits > 0 ? (grandTotalPoints / grandTotalCredits) : 0,
    credits: grandTotalCredits
  };
}

// Get Academic standing text & class based on scale
function getAcademicStanding(cgpa, maxGpa) {
  const ratio = cgpa / maxGpa;
  
  if (maxGpa <= 4.3) {
    if (ratio >= 0.95) return { standing: "Summa Cum Laude", sub: "Elite Honors standing", color: "green" };
    if (ratio >= 0.90) return { standing: "Magna Cum Laude", sub: "High Honors standing", color: "green" };
    if (ratio >= 0.85) return { standing: "Cum Laude", sub: "Honors standing", color: "blue" };
    if (ratio >= 0.75) return { standing: "Dean's List", sub: "Excellent progress", color: "blue" };
    if (ratio >= 0.50) return { standing: "Good Standing", sub: "Satisfactory performance", color: "warning" };
    return { standing: "Academic Warning", sub: "CGPA below requirements", color: "danger" };
  } else if (maxGpa <= 5.0) {
    if (ratio >= 0.96) return { standing: "First Class with Distinction", sub: "Highest Academic Honours", color: "green" };
    if (ratio >= 0.90) return { standing: "First Class Honours", sub: "Outstanding academic results", color: "green" };
    if (ratio >= 0.70) return { standing: "Second Class Upper", sub: "Very good academic standing", color: "blue" };
    if (ratio >= 0.50) return { standing: "Second Class Lower", sub: "Satisfactory progress", color: "warning" };
    if (ratio >= 0.40) return { standing: "Third Class", sub: "Marginal standing", color: "warning" };
    return { standing: "Academic Warning", sub: "Below satisfactory performance", color: "danger" };
  } else {
    // 10.0 Scale
    if (ratio >= 0.90) return { standing: "Outstanding (O)", sub: "Distinguished academic record", color: "green" };
    if (ratio >= 0.80) return { standing: "Excellent (A+)", sub: "Superior performance", color: "green" };
    if (ratio >= 0.70) return { standing: "Very Good (A)", sub: "Strong standing", color: "blue" };
    if (ratio >= 0.60) return { standing: "Good (B+)", sub: "Above average academic results", color: "blue" };
    if (ratio >= 0.50) return { standing: "Above Average (B)", sub: "Satisfactory compliance", color: "warning" };
    if (ratio >= 0.40) return { standing: "Pass", sub: "Minimum passing standard", color: "warning" };
    return { standing: "Fail / Probation", sub: "Immediate action required", color: "danger" };
  }
}

// --- RENDER CALC PORTION ---
function renderSemestersList() {
  const container = document.getElementById('semesters-container');
  const emptyState = document.getElementById('calculator-empty-state');
  
  // Clean existing dynamic semesters
  const existingSems = container.querySelectorAll('.semester-card');
  existingSems.forEach(el => el.remove());
  
  if (appState.semesters.length === 0) {
    emptyState.style.display = 'flex';
    return;
  }
  
  emptyState.style.display = 'none';
  
  appState.semesters.forEach((sem, semIdx) => {
    const semStats = calculateSemesterGPA(sem);
    const card = document.createElement('div');
    card.className = `semester-card ${sem.collapsed ? 'collapsed' : ''}`;
    card.setAttribute('data-id', sem.id);
    
    // Build grades select options
    let gradeOptionsHTML = '';
    Object.keys(appState.settings.gradeMappings).forEach(letter => {
      const pts = appState.settings.gradeMappings[letter];
      gradeOptionsHTML += `<option value="${letter}">${letter} (${pts.toFixed(2)})</option>`;
    });
    // Add custom point override option
    gradeOptionsHTML += `<option value="CUSTOM">Custom Points...</option>`;
    
    // Compile Course Row HTMLs
    let coursesHTML = '';
    sem.courses.forEach((course) => {
      const isCustomGrade = course.grade === 'CUSTOM';
      coursesHTML += `
        <div class="course-row-item" data-id="${course.id}">
          <input type="text" class="form-input course-name-inp" value="${course.name}" placeholder="Course Name (e.g. Physics)">
          
          <input type="number" class="form-input course-credits-inp" min="0" step="0.5" value="${course.credits}" placeholder="Credits">
          
          <div class="course-grade-wrapper">
            <select class="form-select course-grade-sel">
              ${gradeOptionsHTML}
            </select>
            <div class="course-gpa-custom ${isCustomGrade ? '' : 'hidden'}">
              <span>Points:</span>
              <input type="number" class="course-custom-pts-inp" min="0" max="100" step="0.01" value="${course.customPoints || 0}">
            </div>
          </div>
          
          <button class="btn-icon-only btn-remove-course" title="Delete Course">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      `;
    });
    
    card.innerHTML = `
      <div class="semester-header">
        <div class="sem-title-area">
          <i data-lucide="chevron-down" class="collapse-icon"></i>
          <input type="text" class="sem-name-input" value="${sem.name}">
        </div>
        <div class="sem-summary-stats">
          <span class="sem-stat-badge">Credits: <strong class="sem-credits-badge-val">${semStats.credits}</strong></span>
          <span class="sem-stat-badge gpa-badge">GPA: <strong class="sem-gpa-badge-val">${semStats.gpa.toFixed(2)}</strong></span>
          <div class="sem-actions">
            <button class="btn btn-secondary btn-sm btn-add-course">
              <i data-lucide="plus-circle"></i>
              <span>Add Course</span>
            </button>
            <button class="btn btn-danger-outline btn-sm btn-delete-semester" title="Delete Semester">
              <i data-lucide="trash"></i>
            </button>
          </div>
        </div>
      </div>
      <div class="semester-body">
        <div class="courses-grid-header">
          <span>Course Title</span>
          <span>Credits</span>
          <span>Grade / Points</span>
          <span class="action-col"></span>
        </div>
        <div class="courses-rows-list">
          ${coursesHTML || '<p class="empty-table-state" style="padding: 12px 0;">No courses added. Click Add Course to begin!</p>'}
        </div>
      </div>
    `;
    
    container.appendChild(card);
    
    // Select values for select boxes after appending
    sem.courses.forEach((course, courseIdx) => {
      const row = card.querySelector(`.course-row-item[data-id="${course.id}"]`);
      if (row) {
        const select = row.querySelector('.course-grade-sel');
        select.value = course.grade;
      }
    });
    
    // Bind Event Listeners for this Semester Card
    bindSemesterEvents(card, sem);
  });
}

function bindSemesterEvents(card, sem) {
  const header = card.querySelector('.semester-header');
  const semNameInp = card.querySelector('.sem-name-input');
  const btnDeleteSem = card.querySelector('.btn-delete-semester');
  const btnAddCourse = card.querySelector('.btn-add-course');
  const body = card.querySelector('.semester-body');
  
  // 1. Collapse toggle (clicking anywhere in header except buttons/inputs)
  header.addEventListener('click', (e) => {
    if (e.target.closest('button') || e.target.closest('input')) return;
    sem.collapsed = !sem.collapsed;
    card.classList.toggle('collapsed');
    saveState();
  });
  
  // 2. Edit Semester Name
  semNameInp.addEventListener('change', (e) => {
    sem.name = e.target.value.trim() || 'Semester';
    saveState();
    renderDashboard(); // Update dashboard overview tables
  });
  
  // Prevent click propagation in semester name input to avoid collapse
  semNameInp.addEventListener('click', e => e.stopPropagation());
  
  // 3. Delete Semester
  btnDeleteSem.addEventListener('click', (e) => {
    e.stopPropagation();
    if (confirm(`Are you sure you want to delete "${sem.name}" and all its courses?`)) {
      appState.semesters = appState.semesters.filter(s => s.id !== sem.id);
      saveState();
      renderApp();
      showToast('Semester deleted successfully', 'warning');
    }
  });
  
  // 4. Add Course
  btnAddCourse.addEventListener('click', (e) => {
    e.stopPropagation();
    // Expand if collapsed
    if (sem.collapsed) {
      sem.collapsed = false;
      card.classList.remove('collapsed');
    }
    
    const newCourse = {
      id: generateId('course'),
      name: '',
      credits: 3,
      grade: Object.keys(appState.settings.gradeMappings)[0] || 'A',
      customPoints: 0
    };
    sem.courses.push(newCourse);
    saveState();
    renderApp();
  });
  
  // 5. Course Row Event Listeners (Name, Credits, Grades changes)
  const rows = card.querySelectorAll('.course-row-item');
  rows.forEach(row => {
    const courseId = row.getAttribute('data-id');
    const course = sem.courses.find(c => c.id === courseId);
    if (!course) return;
    
    const nameInp = row.querySelector('.course-name-inp');
    const creditsInp = row.querySelector('.course-credits-inp');
    const gradeSel = row.querySelector('.course-grade-sel');
    const customPtsInp = row.querySelector('.course-custom-pts-inp');
    const customPtsWrapper = row.querySelector('.course-gpa-custom');
    const btnRemoveCourse = row.querySelector('.btn-remove-course');
    
    nameInp.addEventListener('input', (e) => {
      course.name = e.target.value;
      saveState();
    });
    
    creditsInp.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      course.credits = isNaN(val) ? 0 : val;
      saveState();
      // recalculate live badges & dashboard
      updateSemesterLiveTotals(card, sem);
    });
    
    gradeSel.addEventListener('change', (e) => {
      course.grade = e.target.value;
      if (course.grade === 'CUSTOM') {
        customPtsWrapper.classList.remove('hidden');
      } else {
        customPtsWrapper.classList.add('hidden');
      }
      saveState();
      updateSemesterLiveTotals(card, sem);
    });
    
    customPtsInp.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      course.customPoints = isNaN(val) ? 0 : val;
      saveState();
      updateSemesterLiveTotals(card, sem);
    });
    
    btnRemoveCourse.addEventListener('click', () => {
      sem.courses = sem.courses.filter(c => c.id !== course.id);
      saveState();
      renderApp();
    });
  });
}

// Live update header badges in semester card without redrawing entire DOM (to preserve input focus)
function updateSemesterLiveTotals(card, sem) {
  const stats = calculateSemesterGPA(sem);
  card.querySelector('.sem-credits-badge-val').innerText = stats.credits;
  card.querySelector('.sem-gpa-badge-val').innerText = stats.gpa.toFixed(2);
  
  // Update dashboard and chart in real time
  renderDashboard();
}

// --- RENDER DASHBOARD TAB ---
function renderDashboard() {
  const cgpaStats = calculateCGPA();
  const maxGpa = getMaxGradePoint();
  
  // 1. CGPA Value & Gauge Ring
  document.getElementById('cgpa-value').innerText = cgpaStats.cgpa.toFixed(2);
  
  const gaugeFill = document.getElementById('cgpa-gauge');
  const circumference = 2 * Math.PI * 54; // r=54
  const gpaPercentage = maxGpa > 0 ? (cgpaStats.cgpa / maxGpa) : 0;
  // Bounded between 0 and 1
  const boundedPercentage = Math.min(Math.max(gpaPercentage, 0), 1);
  const strokeDashoffset = circumference - (boundedPercentage * circumference);
  
  gaugeFill.style.strokeDashoffset = strokeDashoffset;
  
  // Set gauge color based on level
  if (boundedPercentage >= 0.85) {
    gaugeFill.style.stroke = 'var(--success)';
  } else if (boundedPercentage >= 0.65) {
    gaugeFill.style.stroke = 'var(--primary)';
  } else if (boundedPercentage >= 0.50) {
    gaugeFill.style.stroke = 'var(--warning)';
  } else {
    gaugeFill.style.stroke = 'var(--danger)';
  }

  // 2. Standing Label
  const standingInfo = getAcademicStanding(cgpaStats.cgpa, maxGpa);
  const standingLabel = document.getElementById('standing-label');
  const standingSub = document.getElementById('standing-sub');
  
  if (appState.semesters.length === 0) {
    standingLabel.innerText = "No Semesters";
    standingSub.innerText = "Add grades in GPA Calculator";
    standingLabel.style.color = 'var(--text-light)';
  } else {
    standingLabel.innerText = standingInfo.standing;
    standingSub.innerText = standingInfo.sub;
    
    if (standingInfo.color === 'green') standingLabel.style.color = 'var(--success)';
    else if (standingInfo.color === 'blue') standingLabel.style.color = 'var(--primary)';
    else if (standingInfo.color === 'warning') standingLabel.style.color = 'var(--warning)';
    else standingLabel.style.color = 'var(--danger)';
  }
  
  // 3. Mini cards
  document.getElementById('total-credits-val').innerText = cgpaStats.credits;
  document.getElementById('total-semesters-val').innerText = appState.semesters.length;
  
  // Best GPA semester finder
  let bestGPA = 0;
  appState.semesters.forEach(s => {
    const stats = calculateSemesterGPA(s);
    if (stats.gpa > bestGPA) bestGPA = stats.gpa;
  });
  document.getElementById('best-gpa-val').innerText = bestGPA.toFixed(2);
  
  // 4. Semester list overview table
  const tbody = document.getElementById('dashboard-sem-rows');
  tbody.innerHTML = '';
  
  if (appState.semesters.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="empty-table-state">No semesters added yet. Click "GPA Calculator" to start!</td>
      </tr>
    `;
  } else {
    appState.semesters.forEach(sem => {
      const stats = calculateSemesterGPA(sem);
      const ratio = maxGpa > 0 ? stats.gpa / maxGpa : 0;
      
      let badgeClass = 'danger';
      let statusText = 'Low';
      if (ratio >= 0.85) {
        badgeClass = 'green';
        statusText = 'Excellent';
      } else if (ratio >= 0.70) {
        badgeClass = 'blue';
        statusText = 'Good';
      } else if (ratio >= 0.50) {
        badgeClass = 'warning';
        statusText = 'Average';
      }
      
      const row = document.createElement('tr');
      row.innerHTML = `
        <td><strong>${sem.name}</strong></td>
        <td>${sem.courses.length} courses</td>
        <td>${stats.credits} credits</td>
        <td><strong>${stats.gpa.toFixed(2)}</strong></td>
        <td><span class="badge ${badgeClass}">${statusText}</span></td>
      `;
      tbody.appendChild(row);
    });
  }
  
  // 5. Draw Trendline Chart
  renderChart();
}

// Draw/Update Chart.js Line Chart
function renderChart() {
  const chartEl = document.getElementById('gpaTrendChart');
  const emptyState = document.getElementById('empty-chart-state');
  
  if (appState.semesters.length === 0) {
    chartEl.style.display = 'none';
    emptyState.style.display = 'flex';
    return;
  }
  
  chartEl.style.display = 'block';
  emptyState.style.display = 'none';
  
  const labels = [];
  const semGpas = [];
  const runningCgpas = [];
  
  let cumulativePointsSum = 0;
  let cumulativeCreditsSum = 0;
  const maxGpa = getMaxGradePoint();
  
  appState.semesters.forEach(sem => {
    labels.push(sem.name);
    
    // Semester stats
    const semStats = calculateSemesterGPA(sem);
    semGpas.push(parseFloat(semStats.gpa.toFixed(2)));
    
    // Running CGPA calculations
    sem.courses.forEach(course => {
      const credits = parseFloat(course.credits);
      const grade = course.grade;
      const isCustom = grade === 'CUSTOM';
      
      if (isNaN(credits) || credits <= 0) return;
      
      let gradePoint = 0;
      if (isCustom) {
        gradePoint = parseFloat(course.customPoints);
        if (isNaN(gradePoint)) gradePoint = 0;
      } else {
        if (appState.settings.gradeMappings[grade] === undefined) return;
        gradePoint = appState.settings.gradeMappings[grade];
      }
      
      if (appState.settings.weightGpa) {
        cumulativePointsSum += gradePoint * credits;
        cumulativeCreditsSum += credits;
      } else {
        cumulativePointsSum += gradePoint;
        cumulativeCreditsSum += 1;
      }
    });
    
    const runCgpa = cumulativeCreditsSum > 0 ? (cumulativePointsSum / cumulativeCreditsSum) : 0;
    runningCgpas.push(parseFloat(runCgpa.toFixed(2)));
  });
  
  // Destroy existing chart instance if exists
  if (gpaChartInstance) {
    gpaChartInstance.destroy();
  }
  
  const ctx = chartEl.getContext('2d');
  gpaChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Semester GPA',
          data: semGpas,
          borderColor: '#8b5cf6',
          backgroundColor: 'rgba(139, 92, 246, 0.08)',
          borderWidth: 3,
          tension: 0.35,
          fill: false,
          pointBackgroundColor: '#8b5cf6',
          pointHoverRadius: 6
        },
        {
          label: 'Cumulative CGPA',
          data: runningCgpas,
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.04)',
          borderWidth: 4,
          tension: 0.25,
          fill: true,
          pointBackgroundColor: '#6366f1',
          pointHoverRadius: 8
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: {
            font: {
              family: "'Outfit', sans-serif",
              weight: '600',
              size: 12
            },
            color: '#475569'
          }
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.95)',
          titleFont: { family: "'Plus Jakarta Sans', sans-serif", weight: '700' },
          bodyFont: { family: "'Outfit', sans-serif" },
          padding: 12,
          cornerRadius: 8
        }
      },
      scales: {
        y: {
          min: 0,
          max: maxGpa,
          grid: {
            color: 'rgba(226, 232, 240, 0.5)'
          },
          ticks: {
            font: { family: "'Outfit', sans-serif", weight: '500' },
            color: '#64748b'
          }
        },
        x: {
          grid: {
            display: false
          },
          ticks: {
            font: { family: "'Outfit', sans-serif", weight: '600' },
            color: '#64748b'
          }
        }
      }
    }
  });
}

// --- GLOBAL ACTIONS ---
function initGlobalActions() {
  // Add Semester button
  const btnAddSem = document.getElementById('btn-add-semester');
  const btnAddSemEmpty = document.getElementById('btn-add-semester-empty');
  
  const handleAddSemester = () => {
    const semNum = appState.semesters.length + 1;
    const newSem = {
      id: generateId('sem'),
      name: `Semester ${semNum}`,
      collapsed: false,
      courses: [
        { id: generateId('course'), name: '', credits: 3, grade: Object.keys(appState.settings.gradeMappings)[0] || 'A', customPoints: 0 }
      ]
    };
    appState.semesters.push(newSem);
    saveState();
    renderApp();
    showToast(`Created Semester ${semNum}`, 'success');
  };
  
  if (btnAddSem) btnAddSem.addEventListener('click', handleAddSemester);
  if (btnAddSemEmpty) btnAddSemEmpty.addEventListener('click', handleAddSemester);
  
  // Reset All Button
  const btnReset = document.getElementById('btn-reset');
  if (btnReset) {
    btnReset.addEventListener('click', () => {
      if (confirm('CAUTION: Are you sure you want to clear all semesters, grades, and simulator settings? This cannot be undone.')) {
        appState = JSON.parse(JSON.stringify(INITIAL_STATE));
        saveState();
        renderApp();
        updateSimulatedSemestersUI();
        showToast('All app data has been reset to defaults.', 'danger');
      }
    });
  }

  // Backup Export
  const btnExport = document.getElementById('btn-export');
  if (btnExport) {
    btnExport.addEventListener('click', () => {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(appState, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href",     dataStr);
      downloadAnchor.setAttribute("download", `auragpa_backup_${Date.now()}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast('Academic data exported successfully!', 'success');
    });
  }

  // Backup Import Modals Trigger
  const btnImport = document.getElementById('btn-import');
  const modalImport = document.getElementById('modal-import');
  
  if (btnImport) {
    btnImport.addEventListener('click', () => {
      document.getElementById('import-json-area').value = '';
      document.getElementById('import-validation-msg').innerText = '';
      modalImport.classList.add('show');
    });
  }

  // Close modals
  const modalCloseBtns = document.querySelectorAll('[data-close]');
  modalCloseBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const modalId = btn.getAttribute('data-close');
      document.getElementById(modalId).classList.remove('show');
    });
  });

  // Handle Import Submission
  const btnSubmitImport = document.getElementById('btn-submit-import');
  if (btnSubmitImport) {
    btnSubmitImport.addEventListener('click', () => {
      const jsonArea = document.getElementById('import-json-area');
      const valMsg = document.getElementById('import-validation-msg');
      
      try {
        const parsed = JSON.parse(jsonArea.value.trim());
        
        // Validation checks
        if (!parsed.settings || !parsed.semesters) {
          throw new Error("Invalid format. Missing 'settings' or 'semesters' structure.");
        }
        
        appState = parsed;
        saveState();
        renderApp();
        updateSimulatedSemestersUI();
        
        modalImport.classList.remove('show');
        showToast('Data imported successfully!', 'success');
      } catch (err) {
        valMsg.innerText = `Validation Error: ${err.message || 'Malformed JSON syntax'}`;
      }
    });
  }
}

// --- GRADE SETTINGS PANEL ---
function initSettingsPanel() {
  const presetCards = document.querySelectorAll('.preset-card');
  const checkboxWeight = document.getElementById('setting-weight-gpa');
  const btnAddCustomGrade = document.getElementById('btn-add-custom-grade');
  const btnSaveScale = document.getElementById('btn-save-scale');
  const deleteHeader = document.getElementById('grade-edit-delete-header');
  
  // Preset card selector
  presetCards.forEach(card => {
    card.addEventListener('click', () => {
      presetCards.forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      
      const scaleName = card.getAttribute('data-scale');
      
      if (scaleName !== 'custom') {
        btnAddCustomGrade.style.display = 'none';
        deleteHeader.style.display = 'none';
        // Populate inputs based on preset
        renderSettingsMappingTable(DEFAULT_PRESETS[scaleName], false);
      } else {
        // Custom scale template initially loaded from current state
        btnAddCustomGrade.style.display = 'inline-flex';
        deleteHeader.style.display = 'table-cell';
        renderSettingsMappingTable(appState.settings.gradeMappings, true);
      }
    });
  });

  // Add custom grade button
  btnAddCustomGrade.addEventListener('click', () => {
    const tableBody = document.getElementById('grade-mapping-rows');
    const newRow = document.createElement('tr');
    newRow.className = 'custom-grade-row';
    newRow.innerHTML = `
      <td><input type="text" class="form-input grade-name-input" value="A+" placeholder="Grade"></td>
      <td><input type="number" class="form-input grade-point-input" value="4.0" step="0.01" min="0" placeholder="Points"></td>
      <td class="action-col">
        <button class="btn-icon-only btn-delete-custom-grade" title="Delete mapping">
          <i data-lucide="trash-2"></i>
        </button>
      </td>
    `;
    tableBody.appendChild(newRow);
    lucide.createIcons();
    
    // Bind delete custom grade action
    newRow.querySelector('.btn-delete-custom-grade').addEventListener('click', () => {
      newRow.remove();
    });
  });

  // Apply & Save settings button
  btnSaveScale.addEventListener('click', () => {
    const activePresetCard = document.querySelector('.preset-card.active');
    const scaleType = activePresetCard.getAttribute('data-scale');
    
    const newMappings = {};
    const rows = document.querySelectorAll('#grade-mapping-rows tr');
    let hasError = false;
    
    rows.forEach(row => {
      let letter = '';
      let points = 0;
      
      if (scaleType === 'custom') {
        const letterInp = row.querySelector('.grade-name-input');
        const pointsInp = row.querySelector('.grade-point-input');
        if (letterInp && pointsInp) {
          letter = letterInp.value.trim().toUpperCase();
          points = parseFloat(pointsInp.value);
        }
      } else {
        const letterSpan = row.querySelector('.grade-name-cell');
        const pointsInp = row.querySelector('.grade-point-input');
        if (letterSpan && pointsInp) {
          letter = letterSpan.innerText.trim();
          points = parseFloat(pointsInp.value);
        }
      }
      
      if (!letter || isNaN(points)) {
        hasError = true;
        return;
      }
      newMappings[letter] = points;
    });
    
    if (hasError || Object.keys(newMappings).length === 0) {
      showToast('Error: Please fill in all letter grades and points values correctly.', 'danger');
      return;
    }
    
    // Save to State
    appState.settings.activeScale = scaleType;
    appState.settings.gradeMappings = newMappings;
    appState.settings.weightGpa = checkboxWeight.checked;
    
    // Update courses grades (if their current grade is no longer in mapping, fall back to first item)
    const validLetters = Object.keys(newMappings);
    appState.semesters.forEach(sem => {
      sem.courses.forEach(course => {
        if (course.grade !== 'CUSTOM' && !validLetters.includes(course.grade)) {
          course.grade = validLetters[0] || 'A';
        }
      });
    });
    
    saveState();
    renderApp();
    syncSimulatorBaseValues();
    showToast('Grading settings applied successfully!', 'success');
  });
}

// Initial settings mapping table rendering
function renderSettingsMappingTable(mappings, isCustom = false) {
  const tableBody = document.getElementById('grade-mapping-rows');
  const deleteHeader = document.getElementById('grade-edit-delete-header');
  tableBody.innerHTML = '';
  
  if (isCustom) {
    deleteHeader.style.display = 'table-cell';
  } else {
    deleteHeader.style.display = 'none';
  }
  
  Object.keys(mappings).forEach(letter => {
    const val = mappings[letter];
    const row = document.createElement('tr');
    
    if (isCustom) {
      row.className = 'custom-grade-row';
      row.innerHTML = `
        <td><input type="text" class="form-input grade-name-input" value="${letter}"></td>
        <td><input type="number" class="form-input grade-point-input" value="${val.toFixed(2)}" step="0.01" min="0"></td>
        <td class="action-col">
          <button class="btn-icon-only btn-delete-custom-grade" title="Delete mapping">
            <i data-lucide="trash-2"></i>
          </button>
        </td>
      `;
      row.querySelector('.btn-delete-custom-grade').addEventListener('click', () => {
        row.remove();
      });
    } else {
      row.innerHTML = `
        <td><span class="grade-name-cell">${letter}</span></td>
        <td><input type="number" class="form-input grade-point-input" value="${val.toFixed(2)}" step="0.01" min="0"></td>
      `;
    }
    tableBody.appendChild(row);
  });
  
  lucide.createIcons();
}

// Helper to pre-populate current mappings in Settings panel on load
function loadSettingsMappingsToUI() {
  const activeScale = appState.settings.activeScale;
  const checkboxWeight = document.getElementById('setting-weight-gpa');
  checkboxWeight.checked = appState.settings.weightGpa;
  
  // Set active class on preset button
  const presetCards = document.querySelectorAll('.preset-card');
  presetCards.forEach(c => {
    c.classList.remove('active');
    if (c.getAttribute('data-scale') === activeScale) {
      c.classList.add('active');
    }
  });
  
  const btnAddCustomGrade = document.getElementById('btn-add-custom-grade');
  const deleteHeader = document.getElementById('grade-edit-delete-header');
  
  if (activeScale === 'custom') {
    btnAddCustomGrade.style.display = 'inline-flex';
    deleteHeader.style.display = 'table-cell';
    renderSettingsMappingTable(appState.settings.gradeMappings, true);
  } else {
    btnAddCustomGrade.style.display = 'none';
    deleteHeader.style.display = 'none';
    renderSettingsMappingTable(appState.settings.gradeMappings, false);
  }
}

// Bind load initial settings
const oldRenderApp = renderApp;
renderApp = function() {
  oldRenderApp();
  loadSettingsMappingsToUI();
};


// --- "WHAT-IF" SIMULATOR PANEL ---

// Pre-fill simulator base statistics
function syncSimulatorBaseValues() {
  const cgpaStats = calculateCGPA();
  const maxGpa = getMaxGradePoint();
  
  document.getElementById('sim-curr-cgpa').innerText = cgpaStats.cgpa.toFixed(2);
  document.getElementById('sim-curr-credits').innerText = cgpaStats.credits;
  
  // Set suffix e.g. / 4.00
  document.getElementById('scale-max-suffix').innerText = `/ ${maxGpa.toFixed(2)}`;
  
  // Ensure target input bounds
  const targetInp = document.getElementById('sim-target-gpa');
  targetInp.max = maxGpa;
}

function initSimulatorPanel() {
  const btnCalcTarget = document.getElementById('btn-calc-target');
  
  // Calculator Button Action
  btnCalcTarget.addEventListener('click', () => {
    calculateSimulationTarget();
  });
  
  // Future semesters simulator initialization
  const btnAddSimSem = document.getElementById('btn-add-sim-semester');
  btnAddSimSem.addEventListener('click', () => {
    const newSimSem = {
      id: generateId('simsem'),
      gpa: (getMaxGradePoint() * 0.9), // Default to 90% of scale
      credits: 15 // Default semester credits
    };
    appState.simulatedSemesters.push(newSimSem);
    saveState();
    updateSimulatedSemestersUI();
    updateSliderSimulatorCalculations();
  });
}

// Calculate the target graduation GPA requirement
function calculateSimulationTarget() {
  const cgpaStats = calculateCGPA();
  const maxGpa = getMaxGradePoint();
  
  const targetGpa = parseFloat(document.getElementById('sim-target-gpa').value);
  const remCredits = parseFloat(document.getElementById('sim-rem-credits').value);
  
  const resultContainer = document.getElementById('sim-result-container');
  
  if (isNaN(targetGpa) || isNaN(remCredits) || remCredits <= 0 || targetGpa <= 0) {
    showToast('Please enter a valid Target CGPA and Remaining Credits.', 'warning');
    return;
  }
  
  if (targetGpa > maxGpa) {
    showToast(`Target CGPA cannot exceed the scale maximum of ${maxGpa.toFixed(2)}`, 'warning');
    return;
  }
  
  resultContainer.classList.remove('hidden');
  
  const currCgpa = cgpaStats.cgpa;
  const currCredits = cgpaStats.credits;
  
  // Math logic
  // G_req = (G_target * (C_curr + C_rem) - (G_curr * C_curr)) / C_rem
  const reqGpa = (targetGpa * (currCredits + remCredits) - (currCgpa * currCredits)) / remCredits;
  
  const reqGpaVal = document.getElementById('sim-req-gpa-val');
  const statusIndicator = document.getElementById('sim-status-indicator');
  const statusBadge = document.getElementById('sim-status-badge');
  const statusDesc = document.getElementById('sim-status-desc');
  const progressFill = document.getElementById('sim-progress-fill');
  const progressMarker = document.getElementById('sim-progress-marker');
  const progressBarTarget = document.getElementById('progress-bar-target');
  
  // Update texts
  reqGpaVal.innerText = reqGpa > 0 ? reqGpa.toFixed(2) : "0.00";
  progressBarTarget.innerText = `Target: ${targetGpa.toFixed(2)}`;
  
  // Calculate relative placement for visual timeline
  // placement % = (val / maxGpa) * 100
  const targetPlacement = (targetGpa / maxGpa) * 100;
  const currentPlacement = (currCgpa / maxGpa) * 100;
  const reqPlacement = (Math.max(0, Math.min(reqGpa, maxGpa)) / maxGpa) * 100;
  
  progressFill.style.width = `${currentPlacement}%`;
  progressMarker.style.left = `${targetPlacement}%`;
  
  // Determine categories
  statusIndicator.className = 'status-indicator'; // clear
  
  if (reqGpa > maxGpa) {
    statusIndicator.classList.add('impossible');
    statusBadge.innerText = "Impossible";
    statusDesc.innerText = `It is mathematically impossible to reach a ${targetGpa.toFixed(2)} CGPA. You would need to average ${reqGpa.toFixed(2)} GPA in your remaining ${remCredits} credits, which exceeds your grading scale maximum of ${maxGpa.toFixed(2)}.`;
    reqGpaVal.style.color = 'var(--danger)';
  } else if (reqGpa <= 0) {
    statusIndicator.classList.add('achievable');
    statusBadge.innerText = "Already Achieved";
    const absoluteFinalGpa = (currCgpa * currCredits) / (currCredits + remCredits);
    statusDesc.innerText = `Congratulations! Your graduation target of ${targetGpa.toFixed(2)} is already secured. Even if you receive a 0.00 GPA in your remaining ${remCredits} credits, your final cumulative GPA will be ${absoluteFinalGpa.toFixed(2)}.`;
    reqGpaVal.style.color = 'var(--success)';
    reqGpaVal.innerText = "0.00";
  } else {
    // Achievable
    reqGpaVal.style.color = 'var(--primary)';
    
    // Split into challenging and achievable
    // Challenging is defined as needing > 90% of scale
    const challengingThreshold = maxGpa * 0.88;
    if (reqGpa >= challengingThreshold) {
      statusIndicator.classList.add('challenging');
      statusBadge.innerText = "Challenging Goal";
      statusDesc.innerText = `This goal is within reach but will require heavy dedication! You need to maintain an average of ${reqGpa.toFixed(2)} GPA in your remaining ${remCredits} credits.`;
    } else {
      statusIndicator.classList.add('achievable');
      statusBadge.innerText = "Highly Achievable";
      statusDesc.innerText = `Very achievable! You need to maintain an average of ${reqGpa.toFixed(2)} GPA in your remaining ${remCredits} credits to reach your target of ${targetGpa.toFixed(2)} CGPA.`;
    }
  }
}

// Render dynamic sliders for simulated future semesters
function updateSimulatedSemestersUI() {
  const container = document.getElementById('sim-sliders-container');
  const emptyState = document.getElementById('empty-sliders-state');
  
  // Clean existing slider items
  const items = container.querySelectorAll('.sim-slider-item');
  items.forEach(el => el.remove());
  
  if (appState.simulatedSemesters.length === 0) {
    emptyState.style.display = 'block';
    return;
  }
  
  emptyState.style.display = 'none';
  
  const maxGpa = getMaxGradePoint();
  
  appState.simulatedSemesters.forEach((sim, idx) => {
    const item = document.createElement('div');
    item.className = 'sim-slider-item';
    item.setAttribute('data-id', sim.id);
    
    item.innerHTML = `
      <button class="btn-remove-sim-sem" title="Remove Simulated Semester">
        <i data-lucide="x"></i>
      </button>
      <div class="sim-slider-header">
        <span class="sim-slider-title">Simulated Semester #${idx + 1}</span>
        <div class="sim-slider-metrics">
          <span class="sim-slider-val credits-val">${sim.credits} Credits</span>
          <span class="sim-slider-val gpa gpa-val">${sim.gpa.toFixed(2)} GPA</span>
        </div>
      </div>
      
      <div class="slider-inputs-row">
        <div class="slider-row flex-grow" style="flex: 1;">
          <label>Expected GPA</label>
          <input type="range" class="range-slider sim-gpa-slider" min="0" max="${maxGpa}" step="0.05" value="${sim.gpa}">
        </div>
        
        <div class="slider-row" style="width: 100px;">
          <label>Credits</label>
          <input type="number" class="sim-credits-input sim-credit-val-inp" min="1" step="1" value="${sim.credits}">
        </div>
      </div>
    `;
    
    container.appendChild(item);
    
    // Bind actions
    const gpaSlider = item.querySelector('.sim-gpa-slider');
    const creditsInp = item.querySelector('.sim-credit-val-inp');
    const btnRemove = item.querySelector('.btn-remove-sim-sem');
    
    gpaSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      sim.gpa = val;
      item.querySelector('.gpa-val').innerText = `${val.toFixed(2)} GPA`;
      saveState();
      updateSliderSimulatorCalculations();
    });
    
    creditsInp.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      sim.credits = isNaN(val) ? 0 : val;
      item.querySelector('.credits-val').innerText = `${sim.credits} Credits`;
      saveState();
      updateSliderSimulatorCalculations();
    });
    
    btnRemove.addEventListener('click', () => {
      appState.simulatedSemesters = appState.simulatedSemesters.filter(s => s.id !== sim.id);
      saveState();
      updateSimulatedSemestersUI();
      updateSliderSimulatorCalculations();
    });
  });
  
  lucide.createIcons();
}

// Calculate the predicted cumulative GPA with sliders
function updateSliderSimulatorCalculations() {
  const baseStats = calculateCGPA();
  
  let totalCredits = baseStats.credits;
  let totalPoints = baseStats.cgpa * baseStats.credits;
  
  appState.simulatedSemesters.forEach(sim => {
    const credits = parseFloat(sim.credits);
    const gpa = parseFloat(sim.gpa);
    
    if (isNaN(credits) || isNaN(gpa) || credits <= 0) return;
    
    totalCredits += credits;
    totalPoints += gpa * credits;
  });
  
  const predCgpa = totalCredits > 0 ? (totalPoints / totalCredits) : 0;
  
  document.getElementById('sim-pred-cgpa').innerText = predCgpa.toFixed(2);
  document.getElementById('sim-pred-credits').innerText = totalCredits;
}

// Toast Notifications helper
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  let iconName = 'check-circle';
  if (type === 'danger') iconName = 'alert-triangle';
  if (type === 'warning') iconName = 'alert-circle';
  
  toast.innerHTML = `
    <i data-lucide="${iconName}"></i>
    <span class="toast-msg">${message}</span>
  `;
  
  container.appendChild(toast);
  lucide.createIcons();
  
  // Auto remove
  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('animationend', () => {
      toast.remove();
    });
  }, 3500);
}
