// ===== DOM 引用 =====
const $ = (s) => document.getElementById(s);
const jobTableBody = $('jobTableBody');
const recordCount = $('recordCount');
const syncBadge = $('syncBadge');
const modalOverlay = $('modalOverlay');
const modalTitle = $('modalTitle');
const jobForm = $('jobForm');
const jobId = $('jobId');
const confirmOverlay = $('confirmOverlay');
const detailOverlay = $('detailOverlay');
const parseOverlay = $('parseOverlay');
const resumeOverlay = $('resumeOverlay');
const toast = $('toast');

let currentJobs = [];
let deleteTargetId = null;
let parsedFields = null;
let resumeData = null;
let matchResult = null;

// v3.2: Unified JD parse state
let jdParseState = {
  rawText: '',
  parsedJD: null,
  editedJD: null,
  source: 'paste',   // paste | upload | manual
  target: 'job_form', // job_form | match
  status: 'empty',    // empty | parsing | parsed | error
  warnings: [],
};

// Stage D: State-driven resume UI
let resumeUIState = 'empty'; // empty | uploading | editing | saved | error
let resumeUploadError = null;

// Stage B: Dynamic resume editor state (v3.2: work/project separated)
let resumeEditorState = {
  basicInfo: {},
  educationList: [],
  workExperience: [],
  projectExperience: [],
  experienceList: [], // 兼容字段，由 workExperience + projectExperience 合并生成
  skillsStructured: {},
  quantifiedAchievements: [],
  domainExperience: {},
  resumeQualityIssues: [],
  qualityScore: 0,
};

const EDITABLE_FIELDS = [
  'company','industry','position','jd','location',
  'workMode','expRequirement','eduRequirement','salary',
  'channel','applyDate','progress',
  'matchLevel','matchHighlights','shortcomings','interviewReview','remark',
];
const PROGRESS_OPTIONS = ['已投递','简历筛选','一面','二面','终面','待 offer','已入职','放弃','落选'];
const CHANNEL_OPTIONS = ['BOSS 直聘','智联','内推','官网','其他'];

// ===== 初始化 =====
document.addEventListener('DOMContentLoaded', () => {
  checkFeishuConfig();
  loadAll();
  bindEvents();
  bindTabEvents();
  bindFileUploadEvents();
  setResumeUIState('empty');
});

// ===== Stage D: State-driven resume UI =====
function setResumeUIState(state) {
  resumeUIState = state;
  const uploadArea = $('resumeUploadArea');
  const savedArea = $('resumeSavedArea');
  const editorArea = $('resumeEditorArea');
  const errorArea = $('resumeErrorArea');
  const uploadZone = $('uploadZone');
  const progressEl = $('resumeUploadProgress');

  // Hide all first
  if (uploadArea) uploadArea.style.display = 'none';
  if (savedArea) savedArea.style.display = 'none';
  if (editorArea) editorArea.style.display = 'none';
  if (errorArea) errorArea.style.display = 'none';
  if (uploadZone) uploadZone.style.display = 'none';
  if (progressEl) progressEl.style.display = 'none';

  switch (state) {
    case 'empty':
      if (uploadArea) uploadArea.style.display = '';
      if (uploadZone) uploadZone.style.display = '';
      break;
    case 'uploading':
      if (uploadArea) uploadArea.style.display = '';
      if (progressEl) progressEl.style.display = '';
      break;
    case 'editing':
      if (editorArea) editorArea.style.display = '';
      break;
    case 'saved':
      if (savedArea) savedArea.style.display = '';
      updateMatchResumePreview();
      break;
    case 'error':
      if (errorArea) errorArea.style.display = '';
      if (resumeUploadError) {
        const msgEl = $('resumeErrorMsg');
        if (msgEl) msgEl.textContent = resumeUploadError;
      }
      break;
  }
}

// ===== Tab 切换 =====
function bindTabEvents() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      const target = $('tab-' + btn.dataset.tab);
      if (target) target.classList.add('active');
      if (btn.dataset.tab === 'match') refreshMatchTab();
    });
  });
}

// ===== Stage A: 统一文件上传事件 =====
function bindFileUploadEvents() {
  const zone = $('uploadZone');
  const input = $('resumeFileInput');
  if (!zone || !input) return;

  // Select file button
  const btnSelect = $('btnSelectFile');
  if (btnSelect) {
    btnSelect.addEventListener('click', (e) => { e.stopPropagation(); triggerResumeFileSelect(); });
  }
  // Click on zone
  zone.addEventListener('click', () => triggerResumeFileSelect());
  // File input change
  input.addEventListener('change', () => { if (input.files[0]) handleResumeFileSelected(input.files[0]); });

  // Drag & drop
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) handleResumeFileSelected(file);
  });

  // Paste resume button
  const btnPaste = $('btnPasteResume');
  if (btnPaste) {
    btnPaste.addEventListener('click', (e) => { e.stopPropagation(); openResumeModal(); });
  }

  // Saved area action buttons (bound once since they exist in HTML now)
  const btnEdit = $('btnEditResume');
  const btnReupload = $('btnReuploadResume');
  const btnReparse = $('btnReparseResume');
  const btnRetry = $('btnRetryResume');
  if (btnEdit) btnEdit.addEventListener('click', () => { if (resumeData) { setResumeUIState('editing'); renderResumeEditor(resumeData); } });
  if (btnReupload) btnReupload.addEventListener('click', () => triggerResumeFileSelect());
  if (btnReparse) btnReparse.addEventListener('click', () => openResumeModal());
  if (btnRetry) btnRetry.addEventListener('click', () => setResumeUIState('empty'));
}

// Stage A: Unified upload functions
function openResumePanel() {
  // Switch to match tab
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  const matchTabBtn = document.querySelector('[data-tab="match"]');
  if (matchTabBtn) matchTabBtn.classList.add('active');
  const matchTab = $('tab-match');
  if (matchTab) matchTab.classList.add('active');
  refreshMatchTab();
  // Trigger file select
  setTimeout(() => triggerResumeFileSelect(), 200);
}

function triggerResumeFileSelect() {
  const input = $('resumeFileInput');
  if (input) input.click();
}

function handleResumeFileSelected(file) {
  // Validate file type
  const ext = (file.name || '').split('.').pop().toLowerCase();
  if (ext === 'doc') {
    showToast('暂不支持旧版 .doc，请转换为 .docx 后再上传', 'error');
    return;
  }
  const allowed = ['pdf', 'docx', 'txt'];
  if (!allowed.includes(ext)) {
    showToast('仅支持 PDF、DOCX 和 TXT 文件', 'error');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showToast('文件大小不能超过 10MB', 'error');
    return;
  }
  uploadResumeFile(file);
}

async function uploadResumeFile(file) {
  setResumeUIState('uploading');
  const form = new FormData();
  form.append('resumeFile', file);
  try {
    const res = await fetch('/api/resume/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!data.success) throw new Error(data.message);
    resumeData = data.data;
    resumeUploadError = null;
    showToast('简历解析成功！', 'success');
    setResumeUIState('saved');
    updateAllResumeUI();
    await loadJobs();
  } catch (err) {
    resumeUploadError = err.message;
    showToast('文件解析失败: ' + err.message, 'error');
    setResumeUIState('error');
  }
}

// ===== 主事件绑定 =====
function bindEvents() {
  $('btnAdd').addEventListener('click', openAddModal);
  $('btnClose').addEventListener('click', closeModal);
  $('btnCancel').addEventListener('click', closeModal);
  modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });
  confirmOverlay.addEventListener('click', (e) => { if (e.target === confirmOverlay) closeConfirm(); });
  detailOverlay.addEventListener('click', (e) => { if (e.target === detailOverlay) closeDetail(); });
  jobForm.addEventListener('submit', handleSubmit);
  $('btnConfirmDelete').addEventListener('click', handleDelete);
  $('btnToggleStats').addEventListener('click', toggleStats);
  $('btnSmartParse').addEventListener('click', openParseModal);
  $('btnDoParse').addEventListener('click', doParse);
  $('btnApplyParse').addEventListener('click', fillJobFormFromJDEditor);
  const btnSelectJDFile = $('btnSelectJDFile');
  if (btnSelectJDFile) btnSelectJDFile.addEventListener('click', () => { $('jdFileInput').click(); });
  const jdFileInput = $('jdFileInput');
  if (jdFileInput) jdFileInput.addEventListener('change', uploadJDFile);
  parseOverlay.addEventListener('click', (e) => { if (e.target === parseOverlay) closeParseModal(); });
  const parseJdTextEl = $('parseJdText');
  if (parseJdTextEl) parseJdTextEl.addEventListener('paste', () => { setTimeout(doParse, 800); });
  resumeOverlay.addEventListener('click', (e) => { if (e.target === resumeOverlay) closeResumeModal(); });
  // Stage A: Top button opens resume panel (switches to match tab + file select)
  $('btnUploadResume').addEventListener('click', openResumePanel);
  $('btnDoParseResume').addEventListener('click', doParseResume);
  $('btnMatchAll').addEventListener('click', matchAllJobs);
  $('searchCompany').addEventListener('input', debounce(loadJobs, 300));
  $('searchPosition').addEventListener('input', debounce(loadJobs, 300));
  $('filterProgress').addEventListener('change', loadAll);
  $('filterChannel').addEventListener('change', loadAll);

  // 匹配页事件
  const btnStart = $('btnStartMatch');
  if (btnStart) btnStart.addEventListener('click', startMatch);
  const matchSelect = $('matchJobSelect');
  if (matchSelect) matchSelect.addEventListener('change', onJobSelect);

  // v3.2: Inline JD parse in job form
  const btnParseJDForForm = $('btnParseJDForForm');
  if (btnParseJDForForm) btnParseJDForForm.addEventListener('click', () => {
    const jdText = ($('jd')?.value || '').trim();
    if (!jdText) { showToast('请先在岗位 JD 文本框中粘贴 JD 内容', 'error'); return; }
    parseJDText(jdText, 'job_form');
  });
  // Hidden file input for job form
  const jdFileForForm = $('jdFileInputForForm');
  if (jdFileForForm) jdFileForForm.addEventListener('change', () => uploadJDFileForTarget('jdFileInputForForm', 'job_form'));

  // v3.2: Inline JD parse in match tab
  const btnParseJDForMatch = $('btnParseJDForMatch');
  if (btnParseJDForMatch) btnParseJDForMatch.addEventListener('click', () => {
    const jdText = ($('matchJdText')?.value || '').trim();
    if (!jdText) { showToast('请先在 JD 文本框中粘贴岗位描述', 'error'); return; }
    parseJDText(jdText, 'match');
  });
  const btnUploadJDForMatch = $('btnUploadJDForMatch');
  if (btnUploadJDForMatch) btnUploadJDForMatch.addEventListener('click', () => {
    const fi = $('jdFileInputForMatch'); if (fi) fi.click();
  });
  const jdFileForMatch = $('jdFileInputForMatch');
  if (jdFileForMatch) jdFileForMatch.addEventListener('change', () => uploadJDFileForTarget('jdFileInputForMatch', 'match'));

  // v3.2: Paste auto-parse for match JD textarea
  const matchJdTextEl = $('matchJdText');
  if (matchJdTextEl) matchJdTextEl.addEventListener('paste', () => { setTimeout(() => {
    if (jdParseState.target === 'match') { /* auto-parse after paste if target is match */ }
  }, 800); });
}

// ===== 匹配页刷新 =====
function refreshMatchTab() {
  updateMatchResumeUI();
  loadJobOptions();
  updateMatchButton();
}

function updateMatchResumeUI() {
  const badge = $('matchResumeBadge');
  const detailCard = $('resumeDetailCard');
  const detailBody = $('resumeDetailBody');
  if (!badge) return;

  if (resumeData && resumeData.hasRaw) {
    badge.textContent = '已上传';
    badge.className = 'resume-badge uploaded';
    if (detailCard) detailCard.style.display = '';
    if (detailBody) renderResumeDetail(detailBody);
    // State-driven: show saved state if not in another explicit state
    if (resumeUIState === 'empty' || resumeUIState === 'uploading') {
      setResumeUIState('saved');
    }
  } else {
    badge.textContent = '未上传';
    badge.className = 'resume-badge not-uploaded';
    if (detailCard) detailCard.style.display = 'none';
    if (resumeUIState === 'saved') {
      setResumeUIState('empty');
    }
  }
}

