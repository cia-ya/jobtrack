const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, '..', 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const DATA_FILE = path.join(DATA_DIR, 'jobs.json');
const RESUME_FILE = path.join(DATA_DIR, 'resume.json');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

// ===== Backup helpers =====
function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function backupFile(filePath, prefix) {
  if (!fs.existsSync(filePath)) return null;
  const name = `${prefix}-${timestamp()}.json`;
  const dest = path.join(BACKUP_DIR, name);
  fs.copyFileSync(filePath, dest);
  // Rotate: keep max 20 backups per prefix
  const files = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith(prefix + '-') && f.endsWith('.json'))
    .sort();
  while (files.length > 20) {
    fs.unlinkSync(path.join(BACKUP_DIR, files.shift()));
  }
  return name;
}

function backupResume() { return backupFile(RESUME_FILE, 'resume'); }
function backupJobs() { return backupFile(DATA_FILE, 'jobs'); }

// ===== Corrupted file recovery =====
function safeReadJSON(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch (err) {
    console.error(`JSON 文件损坏: ${filePath} — ${err.message}`);
    // Backup the corrupted file
    const corruptedName = path.basename(filePath, '.json') + '.corrupted-' + timestamp() + '.json';
    const corruptedDest = path.join(BACKUP_DIR, corruptedName);
    try { fs.copyFileSync(filePath, corruptedDest); } catch {}
    // Initialize fresh
    const defaultValue = filePath.endsWith('jobs.json') ? [] : null;
    fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), 'utf-8');
    console.error(`已备份损坏文件为 ${corruptedName}，已初始化空数据`);
    return defaultValue;
  }
}

// ===== 全量字段默认值 =====
const DEFAULT_FIELDS = {
  company: '',
  industry: '',
  position: '',
  jd: '',
  location: '',
  workMode: '全职',
  expRequirement: '应届生',
  eduRequirement: '本科',
  salary: '',
  channel: 'BOSS 直聘',
  applyDate: '',
  progress: '已投递',
  matchLevel: '基本匹配',
  matchHighlights: '',
  shortcomings: '',
  interviewReview: '',
  remark: '',
  resumeMatchScore: null,
  resumeMatchAnalysis: '',
  tailoredIntro: '',
  matchReport: null,
  intros: null,
  jdRaw: '',
  parsedJD: null,
  jdParseSource: '',
  jdParseStatus: '',
  parseWarnings: null,
  parseConfidence: null,
  feishuRecordId: null,
  feishuSyncAt: null,
  feishuSyncError: '',
};

// ===== 简历数据管理 =====
function readResume() {
  return safeReadJSON(RESUME_FILE);
}

function writeResume(data) {
  backupResume();
  fs.writeFileSync(RESUME_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function saveResume(parsed) {
  writeResume(parsed);
  return parsed;
}

function getResume() {
  return readResume();
}

// ===== 投递记录管理 =====
function readJobs() {
  const result = safeReadJSON(DATA_FILE);
  return Array.isArray(result) ? result : [];
}

function writeJobs(jobs) {
  backupJobs();
  fs.writeFileSync(DATA_FILE, JSON.stringify(jobs, null, 2), 'utf-8');
}

function getAll(filters = {}) {
  let jobs = readJobs();

  if (filters.company) {
    const kw = filters.company.toLowerCase();
    jobs = jobs.filter((j) => j.company.toLowerCase().includes(kw));
  }
  if (filters.position) {
    const kw = filters.position.toLowerCase();
    jobs = jobs.filter((j) => j.position.toLowerCase().includes(kw));
  }
  if (filters.progress) {
    jobs = jobs.filter((j) => j.progress === filters.progress);
  }
  if (filters.channel) {
    jobs = jobs.filter((j) => j.channel === filters.channel);
  }
  if (filters.dateFrom) {
    jobs = jobs.filter((j) => j.applyDate >= filters.dateFrom);
  }
  if (filters.dateTo) {
    jobs = jobs.filter((j) => j.applyDate <= filters.dateTo);
  }

  jobs.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  return jobs;
}

function getById(id) {
  return readJobs().find((j) => j.id === id) || null;
}

function create(data) {
  const jobs = readJobs();
  const now = new Date().toISOString();
  const job = {
    id: uuidv4(),
    ...DEFAULT_FIELDS,
    ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)),
    createdAt: now,
    updatedAt: now,
  };
  jobs.push(job);
  writeJobs(jobs);
  return job;
}

function update(id, data) {
  const jobs = readJobs();
  const index = jobs.findIndex((j) => j.id === id);
  if (index === -1) return null;

  const allowed = Object.keys(DEFAULT_FIELDS);
  for (const field of allowed) {
    if (data[field] !== undefined) {
      jobs[index][field] = data[field];
    }
  }
  jobs[index].updatedAt = new Date().toISOString();
  writeJobs(jobs);
  return jobs[index];
}

