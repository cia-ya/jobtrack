require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const jobsRouter = require('./routes/jobs');

const app = express();
const PORT = process.env.PORT || 3000;

// multer for file uploads (resume & JD share the same instance)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.doc') {
      cb(Object.assign(new Error('暂不支持旧版 .doc，请转换为 .docx 后再上传'), { status: 400 }));
      return;
    }
    const allowed = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
    if (allowed.includes(file.mimetype) || /\.(pdf|docx|txt)$/i.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(Object.assign(new Error('仅支持 PDF、DOCX 和 TXT 文件'), { status: 400 }));
    }
  },
});

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// 简历粘贴文本解析（仅解析，不自动保存）
app.post('/api/parse-resume', (req, res) => {
  try {
    const { resumeText } = req.body;
    if (!resumeText || !resumeText.trim()) {
      return res.status(400).json({ success: false, message: '请提供简历文本' });
    }
    const { parseResume } = require('./services/resumeParser');
    const parsed = parseResume(resumeText);
    try {
      const { analyzeCareerProfile } = require('./services/careerSkillModel');
      parsed.careerProfile = analyzeCareerProfile(parsed);
    } catch (e) { /* 非关键 */ }
    res.json({ success: true, data: parsed });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.use(express.static(path.join(__dirname, 'public')));

// reminders/stale 独立路由（避免 /api/jobs/:id 拦截）
app.post('/api/jobs/reminders/stale', async (req, res) => {
  try {
    const feishu = require('./services/feishu');
    if (!feishu.isConfigured()) return res.status(400).json({ success: false, message: '飞书未配置' });
    const storage = require('./services/storage');
    const results = await feishu.sendStaleReminders(storage.getStaleApplications());
    res.json({ success: true, data: { reminded: results.length, results } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 独立匹配接口（不需保存岗位记录）
app.post('/api/match', (req, res) => {
  try {
    const { job } = req.body;
    if (!job || !job.jd) return res.status(400).json({ success: false, message: '请提供岗位信息' });

    const storage = require('./services/storage');
    const resume = storage.getResume();
    if (!resume) return res.status(400).json({ success: false, message: '请先上传简历' });

    const { analyzeMatch } = require('./services/jobMatcher');
    const result = analyzeMatch(job, resume);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// JD 智能解析接口
app.post('/api/parse-jd', (req, res) => {
  try {
    const { jdText } = req.body;
    if (!jdText || !jdText.trim()) {
      return res.status(400).json({ success: false, message: '请提供 JD 文本' });
    }
    const { parseJD } = require('./services/jdParser');
    const fields = parseJD(jdText);
    res.json({ success: true, data: fields });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 简历上传 & 解析（文本）- 自动保存，向后兼容
app.post('/api/resume', (req, res) => {
  try {
    const { resumeText } = req.body;
    if (!resumeText || !resumeText.trim()) {
      return res.status(400).json({ success: false, message: '请提供简历文本' });
    }
    const { parseResume } = require('./services/resumeParser');
    const storage = require('./services/storage');
    const parsed = parseResume(resumeText);
    // 附加职业画像分析
    try {
      const { analyzeCareerProfile } = require('./services/careerSkillModel');
      parsed.careerProfile = analyzeCareerProfile(parsed);
    } catch (e) { /* 非关键 */ }
    storage.saveResume(parsed);
    res.json({ success: true, data: parsed });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 简历文件上传（PDF/DOCX/TXT）
app.post('/api/resume/upload', upload.single('resumeFile'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: '请上传简历文件' });

    const { extractTextFromUpload } = require('./services/fileTextExtractor');
    const { text } = await extractTextFromUpload(req.file);

    const { parseResume } = require('./services/resumeParser');
    const storage = require('./services/storage');
    const parsed = parseResume(text);
    // 附加职业画像分析
    try {
      const { analyzeCareerProfile } = require('./services/careerSkillModel');
      parsed.careerProfile = analyzeCareerProfile(parsed);
    } catch (e) { /* 非关键 */ }
    storage.saveResume(parsed);

    res.json({
      success: true,
      data: {
        ...parsed,
        rawText: undefined,
        rawTextPreview: text.slice(0, 1000),
        hasRaw: true,
        fileName: req.file.originalname,
        fileSize: req.file.size,
      },
    });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

// JD 文件上传（PDF/DOCX/TXT）
app.post('/api/jd/upload', upload.single('jdFile'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: '请上传 JD 文件' });

    const { extractTextFromUpload } = require('./services/fileTextExtractor');
    const { text } = await extractTextFromUpload(req.file);

    const { parseJD } = require('./services/jdParser');
    const parsed = parseJD(text);

    res.json({
      success: true,
      data: {
        ...parsed,
        rawTextPreview: text.slice(0, 1000),
        fileName: req.file.originalname,
        fileSize: req.file.size,
      },
    });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

// 获取已上传的简历
app.get('/api/resume', (req, res) => {
  try {
    const storage = require('./services/storage');
    const resume = storage.getResume();
    if (!resume) return res.json({ success: true, data: null });
    // 返回结构化数据，但不返回原始全文（太大）
    const { rawText, ...safe } = resume;
    res.json({ success: true, data: { ...safe, hasRaw: !!rawText } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// JD-简历匹配分析 (v3.0 6维加权)
app.post('/api/jobs/:id/match', async (req, res) => {
  try {
    const storage = require('./services/storage');
    const job = storage.getById(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: '记录不存在' });

    const resume = storage.getResume();
    if (!resume) return res.status(400).json({ success: false, message: '请先上传简历' });

    const { analyzeMatch } = require('./services/jobMatcher');
    const result = analyzeMatch(job, resume);

    // 保存匹配结果到岗位记录（含6维报告+3版自我介绍）
    storage.update(req.params.id, {
      resumeMatchScore: result.score,
      resumeMatchAnalysis: result.highlights.join('\n'),
      tailoredIntro: result.intros.email, // 默认展示邮件版
      matchReport: {
        totalScore: result.score,
        matchLevel: result.matchLevel,
        dimensions: result.dimensions,
        highlights: result.highlights,
        improvements: result.improvements,
        suggestions: result.suggestions,
        analyzedAt: new Date().toISOString(),
      },
      intros: result.intros,
    });

    // 飞书同步
    const feishu = require('./services/feishu');
    if (feishu.isConfigured()) {
      const updated = storage.getById(req.params.id);
      try { await feishu.updateRecord(updated); } catch (e) { console.error('飞书同步匹配结果失败:', e.message); }
    }

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// API 路由（stats/stale 通过 routeByParam 在 :id 处理器内分发）
app.use('/api/jobs', jobsRouter);

// 飞书配置状态查询
app.get('/api/config-status', (req, res) => {
  const feishu = require('./services/feishu');
  res.json({
    feishuConfigured: feishu.isConfigured(),
    hasAppId: !!process.env.FEISHU_APP_ID,
    hasAppSecret: !!process.env.FEISHU_APP_SECRET,
    hasReceiveId: !!process.env.FEISHU_RECEIVE_ID,
    bitableAppToken: feishu.BITABLE_APP_TOKEN,
    tableId: feishu.TABLE_ID,
  });
});

// 保存用户修正后的简历（支持完整结构化数据）
app.post('/api/resume/save', (req, res) => {
  try {
    const storage = require('./services/storage');
    const existing = storage.getResume();
    if (!existing) return res.status(400).json({ success: false, message: '没有已解析的简历' });
    const updates = req.body;

    // 深度合并：支持完整结构化保存
    const merged = { ...existing };

    // 基础字段覆盖
    if (updates.name !== undefined) merged.name = updates.name;
    if (updates.phone !== undefined) merged.phone = updates.phone;
    if (updates.email !== undefined) merged.email = updates.email;
    if (updates.github !== undefined) merged.github = updates.github;

    // basicInfo
    if (updates.basicInfo) merged.basicInfo = { ...(merged.basicInfo || {}), ...updates.basicInfo };

    // educationList
    if (updates.educationList) merged.educationList = updates.educationList;
    if (updates.education) merged.education = updates.education;

    // educationProfile: 编辑后重新计算最高学历
    if (updates.educationList || updates.education) {
      const eduList = updates.educationList || updates.education || merged.educationList || merged.education || [];
      const DEGREE_RANK = { '博士': 5, '硕士': 4, '本科': 3, '大专': 2, '高中': 1, '未知': 0 };
      const rankDegree = (d) => DEGREE_RANK[d] ?? 0;
      const sorted = [...eduList].sort((a, b) => rankDegree(b.degree) - rankDegree(a.degree));
      const top = sorted[0] || {};
      const hd = top.degree && rankDegree(top.degree) > 0 ? top.degree : '未知';
      merged.educationProfile = {
        highestDegree: hd,
        highestDegreeRank: DEGREE_RANK[hd] || 0,
        schools: eduList.map(e => e.school).filter(Boolean),
        majors: eduList.map(e => e.major).filter(Boolean),
        degrees: eduList.map(e => e.degree).filter(Boolean),
        currentEducation: top.endDate === '至今' ? [top.school, top.major, top.degree].filter(Boolean).join(' ') : '',
        graduationYear: top.endDate && top.endDate !== '至今' ? top.endDate : '',
        evidence: eduList.map(e => [e.school, e.major, e.degree].filter(Boolean).join(' ')).filter(Boolean),
        confidence: eduList.length > 0 ? 0.9 : 0,
      };
      merged.education_level = hd;
      if (merged.basicInfo) merged.basicInfo.highestDegree = hd;
    }

    // v3.2: workExperience / projectExperience (分离存储)
    if (updates.workExperience) merged.workExperience = updates.workExperience;
    if (updates.projectExperience) merged.projectExperience = updates.projectExperience;

    // experienceList: 从 workExperience + projectExperience 合并生成
    if (updates.workExperience || updates.projectExperience) {
      const we = updates.workExperience || merged.workExperience || [];
      const pe = updates.projectExperience || merged.projectExperience || [];
      merged.experienceList = [...we, ...pe];
      merged.experiences = [...we, ...pe];
    } else if (updates.experienceList) {
      merged.experienceList = updates.experienceList;
      merged.experiences = updates.experienceList;
    }

    // skillsStructured
    if (updates.skillsStructured) merged.skillsStructured = updates.skillsStructured;

    // hardSkills / softSkills
    if (updates.hardSkills) merged.hardSkills = updates.hardSkills;
    if (updates.softSkills) merged.softSkills = updates.softSkills;

    // quantifiedAchievements
    if (updates.quantifiedAchievements) merged.quantifiedAchievements = updates.quantifiedAchievements;

    // domainExperience
    if (updates.domainExperience) merged.domainExperience = updates.domainExperience;

    // experiences (旧字段，仅在无 workExperience 时直接覆盖)
    if (updates.experiences && !updates.workExperience) merged.experiences = updates.experiences;

    // skills (旧字段)
    if (updates.skills) merged.skills = updates.skills;

    // normalizedSkills
    if (updates.normalizedSkills) merged.normalizedSkills = updates.normalizedSkills;

    // careerProfile (用户可能补充)
    if (updates.careerProfile) merged.careerProfile = { ...(merged.careerProfile || {}), ...updates.careerProfile };

    // 经历变更时重新计算
    const experienceChanged = updates.workExperience || updates.projectExperience || updates.experienceList || updates.experiences;

    // 重新计算 careerProfile
    if (experienceChanged) {
      try {
        const { analyzeCareerProfile } = require('./services/careerSkillModel');
        merged.careerProfile = analyzeCareerProfile(merged);
      } catch (e) { /* 非关键 */ }
    }

    // 重新计算 experienceYears（仅基于 workExperience）
    if (experienceChanged) {
      const workExps = merged.workExperience
        || (merged.experienceList || merged.experiences || []).filter(e => e.type === 'work' || e.type === 'internship' || e.type === 'parttime');
      if (workExps.length > 0) {
        let total = 0;
        for (const exp of workExps) {
          if (exp.startDate) {
            const start = parseInt(exp.startDate);
            const end = (exp.endDate && exp.endDate !== '至今') ? parseInt(exp.endDate) : new Date().getFullYear();
            total += Math.max(0, end - start);
          }
        }
        merged.experienceYears = total > 0.3 ? Math.round(total * 10) / 10 : null;
      } else {
        merged.experienceYears = null;
      }
    }

    // 兼容旧字段同步
    if (experienceChanged) {
      const we = merged.workExperience || [];
      merged.pastCompanies = we.map(e => e.organization || e.company).filter(Boolean);
    }

    // 保护原始数据
    merged.rawText = existing.rawText;
    merged.parsedAt = existing.parsedAt;

    storage.saveResume(merged);

    const { rawText, ...safe } = merged;
    res.json({ success: true, data: { ...safe, hasRaw: !!rawText } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ===== 数据持久化路由 =====

// 数据状态
app.get('/api/data-status', (req, res) => {
  try {
    const storage = require('./services/storage');
    res.json({ success: true, data: storage.getDataStatus() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 手动创建备份
app.post('/api/backup', (req, res) => {
  try {
    const storage = require('./services/storage');
    const result = storage.createBackup();
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 列出备份文件
app.get('/api/backups', (req, res) => {
  try {
    const storage = require('./services/storage');
    res.json({ success: true, data: storage.listBackups() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 导出全部数据
app.get('/api/export-data', (req, res) => {
  try {
    const storage = require('./services/storage');
    res.json({ success: true, data: storage.exportAllData() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 导入数据（自动备份当前数据）
app.post('/api/import-data', (req, res) => {
  try {
    const storage = require('./services/storage');
    const result = storage.importAllData(req.body, { backupBeforeImport: true });
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 批量同步飞书
app.post('/api/jobs/sync-all', async (req, res) => {
  try {
    const feishu = require('./services/feishu');
    if (!feishu.isConfigured()) return res.status(400).json({ success: false, message: '飞书未配置' });
    const storage = require('./services/storage');
    const results = await feishu.syncAll(storage.getAll());
    res.json({ success: true, data: results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 健康检查接口
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    port: PORT,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// SPA fallback
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ===== 定时检测任务：每小时检查一次超 7 天未跟进记录 =====
let reminderInterval = null;

function startStaleReminderTask() {
  const feishu = require('./services/feishu');
  if (!feishu.isConfigured() || !process.env.FEISHU_RECEIVE_ID) {
    console.log('  ⏸️  未跟进提醒已关闭（飞书未配置或未设置 FEISHU_RECEIVE_ID）');
    return;
  }

  // 每小时执行一次
  reminderInterval = setInterval(async () => {
    try {
      const storage = require('./services/storage');
      const stale = storage.getStaleApplications();
      if (stale.length > 0) {
        console.log(`[定时任务] 检测到 ${stale.length} 条超 7 天未跟进记录`);
        await feishu.sendStaleReminders(stale);
      }
    } catch (err) {
      console.error('[定时任务] 未跟进提醒执行失败:', err.message);
    }
  }, 60 * 60 * 1000);

  console.log('  ⏰ 未跟进定时提醒已启动（每小时检测一次）');
}

app.listen(PORT, () => {
  const { PARSER_BUILD } = require('./services/resumeParser');
  console.log('');
  console.log('========================================');
  console.log(`  求职投递管理 Agent v3.0  [parser: ${PARSER_BUILD}]`);
  console.log(`  本地访问: http://localhost:${PORT}`);
  console.log('========================================');
  console.log('');

  const feishu = require('./services/feishu');
  if (feishu.isConfigured()) {
    console.log('  ✅ 飞书已配置，自动同步已启用');
    console.log(`  📊 绑定表格: ${feishu.BITABLE_APP_TOKEN}`);
  } else {
    console.log('  ⚠️  飞书未配置，请创建 .env 文件后重启');
  }

  startStaleReminderTask();
  console.log('');
});

// 优雅退出
process.on('SIGTERM', () => {
  if (reminderInterval) clearInterval(reminderInterval);
  process.exit(0);
});