function updateMatchResumePreview() {
  const preview = $('matchResumePreview');
  if (preview && resumeData && resumeData.hasRaw) {
    renderResumeSummary(preview);
  }
}

// Stage C: Fixed summary display
function renderResumeSummary(container) {
  const r = resumeData;
  if (!r) return;
  container.style.display = 'block';

  // Name: basicInfo.name → resumeData.name → '未填写姓名'
  const displayName = r.basicInfo?.name || r.name || '未填写姓名';

  // Education: get highest degree
  let eduSummary = '未知';
  if (r.education && r.education.length > 0) {
    const degrees = ['博士', '硕士', '本科', '大专'];
    for (const d of degrees) {
      const found = r.education.find(e => e.degree === d);
      if (found) { eduSummary = found.degree + (found.school ? ' · ' + found.school : ''); break; }
    }
    if (eduSummary === '未知' && r.education[0].school) {
      eduSummary = r.education[0].school;
    }
  }

  // Experience: only show if reliable, otherwise show placeholder
  let expSummary = '';
  const workExps = (r.experienceList || r.experiences || []).filter(e => e.type === 'work');
  const internExps = (r.experienceList || r.experiences || []).filter(e => e.type === 'internship');
  if (r.experienceYears != null && r.experienceYears > 0) {
    expSummary = Math.round(r.experienceYears) + '年经验';
  } else if (internExps.length > 0 && workExps.length === 0) {
    expSummary = '实习/项目经历';
  } else {
    expSummary = '经验待确认';
  }

  container.innerHTML = `
    <div class="preview-section">
      <h5>基础信息</h5>
      <p>${esc(displayName)} | ${esc(r.phone||'无电话')} | ${esc(r.email||'无邮箱')} ${r.github ? '| GitHub: '+esc(r.github) : ''}</p>
    </div>
    <div class="preview-section">
      <h5>教育背景</h5>
      <p>${esc(eduSummary)}</p>
      ${(r.education||[]).map(e => `<p style="font-size:11px;color:#666">${esc(e.school||'')} ${esc(e.major||'')} ${esc(e.degree||'')} ${e.startDate ? '('+e.startDate+'-'+(e.endDate||'至今')+')' : ''}</p>`).join('')}
    </div>
    <div class="preview-section">
      <h5>核心技能</h5>
      ${(r.hardSkills?.techStack||[]).slice(0,8).map(s => `<span class="tag tag-tech">${esc(s)}</span>`).join('')}
      ${(r.hardSkills?.tools||[]).slice(0,5).map(s => `<span class="tag tag-tool">${esc(s)}</span>`).join('')}
    </div>
    <div class="preview-section">
      <h5>经历概览</h5>
      ${(r.experiences||[]).slice(0,4).map(e => `<p style="font-size:11px;margin:2px 0">▸ ${esc(e.company||e.name||'未命名')} ${esc(e.role||'')} ${e.startDate||''}</p>`).join('') || '<p>未识别</p>'}
    </div>`;
}

function renderResumeDetail(container) {
  const r = resumeData;
  if (!r) return;
  let html = '';

  if (r.hardSkills) {
    const h = r.hardSkills;
    html += '<div class="preview-section"><h5>🔧 硬技能</h5>';
    if (h.techStack?.length) html += `<p style="font-size:11px"><b>技术栈：</b>${h.techStack.map(s => `<span class="tag tag-tech">${esc(s)}</span>`).join(' ')}</p>`;
    if (h.tools?.length) html += `<p style="font-size:11px"><b>工具：</b>${h.tools.map(s => `<span class="tag tag-tool">${esc(s)}</span>`).join(' ')}</p>`;
    if (h.domains?.length) html += `<p style="font-size:11px"><b>领域：</b>${h.domains.map(s => `<span class="tag tag-domain">${esc(s)}</span>`).join(' ')}</p>`;
    html += '</div>';
  }

  if (r.softSkills) {
    const s = r.softSkills;
    html += '<div class="preview-section"><h5>💡 软技能</h5>';
    if (s.business?.length) html += `<p style="font-size:11px"><b>商业：</b>${s.business.map(x => `<span class="tag tag-business">${esc(x)}</span>`).join(' ')}</p>`;
    if (s.analysis?.length) html += `<p style="font-size:11px"><b>分析：</b>${s.analysis.map(x => `<span class="tag tag-analysis">${esc(x)}</span>`).join(' ')}</p>`;
    if (s.management?.length) html += `<p style="font-size:11px"><b>管理：</b>${s.management.map(x => `<span class="tag tag-management">${esc(x)}</span>`).join(' ')}</p>`;
    html += '</div>';
  }

  if (r.honors?.length) {
    html += `<div class="preview-section"><h5>🏆 荣誉奖项</h5>`;
    html += r.honors.map(h => `<p style="font-size:11px">• ${esc(h.name)} <span style="color:#999">[${h.level}]</span></p>`).join('');
    html += '</div>';
  }

  if (r.certificates?.length) {
    html += `<div class="preview-section"><h5>📜 证书</h5>`;
    html += r.certificates.map(c => `<span class="tag">${esc(c.name)}</span>`).join(' ');
    html += '</div>';
  }

  if (r.achievements?.length) {
    html += `<div class="preview-section"><h5>📈 量化成果</h5>`;
    html += r.achievements.slice(0, 8).map(a => `<p style="font-size:11px">• ${esc(a.description)}</p>`).join('');
    html += '</div>';
  }

  if (r.experiences?.length) {
    html += `<div class="preview-section"><h5>💼 全部经历（${r.experiences.length}条）</h5>`;
    html += r.experiences.map(e => {
      const cat = e.category === 'AI' ? '🤖AI' : e.category === 'business' ? '💼商业' : e.category === 'tech' ? '💻技术' : '📋其他';
      return `<div style="margin:6px 0;padding:6px 8px;background:#f8f9fa;border-radius:6px;font-size:11px">
        <b>${esc(e.company||e.name||'未命名')}</b> ${esc(e.role||'')} <span style="color:#999">${e.startDate||''}-${e.endDate||''}</span> <span class="tag">${cat}</span>
        ${(e.highlights||[]).slice(0,3).map(h => `<br>• ${esc(h)}`).join('')}
        ${e.quantifiedResults?.length ? `<br>📊 ${e.quantifiedResults.map(r => esc(r)).join(' | ')}` : ''}
      </div>`;
    }).join('');
    html += '</div>';
  }

  container.innerHTML = html || '<p style="color:#999">暂无详细解析数据</p>';
}

function toggleResumeDetail() {
  const body = $('resumeDetailBody');
  const toggle = $('resumeDetailToggle');
  if (body.style.display === 'none') {
    body.style.display = '';
    toggle.textContent = '收起';
  } else {
    body.style.display = 'none';
    toggle.textContent = '展开';
  }
}

// ===== Stage B: Dynamic resume editor with add/remove =====
function normalizeResumeForEditor(resume) {
  if (!resume) return;
  const basicInfo = resume.basicInfo || {};
  const mapExp = (e) => ({
    type: e.type || 'work',
    organization: e.organization || e.company || '',
    name: e.name || e.company || '',
    role: e.role || '',
    startDate: e.startDate || '',
    endDate: e.endDate || '',
    bullets: e.bullets || e.highlights || [],
    skills: e.skills || [],
    metrics: e.metrics || e.quantifiedResults || [],
    domainTags: e.domainTags || [],
  });
  const workExperience = (resume.workExperience || []).map(mapExp);
  const projectExperience = (resume.projectExperience || []).map(mapExp);
  // 如果没有分离数据，fallback 到 experienceList
  if (workExperience.length === 0 && projectExperience.length === 0) {
    const expList = (resume.experienceList || resume.experiences || []).map(mapExp);
    for (const e of expList) {
      if (e.type === 'work' || e.type === 'internship' || e.type === 'parttime') {
        workExperience.push(e);
      } else {
        projectExperience.push(e);
      }
    }
  }
  resumeEditorState = {
    basicInfo: {
      name: basicInfo.name || resume.name || '',
      phone: basicInfo.phone || resume.phone || '',
      email: basicInfo.email || resume.email || '',
      github: basicInfo.github || resume.github || '',
      highestDegree: basicInfo.highestDegree || resume.educationProfile?.highestDegree || resume.education_level || '',
    },
    educationProfile: resume.educationProfile || null,
    educationList: (resume.educationList || resume.education || []).map(e => ({
      school: e.school || '',
      major: e.major || '',
      degree: e.degree || '',
      startDate: e.startDate || '',
      endDate: e.endDate || '',
    })),
    workExperience,
    projectExperience,
    experienceList: [...workExperience, ...projectExperience],
    skillsStructured: resume.skillsStructured || {},
    quantifiedAchievements: resume.quantifiedAchievements || resume.achievements || [],
    domainExperience: resume.domainExperience || {},
    resumeQualityIssues: resume.resumeQualityIssues || [],
    qualityScore: resume.qualityScore || 0,
  };
}

function renderResumeEditor(resume) {
  const container = $('resumeEditorArea');
  if (!container) return;

  normalizeResumeForEditor(resume);
  const s = resumeEditorState;
  let html = '<div class="resume-editor">';

  // Basic info
  html += '<div class="editor-section"><h5>基础信息</h5>';
  html += `<div class="editor-row"><label>姓名</label><input type="text" id="edName" value="${escAttr(s.basicInfo.name)}" placeholder="姓名"></div>`;
  html += `<div class="editor-row"><label>手机</label><input type="text" id="edPhone" value="${escAttr(s.basicInfo.phone)}" placeholder="手机号"></div>`;
  html += `<div class="editor-row"><label>邮箱</label><input type="text" id="edEmail" value="${escAttr(s.basicInfo.email)}" placeholder="邮箱"></div>`;
  html += `<div class="editor-row"><label>GitHub</label><input type="text" id="edGithub" value="${escAttr(s.basicInfo.github)}" placeholder="GitHub 用户名"></div>`;
  html += '</div>';

  // Education
  html += '<div class="editor-section"><h5>教育背景</h5>';
  const hd = (s.educationProfile && s.educationProfile.highestDegree) || s.basicInfo?.highestDegree || '';
  html += `<div class="editor-row"><label>最高学历</label><select id="edHighestDegree">
    ${['未知','大专','本科','硕士','博士'].map(d => `<option value="${d}" ${hd===d?'selected':''}>${d}</option>`).join('')}
  </select></div>`;
  html += '<div id="edEducationList">';
  s.educationList.forEach((edu, i) => {
    html += renderEducationItem(edu, i);
  });
  html += '</div>';
  html += '<button class="btn btn-sm btn-secondary" onclick="addEducation()" style="margin-top:6px">+ 添加教育经历</button>';
  html += '</div>';

  // Work Experience
  html += '<div class="editor-section"><h5>工作/实习经历</h5><div id="edWorkExperienceList">';
  s.workExperience.forEach((exp, i) => {
    html += renderExperienceItem(exp, i, 'work');
  });
  html += '</div>';
  html += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">';
  html += '<button class="btn btn-sm btn-secondary" onclick="addWorkExperience(\'work\')">+ 添加正式工作</button>';
  html += '<button class="btn btn-sm btn-secondary" onclick="addWorkExperience(\'internship\')">+ 添加实习经历</button>';
  html += '<button class="btn btn-sm btn-secondary" onclick="addWorkExperience(\'parttime\')">+ 添加兼职经历</button>';
  html += '</div></div>';

  // Project Experience
  html += '<div class="editor-section"><h5>项目/科研经历</h5><div id="edProjectExperienceList">';
  s.projectExperience.forEach((exp, i) => {
    html += renderExperienceItem(exp, i, 'project');
  });
  html += '</div>';
  html += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">';
  html += '<button class="btn btn-sm btn-secondary" onclick="addProjectExperience(\'project\')">+ 添加项目经历</button>';
  html += '<button class="btn btn-sm btn-secondary" onclick="addProjectExperience(\'research\')">+ 添加科研经历</button>';
  html += '<button class="btn btn-sm btn-secondary" onclick="addProjectExperience(\'course_project\')">+ 添加课程项目</button>';
  html += '<button class="btn btn-sm btn-secondary" onclick="addProjectExperience(\'competition\')">+ 添加竞赛项目</button>';
  html += '<button class="btn btn-sm btn-secondary" onclick="addProjectExperience(\'personal_project\')">+ 添加个人项目</button>';
  html += '</div></div>';

  // Skills (textareas)
  const ss = s.skillsStructured;
  html += '<div class="editor-section"><h5>技能标签（用逗号或换行分隔）</h5>';
  html += `<div class="editor-row"><label>技术栈</label><textarea id="edTechStack" rows="2">${escAttr((ss.programming || []).join(', '))}</textarea></div>`;
  html += `<div class="editor-row"><label>工具</label><textarea id="edTools" rows="2">${escAttr((ss.tools || []).join(', '))}</textarea></div>`;
  html += `<div class="editor-row"><label>领域</label><textarea id="edDomains" rows="2">${escAttr((ss.domains || []).join(', '))}</textarea></div>`;
  html += '</div>';

  // Action buttons
  html += `<div class="form-actions" style="margin-top:14px">
    <button class="btn btn-secondary" onclick="setResumeUIState('saved')">取消</button>
    <button class="btn btn-secondary" onclick="openResumeModal()">重新解析</button>
    <button class="btn btn-primary" id="btnSaveEditedResume">保存修正</button>
  </div>`;
  html += '</div>';

  container.innerHTML = html;

  const saveBtn = $('btnSaveEditedResume');
  if (saveBtn) saveBtn.addEventListener('click', saveEditedResume);
}