function remove(id) {
  const jobs = readJobs();
  const index = jobs.findIndex((j) => j.id === id);
  if (index === -1) return false;
  jobs.splice(index, 1);
  writeJobs(jobs);
  return true;
}

function updateFeishuSync(id, feishuRecordId) {
  const jobs = readJobs();
  const index = jobs.findIndex((j) => j.id === id);
  if (index === -1) return null;
  jobs[index].feishuRecordId = feishuRecordId;
  jobs[index].feishuSyncAt = new Date().toISOString();
  jobs[index].updatedAt = new Date().toISOString();
  writeJobs(jobs);
  return jobs[index];
}

function updateFeishuSyncError(id, errorMsg) {
  const jobs = readJobs();
  const index = jobs.findIndex((j) => j.id === id);
  if (index === -1) return null;
  jobs[index].feishuSyncError = errorMsg;
  jobs[index].updatedAt = new Date().toISOString();
  writeJobs(jobs);
  return jobs[index];
}

// ===== 统计方法 =====
function getStats() {
  const jobs = readJobs();
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const totalCount = jobs.length;

  const pendingFollowUp = jobs.filter((j) => {
    if (j.progress !== '已投递') return false;
    if (!j.applyDate) return false;
    return new Date(j.applyDate) < sevenDaysAgo;
  }).length;

  const byProgress = {};
  for (const j of jobs) {
    byProgress[j.progress] = (byProgress[j.progress] || 0) + 1;
  }

  const byChannel = {};
  for (const j of jobs) {
    if (j.channel) {
      byChannel[j.channel] = (byChannel[j.channel] || 0) + 1;
    }
  }

  const byMonth = {};
  for (const j of jobs) {
    if (j.applyDate) {
      const month = j.applyDate.substring(0, 7);
      byMonth[month] = (byMonth[month] || 0) + 1;
    }
  }

  return { totalCount, pendingFollowUp, byProgress, byChannel, byMonth };
}

function getStaleApplications() {
  const jobs = readJobs();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  return jobs.filter((j) => {
    if (j.progress !== '已投递') return false;
    if (!j.applyDate) return false;
    return new Date(j.applyDate) < sevenDaysAgo;
  });
}

// ===== 数据状态 =====
function getDataStatus() {
  const resume = readResume();
  const jobs = readJobs();
  const backups = fs.existsSync(BACKUP_DIR) ? fs.readdirSync(BACKUP_DIR).filter(f => f.endsWith('.json')).sort() : [];
  return {
    hasResume: !!resume,
    resumeUpdatedAt: resume?.updatedAt || resume?.createdAt || null,
    resumeName: resume?.name || resume?.basicInfo?.name || null,
    resumeHighestDegree: resume?.educationProfile?.highestDegree || resume?.education_level || null,
    jobsCount: jobs.length,
    jobsFileExists: fs.existsSync(DATA_FILE),
    resumeFileExists: fs.existsSync(RESUME_FILE),
    lastBackupAt: backups.length > 0 ? backups[backups.length - 1] : null,
    backupCount: backups.length,
  };
}

// ===== 备份管理 =====
function createBackup() {
  const rn = backupResume();
  const jn = backupJobs();
  return { resumeBackup: rn, jobsBackup: jn };
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter(f => f.endsWith('.json'))
    .sort()
    .reverse()
    .map(f => ({
      name: f,
      size: fs.statSync(path.join(BACKUP_DIR, f)).size,
    }));
}

// ===== 导入导出 =====
function exportAllData() {
  return {
    exportedAt: new Date().toISOString(),
    resume: readResume(),
    jobs: readJobs(),
  };
}

function importAllData(data, options = {}) {
  if (!data || typeof data !== 'object') {
    throw new Error('导入数据格式无效');
  }

  // Auto-backup before import
  if (options.backupBeforeImport !== false) {
    backupResume();
    backupJobs();
  }

  let imported = { resume: false, jobs: 0 };

  if (data.resume && typeof data.resume === 'object') {
    writeResume(data.resume);
    imported.resume = true;
  }

  if (Array.isArray(data.jobs)) {
    const existing = readJobs();
    const existingIds = new Set(existing.map(j => j.id));
    for (const job of data.jobs) {
      if (!job.id || !existingIds.has(job.id)) {
        job.id = job.id || uuidv4();
        existing.push(job);
      }
    }
    writeJobs(existing);
    imported.jobs = data.jobs.length;
  }

  return imported;
}

module.exports = {
  getAll, getById, create, update, remove,
  updateFeishuSync, updateFeishuSyncError,
  getStats, getStaleApplications,
  saveResume, getResume,
  getDataStatus, createBackup, listBackups,
  exportAllData, importAllData,
  DEFAULT_FIELDS,
};
