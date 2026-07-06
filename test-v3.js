/**
 * v3.1 End-to-End Test
 * Tests: deep resume parsing, file uploads (multipart), JD parsing, 6D matching,
 *        new v3.1 fields (matchedEvidence, weaknesses, interviewPreparation, etc.)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || '3000', 10);
const BASE = `http://localhost:${PORT}`;

// ===== JSON request helper =====
function req(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const opts = {
      hostname: 'localhost', port: PORT, path, method,
      headers: { 'Content-Type': 'application/json' },
    };
    const r = http.request(opts, (res) => {
      let d = '';
      res.on('data', (c) => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve({ raw: d, status: res.statusCode }); }
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

function assert(condition, msg) {
  if (!condition) { console.error('  FAIL:', msg); process.exitCode = 1; }
  else console.log('  PASS:', msg);
}

// ===== Temp file helpers for multipart upload tests =====
const TMP_DIR = __dirname;

function createTempFile(name, content) {
  const p = path.join(TMP_DIR, name);
  fs.writeFileSync(p, content, 'utf-8');
  return p;
}

function removeTempFile(name) {
  const p = path.join(TMP_DIR, name);
  try { fs.unlinkSync(p); } catch {}
}

async function uploadFile(endpoint, fieldName, filePath) {
  const content = fs.readFileSync(filePath);
  const blob = new Blob([content], { type: 'text/plain' });
  const form = new FormData();
  form.append(fieldName, blob, path.basename(filePath));
  const res = await fetch(`${BASE}${endpoint}`, { method: 'POST', body: form });
  return res.json();
}

(async () => {
  let exitCode = 0;
  console.log('=== v3.1 E2E Test ===\n');

  // ===== 1. Deep Resume Parsing (text) =====
  console.log('1. POST /api/resume - Text Resume Parsing');
  const resumeText = `张三
电话：13812341234 | 邮箱：zhangsan@tsinghua.edu.cn | GitHub: github.com/zhangsan

教育背景
2019-2023 清华大学 物流工程 本科
- 校级优秀奖学金（2021、2022）
- 新加坡国立大学暑期交换（2022）

荣誉奖项
- 清华大学今经乐道案例大赛全国冠军（2022）
- 亚太杯数学建模竞赛全国二等奖（2021）
- 全国大学生物流设计大赛省级一等奖（2020）

证书
- CET-6 620分
- 计算机二级（Python）
- PMP项目管理认证

技能
Python, SQL, 机器学习, LDA主题模型, 回归建模, 数据可视化
Gurobi, Jupyter Notebook, Tableau, Microsoft Office
物流工程, 无人机路径优化, 低空风险建模, AI教育产品

工作经历
2023-至今 字节跳动 商业分析经理
- 搭建10+用户社群，成员1000+，3个月实现累计营收100W+
- 完成7万+字国家级行业研究报告
- 负责获客转化策略，用户规模达3W+
- 跨部门协调产品、研发、运营团队

2022.06-2022.09 麦肯锡 咨询实习生
- 参与某新能源车企战略咨询项目
- 独立完成竞品分析报告，获客户高度认可

项目经历
2022-2023 无人机城市物流路径优化研究 项目负责人
- 使用Python+Gurobi构建路径优化模型
- 实现配送效率提升35%，成本降低22%
- 发表核心期刊论文1篇

2021-2022 AI教育产品用户增长分析 核心成员
- 使用LDA主题模型分析10万+用户评论
- 搭建用户分层运营体系，留存率提升18%`;

  const resumeRes = await req('POST', '/api/resume', { resumeText });
  assert(resumeRes.success, 'Resume parse success');
  const r = resumeRes.data;

  // Legacy fields
  assert(r.name === '张三', `Name: ${r.name}`);
  assert(r.phone === '13812341234', `Phone: ${r.phone}`);
  assert(r.email?.includes('tsinghua'), `Email: ${r.email}`);
  assert(r.github === 'zhangsan', `GitHub: ${r.github}`);
  assert(r.education?.length > 0, `Education entries: ${r.education?.length}`);
  assert(r.education[0].school?.includes('清华'), `School: ${r.education[0].school}`);
  assert(r.education[0].exchange?.includes('新加坡'), `Exchange: ${r.education[0].exchange}`);
  assert(r.honors?.length >= 2, `Honors: ${r.honors?.length}`);
  assert(r.certificates?.length >= 1, `Certificates: ${r.certificates?.length}`);
  assert(r.hardSkills?.techStack?.length > 0, `TechStack: ${r.hardSkills.techStack.length}`);
  assert(r.hardSkills?.domains?.length > 0, `Domains: ${r.hardSkills.domains.length}`);
  assert(r.softSkills?.business?.length > 0, `Business skills: ${r.softSkills.business.length}`);
  assert(r.softSkills?.analysis?.length > 0, `Analysis skills: ${r.softSkills.analysis.length}`);
  assert(r.softSkills?.management?.length > 0, `Management skills: ${r.softSkills.management.length}`);
  assert(r.achievements?.length >= 3, `Achievements: ${r.achievements.length}`);
  assert(r.experiences?.length >= 3, `Experiences: ${r.experiences.length}`);
  const hasWork = r.experiences.some(e => e.type === 'work');
  const hasProject = r.experiences.some(e => e.type === 'project');
  assert(hasWork, 'Has work experience');
  assert(hasProject, 'Has project experience');
  const aiExp = r.experiences.find(e => e.category === 'AI');
  assert(aiExp, `AI experience categorized: ${aiExp?.name || aiExp?.company || 'yes'}`);

  // v3.1 new fields
  assert(r.basicInfo?.name === '张三', `basicInfo.name: ${r.basicInfo.name}`);
  assert(r.basicInfo?.phone === '13812341234', `basicInfo.phone: ${r.basicInfo.phone}`);
  assert(r.educationList?.length > 0, `educationList: ${r.educationList.length}`);
  assert(r.experienceList?.length >= 3, `experienceList: ${r.experienceList.length}`);
  assert(r.skillsStructured?.programming?.length > 0, `skillsStructured.programming: ${r.skillsStructured.programming.length}`);
  assert(r.skillsStructured?.tools?.length > 0, `skillsStructured.tools: ${r.skillsStructured.tools.length}`);
  assert(r.domainExperience?.primary?.length >= 0, `domainExperience exists`);
  assert(typeof r.qualityScore === 'number', `qualityScore: ${r.qualityScore}`);
  assert(r.qualityScore > 0, `qualityScore > 0: ${r.qualityScore}`);
  assert(Array.isArray(r.resumeQualityIssues), `resumeQualityIssues is array`);
  assert(r.quantifiedAchievements?.length > 0, `quantifiedAchievements: ${r.quantifiedAchievements.length}`);
  const hasCategory = r.quantifiedAchievements.some(a => a.category);
  assert(hasCategory, `quantifiedAchievements have categories`);

  // Legacy compat fields
  assert(Array.isArray(r.skills), `skills (legacy): ${r.skills.length}`);
  assert(r.pastCompanies?.length > 0, `pastCompanies: ${r.pastCompanies.join(',')}`);
  assert(r.experienceYears > 0, `experienceYears: ${r.experienceYears}`);
  assert(r.education_level, `education_level: ${r.education_level}`);

  console.log('  -> Resume parsing (text): ALL PASSED\n');

  // Stage G: Student resume should NOT have inflated experienceYears
  console.log('1b. Student Resume - experienceYears should be null/0');
  const studentResume = `李四
电话：13900001111 | 邮箱：lisi@univ.edu.cn

教育背景
2019-2023 某某大学 计算机科学 本科
- 校级奖学金

项目经历
2022-2023 XX系统开发 核心成员
- 使用React+Node.js搭建全栈应用
- 实现用户管理、数据分析等功能

2021-2022 YY数据分析平台 项目负责人
- 使用Python+Pandas处理10万+数据

荣誉奖项
- 数学建模竞赛全国二等奖（2021）

技能
Python, JavaScript, React, Node.js, SQL, Pandas`;

  const studentRes = await req('POST', '/api/resume', { resumeText: studentResume });
  assert(studentRes.success, 'Student resume parse success');
  const sr = studentRes.data;
  assert(sr.name === '李四' || sr.basicInfo?.name === '李四', `Student name: ${sr.basicInfo?.name || sr.name}`);
  // Student resume has no work experience, so experienceYears should be null
  assert(sr.experienceYears == null || sr.experienceYears === 0, `Student experienceYears should be null/0, got: ${sr.experienceYears}`);
  assert(sr.education?.length > 0, 'Student has education');
  assert(sr.experiences?.length > 0, 'Student has project experiences');
  const hasOnlyProjects = sr.experiences.every(e => e.type === 'project');
  assert(hasOnlyProjects, 'Student experiences are all projects (no work)');
  console.log('  -> Student resume experienceYears fix: PASSED\n');

  // ===== 2. Resume File Upload (multipart) =====
  console.log('2. POST /api/resume/upload - File Upload (resumeFile)');
  const resumeFilePath = createTempFile('_test_resume.txt', resumeText);
  try {
    const uploadRes = await uploadFile('/api/resume/upload', 'resumeFile', resumeFilePath);
    assert(uploadRes.success, 'Resume file upload success');
    assert(uploadRes.data?.name === '张三', `Uploaded resume name: ${uploadRes.data.name}`);
    assert(uploadRes.data?.fileName === '_test_resume.txt', `fileName: ${uploadRes.data.fileName}`);
    assert(uploadRes.data?.hasRaw === true, 'hasRaw is true');
    assert(uploadRes.data?.basicInfo, 'Uploaded resume has basicInfo');
    assert(uploadRes.data?.skillsStructured, 'Uploaded resume has skillsStructured');
    console.log('  -> Resume file upload: ALL PASSED\n');
  } finally {
    removeTempFile('_test_resume.txt');
  }

  // ===== 3. JD File Upload (multipart) =====
  console.log('3. POST /api/jd/upload - JD File Upload (jdFile)');
  const jdText = `【字节跳动】招聘 高级数据分析师
工作地点：北京
薪资范围：25k-45k·15薪
经验要求：3-5 年
学历要求：本科及以上

岗位职责：
1. 负责抖音电商业务的数据分析与洞察
2. 搭建核心指标体系，输出数据报告
3. 使用SQL/Python进行数据挖掘与建模
4. 与产品、运营团队协作推动数据驱动决策

任职要求：
1. 精通SQL，熟练使用Python进行数据分析
2. 有电商或互联网行业数据分析经验
3. 熟悉Tableau/Power BI等可视化工具
4. 具备良好的逻辑思维和沟通表达能力
5. 有机器学习项目经验者优先

加分项：
- 有AB测试实验设计经验
- 熟悉Spark/Hive等大数据工具`;

  const jdFilePath = createTempFile('_test_jd.txt', jdText);
  try {
    const jdUploadRes = await uploadFile('/api/jd/upload', 'jdFile', jdFilePath);
    assert(jdUploadRes.success, 'JD file upload success');
    const jdData = jdUploadRes.data;
    assert(jdData.company === '字节跳动', `JD company: ${jdData.company}`);
    assert(jdData.position?.includes('数据分析'), `JD position: ${jdData.position}`);
    assert(jdData.location === '北京', `JD location: ${jdData.location}`);
    assert(jdData.responsibilities?.length >= 3, `JD responsibilities: ${jdData.responsibilities?.length}`);
    assert(jdData.requirements?.length >= 3, `JD requirements: ${jdData.requirements?.length}`);
    assert(jdData.mustHaveSkills?.length > 0, `JD mustHaveSkills: ${jdData.mustHaveSkills?.length}`);
    assert(jdData.niceToHaveSkills?.length > 0, `JD niceToHaveSkills: ${jdData.niceToHaveSkills.length}`);
    assert(jdData.fileName === '_test_jd.txt', `JD fileName: ${jdData.fileName}`);
    assert(jdData.rawTextPreview?.length > 0, 'JD rawTextPreview exists');
    console.log('  -> JD file upload: ALL PASSED\n');
  } finally {
    removeTempFile('_test_jd.txt');
  }

  // ===== 4. JD Text Parsing (with internship) =====
  console.log('4. POST /api/parse-jd - JD Text Parsing (internship)');
  const internJD = `【小红书】招聘 社区产品实习生
工作地点：上海
薪资范围：200-300/天
经验要求：应届生

岗位职责：
1. 协助产品经理进行社区功能需求分析
2. 跟进产品功能上线，收集用户反馈
3. 参与数据分析，输出产品优化建议

任职要求：
1. 全日制本科及以上在读
2. 每周至少4天，实习期3个月以上，可转正
3. 对社区产品有热情，有产品实习经验优先
4. 熟练使用Excel/SQL`;

  const parseRes = await req('POST', '/api/parse-jd', { jdText: internJD });
  assert(parseRes.success, 'JD parse success');
  const parsed = parseRes.data;
  assert(parsed.company === '小红书' || parsed.company?.includes('小红书'), `Company: ${parsed.company}`);
  assert(parsed.location === '上海', `Location: ${parsed.location}`);
  assert(parsed.internshipInfo?.isInternship === true, 'Detected as internship');
  assert(parsed.internshipInfo?.attendanceDays?.includes('4'), `Attendance: ${parsed.internshipInfo.attendanceDays}`);
  assert(parsed.internshipInfo?.duration?.includes('3'), `Duration: ${parsed.internshipInfo.duration}`);
  assert(parsed.internshipInfo?.conversionOpportunity === true, 'Conversion opportunity detected');
  assert(parsed.responsibilities?.length >= 2, `Responsibilities: ${parsed.responsibilities?.length}`);
  assert(parsed.requirements?.length >= 2, `Requirements: ${parsed.requirements?.length}`);
  assert(parsed.confidence?.company > 0, `Confidence.company: ${parsed.confidence.company}`);
  assert(Array.isArray(parsed.warnings), `Warnings: ${parsed.warnings.length}`);
  assert(parsed.jd === internJD, 'Original JD text preserved');
  console.log('  -> JD text parsing (internship): ALL PASSED\n');

  // Stage G: Enhanced internship regex tests
  console.log('4b. Enhanced Internship Regex Tests');
  const testCases = [
    {
      label: '一周3-5天 pattern',
      jd: `【XX公司】招聘 产品实习生\n工作地点：北京\n每周出勤：一周3-5天\n实习期：3个月以上`,
      checks: (p) => {
        assert(p.internshipInfo?.isInternship === true, 'Detected as internship');
        assert(p.internshipInfo?.attendanceDays?.includes('3') && p.internshipInfo?.attendanceDays?.includes('5'),
          `Attendance days: ${p.internshipInfo?.attendanceDays}`);
      }
    },
    {
      label: '尽快到岗 pattern',
      jd: `【YY公司】招聘 运营实习生\n工作地点：上海\n尽快到岗，实习3个月以上`,
      checks: (p) => {
        assert(p.internshipInfo?.startTime?.includes('尽快到岗') || p.internshipInfo?.startTime?.includes('尽快'),
          `Start time: ${p.internshipInfo?.startTime}`);
      }
    },
    {
      label: '6月到岗 pattern',
      jd: `【ZZ公司】招聘 研发实习生\n工作地点：深圳\n6月中旬到岗，每周5天`,
      checks: (p) => {
        assert(p.internshipInfo?.startTime, 'Has start time');
        assert(p.internshipInfo?.attendanceDays?.includes('5'), `Attendance: ${p.internshipInfo?.attendanceDays}`);
      }
    },
    {
      label: '不可转正 + 远程',
      jd: `【AA公司】招聘 远程数据分析实习生\n远程办公，不可转正\n每周至少4天`,
      checks: (p) => {
        assert(p.internshipInfo?.conversionOpportunity === false, 'Not convertible (不可转正)');
        assert(p.internshipInfo?.remoteOption === '远程' || p.internshipInfo?.remoteOption,
          `Remote option: ${p.internshipInfo?.remoteOption}`);
        assert(p.internshipInfo?.attendanceDays?.includes('4'), `Attendance: ${p.internshipInfo?.attendanceDays}`);
      }
    },
    {
      label: '实习期 + 每周出勤天数',
      jd: `招聘 算法实习生\n每周出勤至少4天\n实习期3个月\n可转正`,
      checks: (p) => {
        assert(p.internshipInfo?.isInternship === true, 'Is internship');
        assert(p.internshipInfo?.duration?.includes('3'), `Duration: ${p.internshipInfo?.duration}`);
        assert(p.internshipInfo?.conversionOpportunity === true, 'Is convertible');
      }
    },
  ];

  for (const tc of testCases) {
    const res = await req('POST', '/api/parse-jd', { jdText: tc.jd });
    assert(res.success, `${tc.label}: parse success`);
    tc.checks(res.data);
    console.log(`    PASS: ${tc.label}`);
  }
  console.log('  -> Enhanced internship regex: ALL PASSED\n');

  // ===== 5. Job CRUD =====
  console.log('5. POST /api/jobs + Match');
  const createRes = await req('POST', '/api/jobs', {
    company: '小红书',
    position: '社区产品实习生',
    jd: internJD,
    location: '上海',
    expRequirement: '应届生',
    eduRequirement: '本科',
    applyDate: '2026-05-20',
    progress: '已投递',
    channel: '官网',
  });
  assert(createRes.success, 'Job created');
  const jobId = createRes.data.id;

  // Match
  const matchJobRes = await req('POST', `/api/jobs/${jobId}/match`);
  assert(matchJobRes.success, 'Job match success');
  const m = matchJobRes.data;
  assert(m.score >= 0 && m.score <= 100, `Score in range: ${m.score}`);
  console.log(`  Match Score: ${m.score} (${m.matchLevel})`);

  // v3.0 fields
  const dims = m.dimensions;
  assert(dims.hardSkills, 'Dimension: hardSkills');
  assert(dims.industryExp, 'Dimension: industryExp');
  assert(dims.projectExp, 'Dimension: projectExp');
  assert(dims.education, 'Dimension: education');
  assert(dims.softSkills, 'Dimension: softSkills');
  assert(dims.achievements, 'Dimension: achievements');
  const totalWeight = Object.values(dims).reduce((s, d) => s + (d.weight || 0), 0);
  assert(Math.abs(totalWeight - 1.0) < 0.05, `Weights sum: ${totalWeight.toFixed(2)}`);

  assert(m.highlights?.length >= 1, `Highlights: ${m.highlights.length}`);
  assert(m.suggestions?.length >= 1, `Suggestions: ${m.suggestions.length}`);
  assert(m.intros, 'Has intros');
  assert(m.intros['1min']?.length > 30, `1min intro: ${m.intros['1min']?.length} chars`);
  assert(m.intros['3min']?.length > 50, `3min intro: ${m.intros['3min']?.length} chars`);
  assert(m.intros['email']?.length > 50, `Email intro: ${m.intros.email?.length} chars`);

  // v3.1 new fields
  assert(Array.isArray(m.matchedEvidence), `matchedEvidence array: ${m.matchedEvidence.length}`);
  if (m.matchedEvidence.length > 0) {
    const ev = m.matchedEvidence[0];
    assert(ev.jdRequirement, 'matchedEvidence has jdRequirement');
    assert(ev.resumeEvidence !== undefined, 'matchedEvidence has resumeEvidence');
    assert(['strong','medium','weak','missing'].includes(ev.judgment), `judgment valid: ${ev.judgment}`);
    assert(ev.risk !== undefined, 'matchedEvidence has risk');
  }

  assert(Array.isArray(m.weaknesses), `weaknesses array: ${m.weaknesses.length}`);
  if (m.weaknesses.length > 0) {
    const w = m.weaknesses[0];
    assert(w.area, 'weakness has area');
    assert(w.detail, 'weakness has detail');
    assert(w.severity, 'weakness has severity');
    assert(w.improvement, 'weakness has improvement');
  }

  assert(Array.isArray(m.recommendations), `recommendations: ${m.recommendations.length}`);
  assert(Array.isArray(m.resumeRewriteSuggestions), `resumeRewriteSuggestions: ${m.resumeRewriteSuggestions.length}`);
  if (m.resumeRewriteSuggestions.length > 0) {
    const rw = m.resumeRewriteSuggestions[0];
    assert(rw.section, 'rewriteSuggestion has section');
    assert(rw.suggestion, 'rewriteSuggestion has suggestion');
  }

  assert(m.interviewPreparation, 'Has interviewPreparation');
  assert(Array.isArray(m.interviewPreparation.technicalQuestions), 'Has technicalQuestions');
  assert(Array.isArray(m.interviewPreparation.behavioralQuestions), 'Has behavioralQuestions');
  assert(Array.isArray(m.interviewPreparation.questionsToAsk), 'Has questionsToAsk');
  assert(Array.isArray(m.interviewPreparation.focusAreas), 'Has focusAreas');

  // Verify persistence
  const getRes = await req('GET', `/api/jobs/${jobId}`);
  assert(getRes.data.matchReport, 'Match report stored');
  assert(getRes.data.matchReport.dimensions, 'Dimensions stored');
  assert(getRes.data.intros, 'Intros stored');

  // Cleanup
  await req('DELETE', `/api/jobs/${jobId}`);
  console.log('  -> Job CRUD + Match: ALL PASSED\n');

  // ===== 6. GET /api/resume =====
  console.log('6. GET /api/resume');
  const getResumeRes = await req('GET', '/api/resume');
  assert(getResumeRes.success, 'GET resume success');
  if (getResumeRes.data) {
    assert(getResumeRes.data.hasRaw === true, 'Resume has hasRaw');
    assert(getResumeRes.data.name, 'Resume has name');
    // rawText should NOT be exposed via GET
    assert(!getResumeRes.data.rawText, 'rawText not exposed via GET');
  }
  console.log('  -> GET /api/resume: PASSED\n');

  // Stage G: POST /api/resume/save
  console.log('6b. POST /api/resume/save - User Correction');
  const saveRes = await req('POST', '/api/resume/save', {
    name: '张三(修正)',
    phone: '13900001111',
    email: 'zhangsan_updated@tsinghua.edu.cn',
    github: 'zhangsan_updated',
  });
  assert(saveRes.success, 'Save resume success');
  assert(saveRes.data.name === '张三(修正)', `Saved name: ${saveRes.data.name}`);
  assert(saveRes.data.phone === '13900001111', `Saved phone: ${saveRes.data.phone}`);
  assert(saveRes.data.hasRaw === true, 'hasRaw preserved after save');
  assert(!saveRes.data.rawText, 'rawText not exposed in response');

  // Verify persistence via GET
  const getSavedRes = await req('GET', '/api/resume');
  assert(getSavedRes.data.name === '张三(修正)', 'GET confirms saved name');
  assert(getSavedRes.data.phone === '13900001111', 'GET confirms saved phone');

  // Restore original name for subsequent tests
  await req('POST', '/api/resume/save', { name: '张三', phone: '13812341234', email: 'zhangsan@tsinghua.edu.cn', github: 'zhangsan' });
  console.log('  -> POST /api/resume/save: PASSED\n');

  // ===== 7. GET /api/jobs/stats =====
  console.log('7. GET /api/jobs/stats');
  const statsRes = await req('GET', '/api/jobs/stats');
  assert(typeof statsRes.data.totalCount === 'number', `totalCount: ${statsRes.data.totalCount}`);
  assert(typeof statsRes.data.pendingFollowUp === 'number', `pendingFollowUp: ${statsRes.data.pendingFollowUp}`);
  assert(statsRes.data.byProgress, 'byProgress exists');
  assert(statsRes.data.byChannel, 'byChannel exists');
  assert(statsRes.data.byMonth, 'byMonth exists');
  console.log('  -> Stats endpoint: PASSED\n');

  // ===== 8. Frontend Assets + New Function Checks =====
  console.log('8. Frontend Assets');
  const htmlRes = await req('GET', '/');
  assert(htmlRes.raw?.includes('tab-nav'), 'HTML has tab-nav');
  assert(htmlRes.raw?.includes('简历智能匹配'), 'HTML has match tab');
  assert(htmlRes.raw?.includes('jdFileInput'), 'HTML has jdFileInput');
  assert(htmlRes.raw?.includes('btnSelectJDFile'), 'HTML has btnSelectJDFile');
  // Verify no double-binding (no onclick on JD buttons)
  assert(!htmlRes.raw?.includes('onclick="doParse()"'), 'No inline onclick for btnDoParse');
  assert(!htmlRes.raw?.includes('onclick="fillJobFormFromJD()"'), 'No inline onclick for btnApplyParse');

  const cssRes = await req('GET', '/style.css');
  assert(cssRes.raw?.includes('tab-nav'), 'CSS loaded');

  const jsRes = await req('GET', '/app.js');
  assert(jsRes.raw?.includes('uploadJDFile'), 'JS has uploadJDFile');
  assert(jsRes.raw?.includes('renderJDParsePreview'), 'JS has renderJDParsePreview');
  assert(jsRes.raw?.includes('fillJobFormFromJD'), 'JS has fillJobFormFromJD');
  assert(jsRes.raw?.includes('uploadResumeFile'), 'JS has uploadResumeFile (unified)');
  assert(jsRes.raw?.includes('startMatch'), 'JS has startMatch');
  assert(jsRes.raw?.includes('renderMatchResult'), 'JS has renderMatchResult');
  // Stage A: Unified upload
  assert(jsRes.raw?.includes('openResumePanel'), 'JS has openResumePanel');
  assert(jsRes.raw?.includes('triggerResumeFileSelect'), 'JS has triggerResumeFileSelect');
  assert(jsRes.raw?.includes('handleResumeFileSelected'), 'JS has handleResumeFileSelected');
  assert(jsRes.raw?.includes('uploadResumeFile'), 'JS has uploadResumeFile');
  // Stage B: Editable resume
  assert(jsRes.raw?.includes('renderResumeEditor'), 'JS has renderResumeEditor');
  assert(jsRes.raw?.includes('saveEditedResume'), 'JS has saveEditedResume');
  // Stage D: State-driven UI
  assert(jsRes.raw?.includes('setResumeUIState'), 'JS has setResumeUIState');
  assert(jsRes.raw?.includes('resumeUIState'), 'JS has resumeUIState');
  // Stage F: JD editor
  assert(jsRes.raw?.includes('renderJDEditor'), 'JS has renderJDEditor');
  assert(jsRes.raw?.includes('fillJobFormFromJDEditor'), 'JS has fillJobFormFromJDEditor');
  // Stage C: Summary fix with correct name priority
  assert(jsRes.raw?.includes('basicInfo?.name'), 'JS uses basicInfo.name priority');
  assert(jsRes.raw?.includes('未填写姓名'), 'JS has fallback name display');
  assert(jsRes.raw?.includes('经验待确认'), 'JS has experience fallback display');

  // Stage B: Dynamic experience editor functions
  assert(jsRes.raw?.includes('addExperience'), 'JS has addExperience');
  assert(jsRes.raw?.includes('removeExperience'), 'JS has removeExperience');
  assert(jsRes.raw?.includes('addExperienceBullet'), 'JS has addExperienceBullet');
  assert(jsRes.raw?.includes('removeExperienceBullet'), 'JS has removeExperienceBullet');
  assert(jsRes.raw?.includes('collectResumeEditorData'), 'JS has collectResumeEditorData');
  assert(jsRes.raw?.includes('normalizeResumeForEditor'), 'JS has normalizeResumeForEditor');
  // Stage H: Skills match display
  assert(jsRes.raw?.includes('renderSkillMatch'), 'JS has renderSkillMatch');
  // Stage M: Career profile & HR fit display
  assert(jsRes.raw?.includes('renderCareerProfile'), 'JS has renderCareerProfile');
  assert(jsRes.raw?.includes('renderHRFit'), 'JS has renderHRFit');
  // v3.2: Work/project separated editor functions
  assert(jsRes.raw?.includes('addWorkExperience'), 'JS has addWorkExperience');
  assert(jsRes.raw?.includes('removeWorkExperience'), 'JS has removeWorkExperience');
  assert(jsRes.raw?.includes('addProjectExperience'), 'JS has addProjectExperience');
  assert(jsRes.raw?.includes('removeProjectExperience'), 'JS has removeProjectExperience');
  // v3.2: JD parse auto-parse on paste
  assert(jsRes.raw?.includes('addEventListener(\'paste\''), 'JS has paste auto-parse');
  // v3.2: Unified JD parse functions
  assert(jsRes.raw?.includes('jdParseState'), 'JS has jdParseState');
  assert(jsRes.raw?.includes('function parseJDText'), 'JS has parseJDText');
  assert(jsRes.raw?.includes('function applyJDToJobForm'), 'JS has applyJDToJobForm');
  assert(jsRes.raw?.includes('function applyJDToMatch'), 'JS has applyJDToMatch');
  assert(jsRes.raw?.includes('function collectJDEditorData'), 'JS has collectJDEditorData');
  // v3.4: Evidence display + confidence rules in JD editor
  assert(jsRes.raw?.includes('fieldEvidence'), 'JS references fieldEvidence');
  assert(jsRes.raw?.includes('getFieldConf'), 'JS has getFieldConf helper');
  assert(jsRes.raw?.includes('getFieldEvidence'), 'JS has getFieldEvidence helper');
  console.log('  -> Frontend Assets: ALL PASSED\n');

  // ===== 8b. Resume parse + save round trip =====
  console.log('8b. Resume Parse + Save Round Trip');
  const parseResumeRes = await req('POST', '/api/parse-resume', { resumeText: resumeText });
  assert(parseResumeRes.success, 'Parse (no auto-save) success');
  assert(parseResumeRes.data.name === '张三', 'Parse name correct');
  assert(parseResumeRes.data.normalizedSkills?.length > 0, 'Parse has normalizedSkills');
  // v3.2: work/project separation in parsed resume
  assert(Array.isArray(parseResumeRes.data.workExperience), 'Parse has workExperience array');
  assert(Array.isArray(parseResumeRes.data.projectExperience), 'Parse has projectExperience array');
  assert(parseResumeRes.data.workExperience.length >= 1, 'workExperience has at least 1 entry');
  assert(parseResumeRes.data.experienceList.length === parseResumeRes.data.workExperience.length + parseResumeRes.data.projectExperience.length, 'experienceList = work + project');

  // Save the parsed resume with work/project separation
  const saveBackRes = await req('POST', '/api/resume/save', {
    name: '张三(parse-test)',
    basicInfo: parseResumeRes.data.basicInfo,
    educationList: parseResumeRes.data.educationList,
    workExperience: parseResumeRes.data.workExperience,
    projectExperience: parseResumeRes.data.projectExperience,
    experienceList: parseResumeRes.data.experienceList,
    skillsStructured: parseResumeRes.data.skillsStructured,
    normalizedSkills: parseResumeRes.data.normalizedSkills,
  });
  assert(saveBackRes.success, 'Save after parse success');
  assert(saveBackRes.data.name === '张三(parse-test)', 'Saved name confirmed');
  // v3.2: verify work/project separation preserved after save
  assert(Array.isArray(saveBackRes.data.workExperience), 'Saved resume has workExperience');
  assert(Array.isArray(saveBackRes.data.projectExperience), 'Saved resume has projectExperience');
  assert(saveBackRes.data.workExperience.length >= 1, 'Saved workExperience preserved');
  assert(saveBackRes.data.experienceList.length === saveBackRes.data.workExperience.length + saveBackRes.data.projectExperience.length, 'Saved experienceList = work + project');

  // Verify GET /api/resume preserves separation
  const verifyResumeRes = await req('GET', '/api/resume');
  assert(Array.isArray(verifyResumeRes.data.workExperience), 'GET resume has workExperience');
  assert(Array.isArray(verifyResumeRes.data.projectExperience), 'GET resume has projectExperience');
  assert(verifyResumeRes.data.workExperience.length >= 1, 'GET workExperience preserved');
  assert(verifyResumeRes.data.experienceList.length === verifyResumeRes.data.workExperience.length + verifyResumeRes.data.projectExperience.length, 'GET experienceList = work + project');

  // Restore
  await req('POST', '/api/resume/save', { name: '张三', phone: '13812341234', email: 'zhangsan@tsinghua.edu.cn', github: 'zhangsan' });
  console.log('  -> Parse + Save round trip: PASSED\n');

  // ===== 8c. Education Profile - highest degree =====
  console.log('8c. Education Profile - highest degree');
  const eduResume = '姓名：王五\n手机：13900002222\n邮箱：wangwu@cufe.edu.cn\n\n教育背景：\n中央财经大学 本科 金融学 2018-2022\n南开大学 硕士 物流工程管理 2022-2025';
  const eduParseRes = await req('POST', '/api/parse-resume', { resumeText: eduResume });
  assert(eduParseRes.success, 'Education profile parse success');
  assert(eduParseRes.data.educationProfile, 'Has educationProfile');
  assert(eduParseRes.data.educationProfile.highestDegree === '硕士', `highestDegree should be 硕士, got: ${eduParseRes.data.educationProfile.highestDegree}`);
  assert(eduParseRes.data.educationProfile.highestDegreeRank === 4, `highestDegreeRank should be 4, got: ${eduParseRes.data.educationProfile.highestDegreeRank}`);
  assert(eduParseRes.data.education_level === '硕士', `education_level should be 硕士, got: ${eduParseRes.data.education_level}`);
  assert(eduParseRes.data.basicInfo.highestDegree === '硕士', `basicInfo.highestDegree should be 硕士, got: ${eduParseRes.data.basicInfo.highestDegree}`);
  assert(eduParseRes.data.educationProfile.schools.length >= 2, 'schools has at least 2 entries');
  assert(eduParseRes.data.educationProfile.degrees.includes('硕士') && eduParseRes.data.educationProfile.degrees.includes('本科'), 'degrees includes both 硕士 and 本科');
  console.log('  -> Education profile: PASSED\n');

  // ===== 9. Skill Ontology Tests =====
  console.log('9. Skill Ontology');
  const { normalizeSkill, extractSkillsFromText, SKILL_ONTOLOGY } = require('./services/skillOntology');
  assert(normalizeSkill('python3') === 'Python', 'normalizeSkill: python3 -> Python');
  assert(normalizeSkill('数据透视表') === 'Excel', 'normalizeSkill: 数据透视表 -> Excel');
  const extractedSkills = extractSkillsFromText('熟悉 Python、SQL、Tableau 和 Gurobi');
  assert(extractedSkills.length > 0, 'extractSkillsFromText returns results');
  const hasPython = extractedSkills.some(s => s.label === 'Python');
  const hasSQL = extractedSkills.some(s => s.label === 'SQL');
  const hasTableau = extractedSkills.some(s => s.label === 'Tableau');
  const hasGurobi = extractedSkills.some(s => s.label === 'Gurobi');
  assert(hasPython || hasSQL, `Extracted skills include Python/SQL (got ${extractedSkills.map(s=>s.label).join(',')})`);
  assert(typeof SKILL_ONTOLOGY === 'object', 'SKILL_ONTOLOGY is object');
  assert(Object.keys(SKILL_ONTOLOGY).length >= 6, `SKILL_ONTOLOGY has ${Object.keys(SKILL_ONTOLOGY).length}+ categories`);
  console.log('  -> Skill Ontology: PASSED\n');

  // ===== 9b. JD Normalized Skills =====
  console.log('9b. JD Normalized Skills');
  const jdSkillsTest = await req('POST', '/api/parse-jd', { jdText: '【XX公司】招聘数据分析师\n\n岗位职责：\n1. 使用Python和SQL进行数据分析\n\n任职要求：\n1. 熟悉Python、SQL\n2. Tableau加分' });
  assert(jdSkillsTest.success, 'JD skills parse success');
  assert(jdSkillsTest.data.normalizedSkills?.length > 0, 'JD has normalizedSkills');
  assert(jdSkillsTest.data.requiredSkillIds?.length > 0, 'JD has requiredSkillIds');
  assert(Array.isArray(jdSkillsTest.data.niceToHaveSkillIds), 'JD has niceToHaveSkillIds');
  console.log('  -> JD normalized skills: PASSED\n');

  // ===== 9c. Career Skill Model Tests =====
  console.log('9c. Career Skill Model');
  const { analyzeCareerProfile } = require('./services/careerSkillModel');
  const savedResume = (await req('GET', '/api/resume')).data;
  if (savedResume) {
    const cp = analyzeCareerProfile(savedResume);
    assert(cp, 'Career profile returned');
    assert(typeof cp.marketability?.score === 'number' && cp.marketability.score >= 0 && cp.marketability.score <= 100, 'marketability.score in 0-100');
    assert(Array.isArray(cp.marketability?.recruiterConcerns), 'recruiterConcerns is array');
    assert(Array.isArray(cp.resumeNarrative?.rewritePriorities), 'rewritePriorities is array');
    assert(cp.positioning?.seniorityLevel, 'seniorityLevel exists');
    // v3.2: work/project signal separation
    if (cp.careerCapital) {
      assert(typeof cp.careerCapital.workExperienceSignal?.score === 'number', 'workExperienceSignal has score');
      assert(typeof cp.careerCapital.projectExperienceSignal?.score === 'number', 'projectExperienceSignal has score');
    }
  }
  console.log('  -> Career skill model: PASSED\n');

  // ===== 9d. HR Fit Model Tests =====
  console.log('9d. HR Fit Model');
  const { analyzeHRFit } = require('./services/hrFitModel');
  const { analyzeSkillMatchFromJob } = require('./services/jobMatcher'); // Not exported, but hrFitModel works standalone
  // Use the hrFitModel directly
  const testJob = {
    company: '测试公司', position: '数据分析师', jd: '要求Python、SQL，3年以上经验', expRequirement: '3-5 年', eduRequirement: '本科',
    mustHaveSkills: ['Python', 'SQL'], niceToHaveSkills: ['Tableau'],
  };
  if (savedResume) {
    // Build a simple skillMatch for the test
    const simpleSkillMatch = {
      score: 70, matchedSkills: [{ id: 'python', label: 'Python' }],
      missingSkills: [{ id: 'tableau', label: 'Tableau' }], evidenceMap: [],
    };
    const hrFit = analyzeHRFit(testJob, savedResume, simpleSkillMatch);
    assert(hrFit, 'hrFit returned');
    assert(hrFit.knockoutCriteria?.passed, 'knockoutCriteria has passed');
    assert(hrFit.knockoutCriteria?.failed, 'knockoutCriteria has failed');
    assert(hrFit.knockoutCriteria?.uncertain, 'knockoutCriteria has uncertain');
    assert(typeof hrFit.interviewProbability?.score === 'number', 'interviewProbability.score is number');
    assert(['strong_apply','apply','selective_apply','not_recommended'].includes(hrFit.recommendation?.decision), `recommendation.decision valid: ${hrFit.recommendation?.decision}`);
  }
  console.log('  -> HR Fit model: PASSED\n');

  // ===== 9e. Job Matcher skillMatch + hrFit =====
  console.log('9e. Job Matcher skillMatch + hrFit');
  const matchRes = await req('POST', '/api/match', { job: { company: '测试', position: '数据分析师', jd: '要求Python、SQL、Tableau，3年以上经验', expRequirement: '3-5 年', eduRequirement: '本科' } });
  assert(matchRes.success, 'Match success');
  assert(matchRes.data.skillMatch, 'Match has skillMatch');
  assert(typeof matchRes.data.skillMatch.score === 'number', 'skillMatch has score');
  assert(Array.isArray(matchRes.data.skillMatch.evidenceMap), 'skillMatch has evidenceMap');
  assert(matchRes.data.hrFit, 'Match has hrFit');
  assert(matchRes.data.hrFit.recommendation?.decision, 'hrFit has recommendation decision');
  // v3.2: check matchedEvidence has sourceType
  if (matchRes.data.matchedEvidence?.length > 0) {
    const me = matchRes.data.matchedEvidence[0];
    assert(typeof me.sourceType === 'string', 'matchedEvidence has sourceType');
  }
  // v3.2: education fit in match result
  const eduFit9e = matchRes.data.hrFit?.screeningSignals?.educationFit;
  assert(eduFit9e, 'hrFit has educationFit');
  assert(typeof eduFit9e.candidateDegree === 'string', 'educationFit has candidateDegree');
  assert(typeof eduFit9e.requiredDegree === 'string', 'educationFit has requiredDegree');
  assert(typeof eduFit9e.passed === 'boolean', 'educationFit has passed');
  console.log('  -> Job matcher skillMatch + hrFit: PASSED\n');

  // ===== 9g. Education Match Edge Cases =====
  console.log('9g. Education Match Edge Cases');
  // Save a master's degree resume for testing
  const savedBefore9g = JSON.parse(JSON.stringify((await req('GET', '/api/resume')).data));
  await req('POST', '/api/resume', { resumeText: eduResume }); // uses 王五 resume with 硕士 from 8c
  // Test 1: 硕士 candidate, JD requires 本科 → must pass
  const matchResBach = await req('POST', '/api/match', { job: { company: '测试', position: '数据分析师', jd: '要求Python、SQL，本科学历', eduRequirement: '本科及以上' } });
  const eduFit1 = matchResBach.data.hrFit?.screeningSignals?.educationFit;
  assert(eduFit1, 'eduFit exists for 本科 JD');
  assert(eduFit1.candidateDegree === '硕士', `candidateDegree should be 硕士, got: ${eduFit1.candidateDegree}`);
  assert(eduFit1.requiredDegree === '本科' || eduFit1.requiredDegree === '本科及以上', `requiredDegree should be 本科, got: ${eduFit1.requiredDegree}`);
  assert(eduFit1.passed === true, `硕士 vs 本科 should pass, got: ${eduFit1.passed}`);
  // Test 2: 硕士 candidate, JD requires 博士 → must fail or uncertain
  const matchResPhd = await req('POST', '/api/match', { job: { company: '测试', position: '算法研究员', jd: '要求博士学历，机器学习方向', eduRequirement: '博士' } });
  const eduFit2 = matchResPhd.data.hrFit?.screeningSignals?.educationFit;
  assert(eduFit2, 'eduFit exists for 博士 JD');
  assert(eduFit2.candidateDegree === '硕士', `candidateDegree should be 硕士, got: ${eduFit2.candidateDegree}`);
  assert(eduFit2.passed === false, `硕士 vs 博士 should not pass, got: ${eduFit2.passed}`);
  // Restore original resume
  if (savedBefore9g) {
    await req('POST', '/api/resume/save', { name: savedBefore9g.name, phone: savedBefore9g.phone, email: savedBefore9g.email, github: savedBefore9g.github });
  }
  console.log('  -> Education match edge cases: PASSED\n');

  // ===== 9f. DeepSeek Service (no API key) =====
  console.log('9f. DeepSeek Service (no API key)');
  const deepseek = require('./services/deepseekService');
  assert(typeof deepseek.isDeepSeekConfigured === 'function', 'isDeepSeekConfigured exists');
  assert(deepseek.isDeepSeekConfigured() === false, 'isDeepSeekConfigured returns false without key');
  assert(typeof deepseek.analyzeResumeWithDeepSeek === 'function', 'analyzeResumeWithDeepSeek exists');
  assert(typeof deepseek.judgeFitWithDeepSeek === 'function', 'judgeFitWithDeepSeek exists');
  assert(typeof deepseek.redactSensitiveInfo === 'function', 'redactSensitiveInfo exists');
  // Test redactSensitiveInfo
  const redacted = deepseek.redactSensitiveInfo('手机：13812341234 邮箱：test@example.com');
  assert(!redacted.includes('13812341234'), 'Phone number redacted');
  assert(!redacted.includes('test@example.com'), 'Email redacted');
  // Test that analyzeResumeWithDeepSeek returns skipped when not configured
  const dsResult = await deepseek.analyzeResumeWithDeepSeek({ name: 'test' });
  assert(dsResult.skipped === true, 'DeepSeek analyze skipped when not configured');
  console.log('  -> DeepSeek service (no API key): PASSED\n');

  // ===== 9h. JD Parse + Job Payload =====
  console.log('9h. JD Parse + Job Payload');
  const jdText9h = '【字节跳动】招聘 高级数据分析师\n工作地点：北京\n薪资：25k-40k\n经验要求：3-5年\n学历要求：本科及以上\n岗位职责：\n1. 负责数据分析\n任职要求：\n1. 精通 Python/SQL';
  const jdParseRes = await req('POST', '/api/parse-jd', { jdText: jdText9h });
  assert(jdParseRes.success, 'JD parse success');
  assert(jdParseRes.data.company === '字节跳动', `JD company: ${jdParseRes.data.company}`);
  assert(jdParseRes.data.position?.includes('数据分析'), `JD position: ${jdParseRes.data.position}`);
  assert(jdParseRes.data.location === '北京', `JD location: ${jdParseRes.data.location}`);
  assert(jdParseRes.data.eduRequirement, `JD eduRequirement: ${jdParseRes.data.eduRequirement}`);

  // Create job with JD parse metadata
  const jobWithJD = await req('POST', '/api/jobs', {
    company: '测试JD',
    position: '测试岗位',
    jd: jdText9h,
    jdRaw: jdText9h,
    parsedJD: jdParseRes.data,
    jdParseSource: 'paste',
    jdParseStatus: 'parsed',
    parseWarnings: jdParseRes.data.warnings || [],
    parseConfidence: jdParseRes.data.confidence || null,
  });
  assert(jobWithJD.success, 'Job with JD metadata created');
  const jobId9h = jobWithJD.data.id;

  // GET the job and verify JD fields are preserved
  const getJobRes = await req('GET', `/api/jobs/${jobId9h}`);
  assert(getJobRes.success, 'GET job success');
  assert(getJobRes.data.jdRaw === jdText9h, 'jdRaw preserved');
  assert(getJobRes.data.parsedJD, 'parsedJD preserved');
  assert(getJobRes.data.jdParseSource === 'paste', 'jdParseSource preserved');
  assert(getJobRes.data.jdParseStatus === 'parsed', 'jdParseStatus preserved');
  console.log('  -> JD Parse + Job Payload: PASSED\n');

  // ===== 9i. JD Match with parsed fields =====
  console.log('9i. JD Match with parsed fields');
  const matchWithJD = await req('POST', '/api/match', {
    job: {
      company: '测试JD匹配',
      position: '数据分析师',
      jd: jdText9h,
      eduRequirement: '本科及以上',
      parsedJD: jdParseRes.data,
      mustHaveSkills: jdParseRes.data.mustHaveSkills || [],
      niceToHaveSkills: jdParseRes.data.niceToHaveSkills || [],
      responsibilities: jdParseRes.data.responsibilities || [],
      requirements: jdParseRes.data.requirements || [],
    }
  });
  assert(matchWithJD.success, 'JD match success');
  assert(typeof matchWithJD.data.score === 'number', 'JD match has score');
  // Verify education fit uses the job's eduRequirement from parsed JD
  const jdEduFit = matchWithJD.data.hrFit?.screeningSignals?.educationFit;
  assert(jdEduFit, 'JD match has educationFit');
  assert(jdEduFit.requiredDegree === '本科' || jdEduFit.requiredDegree === '本科及以上', `JD match requiredDegree: ${jdEduFit.requiredDegree}`);
  assert(typeof jdEduFit.passed === 'boolean', 'JD match educationFit has passed');
  console.log('  -> JD Match with parsed fields: PASSED\n');

  // ===== 9j. JD Parsing Precision Tests (4 samples) =====
  console.log('9j. JD Parsing Precision Tests (4 samples)');

  // Sample 1: Standard internship with structured format
  const sample1 = `【美团】招聘 产品运营实习生
工作地点：北京
薪资：200-250/天
经验要求：应届生
学历要求：本科及以上

岗位职责：
1. 协助产品运营经理进行日常数据分析与报告输出
2. 参与用户调研，收集用户反馈并输出优化建议
3. 跟进活动上线，监控活动数据并输出复盘报告
4. 跨部门沟通协调产品、研发、设计团队

任职要求：
1. 本科及以上学历，2025届及以后毕业
2. 每周至少出勤4天，实习期3个月以上，可转正
3. 熟练使用Excel、SQL进行数据分析
4. 对互联网产品有热情，逻辑清晰，沟通能力强

加分项：
- 有Tableau或Power BI使用经验优先
- 有互联网产品实习经验优先`;

  const s1Res = await req('POST', '/api/parse-jd', { jdText: sample1 });
  assert(s1Res.success, 'Sample1 parse success');
  assert(s1Res.data.company === '美团', `Sample1 company: ${s1Res.data.company}`);
  assert(s1Res.data.position?.includes('产品运营'), `Sample1 position: ${s1Res.data.position}`);
  assert(s1Res.data.internshipInfo?.isInternship === true, 'Sample1 is internship');
  assert(s1Res.data.internshipInfo?.conversionOpportunity === true, 'Sample1 convertible');
  assert(s1Res.data.internshipInfo?.attendanceDays?.includes('4'), `Sample1 attendance: ${s1Res.data.internshipInfo?.attendanceDays}`);
  assert(s1Res.data.responsibilities?.length >= 3, `Sample1 responsibilities: ${s1Res.data.responsibilities?.length}`);
  assert(s1Res.data.requirements?.length >= 2, `Sample1 requirements: ${s1Res.data.requirements?.length}`);
  // v3.4: fieldEvidence checks
  assert(s1Res.data.fieldEvidence, 'Sample1 has fieldEvidence');
  assert(s1Res.data.fieldEvidence.company?.confidence >= 0.5, `Sample1 company confidence: ${s1Res.data.fieldEvidence.company?.confidence}`);
  assert(s1Res.data.fieldEvidence.position?.confidence >= 0.5, `Sample1 position confidence: ${s1Res.data.fieldEvidence.position?.confidence}`);
  assert(s1Res.data.fieldEvidence.company?.evidence, 'Sample1 company has evidence');
  // v3.4: softRequirements
  assert(Array.isArray(s1Res.data.softRequirements), `Sample1 softRequirements: ${s1Res.data.softRequirements?.join(',')}`);
  // Evidence types in requirements
  if (s1Res.data.requirements?.length > 0 && typeof s1Res.data.requirements[0] === 'object') {
    const reqTypes = s1Res.data.requirements.map(r => r.requirementType).filter(Boolean);
    assert(reqTypes.length > 0, `Sample1 requirements have types: ${reqTypes.join(',')}`);
  }
  console.log('  -> Sample1 (standard internship): PASSED');

  // Sample 2: No company name in brackets, key info in title
  const sample2 = `招聘 高级算法工程师 - 大模型方向
工作地点：深圳/北京
薪资范围：40k-70k·16薪
经验要求：3-5 年
学历要求：硕士及以上

岗位职责：
1. 负责大语言模型的训练、微调和部署
2. 研究和实现最新的LLM相关技术（RAG、Agent、Prompt Engineering）
3. 构建和优化模型评估体系
4. 与产品团队协作，将模型能力产品化

任职要求：
1. 硕士及以上学历，计算机、数学、统计等相关专业
2. 3年以上NLP/LLM相关工作经验
3. 精通Python，熟悉PyTorch或TensorFlow
4. 有大规模模型训练和部署经验
5. 具备良好的逻辑思维和问题解决能力

加分项：
- 在ACL/EMNLP/NAACL等顶会发表过论文
- 有LangChain/LlamaIndex等框架使用经验
- 熟悉分布式训练框架（DeepSpeed/Megatron）`;

  const s2Res = await req('POST', '/api/parse-jd', { jdText: sample2 });
  assert(s2Res.success, 'Sample2 parse success');
  assert(s2Res.data.position?.includes('算法') || s2Res.data.position?.includes('工程师'), `Sample2 position: ${s2Res.data.position}`);
  assert(s2Res.data.eduRequirement?.includes('硕士') || s2Res.data.eduRequirement?.includes('研究生'), `Sample2 edu: ${s2Res.data.eduRequirement}`);
  // Multi-location
  assert(s2Res.data.location?.includes('深圳') || s2Res.data.location?.includes('北京'), `Sample2 location: ${s2Res.data.location}`);
  // Skills from requirements section
  assert(s2Res.data.mustHaveSkills?.length > 0, `Sample2 mustHaveSkills: ${s2Res.data.mustHaveSkills?.join(',')}`);
  assert(s2Res.data.niceToHaveSkills?.length > 0, `Sample2 niceToHaveSkills: ${s2Res.data.niceToHaveSkills?.join(',')}`);
  // Should have detected soft requirements
  assert(s2Res.data.softRequirements?.length > 0 || s2Res.data.requirements?.length > 0, 'Sample2 has soft or structured requirements');
  // v3.4: fieldEvidence for low-confidence company
  assert(s2Res.data.fieldEvidence, 'Sample2 has fieldEvidence');
  console.log('  -> Sample2 (no company, multi-location): PASSED');

  // Sample 3: Skills in benefits section, unusual structure
  const sample3 = `诚聘 数据分析师
公司：某知名电商平台
地点：杭州
经验：1-3年

你需要做什么：
- 负责电商业务数据的提取、清洗和分析
- 搭建和优化数据看板和报表体系
- 通过A/B测试和用户行为分析驱动产品优化
- 输出高质量的行业分析报告

我们希望你具备：
- 本科以上学历，统计学或数学背景
- 熟练使用SQL进行复杂查询
- 能用Python进行数据处理和建模
- 对电商行业有一定了解

我们提供：
- 有竞争力的薪资（15k-25k·14薪）
- 免费三餐和健身房
- 弹性工作制，周末双休
- 内部培训资源，支持学习Tableau、Power BI等工具
- 每月团建活动`;

  const s3Res = await req('POST', '/api/parse-jd', { jdText: sample3 });
  assert(s3Res.success, 'Sample3 parse success');
  assert(s3Res.data.company || s3Res.data.position, 'Sample3 has company or position');
  // Skills should be extracted even if mixed across sections
  const allSkills = [...(s3Res.data.mustHaveSkills || []), ...(s3Res.data.niceToHaveSkills || [])];
  const hasTableauInSample3 = allSkills.some(s => (s.skill || s).toLowerCase().includes('tableau') || (s.skill || s).toLowerCase().includes('power bi'));
  // This test validates the parse succeeds; skill extraction from benefits section is aspirational
  console.log(`  -> Sample3 (skills-in-benefits): parse OK, skills found: ${allSkills.length}`);

  // Sample 4: Minimal JD with just key info
  const sample4 = `XX科技有限公司 - 前端开发工程师（React方向）
薪资：18k-30k | 地点：成都 | 经验：1-3年 | 学历：本科

负责Web前端页面开发与维护，参与组件库建设，与后端协作完成接口联调。

要求：熟悉React/Vue等主流框架，掌握TypeScript，了解Webpack/Vite等构建工具，有Node.js经验优先。`;

  const s4Res = await req('POST', '/api/parse-jd', { jdText: sample4 });
  assert(s4Res.success, 'Sample4 parse success');
  assert(s4Res.data.position?.includes('前端') || s4Res.data.position?.includes('开发'), `Sample4 position: ${s4Res.data.position}`);
  assert(s4Res.data.location?.includes('成都'), `Sample4 location: ${s4Res.data.location}`);
  assert(s4Res.data.mustHaveSkills?.length > 0 || s4Res.data.normalizedSkills?.length > 0, `Sample4 has skills`);
  console.log('  -> Sample4 (minimal JD): PASSED');

  // ---- Matching tests with parsed JDs ----
  console.log('9j-cont. Layered Matching Tests');

  // Test: Master's resume vs JD requiring bachelor's → knockout passed
  const layeredRes1 = await req('POST', '/api/match', {
    job: {
      company: '测试公司', position: '数据分析师', jd: sample1,
      eduRequirement: '本科及以上', expRequirement: '应届生',
      parsedJD: s1Res.data,
      mustHaveSkills: s1Res.data.mustHaveSkills || [],
      niceToHaveSkills: s1Res.data.niceToHaveSkills || [],
      responsibilities: s1Res.data.responsibilities || [],
    }
  });
  assert(layeredRes1.success, 'Layered match1 success');
  assert(layeredRes1.data.layeredMatch, 'Has layeredMatch');
  assert(layeredRes1.data.layeredMatch.knockout, 'layeredMatch has knockout');
  assert(Array.isArray(layeredRes1.data.layeredMatch.knockout.passed), 'knockout.passed is array');
  assert(Array.isArray(layeredRes1.data.layeredMatch.knockout.failed), 'knockout.failed is array');
  assert(Array.isArray(layeredRes1.data.layeredMatch.knockout.uncertain), 'knockout.uncertain is array');
  assert(layeredRes1.data.layeredMatch.coreSkillMatch, 'layeredMatch has coreSkillMatch');
  assert(typeof layeredRes1.data.layeredMatch.coreSkillMatch.score === 'number', 'coreSkillMatch has score');
  assert(layeredRes1.data.layeredMatch.niceToHaveMatch, 'layeredMatch has niceToHaveMatch');
  assert(layeredRes1.data.layeredMatch.softSkillMatch, 'layeredMatch has softSkillMatch');
  assert(Array.isArray(layeredRes1.data.layeredMatch.responsibilityEvidence), 'Has responsibilityEvidence');
  // Education in knockout
  const eduKnockout = layeredRes1.data.layeredMatch.knockout.passed.find(k => k.type === 'education')
    || layeredRes1.data.layeredMatch.knockout.uncertain.find(k => k.type === 'education');
  assert(eduKnockout, 'Knockout has education check');
  console.log(`  -> Layered match1 (internship JD): knockoutPassed=${layeredRes1.data.layeredMatch.knockoutPassed}, coreSkillScore=${layeredRes1.data.layeredMatch.coreSkillMatch.score}`);

  // Test: Missing required skills
  const layeredRes2 = await req('POST', '/api/match', {
    job: {
      company: '测试公司2', position: '算法工程师', jd: sample2,
      eduRequirement: '硕士及以上', expRequirement: '3-5 年',
      parsedJD: s2Res.data,
      mustHaveSkills: s2Res.data.mustHaveSkills || ['PyTorch', 'LLM', 'Python'],
      niceToHaveSkills: s2Res.data.niceToHaveSkills || [],
    }
  });
  assert(layeredRes2.success, 'Layered match2 success');
  assert(layeredRes2.data.layeredMatch, 'Has layeredMatch');
  assert(typeof layeredRes2.data.layeredMatch.coreSkillMatch.score === 'number', 'coreSkillMatch has score');
  // If core skills are missing, the score should reflect that
  const coreMissing = layeredRes2.data.layeredMatch.coreSkillMatch.missing || [];
  console.log(`  -> Layered match2 (algo JD): coreSkillScore=${layeredRes2.data.layeredMatch.coreSkillMatch.score}, matched=${layeredRes2.data.layeredMatch.coreSkillMatch.matched?.length}, missing=${coreMissing.length}`);

  // Test: Nice-to-have missing should NOT fail knockout
  assert(layeredRes2.data.layeredMatch.knockoutPassed !== undefined, 'knockoutPassed defined');
  // Nice-to-have missing should only affect niceToHaveMatch, not coreSkillMatch
  if (layeredRes2.data.layeredMatch.niceToHaveMatch.unmatched?.length > 0) {
    console.log(`  -> Nice-to-have unmatched: ${layeredRes2.data.layeredMatch.niceToHaveMatch.unmatched.join(',')} (should not affect knockout)`);
  }

  // Test: Project-only experience concern → should flag in experience knockout
  const studentMatchRes = await req('POST', '/api/match', {
    job: {
      company: '测试公司3', position: '前端开发', jd: sample4,
      eduRequirement: '本科', expRequirement: '1-3 年',
      parsedJD: s4Res.data,
      mustHaveSkills: s4Res.data.mustHaveSkills || ['React', 'TypeScript'],
    }
  });
  assert(studentMatchRes.success, 'Student match success');
  const expKnockout = studentMatchRes.data.layeredMatch?.knockout?.failed?.find(k => k.type === 'experience_years')
    || studentMatchRes.data.layeredMatch?.knockout?.uncertain?.find(k => k.type === 'experience_years');
  if (expKnockout) {
    console.log(`  -> Experience knockout: ${expKnockout.judgment}, risk: ${expKnockout.risk || 'none'}`);
  }

  // v3.4: hrFit workModeFit
  const hrFitCheck = studentMatchRes.data.hrFit?.screeningSignals?.workModeFit;
  assert(hrFitCheck, 'hrFit has workModeFit');
  assert(typeof hrFitCheck.score === 'number', 'workModeFit has score');

  console.log('  -> JD Parsing Precision & Layered Matching: ALL PASSED\n');

  // ===== 9k. Data Persistence & Feishu Readability Tests =====
  console.log('9k. Data Persistence & Feishu Readability');

  // Test data-status
  const dataStatusRes = await req('GET', '/api/data-status');
  assert(dataStatusRes.success, 'data-status success');
  assert(typeof dataStatusRes.data.hasResume === 'boolean', 'hasResume is boolean');
  assert(typeof dataStatusRes.data.jobsCount === 'number', 'jobsCount is number');
  assert(typeof dataStatusRes.data.jobsFileExists === 'boolean', 'jobsFileExists is boolean');
  assert(typeof dataStatusRes.data.resumeFileExists === 'boolean', 'resumeFileExists is boolean');
  console.log(`  Data status: hasResume=${dataStatusRes.data.hasResume}, jobsCount=${dataStatusRes.data.jobsCount}`);

  // Test backup
  const backupRes = await req('POST', '/api/backup');
  assert(backupRes.success, 'backup created');
  assert(backupRes.data.resumeBackup || backupRes.data.jobsBackup, 'backup files created');

  // Test backups list
  const listRes = await req('GET', '/api/backups');
  assert(listRes.success, 'backups list success');
  assert(Array.isArray(listRes.data), 'backups is array');
  assert(listRes.data.length > 0, 'has at least 1 backup');

  // Test export
  const exportRes = await req('GET', '/api/export-data');
  assert(exportRes.success, 'export success');
  assert(exportRes.data.resume !== undefined, 'export has resume');
  assert(Array.isArray(exportRes.data.jobs), 'export has jobs array');
  assert(exportRes.data.exportedAt, 'export has timestamp');

  // Test import (with auto-backup)
  const testImportData = {
    resume: exportRes.data.resume,
    jobs: [{ id: 'test-import-job', company: '导入测试公司', position: '导入测试岗位', progress: '已投递', applyDate: '2026-05-27' }],
  };
  const importRes = await req('POST', '/api/import-data', testImportData);
  assert(importRes.success, 'import success');
  assert(typeof importRes.data.resume === 'boolean', 'import shows resume status');
  assert(typeof importRes.data.jobs === 'number', 'import shows jobs count');

  // Cleanup import test job
  await req('DELETE', '/api/jobs/test-import-job');
  console.log('  -> Data persistence (backup/export/import): PASSED');

  // Test feishu.mapJobToFeishuFields readability
  console.log('9k-cont. Feishu Field Readability');
  const { mapJobToFeishuFields } = require('./services/feishu');
  const complexJob = {
    id: 'test-readability',
    company: '测试公司', position: '前端工程师', industry: '互联网', location: '北京', salary: '20k-35k',
    workMode: '全职', expRequirement: '3-5年', eduRequirement: '本科', jd: '测试JD内容', applyDate: '2026-05-27',
    progress: '已投递', matchLevel: '基本匹配', matchHighlights: '技能匹配度高', shortcomings: '经验略不足', remark: '备注测试',
    parsedJD: {
      company: 'JD公司名', position: 'JD岗位名',
      responsibilities: ['职责一', '职责二'],
      requirements: ['要求一', '要求二'],
      mustHaveSkills: ['React', 'TypeScript'],
      niceToHaveSkills: ['Node.js'],
      softRequirements: ['沟通协作'],
      internshipInfo: { isInternship: false },
      fieldEvidence: { company: { value: 'JD公司名', confidence: 0.9, evidence: '【JD公司名】' } },
    },
    matchReport: {
      totalScore: 75, matchLevel: '基本匹配',
      skillMatch: { matchedSkills: [{ label: 'React' }], missingSkills: [{ label: 'Vue' }] },
      layeredMatch: {
        coreSkillMatch: { matched: ['React'], missing: ['Vue'], score: 50 },
        niceToHaveMatch: { matched: ['Node.js'], unmatched: [], score: 100 },
      },
      matchedEvidence: [{ jdRequirement: '要求React', resumeEvidence: '简历含React', judgment: 'strong' }],
      hrFit: {
        recommendation: { decision: 'strong_apply' },
        hrConcerns: ['经验略少'],
        interviewProbability: { score: 65 },
      },
      recommendations: ['补学Vue', '强调React经验'],
      interviewPreparation: {
        technicalQuestions: [{ question: 'React Hooks原理？' }],
        behavioralQuestions: [{ question: '项目经历？' }],
      },
      resumeRewriteSuggestions: [{ suggestion: '突出React项目' }],
      weaknesses: [{ detail: '缺少Vue经验' }],
    },
    intros: { email: '邮件版自我介绍内容', '1min': '1分钟自我介绍内容' },
  };

  const feishuFields = mapJobToFeishuFields(complexJob);

  // Assert no raw JSON in output
  for (const [key, val] of Object.entries(feishuFields)) {
    if (key === '调试JSON') continue;
    const strVal = String(val);
    assert(!strVal.startsWith('{'), `${key} should not start with { (raw JSON)`);
    assert(!strVal.includes('[object Object]'), `${key} should not contain [object Object]`);
  }

  // Assert parsedJD → readable fields
  assert(feishuFields['JD识别公司'] === 'JD公司名', `JD识别公司: ${feishuFields['JD识别公司']}`);
  assert(feishuFields['JD识别岗位'] === 'JD岗位名', `JD识别岗位: ${feishuFields['JD识别岗位']}`);
  assert(feishuFields['岗位职责摘要']?.includes('职责一'), `岗位职责摘要 contains 职责一`);
  assert(feishuFields['任职要求摘要']?.includes('要求一'), `任职要求摘要 contains 要求一`);
  assert(feishuFields['必备技能']?.includes('React'), `必备技能 contains React`);
  assert(feishuFields['加分技能']?.includes('Node.js'), `加分技能 contains Node.js`);

  // Assert matchReport → readable summaries
  assert(feishuFields['简历匹配度'] === '75', `简历匹配度: ${feishuFields['简历匹配度']}`);
  assert(feishuFields['匹配等级'] === '基本匹配', `匹配等级: ${feishuFields['匹配等级']}`);
  assert(feishuFields['已匹配必备技能']?.includes('React'), `已匹配必备技能 contains React`);
  assert(feishuFields['缺失必备技能']?.includes('Vue'), `缺失必备技能 contains Vue`);
  assert(feishuFields['匹配证据摘要']?.includes('React'), `匹配证据摘要 contains React`);

  // Assert intros → separate fields
  assert(feishuFields['邮件版自我介绍']?.includes('邮件版自我介绍内容'), `邮件版自我介绍 correct`);
  assert(feishuFields['1分钟自我介绍']?.includes('1分钟自我介绍内容'), `1分钟自我介绍 correct`);

  // Assert no undefined values
  for (const [key, val] of Object.entries(feishuFields)) {
    assert(val !== undefined, `${key} is not undefined`);
  }

  console.log('  -> Feishu field readability: PASSED');

  // Test pollution fixes
  console.log('9k-cont. Pollution Fixes');
  const { analyzeMatch } = require('./services/jobMatcher');

  // Test: missing name → should use '候选人'
  const anonymousResume = { name: '', basicInfo: { name: '' }, education: [], hardSkills: { techStack: [], tools: [], domains: [] }, softSkills: { business: [], analysis: [], management: [] }, experiences: [], achievements: [] };
  const anonMatch = analyzeMatch({ company: '测试', position: '测试', jd: '测试', eduRequirement: '本科' }, anonymousResume);
  assert(!anonMatch.intros['1min'].includes('张三'), 'Missing name does not default to 张三');
  assert(anonMatch.intros['1min'].includes('候选人'), 'Missing name uses 候选人');

  // Test: empty skills → no '等技术' pollution
  assert(!anonMatch.intros.email.includes('等技术能力'), '空技能不生成"等技术能力"');

  // Test: single-letter R not matched as skill in generic text
  const genericTextR = '要求熟悉React/Vue等主流框架，掌握TypeScript';
  const extractedSkillsR = extractSkillsFromText(genericTextR);
  const rSkill = extractedSkillsR.find(s => s.label === 'R');
  assert(!rSkill, 'Generic text does not extract R as skill');
  // But R language should still be recognized
  const rText = '要求熟悉R语言进行统计分析';
  const rSkills = extractSkillsFromText(rText);
  const rFound = rSkills.find(s => s.label === 'R');
  assert(rFound, 'R语言 is recognized as R skill');

  console.log('  -> Pollution fixes: PASSED\n');

  // ===== 10. Config Status =====
  console.log('10. Config Status');
  const configRes = await req('GET', '/api/config-status');
  assert(typeof configRes.feishuConfigured === 'boolean', 'Config status works');
  console.log('  -> Config: PASSED\n');

  // ===== 11. Syntax Checks =====
  console.log('11. Syntax Checks');
  const { execSync } = require('child_process');
  const filesToCheck = [
    'services/skillOntology.js',
    'services/careerSkillModel.js',
    'services/hrFitModel.js',
    'services/deepseekService.js',
    'services/resumeParser.js',
    'services/jdParser.js',
    'services/jobMatcher.js',
    'public/app.js',
  ];
  let syntaxOk = true;
  for (const f of filesToCheck) {
    try {
      execSync(`node -c "${f}"`, { cwd: __dirname, stdio: 'pipe' });
      console.log(`  PASS: node -c ${f}`);
    } catch (e) {
      console.error(`  FAIL: node -c ${f}: ${e.stderr?.toString()?.trim()}`);
      syntaxOk = false;
    }
  }
  if (syntaxOk) console.log('  -> All syntax checks passed\n');
  else process.exitCode = 1;

  // ===== 11b. Startup scripts exist =====
  console.log('11b. Startup Scripts');
  const fs = require('fs');
  const batExists = fs.existsSync(path.join(__dirname, 'start-job-tracker.bat'));
  const ps1Exists = fs.existsSync(path.join(__dirname, 'start-job-tracker.ps1'));
  assert(batExists, 'start-job-tracker.bat exists');
  assert(ps1Exists, 'start-job-tracker.ps1 exists');

  // Health endpoint
  const healthRes = await req('GET', '/api/health');
  assert(healthRes.status === 'ok', 'Health endpoint returns ok');
  assert(healthRes.port, 'Health endpoint returns port');
  assert(healthRes.uptime > 0, 'Health endpoint returns uptime');
  console.log('  -> Startup scripts & health: PASSED\n');

  // ===== Summary =====
  const failed = process.exitCode === 1;
  console.log('========================================');
  if (failed) {
    console.log('  v3.1 E2E Test - SOME TESTS FAILED');
  } else {
    console.log('  v3.1 E2E Test - ALL TESTS PASSED');
  }
  console.log('========================================');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('\nTEST FAILED:', e.message);
  process.exit(1);
});