function renderEducationItem(edu, index) {
  return `<div class="editor-edu-item" data-edu-idx="${index}" style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
    <input type="text" class="edEduSchool" value="${escAttr(edu.school)}" placeholder="学校" style="flex:2">
    <input type="text" class="edEduMajor" value="${escAttr(edu.major)}" placeholder="专业" style="flex:1">
    <select class="edEduDegree" style="flex:1">${['','大专','本科','硕士','博士'].map(d => `<option value="${d}" ${(edu.degree||'')===d?'selected':''}>${d||'未知'}</option>`).join('')}</select>
    <input type="text" class="edEduStart" value="${escAttr(edu.startDate)}" placeholder="开始" style="width:70px">
    <input type="text" class="edEduEnd" value="${escAttr(edu.endDate)}" placeholder="结束" style="width:70px">
    <button class="btn btn-sm" onclick="removeEducation(${index})" style="color:#e74c3c;padding:2px 6px" title="删除">✕</button>
  </div>`;
}

function renderExperienceItem(exp, index, source) {
  source = source || (exp.type === 'work' || exp.type === 'internship' || exp.type === 'parttime' ? 'work' : 'project');
  const typeLabels = source === 'work' ? { work: '全职', internship: '实习', parttime: '兼职' } : { project: '项目', research: '科研', course_project: '课程项目', competition: '竞赛', personal_project: '个人项目' };
  const dataSrc = source === 'work' ? 'work' : 'project';
  let html = `<div class="editor-exp-item" data-exp-idx="${index}" data-exp-src="${dataSrc}" style="border:1px solid var(--color-border);border-radius:8px;padding:10px;margin-bottom:8px">
    <div class="editor-row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
      <select class="edExpType" style="width:80px" onchange="updateExperience('${dataSrc}',${index},'type',this.value)">
        ${Object.entries(typeLabels).map(([v,l]) => `<option value="${v}" ${exp.type===v?'selected':''}>${l}</option>`).join('')}
      </select>
      <input type="text" class="edExpOrg" value="${escAttr(exp.organization)}" placeholder="公司/组织" style="flex:1.5" onchange="updateExperience('${dataSrc}',${index},'organization',this.value)">
      <input type="text" class="edExpName" value="${escAttr(exp.name)}" placeholder="${source==='work'?'公司名':'项目名'}" style="flex:1.5" onchange="updateExperience('${dataSrc}',${index},'name',this.value)">
      <input type="text" class="edExpRole" value="${escAttr(exp.role)}" placeholder="角色" style="flex:1" onchange="updateExperience('${dataSrc}',${index},'role',this.value)">
      <input type="text" class="edExpStart" value="${escAttr(exp.startDate)}" placeholder="开始" style="width:70px" onchange="updateExperience('${dataSrc}',${index},'startDate',this.value)">
      <input type="text" class="edExpEnd" value="${escAttr(exp.endDate)}" placeholder="结束" style="width:70px" onchange="updateExperience('${dataSrc}',${index},'endDate',this.value)">
      <button class="btn btn-sm" onclick="removeExperienceItem('${dataSrc}',${index})" style="color:#e74c3c;padding:2px 8px" title="删除">✕</button>
    </div>
    <div style="margin-top:6px">
      <label style="font-size:11px;color:#999">要点 (每行一条)</label>
      <div class="edExpBullets" data-exp-idx="${index}" data-exp-src="${dataSrc}">`;
  (exp.bullets || []).forEach((b, bi) => {
    html += `<div class="ed-exp-bullet-row" style="display:flex;gap:4px;margin-top:3px">
      <input type="text" class="edExpBullet" value="${escAttr(b)}" style="flex:1;font-size:12px" placeholder="要点描述" onchange="updateExperienceBullet('${dataSrc}',${index},${bi},this.value)">
      <button class="btn btn-sm" onclick="removeExperienceBullet('${dataSrc}',${index},${bi})" style="color:#e74c3c;padding:2px 4px">✕</button>
    </div>`;
  });
  html += `</div>
      <button class="btn btn-sm btn-secondary" onclick="addExperienceBullet('${dataSrc}',${index})" style="margin-top:4px;font-size:11px">+ 添加要点</button>
    </div>
  </div>`;
  return html;
}

function collectResumeEditorData() {
  const basicInfo = {
    name: ($('edName')?.value || '').trim(),
    phone: ($('edPhone')?.value || '').trim(),
    email: ($('edEmail')?.value || '').trim(),
    github: ($('edGithub')?.value || '').trim(),
  };

  // Collect education from DOM
  const eduItems = document.querySelectorAll('.editor-edu-item');
  const educationList = [];
  eduItems.forEach(item => {
    educationList.push({
      school: (item.querySelector('.edEduSchool')?.value || '').trim(),
      major: (item.querySelector('.edEduMajor')?.value || '').trim(),
      degree: (item.querySelector('.edEduDegree')?.value || '').trim(),
      startDate: (item.querySelector('.edEduStart')?.value || '').trim(),
      endDate: (item.querySelector('.edEduEnd')?.value || '').trim(),
    });
  });
  resumeEditorState.educationList = educationList;

  // Collect experiences from DOM (v3.2: work/project separated)
  const expItems = document.querySelectorAll('.editor-exp-item');
  const workExperience = [];
  const projectExperience = [];
  expItems.forEach(item => {
    const src = item.getAttribute('data-exp-src') || 'work';
    const idx = parseInt(item.getAttribute('data-exp-idx') || '0');
    const arr = src === 'work' ? workExperience : projectExperience;
    const oldExp = (src === 'work' ? resumeEditorState.workExperience : resumeEditorState.projectExperience)[idx] || {};
    const bullets = [];
    const bulletRows = item.querySelectorAll('.edExpBullet');
    bulletRows.forEach(br => { const v = (br.value || '').trim(); if (v) bullets.push(v); });
    arr.push({
      type: item.querySelector('.edExpType')?.value || (src === 'work' ? 'work' : 'project'),
      organization: (item.querySelector('.edExpOrg')?.value || '').trim(),
      name: (item.querySelector('.edExpName')?.value || '').trim(),
      role: (item.querySelector('.edExpRole')?.value || '').trim(),
      startDate: (item.querySelector('.edExpStart')?.value || '').trim(),
      endDate: (item.querySelector('.edExpEnd')?.value || '').trim(),
      bullets,
      skills: oldExp.skills || [],
      metrics: oldExp.metrics || [],
      domainTags: oldExp.domainTags || [],
    });
  });
  resumeEditorState.workExperience = workExperience;
  resumeEditorState.projectExperience = projectExperience;
  resumeEditorState.experienceList = [...workExperience, ...projectExperience];

  // Collect highestDegree
  const highestDegree = ($('edHighestDegree')?.value || '').trim();
  basicInfo.highestDegree = highestDegree;

  // Collect skills
  const skillsStructured = {
    programming: ($('edTechStack')?.value || '').split(/[,，\n]/).map(s => s.trim()).filter(Boolean),
    tools: ($('edTools')?.value || '').split(/[,，\n]/).map(s => s.trim()).filter(Boolean),
    domains: ($('edDomains')?.value || '').split(/[,，\n]/).map(s => s.trim()).filter(Boolean),
  };
  resumeEditorState.skillsStructured = skillsStructured;
  resumeEditorState.basicInfo = basicInfo;

  return resumeEditorState;
}

function buildLegacyResumeFields(state) {
  const allExp = [...(state.workExperience || []), ...(state.projectExperience || [])];
  const experiences = allExp.map(e => ({
    type: e.type,
    company: e.organization,
    name: e.name || e.organization,
    role: e.role,
    startDate: e.startDate,
    endDate: e.endDate,
    highlights: e.bullets || [],
    quantifiedResults: e.metrics || [],
    skills: e.skills || [],
  }));
  const hardSkills = {
    techStack: state.skillsStructured.programming || [],
    tools: state.skillsStructured.tools || [],
    domains: state.skillsStructured.domains || [],
  };
  return { experiences, hardSkills, name: state.basicInfo.name, phone: state.basicInfo.phone, email: state.basicInfo.email, github: state.basicInfo.github };
}

async function saveEditedResume() {
  const state = collectResumeEditorData();
  const legacy = buildLegacyResumeFields(state);

  const updates = {
    basicInfo: state.basicInfo,
    educationList: state.educationList,
    workExperience: state.workExperience,
    projectExperience: state.projectExperience,
    experienceList: state.experienceList,
    skillsStructured: state.skillsStructured,
    ...legacy,
  };

  try {
    const res = await api('/api/resume/save', { method: 'POST', body: JSON.stringify(updates) });
    if (!res.success) throw new Error(res.message);
    resumeData = res.data;
    showToast('简历修正已保存', 'success');
    setResumeUIState('saved');
    updateAllResumeUI();
    await loadJobs();
  } catch (err) {
    showToast('保存失败: ' + err.message, 'error');
  }
}

function addEducation() {
  resumeEditorState.educationList.push({ school: '', major: '', degree: '', startDate: '', endDate: '' });
  const container = $('edEducationList');
  if (container) container.insertAdjacentHTML('beforeend', renderEducationItem(resumeEditorState.educationList[resumeEditorState.educationList.length-1], resumeEditorState.educationList.length-1));
}

function removeEducation(index) {
  resumeEditorState.educationList.splice(index, 1);
  const container = $('edEducationList');
  if (container) {
    container.innerHTML = '';
    resumeEditorState.educationList.forEach((edu, i) => { container.insertAdjacentHTML('beforeend', renderEducationItem(edu, i)); });
  }
}

// ===== v3.2 Work Experience 操作 =====
function addWorkExperience(type) {
  if (!resumeEditorState.workExperience) resumeEditorState.workExperience = [];
  resumeEditorState.workExperience.push({ type, organization: '', name: '', role: '', startDate: '', endDate: '', bullets: [], skills: [], metrics: [], domainTags: [] });
  const container = $('edWorkExperienceList');
  if (container) container.insertAdjacentHTML('beforeend', renderExperienceItem(resumeEditorState.workExperience[resumeEditorState.workExperience.length-1], resumeEditorState.workExperience.length-1, 'work'));
  // Sync experienceList
  resumeEditorState.experienceList = [...resumeEditorState.workExperience, ...(resumeEditorState.projectExperience || [])];
}

function removeWorkExperience(index) {
  resumeEditorState.workExperience.splice(index, 1);
  const container = $('edWorkExperienceList');
  if (container) { container.innerHTML = ''; resumeEditorState.workExperience.forEach((exp, i) => { container.insertAdjacentHTML('beforeend', renderExperienceItem(exp, i, 'work')); }); }
  resumeEditorState.experienceList = [...resumeEditorState.workExperience, ...(resumeEditorState.projectExperience || [])];
}

// ===== v3.2 Project Experience 操作 =====
function addProjectExperience(type) {
  if (!resumeEditorState.projectExperience) resumeEditorState.projectExperience = [];
  resumeEditorState.projectExperience.push({ type, organization: '', name: '', role: '', startDate: '', endDate: '', bullets: [], skills: [], metrics: [], domainTags: [] });
  const container = $('edProjectExperienceList');
  if (container) container.insertAdjacentHTML('beforeend', renderExperienceItem(resumeEditorState.projectExperience[resumeEditorState.projectExperience.length-1], resumeEditorState.projectExperience.length-1, 'project'));
  resumeEditorState.experienceList = [...(resumeEditorState.workExperience || []), ...resumeEditorState.projectExperience];
}

function removeProjectExperience(index) {
  resumeEditorState.projectExperience.splice(index, 1);
  const container = $('edProjectExperienceList');
  if (container) { container.innerHTML = ''; resumeEditorState.projectExperience.forEach((exp, i) => { container.insertAdjacentHTML('beforeend', renderExperienceItem(exp, i, 'project')); }); }
  resumeEditorState.experienceList = [...(resumeEditorState.workExperience || []), ...resumeEditorState.projectExperience];
}

// Generic remove for work or project
function removeExperienceItem(source, index) {
  if (source === 'work') removeWorkExperience(index);
  else removeProjectExperience(index);
}

// ===== Experience Update / Bullet 操作 (v3.2: source-aware) =====
function updateExperience(source, index, field, value) {
  const arr = source === 'work' ? resumeEditorState.workExperience : resumeEditorState.projectExperience;
  if (arr && arr[index]) {
    arr[index][field] = value;
  }
}

function addExperienceBullet(source, index) {
  const arr = source === 'work' ? resumeEditorState.workExperience : resumeEditorState.projectExperience;
  if (!arr || !arr[index]) return;
  arr[index].bullets.push('');
  const container = document.querySelector(`.edExpBullets[data-exp-src="${source}"][data-exp-idx="${index}"]`);
  if (container) {
    const bi = arr[index].bullets.length - 1;
    container.insertAdjacentHTML('beforeend', `<div class="ed-exp-bullet-row" style="display:flex;gap:4px;margin-top:3px"><input type="text" class="edExpBullet" value="" style="flex:1;font-size:12px" placeholder="要点描述" onchange="updateExperienceBullet('${source}',${index},${bi},this.value)"><button class="btn btn-sm" onclick="removeExperienceBullet('${source}',${index},${bi})" style="color:#e74c3c;padding:2px 4px">✕</button></div>`);
  }
}

function removeExperienceBullet(source, index, bulletIndex) {
  const arr = source === 'work' ? resumeEditorState.workExperience : resumeEditorState.projectExperience;
  if (!arr || !arr[index]) return;
  arr[index].bullets.splice(bulletIndex, 1);
  const container = document.querySelector(`.edExpBullets[data-exp-src="${source}"][data-exp-idx="${index}"]`);
  if (container) {
    container.innerHTML = '';
    arr[index].bullets.forEach((b, bi) => {
      container.insertAdjacentHTML('beforeend', `<div class="ed-exp-bullet-row" style="display:flex;gap:4px;margin-top:3px"><input type="text" class="edExpBullet" value="${escAttr(b)}" style="flex:1;font-size:12px" placeholder="要点描述" onchange="updateExperienceBullet('${source}',${index},${bi},this.value)"><button class="btn btn-sm" onclick="removeExperienceBullet('${source}',${index},${bi})" style="color:#e74c3c;padding:2px 4px">✕</button></div>`);
    });
  }
}

function updateExperienceBullet(source, index, bulletIndex, value) {
  const arr = source === 'work' ? resumeEditorState.workExperience : resumeEditorState.projectExperience;
  if (arr && arr[index] && arr[index].bullets[bulletIndex] !== undefined) {
    arr[index].bullets[bulletIndex] = value;
  }
}

// ===== 兼容旧函数（内部转发） =====
function addExperience(type) {
  if (type === 'work' || type === 'internship' || type === 'parttime') addWorkExperience(type);
  else addProjectExperience(type);
}
function removeExperience(index) { removeExperienceItem('work', index); }

// ===== 加载岗位到匹配下拉框 =====
async function loadJobOptions() {
  const select = $('matchJobSelect');
  if (!select) return;
  try {
    const res = await api('/api/jobs');
    const jobs = res.data || [];
    select.innerHTML = '<option value="">从已有投递记录选择...</option>' +
      jobs.map(j => `<option value="${j.id}">${esc(j.company)} - ${esc(j.position||'未命名')}</option>`).join('');
  } catch { /* ignore */ }
}

function onJobSelect() {
  const id = $('matchJobSelect').value;
  if (!id) { $('matchJdText').value = ''; return; }
  const job = currentJobs.find(j => j.id === id);
  if (job) {
    $('matchJdText').value = [
      job.company ? `【${job.company}】` : '',
      job.position ? `招聘 ${job.position}` : '',
      job.location ? `工作地点：${job.location}` : '',
      job.salary ? `薪资范围：${job.salary}` : '',
      job.expRequirement ? `经验要求：${job.expRequirement}` : '',
      job.eduRequirement ? `学历要求：${job.eduRequirement}` : '',
      job.jd ? `\n岗位职责：\n${job.jd}` : '',
    ].filter(Boolean).join('\n');
  }
}

function updateMatchButton() {
  const btn = $('btnStartMatch');
  const hint = $('matchHint');
  if (!btn) return;
  if (resumeData?.hasRaw) {
    btn.disabled = false;
    btn.textContent = '🚀 开始智能匹配';
    if (hint) hint.textContent = '已就绪';
  } else {
    btn.disabled = true;
    if (hint) hint.textContent = '请先上传简历';
  }
}

// ===== 智能匹配 =====
async function startMatch() {
  const jdText = $('matchJdText').value.trim();
  if (!jdText) { showToast('请粘贴或选择岗位 JD', 'error'); return; }
  if (!resumeData?.hasRaw) { showToast('请先上传简历', 'error'); return; }

  $('btnStartMatch').disabled = true;
  $('btnStartMatch').textContent = '分析中...';

  // v3.2: Use edited JD from parse state if available, otherwise parse fresh
  const editedJD = (jdParseState.target === 'match' && jdParseState.status === 'parsed')
    ? collectJDEditorData() : null;
  const parsedJD = editedJD || (await api('/api/parse-jd', { method: 'POST', body: JSON.stringify({ jdText }) })).data || {};

  const tempJob = {
    company: parsedJD.company || '目标公司',
    position: parsedJD.position || '目标岗位',
    industry: parsedJD.industry || '',
    location: parsedJD.location || '',
    salary: parsedJD.salary || '',
    workMode: parsedJD.workMode || '全职',
    jd: jdText,
    expRequirement: parsedJD.expRequirement || '3-5 年',
    eduRequirement: parsedJD.eduRequirement || '本科',
    parsedJD,
    mustHaveSkills: parsedJD.mustHaveSkills || [],
    niceToHaveSkills: parsedJD.niceToHaveSkills || [],
    responsibilities: parsedJD.responsibilities || [],
    requirements: parsedJD.requirements || [],
  };

  try {
    const matchRes = await api('/api/match', { method: 'POST', body: JSON.stringify({ job: tempJob }) });
    matchResult = matchRes.data;
    renderMatchResult(matchResult);
    $('matchResultCard').style.display = '';
    updateMatchButton();
    showToast(`匹配完成：${matchResult.score} 分（${matchResult.matchLevel}）`, 'success');
  } catch (err) {
    try {
      const createRes = await api('/api/jobs', { method: 'POST', body: JSON.stringify({
        company: parsedJD.company || '临时',
        position: parsedJD.position || '临时岗位',
        jd: jdText,
        expRequirement: parsedJD.expRequirement || '3-5 年',
        eduRequirement: parsedJD.eduRequirement || '本科',
        location: parsedJD.location || '',
        applyDate: new Date().toISOString().split('T')[0],
        progress: '已投递',
        parsedJD,
        jdRaw: jdText,
        jdParseSource: 'match_tab',
        jdParseStatus: 'parsed',
        parseWarnings: parsedJD.warnings || [],
        parseConfidence: parsedJD.confidence || null,
      })});
      const jobId = createRes.data.id;
      const mRes = await api(`/api/jobs/${jobId}/match`, { method: 'POST' });
      matchResult = mRes.data;
      renderMatchResult(matchResult);
      $('matchResultCard').style.display = '';
      await api(`/api/jobs/${jobId}`, { method: 'DELETE' }).catch(() => {});
      showToast(`匹配完成：${matchResult.score} 分（${matchResult.matchLevel}）`, 'success');
    } catch (e2) {
      showToast('匹配失败: ' + e2.message, 'error');
    }
  } finally {
    $('btnStartMatch').disabled = false;
    $('btnStartMatch').textContent = '🚀 开始智能匹配';
  }
}

function renderMatchResult(result) {
  const body = $('matchResultBody');
  const totalScore = $('matchTotalScore');
  if (!body) return;

  const score = result.score || 0;
  const color = score >= 85 ? '#16a34a' : score >= 65 ? '#f57c00' : score >= 45 ? '#e67e22' : '#e74c3c';
  totalScore.textContent = score + ' 分';
  totalScore.style.color = color;

  const dims = result.dimensions || {};
  const dimNames = {
    hardSkills: { label: '硬技能匹配', icon: '🔧' },
    industryExp: { label: '行业经验匹配', icon: '🏭' },
    projectExp: { label: '项目经历匹配', icon: '📋' },
    education: { label: '学历背景匹配', icon: '🎓' },
    softSkills: { label: '软技能匹配', icon: '💡' },
    achievements: { label: '成果量化匹配', icon: '📈' },
  };

  let dimBarsHTML = '<div class="dimension-bars">';
  for (const [key, dim] of Object.entries(dims)) {
    const meta = dimNames[key] || { label: key, icon: '📌' };
    const s = dim.score || 0;
    const w = Math.round((dim.weight || 0) * 100);
    const cls = s >= 70 ? 'high' : s >= 40 ? 'mid' : 'low';
    dimBarsHTML += `
      <div class="dim-bar-item">
        <div class="dim-bar-header"><span class="dim-bar-label">${meta.icon} ${meta.label}（${w}%）</span><span class="dim-bar-score" style="color:${color}">${s}分</span></div>
        <div class="dim-bar-track"><div class="dim-bar-fill ${cls}" style="width:${s}%"></div></div>
        <div style="font-size:11px;color:var(--color-text-secondary);margin-top:2px">${esc(dim.details||'')}</div>
      </div>`;
  }
  dimBarsHTML += '</div>';

  const highlightsHTML = (result.highlights || []).map(h => `<div class="highlight-box">✅ ${esc(h)}</div>`).join('');
  const improvementsHTML = (result.improvements || []).length > 0
    ? (result.improvements || []).map(i => `<div class="improve-box">⚠️ ${esc(i)}</div>`).join('')
    : '<p style="font-size:13px;color:#999">各方面匹配良好</p>';

  const suggestionsHTML = (result.suggestions || []).map(s => `<p style="font-size:13px;color:var(--color-text-secondary);margin:4px 0">💡 ${esc(s)}</p>`).join('');

  const intros = result.intros || {};
  const introKeys = ['1min', '3min', 'email'];
  const introLabels = { '1min': '1分钟面试版', '3min': '3分钟面试版', 'email': '邮件/网申版' };

  let html = `
    <div class="match-section">
      <h4>📊 综合评分</h4>
      <div style="text-align:center;padding:16px 0">
        <div style="font-size:48px;font-weight:700;color:${color}">${score}</div>
        <div style="font-size:16px;font-weight:600;color:${color};margin-top:4px">${result.matchLevel||''}</div>
      </div>
      ${dimBarsHTML}
    </div>

    <div class="match-section">
      <h4>🌟 匹配亮点</h4>
      ${highlightsHTML || '<p style="color:#999">暂无</p>'}
    </div>

    <div class="match-section">
      <h4>📝 待提升点</h4>
      ${improvementsHTML}
    </div>

    <div class="match-section">
      <h4>💡 求职建议</h4>
      ${suggestionsHTML}
    </div>

    ${Object.keys(intros).length > 0 ? `
    <div class="match-section">
      <h4>✍️ 个性化自我介绍</h4>
      <div class="intro-tabs">
        ${introKeys.filter(k => intros[k]).map((k, i) => `<button class="intro-tab-btn ${i===0?'active':''}" data-intro="${k}" onclick="switchIntroTab('${k}', this)">${introLabels[k]}</button>`).join('')}
      </div>
      <div class="intro-content" id="introContent">
        ${intros['1min'] || intros['3min'] || intros['email'] || ''}
        <button class="intro-copy-btn" onclick="copyIntro()">📋 复制</button>
      </div>
    </div>` : ''}
  `;

  // Skill match section
  if (result.skillMatch) {
    html += renderSkillMatch(result.skillMatch);
  }

  // Career profile
  const cp = result.careerProfile || (resumeData && resumeData.careerProfile);
  if (cp) {
    html += renderCareerProfile(cp);
  }

  // HR fit
  if (result.hrFit) {
    html += renderHRFit(result.hrFit);
  }

  body.innerHTML = html;
}

function renderSkillMatch(skillMatch) {
  if (!skillMatch) return '';
  let html = '<div class="match-section"><h4>🔧 技能匹配详情</h4>';

  if (skillMatch.matchedSkills && skillMatch.matchedSkills.length > 0) {
    html += '<div class="skill-group"><span style="color:#16a34a;font-weight:600">已匹配 (' + skillMatch.matchedSkills.length + ')</span><div class="skill-tags">';
    skillMatch.matchedSkills.forEach(s => { html += `<span class="tag tag-matched">${esc(s.label)}</span>`; });
    html += '</div></div>';
  }

  if (skillMatch.partiallyMatchedSkills && skillMatch.partiallyMatchedSkills.length > 0) {
    html += '<div class="skill-group"><span style="color:#f57c00;font-weight:600">部分匹配 (' + skillMatch.partiallyMatchedSkills.length + ')</span><div class="skill-tags">';
    skillMatch.partiallyMatchedSkills.forEach(s => { html += `<span class="tag tag-partial">${esc(s.label)}</span>`; });
    html += '</div></div>';
  }

  if (skillMatch.missingSkills && skillMatch.missingSkills.length > 0) {
    html += '<div class="skill-group"><span style="color:#e74c3c;font-weight:600">缺失技能 (' + skillMatch.missingSkills.length + ')</span><div class="skill-tags">';
    skillMatch.missingSkills.forEach(s => { html += `<span class="tag tag-missing">${esc(s.label)}</span>`; });
    html += '</div></div>';
  }

  if (skillMatch.evidenceMap && skillMatch.evidenceMap.length > 0) {
    html += '<div class="evidence-map"><h5>匹配证据</h5>';
    skillMatch.evidenceMap.forEach(ev => {
      const icon = ev.judgment === 'strong' ? '✅' : ev.judgment === 'medium' ? '⚠️' : ev.judgment === 'weak' ? '⚡' : '❌';
      html += `<div class="evidence-row"><span>${icon}</span> <b>${esc(ev.jdSkill)}</b> → ${esc(ev.resumeSkill || '未找到')} <span class="judgment judgment-${ev.judgment}">${ev.judgment}</span>`;
      if (ev.risk) html += `<br><span style="font-size:11px;color:#e74c3c">⚠️ ${esc(ev.risk)}</span>`;
      html += '</div>';
    });
    html += '</div>';
  }

  html += '</div>';
  return html;
}

function renderCareerProfile(careerProfile) {
  if (!careerProfile) return '';
  const cp = careerProfile;
  let html = '<div class="match-section"><h4>🎯 简历职业画像 (猎头视角)</h4>';

  // Marketability
  if (cp.marketability) {
    html += `<div class="profile-row"><b>市场竞争力</b>: <span style="color:${cp.marketability.score >= 70 ? '#16a34a' : cp.marketability.score >= 40 ? '#f57c00' : '#e74c3c'}">${cp.marketability.score} 分</span></div>`;
    if (cp.marketability.strengths && cp.marketability.strengths.length > 0) {
      html += '<div class="profile-list"><b>优势</b><ul>' + cp.marketability.strengths.map(s => `<li>${esc(s)}</li>`).join('') + '</ul></div>';
    }
    if (cp.marketability.recruiterConcerns && cp.marketability.recruiterConcerns.length > 0) {
      html += '<div class="profile-list"><b>猎头顾虑</b><ul>' + cp.marketability.recruiterConcerns.map(s => `<li style="color:#e74c3c">${esc(s)}</li>`).join('') + '</ul></div>';
    }
  }

  // Positioning
  if (cp.positioning) {
    html += `<div class="profile-row"><b>职业定位</b>: ${esc(cp.positioning.positioningStatement || '')}</div>`;
    html += `<div class="profile-row"><b>资历级别</b>: ${esc(cp.positioning.seniorityLevel || '')} | <b>定位清晰度</b>: ${cp.positioning.targetClarity || 0}/100</div>`;
    if (cp.positioning.risks && cp.positioning.risks.length > 0) {
      html += '<div class="profile-list"><b>风险提示</b><ul>' + cp.positioning.risks.map(s => `<li style="color:#e74c3c">${esc(s)}</li>`).join('') + '</ul></div>';
    }
  }

  // Resume Narrative
  if (cp.resumeNarrative) {
    html += `<div class="profile-row"><b>职业主线</b>: ${esc(cp.resumeNarrative.mainStoryline || '')}</div>`;
    if (cp.resumeNarrative.rewritePriorities && cp.resumeNarrative.rewritePriorities.length > 0) {
      html += '<div class="profile-list"><b>简历优化优先级</b><ol>' + cp.resumeNarrative.rewritePriorities.map(p => `<li><b>${esc(p.area)}</b>: ${esc(p.action)}</li>`).join('') + '</ol></div>';
    }
  }

  html += '</div>';
  return html;
}

function renderHRFit(hrFit) {
  if (!hrFit) return '';
  let html = '<div class="match-section"><h4>👔 HR 筛选视角</h4>';

  // Knockout criteria
  if (hrFit.knockoutCriteria) {
    const kc = hrFit.knockoutCriteria;
    if (kc.failed && kc.failed.length > 0) {
      html += '<div class="ko-group ko-failed"><span style="color:#e74c3c;font-weight:600">❌ 未通过门槛 (' + kc.failed.length + ')</span><ul>' + kc.failed.map(f => `<li>${esc(f.requirement)}: ${esc(f.reason)}</li>`).join('') + '</ul></div>';
    }
    if (kc.passed && kc.passed.length > 0) {
      html += '<div class="ko-group ko-passed"><span style="color:#16a34a;font-weight:600">✅ 已通过门槛 (' + kc.passed.length + ')</span><ul>' + kc.passed.map(f => `<li>${esc(f.requirement)}: ${esc(f.reason)}</li>`).join('') + '</ul></div>';
    }
    if (kc.uncertain && kc.uncertain.length > 0) {
      html += '<div class="ko-group ko-uncertain"><span style="color:#f57c00;font-weight:600">❓ 待确认 (' + kc.uncertain.length + ')</span><ul>' + kc.uncertain.map(f => `<li>${esc(f.requirement)}: ${esc(f.reason)}</li>`).join('') + '</ul></div>';
    }
  }

  // Interview probability
  if (hrFit.interviewProbability) {
    const ip = hrFit.interviewProbability;
    html += `<div class="profile-row"><b>面试概率</b>: <span style="color:${ip.score >= 70 ? '#16a34a' : ip.score >= 40 ? '#f57c00' : '#e74c3c'}">${ip.score} 分</span> — ${esc(ip.reason || '')}</div>`;
  }

  // Recommendation
  if (hrFit.recommendation) {
    const rec = hrFit.recommendation;
    const recLabels = { strong_apply: '强烈推荐投递', apply: '建议投递', selective_apply: '有选择投递', not_recommended: '不建议投递' };
    html += `<div class="profile-row"><b>投递建议</b>: <span style="font-weight:700">${recLabels[rec.decision] || rec.decision}</span></div>`;
    if (rec.rationale && rec.rationale.length > 0) {
      html += '<div class="profile-list"><b>理由</b><ul>' + rec.rationale.map(r => `<li>${esc(r)}</li>`).join('') + '</ul></div>';
    }
    if (rec.applicationStrategy && rec.applicationStrategy.length > 0) {
      html += '<div class="profile-list"><b>投递策略</b><ul>' + rec.applicationStrategy.map(s => `<li>${esc(s)}</li>`).join('') + '</ul></div>';
    }
  }

  // HR concerns
  if (hrFit.hrConcerns && hrFit.hrConcerns.length > 0) {
    html += '<div class="profile-list"><b>HR 顾虑</b><ul>' + hrFit.hrConcerns.map(c => `<li style="color:#e74c3c">${esc(c)}</li>`).join('') + '</ul></div>';
  }

  html += '</div>';
  return html;
}

function switchIntroTab(key, btn) {
  document.querySelectorAll('.intro-tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const content = matchResult?.intros?.[key] || '';
  const container = $('introContent');
  if (container) container.innerHTML = content + '<button class="intro-copy-btn" onclick="copyIntro()">📋 复制</button>';
}

function copyIntro() {
  const content = $('introContent');
  if (!content) return;
  const text = content.textContent?.replace('📋 复制', '').trim() || '';
  navigator.clipboard.writeText(text).then(() => showToast('已复制到剪贴板', 'success')).catch(() => showToast('复制失败', 'error'));
}

// ===== API =====
async function api(url, options = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: '请求失败' }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return res.json();
}

// ===== 飞书状态 =====
async function checkFeishuConfig() {
  try {
    const res = await api('/api/config-status');
    if (res.feishuConfigured) {
      syncBadge.textContent = '✅ 飞书已连接';
      syncBadge.className = 'header-badge synced';
    } else {
      syncBadge.textContent = '⚠️ 飞书未配置';
      syncBadge.className = 'header-badge unconfigured';
    }
  } catch {
    syncBadge.textContent = '⚠️ 状态未知';
    syncBadge.className = 'header-badge unconfigured';
  }
}

// ===== 加载所有 =====
async function loadAll() {
  await loadJobs();
  await loadStats();
  await checkResume();
}

async function loadJobs() {
  try {
    const params = new URLSearchParams();
    const company = $('searchCompany').value.trim();
    const position = $('searchPosition').value.trim();
    const progress = $('filterProgress').value;
    const channel = $('filterChannel').value;
    if (company) params.set('company', company);
    if (position) params.set('position', position);
    if (progress) params.set('progress', progress);
    if (channel) params.set('channel', channel);
    const res = await api(`/api/jobs?${params.toString()}`);
    currentJobs = res.data;
    renderTable();
    recordCount.textContent = `共 ${res.total} 条记录`;
  } catch (err) { showToast('加载失败: ' + err.message, 'error'); }
}

async function loadStats() {
  try {
    const res = await api('/api/jobs/stats');
    const s = res.data;
    $('statTotal').textContent = s.totalCount;
    $('statPending').textContent = s.pendingFollowUp;

    const maxProgress = Math.max(1, ...Object.values(s.byProgress));
    $('statByProgress').innerHTML = PROGRESS_OPTIONS
      .filter((p) => s.byProgress[p])
      .map((p) => {
        const count = s.byProgress[p];
        const pct = Math.round((count / maxProgress) * 100);
        return `<div class="bar-row"><span class="bar-label">${p}</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div><span class="bar-count">${count}</span></div>`;
      }).join('') || '<span style="color:#999;font-size:12px">暂无数据</span>';

    const maxChannel = Math.max(1, ...Object.values(s.byChannel));
    $('statByChannel').innerHTML = CHANNEL_OPTIONS
      .filter((c) => s.byChannel[c])
      .map((c) => {
        const count = s.byChannel[c];
        const pct = Math.round((count / maxChannel) * 100);
        return `<div class="bar-row"><span class="bar-label">${c}</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div><span class="bar-count">${count}</span></div>`;
      }).join('') || '<span style="color:#999;font-size:12px">暂无数据</span>';

    const months = Object.keys(s.byMonth).sort();
    const maxMonth = Math.max(1, ...Object.values(s.byMonth));
    $('statByMonth').innerHTML = months.length > 0
      ? months.map((m) => {
          const count = s.byMonth[m];
          const pct = Math.round((count / maxMonth) * 100);
          return `<div class="bar-row"><span class="bar-label">${m}</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div><span class="bar-count">${count}</span></div>`;
        }).join('')
      : '<span style="color:#999;font-size:12px">暂无数据</span>';
  } catch (err) { console.error('加载统计失败:', err); }
}

// ===== 渲染表格 =====
function renderTable() {
  if (currentJobs.length === 0) {
    jobTableBody.innerHTML = `<tr class="empty-row"><td colspan="11"><div class="empty-state"><div class="empty-icon">📭</div><p>还没有投递记录</p><p class="empty-hint">点击「+ 新增投递」开始记录你的求职进度</p></div></td></tr>`;
    return;
  }
  jobTableBody.innerHTML = currentJobs.map((job) => {
    const score = job.resumeMatchScore != null ? job.resumeMatchScore : null;
    const scoreDisplay = score != null
      ? `<span style="font-weight:700;color:${score>=85?'#16a34a':score>=65?'#f57c00':score>=45?'#e67e22':'#e74c3c'}">${score}%</span>`
      : (resumeData ? `<button class="btn btn-sm btn-primary" onclick="event.stopPropagation();matchJob('${job.id}')" style="font-size:11px;padding:3px 8px">分析</button>` : `<span style="color:#ccc;font-size:12px">-</span>`);

    return `
    <tr>
      <td class="company-cell" onclick="openDetailModal('${job.id}')" title="点击查看详情">${esc(job.company)}</td>
      <td class="text-ellipsis" title="${esc(job.position)}">${esc(job.position || '-')}</td>
      <td class="text-ellipsis">${esc(job.industry || '-')}</td>
      <td>${esc(job.location || '-')}</td>
      <td>${esc(job.salary || '-')}</td>
      <td>${esc(job.channel || '-')}</td>
      <td>${esc(job.applyDate || '-')}</td>
      <td><span class="progress-badge progress-${(job.progress||'').replace(/\s/g,'')}">${esc(job.progress)}</span></td>
      <td style="text-align:center">${scoreDisplay}</td>
      <td>${job.feishuSyncAt ? `<span class="sync-badge synced" title="最后同步: ${fmtTime(job.feishuSyncAt)}">✅</span>` : `<span class="sync-badge not-synced" title="未同步">⬜</span>`}</td>
      <td>
        <div class="action-btns">
          <button class="btn-icon" title="查看详情" onclick="openDetailModal('${job.id}')">📋</button>
          <button class="btn-icon" title="编辑" onclick="openEditModal('${job.id}')">✏️</button>
          <button class="btn-icon" title="同步飞书" onclick="syncJob('${job.id}')">🔄</button>
          <button class="btn-icon" title="删除" onclick="openDeleteConfirm('${job.id}')">🗑️</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

// ===== 新增/编辑弹窗 =====
function openAddModal() {
  jobId.value = '';
  jobForm.reset();
  $('workMode').value = '全职'; $('expRequirement').value = '应届生'; $('eduRequirement').value = '本科';
  $('channel').value = 'BOSS 直聘'; $('progress').value = '已投递'; $('matchLevel').value = '基本匹配';
  modalTitle.textContent = '新增投递';
  modalOverlay.classList.add('active');
}
function openEditModal(id) {
  const job = currentJobs.find((j) => j.id === id);
  if (!job) return;
  jobId.value = job.id;
  for (const f of EDITABLE_FIELDS) { const el = $(f); if (el) el.value = job[f] ?? ''; }
  modalTitle.textContent = '编辑投递';
  modalOverlay.classList.add('active');
}
function closeModal() { modalOverlay.classList.remove('active'); }

// ===== 详情弹窗（含6D报告） =====
function openDetailModal(id) {
  const job = currentJobs.find((j) => j.id === id);
  if (!job) return;

  $('detailTitle').textContent = `${job.company} - ${job.position || '未知岗位'}`;

  let matchHTML = '';
  if (job.matchReport) {
    const mr = job.matchReport;
    const dims = mr.dimensions || {};
    const dimNames = { hardSkills: '硬技能匹配', industryExp: '行业经验匹配', projectExp: '项目经历匹配', education: '学历背景匹配', softSkills: '软技能匹配', achievements: '成果量化匹配' };
    matchHTML = `
    <div class="detail-section"><h4>📊 6维匹配报告（${mr.totalScore||0}分 / ${mr.matchLevel||''}）</h4>
      <div class="detail-grid">
        ${Object.entries(dims).map(([k,d]) => {
          const s = d.score||0; const w = Math.round((d.weight||0)*100); const c = s>=70?'#16a34a':s>=40?'#f57c00':'#e74c3c';
          return `<div class="detail-item"><div class="dl">${dimNames[k]||k}（${w}%）</div><div class="dv" style="font-weight:600;color:${c}">${s} 分</div><div style="font-size:11px;color:#999">${esc(d.details||'')}</div></div>`;
        }).join('')}
      </div>
      ${mr.highlights ? `<div style="margin-top:8px">${mr.highlights.map(h=>`<div class="highlight-box">✅ ${esc(h)}</div>`).join('')}</div>` : ''}
      ${mr.improvements?.length ? `<div style="margin-top:4px">${mr.improvements.map(i=>`<div class="improve-box">⚠️ ${esc(i)}</div>`).join('')}</div>` : ''}
    </div>`;
  }

  let introsHTML = '';
  if (job.intros) {
    const intros = job.intros;
    const labels = { '1min': '1分钟面试版', '3min': '3分钟面试版', 'email': '邮件/网申版' };
    introsHTML = `<div class="detail-section"><h4>✍️ 自我介绍</h4>${Object.entries(intros).map(([k,v]) => `
      <div style="margin-bottom:12px">
        <div style="font-size:12px;font-weight:600;color:var(--color-primary);margin-bottom:4px">${labels[k]||k}</div>
        <div style="background:#f8f9ff;padding:10px 14px;border-radius:8px;font-size:12px;line-height:1.8;white-space:pre-line">${esc(v||'')}</div>
      </div>`).join('')}</div>`;
  }

  $('detailBody').innerHTML = `
    <div class="detail-section"><h4>基础信息</h4>
      <div class="detail-grid">
        <div class="detail-item"><div class="dl">公司名称</div><div class="dv">${esc(job.company)}</div></div>
        <div class="detail-item"><div class="dl">岗位名称</div><div class="dv">${esc(job.position || '-')}</div></div>
        <div class="detail-item"><div class="dl">公司行业</div><div class="dv">${esc(job.industry || '-')}</div></div>
        <div class="detail-item"><div class="dl">工作地点</div><div class="dv">${esc(job.location || '-')}</div></div>
        <div class="detail-item detail-full"><div class="dl">岗位 JD</div><div class="dv">${esc(job.jd || '-')}</div></div>
      </div>
    </div>
    <div class="detail-section"><h4>岗位要求</h4>
      <div class="detail-grid">
        <div class="detail-item"><div class="dl">工作模式</div><div class="dv">${esc(job.workMode || '-')}</div></div>
        <div class="detail-item"><div class="dl">经验要求</div><div class="dv">${esc(job.expRequirement || '-')}</div></div>
        <div class="detail-item"><div class="dl">学历要求</div><div class="dv">${esc(job.eduRequirement || '-')}</div></div>
        <div class="detail-item"><div class="dl">薪资范围</div><div class="dv">${esc(job.salary || '-')}</div></div>
      </div>
    </div>
    <div class="detail-section"><h4>投递信息</h4>
      <div class="detail-grid">
        <div class="detail-item"><div class="dl">投递渠道</div><div class="dv">${esc(job.channel || '-')}</div></div>
        <div class="detail-item"><div class="dl">投递日期</div><div class="dv">${esc(job.applyDate || '-')}</div></div>
        <div class="detail-item"><div class="dl">求职进度</div><div class="dv"><span class="progress-badge progress-${(job.progress||'').replace(/\s/g,'')}">${esc(job.progress)}</span></div></div>
        <div class="detail-item"><div class="dl">自身匹配度</div><div class="dv"><span class="match-badge match-${job.matchLevel}">${esc(job.matchLevel || '-')}</span></div></div>
      </div>
    </div>
    ${matchHTML}
    ${introsHTML}
    <div class="detail-section"><h4>个人匹配</h4>
      <div class="detail-grid">
        <div class="detail-item detail-full"><div class="dl">匹配亮点</div><div class="dv">${esc(job.matchHighlights || '-')}</div></div>
        <div class="detail-item detail-full"><div class="dl">短板不足</div><div class="dv">${esc(job.shortcomings || '-')}</div></div>
      </div>
    </div>
    <div class="detail-section"><h4>复盘备注</h4>
      <div class="detail-grid">
        <div class="detail-item detail-full"><div class="dl">面试复盘</div><div class="dv">${esc(job.interviewReview || '-')}</div></div>
        <div class="detail-item detail-full"><div class="dl">备注</div><div class="dv">${esc(job.remark || '-')}</div></div>
      </div>
    </div>
    <div class="detail-section"><h4>同步信息</h4>
      <div class="detail-grid">
        <div class="detail-item"><div class="dl">飞书同步状态</div><div class="dv">${job.feishuSyncAt ? '✅ 已同步 (' + fmtTime(job.feishuSyncAt) + ')' : '⬜ 未同步'}</div></div>
        <div class="detail-item"><div class="dl">本地记录 ID</div><div class="dv" style="font-size:11px;font-family:monospace">${job.id}</div></div>
      </div>
    </div>
  `;
  detailOverlay.classList.add('active');
}
function closeDetail() { detailOverlay.classList.remove('active'); }

// ===== 表单提交 =====
async function handleSubmit(e) {
  e.preventDefault();
  const data = {};
  for (const f of EDITABLE_FIELDS) { const el = $(f); if (el) data[f] = el.value?.trim ? el.value.trim() : el.value; }
  if (!data.company) { showToast('请输入公司名称', 'error'); return; }
  const id = jobId.value;

  // v3.2: Attach JD parse metadata if available
  if (!id && jdParseState.status === 'parsed' && jdParseState.target === 'job_form') {
    const editedJD = collectJDEditorData();
    data.jdRaw = jdParseState.rawText || data.jd || '';
    data.parsedJD = editedJD;
    data.jdParseSource = jdParseState.source;
    data.jdParseStatus = jdParseState.status;
    data.parseWarnings = jdParseState.warnings;
    data.parseConfidence = editedJD.confidence || null;
  }

  try {
    if (id) {
      await api(`/api/jobs/${id}`, { method: 'PUT', body: JSON.stringify(data) });
      showToast('已更新', 'success');
    } else {
      await api('/api/jobs', { method: 'POST', body: JSON.stringify(data) });
      showToast('已新增投递记录', 'success');
    }
    closeModal();
    await loadAll();
    await checkFeishuConfig();
  } catch (err) { showToast('操作失败: ' + err.message, 'error'); }
}

// ===== 删除 =====
function openDeleteConfirm(id) { deleteTargetId = id; confirmOverlay.classList.add('active'); }
function closeConfirm() { deleteTargetId = null; confirmOverlay.classList.remove('active'); }
async function handleDelete() {
  if (!deleteTargetId) return;
  try {
    await api(`/api/jobs/${deleteTargetId}`, { method: 'DELETE' });
    showToast('已删除', 'success');
    closeConfirm();
    await loadAll();
  } catch (err) { showToast('删除失败: ' + err.message, 'error'); }
}

// ===== 同步 =====
async function syncJob(id) {
  try {
    const res = await api(`/api/jobs/${id}/sync`, { method: 'POST' });
    showToast(res.message || '同步成功', 'success');
    await loadAll();
  } catch (err) { showToast('同步失败: ' + err.message, 'error'); }
}

// ===== 统计折叠 =====
function toggleStats() {
  const grid = $('statsGrid');
  const btn = $('btnToggleStats');
  if (grid.style.display === 'none') { grid.style.display = ''; btn.textContent = '−'; }
  else { grid.style.display = 'none'; btn.textContent = '+'; }
}

// ===== Toast =====
let toastTimer;
function showToast(message, type = 'info') {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast toast-${type} show`;
  toastTimer = setTimeout(() => { toast.classList.remove('show'); }, 2500);
}

// ===== 工具函数 =====
function esc(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
function escAttr(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function fmtTime(isoStr) {
  const d = new Date(isoStr);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ===== Stage F: JD 编辑器（可编辑解析结果，高亮低置信度字段，v3.4 evidence + confidence） =====
function renderJDEditor(parsedJD, target) {
  const data = parsedJD || parsedFields || jdParseState.parsedJD;
  const tgt = target || jdParseState.target || 'job_form';
  if (!data || Object.keys(data).length === 0) {
    const noDataHtml = '<span style="color:#999">未能识别到字段</span>';
    if (tgt === 'match') { const c = $('jdParsePreviewInMatch'); if (c) { c.innerHTML = noDataHtml; c.style.display = 'block'; } }
    else if (tgt === 'job_form') { const c = $('jdParsePreviewInForm'); if (c) { c.innerHTML = noDataHtml; c.style.display = 'block'; } }
    if ($('parsePreviewContent')) { $('parsePreviewContent').innerHTML = noDataHtml; $('parsePreview').style.display = 'block'; }
    return;
  }

  const labels = { company: '公司名称', industry: '公司行业', position: '岗位名称', location: '工作地点', salary: '薪资范围', workMode: '工作模式', expRequirement: '经验要求', eduRequirement: '学历要求' };
  // v3.4: use fieldEvidence when available, fall back to confidence map
  const fieldEvidence = data.fieldEvidence || {};
  const confidence = data.confidence || {};

  function getFieldConf(key) {
    if (fieldEvidence[key]) return fieldEvidence[key].confidence;
    return confidence[key] || 0;
  }
  function getFieldEvidence(key) {
    if (fieldEvidence[key]) return fieldEvidence[key].evidence;
    return '';
  }

  let html = '<div class="jd-editor">';

  // Basic fields
  html += '<div class="editor-section"><h5>基础字段</h5>';
  const basicFields = ['company', 'position', 'location', 'salary', 'industry', 'workMode', 'expRequirement', 'eduRequirement'];
  for (const key of basicFields) {
    const label = labels[key] || key;
    const value = data[key] || '';
    const conf = getFieldConf(key);
    const evidence = getFieldEvidence(key);
    const veryLowConf = conf > 0 && conf < 0.5;
    const lowConf = conf > 0 && conf < 0.7 && conf >= 0.5;
    const highlightStyle = veryLowConf ? 'border-color:#e74c3c;background:#fff5f5' : lowConf ? 'border-color:#f39c12;background:#fffef5' : '';
    const badgeColor = conf >= 0.7 ? '#16a34a' : conf >= 0.5 ? '#f39c12' : conf > 0 ? '#e74c3c' : '#999';
    const badgeHtml = conf > 0 ? `<span style="font-size:10px;color:${badgeColor}" title="置信度">${Math.round(conf*100)}%</span>` : '';
    const evidenceHtml = evidence ? `<div style="font-size:10px;color:#888;margin-top:1px" title="匹配证据">📋 ${esc(evidence.substring(0, 80))}${evidence.length>80?'...':''}</div>` : '';
    const placeholder = veryLowConf ? '置信度很低，强烈建议核对' : lowConf ? '低置信度，请核对' : '';
    html += `<div class="editor-row"><label>${label} ${badgeHtml}</label><input type="text" id="jded_${key}" value="${escAttr(value)}" placeholder="${placeholder}" style="${highlightStyle}">${evidenceHtml}</div>`;
  }
  html += '</div>';

  // Responsibilities (with evidence)
  if (data.responsibilities?.length) {
    html += '<div class="editor-section"><h5>岗位职责</h5>';
    const respText = typeof data.responsibilities[0] === 'object'
      ? data.responsibilities.map(r => r.text || r).join('\n')
      : data.responsibilities.join('\n');
    html += `<textarea id="jded_responsibilities" rows="4" style="width:100%;font-size:12px">${escAttr(respText)}</textarea>`;
    html += '</div>';
  }

  // Requirements (with type badges)
  if (data.requirements?.length) {
    html += '<div class="editor-section"><h5>任职要求</h5>';
    const reqText = typeof data.requirements[0] === 'object'
      ? data.requirements.map(r => {
          const typeTag = r.requirementType ? ` [${r.requirementType}]` : '';
          return (r.text || r) + typeTag;
        }).join('\n')
      : data.requirements.join('\n');
    html += `<textarea id="jded_requirements" rows="4" style="width:100%;font-size:12px">${escAttr(reqText)}</textarea>`;
    html += '</div>';
  }

  // Skills (with source section labels)
  html += '<div class="editor-section"><h5>技能</h5>';
  html += `<label style="font-size:11px;color:#666">必备技能</label>`;
  html += `<textarea id="jded_mustHaveSkills" rows="2" style="width:100%;font-size:12px" placeholder="逗号分隔">${escAttr(data.mustHaveSkills?.length ? data.mustHaveSkills.join(', ') : '')}</textarea>`;
  html += `<label style="font-size:11px;color:#666;margin-top:4px;display:block">加分技能</label>`;
  html += `<textarea id="jded_niceToHaveSkills" rows="2" style="width:100%;font-size:12px" placeholder="逗号分隔">${escAttr(data.niceToHaveSkills?.length ? (Array.isArray(data.niceToHaveSkills) ? data.niceToHaveSkills.join(', ') : data.niceToHaveSkills) : '')}</textarea>`;
  if (data.softRequirements?.length) {
    html += `<label style="font-size:11px;color:#666;margin-top:4px;display:block">软性要求</label>`;
    html += `<input type="text" id="jded_softRequirements" value="${escAttr(data.softRequirements.join(', '))}" style="width:100%;font-size:12px" readonly>`;
  }
  html += '</div>';

  // Internship info
  if (data.internshipInfo?.isInternship) {
    const ii = data.internshipInfo;
    html += '<div class="editor-section"><h5>实习信息</h5>';
    html += `<div class="editor-row"><label>出勤天数</label><input type="text" id="jded_attendanceDays" value="${escAttr(ii.attendanceDays || '')}" placeholder="如：每周 4 天"></div>`;
    html += `<div class="editor-row"><label>实习时长</label><input type="text" id="jded_duration" value="${escAttr(ii.duration || '')}" placeholder="如：3 个月以上"></div>`;
    html += `<div class="editor-row"><label>到岗时间</label><input type="text" id="jded_startTime" value="${escAttr(ii.startTime || '')}" placeholder="如：尽快到岗"></div>`;
    html += `<div class="editor-row"><label>是否可转正</label><select id="jded_conversion"><option value="false" ${!ii.conversionOpportunity?'selected':''}>否</option><option value="true" ${ii.conversionOpportunity?'selected':''}>是</option></select></div>`;
    if (ii.remoteOption) {
      html += `<div class="editor-row"><label>工作方式</label><input type="text" id="jded_remoteOption" value="${escAttr(ii.remoteOption)}"></div>`;
    }
    html += '</div>';
  }

  // Warnings (v3.4: categorize by severity)
  if (data.warnings?.length) {
    const lowConfWarnings = data.warnings.filter(w => w.includes('置信度较低'));
    const otherWarnings = data.warnings.filter(w => !w.includes('置信度较低'));
    html += '<div style="margin-top:8px">';
    if (lowConfWarnings.length) {
      html += '<div style="font-size:11px;color:#e67e22;margin-bottom:2px">⚠️ 低置信度提示（建议人工核对）：</div>';
      html += lowConfWarnings.map(w => `<div style="font-size:10px;color:#e67e22;padding-left:12px">${esc(w)}</div>`).join('');
    }
    if (otherWarnings.length) {
      html += '<div style="font-size:11px;color:#888;margin-top:4px;margin-bottom:2px">其他提示：</div>';
      html += otherWarnings.map(w => `<div style="font-size:10px;color:#888;padding-left:12px">${esc(w)}</div>`).join('');
    }
    html += '</div>';
  }

  html += '</div>';

  // v3.2: Render into target container
  if (tgt === 'match') {
    const c = $('jdParsePreviewInMatch'); if (c) { c.innerHTML = html; c.style.display = 'block'; }
  } else if (tgt === 'job_form') {
    const c = $('jdParsePreviewInForm'); if (c) { c.innerHTML = html; c.style.display = 'block'; }
  }
  // Always render in modal if present
  if ($('parsePreviewContent')) {
    $('parsePreviewContent').innerHTML = html;
    $('parsePreview').style.display = 'block';
    if ($('btnDoParse')) $('btnDoParse').style.display = 'none';
    if ($('btnApplyParse')) $('btnApplyParse').style.display = '';
  }
}

// v3.4: Collect edited JD data from editor DOM
function collectJDEditorData() {
  const data = { ...(jdParseState.editedJD || jdParseState.parsedJD || {}) };
  const basicFields = ['company', 'position', 'location', 'salary', 'industry', 'workMode', 'expRequirement', 'eduRequirement'];
  for (const key of basicFields) {
    const el = document.getElementById('jded_' + key);
    if (el) data[key] = el.value.trim();
  }
  const respEl = document.getElementById('jded_responsibilities');
  if (respEl) data.responsibilities = respEl.value.split('\n').map(s => s.trim()).filter(Boolean);
  const reqEl = document.getElementById('jded_requirements');
  if (reqEl) data.requirements = reqEl.value.split('\n').map(s => s.trim()).filter(Boolean);
  const mustEl = document.getElementById('jded_mustHaveSkills');
  if (mustEl) data.mustHaveSkills = mustEl.value.split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
  const niceEl = document.getElementById('jded_niceToHaveSkills');
  if (niceEl) data.niceToHaveSkills = niceEl.value.split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
  const softEl = document.getElementById('jded_softRequirements');
  if (softEl) data.softRequirements = softEl.value.split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
  // v3.4: Keep original fieldEvidence for confidence display
  if (!data.fieldEvidence && jdParseState.parsedJD?.fieldEvidence) {
    data.fieldEvidence = jdParseState.parsedJD.fieldEvidence;
  }
  jdParseState.editedJD = data;
  return data;
}

// v3.4: Apply edited JD to job form with confidence-based rules
function applyJDToJobForm(editedJD) {
  const data = editedJD || collectJDEditorData();
  if (!data) { showToast('没有可填入的字段', 'error'); return; }
  parsedFields = data;
  jdParseState.parsedJD = data;

  openAddModal();
  const fieldEvidence = data.fieldEvidence || {};
  const confidence = data.confidence || {};
  function getConf(key) { return fieldEvidence[key]?.confidence || confidence[key] || 0; }

  let skipCount = 0;
  const fieldMap = ['company', 'industry', 'position', 'location', 'workMode', 'expRequirement', 'eduRequirement', 'salary'];
  for (const key of fieldMap) {
    const el = $(key);
    const value = data[key];
    if (!el || !value) continue;
    // v3.4: skip fields with confidence < 0.5
    const conf = getConf(key);
    if (conf > 0 && conf < 0.5) { skipCount++; continue; }
    if (el.tagName === 'SELECT') {
      const options = Array.from(el.options).map(o => o.value);
      const normalized = value.replace(/及以上/g, '').replace(/或以上/g, '');
      if (options.includes(normalized)) el.value = normalized;
      else if (options.includes(value)) el.value = value;
      else { const match = options.find(o => o.includes(normalized) || normalized.includes(o)); if (match) el.value = match; }
    } else { el.value = value; }
  }
  if (data.jd || jdParseState.rawText) { const jdEl = $('jd'); if (jdEl) jdEl.value = data.jd || jdParseState.rawText; }
  // Default apply date
  const dateEl = $('applyDate'); if (dateEl && !dateEl.value) dateEl.value = new Date().toISOString().split('T')[0];

  const lowConfFields = fieldMap.filter(k => { const c = getConf(k); return c > 0 && c < 0.7 && data[k]; });
  let msg = '字段已自动填入表单';
  if (skipCount > 0) msg += `，${skipCount} 个低置信度字段未填充`;
  if (lowConfFields.length > 0) msg += `，${lowConfFields.length} 个字段建议核对`;
  showToast(msg, lowConfFields.length > 0 || skipCount > 0 ? 'warning' : 'success');
}

// v3.2: Apply edited JD to match
function applyJDToMatch(editedJD) {
  const data = editedJD || collectJDEditorData();
  if (!data) { showToast('没有可用的 JD 数据', 'error'); return; }
  jdParseState.editedJD = data;
  const jdTextEl = $('matchJdText');
  if (jdTextEl && jdParseState.rawText) jdTextEl.value = jdParseState.rawText;
  showToast('JD 已就绪，点击"开始智能匹配"执行匹配', 'success');
}

// Legacy: delegates to applyJDToJobForm
function fillJobFormFromJDEditor() {
  const data = collectJDEditorData();
  applyJDToJobForm(data);
}

// ===== JD 智能解析 =====
function openParseModal() {
  $('parseJdText').value = '';
  $('parsePreview').style.display = 'none';
  $('btnDoParse').style.display = '';
  $('btnApplyParse').style.display = 'none';
  const jdFileInput = $('jdFileInput');
  if (jdFileInput) jdFileInput.value = '';
  const jdFileStatus = $('jdFileStatus');
  if (jdFileStatus) jdFileStatus.textContent = '';
  parsedFields = null;
  parseOverlay.classList.add('active');
}
function closeParseModal() { parseOverlay.classList.remove('active'); }

// ===== v3.2: Unified JD parse - target-aware =====
async function parseJDText(rawText, target) {
  if (!rawText || !rawText.trim()) { showToast('请先粘贴 JD 文本', 'error'); return null; }
  jdParseState.rawText = rawText;
  jdParseState.target = target || jdParseState.target;
  jdParseState.source = 'paste';
  jdParseState.status = 'parsing';
  jdParseState.warnings = [];
  try {
    const res = await api('/api/parse-jd', { method: 'POST', body: JSON.stringify({ jdText: rawText }) });
    const data = res.data?.parsed || res.data;
    jdParseState.parsedJD = data;
    jdParseState.editedJD = { ...data };
    jdParseState.status = 'parsed';
    jdParseState.warnings = data.warnings || [];
    renderJDEditor(data, jdParseState.target);
    const count = Object.keys(data).filter(k => ['company','industry','position','location','salary','workMode','expRequirement','eduRequirement'].includes(k)).length;
    showToast(`解析完成，识别到 ${count} 个字段`, 'success');
    return data;
  } catch (err) {
    jdParseState.status = 'error';
    showToast('解析失败: ' + err.message, 'error');
    return null;
  }
}

async function uploadJDFileForTarget(fileInputId, target) {
  const fileInput = document.getElementById(fileInputId);
  if (!fileInput) return null;
  const file = fileInput.files[0];
  if (!file) return null;
  jdParseState.target = target;
  jdParseState.source = 'upload';
  jdParseState.status = 'parsing';
  const form = new FormData();
  form.append('jdFile', file);
  try {
    const res = await fetch('/api/jd/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!data.success) throw new Error(data.message);
    const parsed = data.data?.parsed || data.data;
    jdParseState.parsedJD = parsed;
    jdParseState.editedJD = { ...parsed };
    jdParseState.status = 'parsed';
    jdParseState.warnings = parsed.warnings || [];
    renderJDEditor(parsed, target);
    showToast('JD 文件解析成功！', 'success');
    return parsed;
  } catch (err) {
    jdParseState.status = 'error';
    showToast('JD 文件解析失败: ' + err.message, 'error');
    return null;
  }
}

function resetJDParseState() {
  jdParseState = { rawText: '', parsedJD: null, editedJD: null, source: 'paste', target: 'job_form', status: 'empty', warnings: [] };
  parsedFields = null;
}

// ===== Legacy: modal-based parse (for tracker tab "智能解析 JD" button) =====
function openParseModal() {
  $('parseJdText').value = '';
  $('parsePreview').style.display = 'none';
  $('btnDoParse').style.display = '';
  $('btnApplyParse').style.display = 'none';
  const jdFileInput = $('jdFileInput');
  if (jdFileInput) jdFileInput.value = '';
  const jdFileStatus = $('jdFileStatus');
  if (jdFileStatus) jdFileStatus.textContent = '';
  resetJDParseState();
  parseOverlay.classList.add('active');
}
function closeParseModal() { parseOverlay.classList.remove('active'); }

async function doParse() {
  const jdText = $('parseJdText').value.trim();
  if (!jdText) { showToast('请先粘贴 JD 文本', 'error'); return; }
  $('btnDoParse').disabled = true; $('btnDoParse').textContent = '解析中...';
  const result = await parseJDText(jdText, 'job_form');
  if (result) {
    $('parsePreview').style.display = 'block';
    $('btnDoParse').style.display = 'none';
    $('btnApplyParse').style.display = '';
  }
  $('btnDoParse').disabled = false; $('btnDoParse').textContent = '开始解析';
}

// Legacy uploadJDFile for modal
async function uploadJDFile() {
  const file = $('jdFileInput').files[0];
  if (!file) return;
  const statusEl = $('jdFileStatus');
  if (statusEl) statusEl.textContent = '解析中...';
  const result = await uploadJDFileForTarget('jdFileInput', 'job_form');
  if (statusEl) statusEl.textContent = result ? `已解析: ${file.name}` : '解析失败';
  if (result) {
    $('parsePreview').style.display = 'block';
    $('btnDoParse').style.display = 'none';
    $('btnApplyParse').style.display = '';
  }
}

// Legacy wrappers
function renderJDParsePreview(parsedJD) {
  const data = parsedJD || parsedFields || jdParseState.parsedJD;
  if (data) renderJDEditor(data, jdParseState.target);
}
function fillJobFormFromJD(parsedJD) {
  const data = parsedJD || parsedFields || jdParseState.parsedJD;
  if (!data) { showToast('没有可填入的字段', 'error'); return; }
  parsedFields = data;
  jdParseState.parsedJD = data;
  jdParseState.editedJD = { ...data };
  fillJobFormFromJDEditor();
}

// ===== 简历管理 =====
async function checkResume() {
  try {
    const res = await api('/api/resume');
    resumeData = res.data;
    updateAllResumeUI();
  } catch { resumeData = null; }
}

// Stage C: Fixed summary bar display
function updateAllResumeUI() {
  const status = $('resumeStatus');
  const btnMatch = $('btnMatchAll');
  if (status) {
    if (resumeData?.hasRaw) {
      // Name: basicInfo.name → resumeData.name → '未填写姓名'
      const displayName = resumeData.basicInfo?.name || resumeData.name || '未填写姓名';
      // Education: use educationProfile.highestDegree (v3.2 fix)
      const eduStr = resumeData.educationProfile?.highestDegree || resumeData.education_level || (resumeData.education?.[0]?.degree) || (resumeData.education?.length > 0 ? '在读' : '?');
      // Experience: only show if reliable
      let expStr = '';
      const workExps = (resumeData.experienceList || resumeData.experiences || []).filter(e => e.type === 'work');
      const internExps = (resumeData.experienceList || resumeData.experiences || []).filter(e => e.type === 'internship');
      if (resumeData.experienceYears != null && resumeData.experienceYears > 0) {
        expStr = Math.round(resumeData.experienceYears) + '年经验';
      } else if (internExps.length > 0 && workExps.length === 0) {
        expStr = '实习/项目经历';
      } else {
        expStr = '经验待确认';
      }
      status.textContent = `已上传简历（${displayName} | ${expStr} | ${eduStr}）`;
      status.className = 'resume-status has-resume';
    } else {
      status.textContent = '未上传简历';
      status.className = 'resume-status';
    }
  }
  if (btnMatch) btnMatch.style.display = resumeData?.hasRaw ? '' : 'none';

  updateMatchResumeUI();
  updateMatchButton();
}

function openResumeModal() {
  $('resumeText').value = '';
  $('resumePreview').style.display = 'none';
  resumeOverlay.classList.add('active');
}
function closeResumeModal() { resumeOverlay.classList.remove('active'); }

async function doParseResume() {
  const text = $('resumeText').value.trim();
  if (!text) { showToast('请先粘贴简历文本', 'error'); return; }
  $('btnDoParseResume').disabled = true; $('btnDoParseResume').textContent = '解析中...';
  try {
    const res = await api('/api/resume', { method: 'POST', body: JSON.stringify({ resumeText: text }) });
    resumeData = res.data;
    $('resumePreviewContent').innerHTML = `
      <p><b>姓名：</b>${esc(resumeData.basicInfo?.name || resumeData.name || '未识别')}</p>
      <p><b>手机：</b>${esc(resumeData.phone||'未识别')}　<b>邮箱：</b>${esc(resumeData.email||'未识别')} ${resumeData.github ? '　<b>GitHub：</b>'+esc(resumeData.github) : ''}</p>
      <p><b>学历：</b>${(resumeData.education||[]).map(e=>esc(e.school+' '+e.major+' '+e.degree)).join(' | ')||'未识别'}</p>
      <p><b>硬技能：</b>${(resumeData.hardSkills?.techStack||[]).slice(0,10).join('、')||'未识别'}</p>
      <p><b>荣誉：</b>${(resumeData.honors||[]).slice(0,5).map(h=>esc(h.name)).join('、')||'无'}</p>
      <p><b>经历数：</b>${(resumeData.experiences||[]).length} 条　<b>量化成果：</b>${(resumeData.achievements||[]).length} 个</p>`;
    $('resumePreview').style.display = 'block';
    $('btnDoParseResume').textContent = '重新解析';
    showToast('简历深度解析成功！', 'success');
    updateAllResumeUI();
    await loadJobs();
  } catch (err) { showToast('解析失败: ' + err.message, 'error'); }
  finally { $('btnDoParseResume').disabled = false; }
}

// ===== 岗位匹配 =====
async function matchJob(id) {
  try {
    showToast('正在分析匹配度...', 'info');
    const res = await api(`/api/jobs/${id}/match`, { method: 'POST' });
    showToast(`匹配完成：${res.data.score} 分（${res.data.matchLevel}）`, 'success');
    await loadAll();
  } catch (err) { showToast('匹配分析失败: ' + err.message, 'error'); }
}

async function matchAllJobs() {
  const unmatched = currentJobs.filter((j) => j.resumeMatchScore == null);
  if (unmatched.length === 0) { showToast('所有岗位已完成匹配分析', 'info'); return; }
  showToast(`开始分析 ${unmatched.length} 个岗位...`, 'info');
  for (const job of unmatched) {
    try { await api(`/api/jobs/${job.id}/match`, { method: 'POST' }); } catch (err) { console.error(`匹配失败 [${job.id}]:`, err.message); }
  }
  showToast('全部分析完成', 'success');
  await loadAll();
}

function debounce(fn, delay) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}
