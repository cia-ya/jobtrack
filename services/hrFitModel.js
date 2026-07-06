/**
 * 资深 HR / 招聘经理视角 JD 匹配模型 v1.0
 * 基于规则和证据，模拟 HR 筛选简历的判断逻辑
 * 不调用外部API，基于结构化字段推断
 */

const { normalizeSkill, findSkillById, findSkillByLabel } = require('./skillOntology');

// ===== 主入口 =====

function analyzeHRFit(job, resume, skillMatch) {
  if (!job || !resume) return null;

  const knockoutCriteria = extractKnockoutCriteria(job);
  assessKnockoutPass(knockoutCriteria, resume);
  const roleCompetencyFit = assessRoleCompetencyFit(job, resume, skillMatch);
  const screeningSignals = assessScreeningSignals(job, resume);
  const hrConcerns = generateHRConcerns(job, resume, skillMatch);
  const interviewProbability = calculateInterviewProbability(knockoutCriteria, screeningSignals, skillMatch);
  const recommendation = generateRecommendation(knockoutCriteria, screeningSignals, skillMatch, interviewProbability);

  return {
    knockoutCriteria,
    roleCompetencyFit,
    screeningSignals,
    hrConcerns,
    interviewProbability,
    recommendation,
  };
}

// ===== 1. 硬性门槛提取与评估 =====

function extractKnockoutCriteria(job) {
  const criteria = [];

  const jdText = (job.jd || '') + ' ' + (job.position || '') + ' ' + (job.expRequirement || '') + ' ' + (job.eduRequirement || '');

  // 学历要求
  if (/博士/.test(jdText)) criteria.push({ type: 'education', requirement: '博士学历', strict: true, source: 'JD学历要求' });
  else if (/硕士|研究生/.test(jdText)) criteria.push({ type: 'education', requirement: '硕士及以上学历', strict: true, source: 'JD学历要求' });
  else if (/本科|学士/.test(jdText)) criteria.push({ type: 'education', requirement: '本科及以上学历', strict: true, source: 'JD学历要求' });
  else criteria.push({ type: 'education', requirement: '大专及以上学历', strict: false, source: '默认最低要求' });

  // 经验年限
  const expM = jdText.match(/(\d+)[-~至到]?\s*(\d+)?\s*年(?:以上)?(?:工作)?经验/);
  if (expM) {
    criteria.push({ type: 'experience_years', requirement: `${expM[1]}年以上经验`, minYears: parseInt(expM[1]), strict: parseInt(expM[1]) >= 3, source: 'JD经验要求' });
  }

  // 工作模式
  const workMode = job.workMode || '';
  if (workMode.includes('实习')) {
    const internInfo = (job.internshipInfo) || {};

    // 出勤天数
    const daysM = jdText.match(/(?:每周|一周|周出勤)\s*[^\d]{0,5}?(\d+)\s*(?:天|日)/);
    if (daysM) {
      criteria.push({ type: 'attendance_days', requirement: `每周出勤至少${daysM[1]}天`, minDays: parseInt(daysM[1]), strict: true, source: 'JD出勤要求' });
    }

    // 实习时长
    const durationM = jdText.match(/实习(?:周期|时长|时间|期)?[：:]?\s*[^\d]{0,5}?(\d+)\s*(?:个)?月/);
    if (durationM) {
      criteria.push({ type: 'internship_duration', requirement: `实习${durationM[1]}个月`, minMonths: parseInt(durationM[1]), strict: parseInt(durationM[1]) >= 6, source: 'JD实习时长要求' });
    }

    // 到岗时间
    const arrivalM = jdText.match(/(?:尽快|立即|随时)到岗/);
    if (arrivalM) {
      criteria.push({ type: 'arrival_time', requirement: '尽快到岗', strict: false, source: 'JD到岗时间要求' });
    } else {
      const monthM = jdText.match(/(\d{1,2})\s*月(?:中旬|初|底|下旬|份)?(?:之前)?到岗/);
      if (monthM) {
        criteria.push({ type: 'arrival_time', requirement: `${monthM[1]}月到岗`, strict: false, source: 'JD到岗时间要求' });
      }
    }
  }

  // 地点要求
  if (job.location) {
    criteria.push({ type: 'location', requirement: `工作地点：${job.location}`, strict: false, source: 'JD地点' });
  }

  // 必备技能
  const mustHave = job.mustHaveSkills || [];
  for (const skill of mustHave.slice(0, 5)) {
    const normalized = normalizeSkill(skill);
    if (normalized) {
      criteria.push({ type: 'skill', requirement: `必须掌握 ${normalized}`, skillName: normalized, strict: false, source: 'JD必备技能' });
    }
  }

  return { passed: [], failed: [], uncertain: [], criteria };
}

function assessKnockoutPass(knockoutCriteria, resume) {
  // 优先使用 educationProfile，其次 education_level，最后 education[0].degree
  const degree = resume.educationProfile?.highestDegree || resume.education_level
    || ((resume.education || resume.educationList || [])[0] || {}).degree || '';
  const degrees = ['大专', '本科', '硕士', '博士'];
  const resumeDegreeIdx = degrees.indexOf(degree);

  const resumeExpYears = resume.experienceYears || 0;
  const experiences = resume.experiences || resume.experienceList || [];
  const workExps = experiences.filter(e => e.type === 'work' || e.type === 'internship');
  let totalYears = 0;
  if (resumeExpYears > 0) totalYears = resumeExpYears;
  else {
    for (const exp of workExps) {
      if (exp.startDate) {
        const start = parseInt(exp.startDate);
        const end = (exp.endDate && exp.endDate !== '至今') ? parseInt(exp.endDate) : new Date().getFullYear();
        totalYears += Math.max(0, end - start);
      }
    }
  }

  for (const crit of knockoutCriteria.criteria) {
    let result = null;
    switch (crit.type) {
      case 'education': {
        const reqDegree = crit.requirement.includes('博士') ? '博士' : crit.requirement.includes('硕士') ? '硕士' : crit.requirement.includes('本科') ? '本科' : '大专';
        const reqIdx = degrees.indexOf(reqDegree);
        if (resumeDegreeIdx >= 0 && resumeDegreeIdx >= reqIdx) result = 'passed';
        else if (resumeDegreeIdx < 0) result = 'uncertain';
        else result = crit.strict ? 'failed' : 'uncertain';
        break;
      }
      case 'experience_years':
        if (totalYears >= (crit.minYears || 0)) result = 'passed';
        else if (totalYears >= (crit.minYears || 0) * 0.7) result = 'uncertain';
        else result = crit.strict ? 'failed' : 'uncertain';
        break;
      case 'attendance_days':
        result = 'uncertain'; // 无法从简历中判断
        break;
      case 'internship_duration':
        result = workExps.some(e => e.type === 'internship') ? 'passed' : 'uncertain';
        break;
      case 'arrival_time':
        result = 'uncertain';
        break;
      case 'location':
        result = 'uncertain'; // 简历中通常没有当前所在地信息
        break;
      case 'skill': {
        const resumeSkills = [
          ...(resume.hardSkills?.techStack || []),
          ...(resume.hardSkills?.tools || []),
        ].map(s => s.toLowerCase());
        if (resumeSkills.some(s => s.includes(crit.skillName?.toLowerCase() || '') || (crit.skillName || '').toLowerCase().includes(s))) {
          result = 'passed';
        } else {
          result = crit.strict ? 'failed' : 'uncertain';
        }
        break;
      }
    }
    if (result) {
      knockoutCriteria[result].push({ ...crit, reason: result === 'passed' ? '满足' : result === 'failed' ? '不满足' : '待确认' });
    }
  }
  return knockoutCriteria;
}

// ===== 2. 岗位胜任力匹配 =====

function assessRoleCompetencyFit(job, resume, skillMatch) {
  const coreCompetencies = [];
  const evidence = [];
  const gaps = [];

  // 从JD提取核心胜任力
  const jdText = (job.jd || '') + ' ' + (job.position || '');
  if (/数据|分析|sql|python|excel/i.test(jdText)) {
    coreCompetencies.push({ competency: '数据驱动决策', weight: 'high' });
    checkCompetencyEvidence('数据驱动决策', resume, skillMatch, evidence, gaps);
  }
  if (/沟通|协作|团队|合作|跨部门/i.test(jdText)) {
    coreCompetencies.push({ competency: '沟通协作', weight: 'medium' });
    checkCompetencyEvidence('沟通协作', resume, skillMatch, evidence, gaps);
  }
  if (/管理|领导|负责|主导/i.test(jdText)) {
    coreCompetencies.push({ competency: '项目管理/领导力', weight: 'medium' });
    checkCompetencyEvidence('项目管理/领导力', resume, skillMatch, evidence, gaps);
  }
  if (/产品|需求|用户|体验/i.test(jdText)) {
    coreCompetencies.push({ competency: '产品思维', weight: 'high' });
    checkCompetencyEvidence('产品思维', resume, skillMatch, evidence, gaps);
  }
  if (/算法|模型|优化|运筹/i.test(jdText)) {
    coreCompetencies.push({ competency: '算法建模能力', weight: 'high' });
    checkCompetencyEvidence('算法建模能力', resume, skillMatch, evidence, gaps);
  }

  if (coreCompetencies.length === 0) {
    coreCompetencies.push({ competency: '通用岗位胜任力', weight: 'medium' });
    gaps.push('JD 中未识别到具体胜任力要求，无法深度评估');
  }

  return { coreCompetencies, evidence, gaps };
}

function checkCompetencyEvidence(competency, resume, skillMatch, evidenceList, gaps) {
  const experiences = resume.experiences || resume.experienceList || [];
  const bullets = experiences.flatMap(e => e.highlights || e.bullets || []);
  const achievements = resume.achievements || resume.quantifiedAchievements || [];
  const softSkills = [
    ...(resume.softSkills?.business || []),
    ...(resume.softSkills?.analysis || []),
    ...(resume.softSkills?.management || []),
  ];

  let found = false;

  switch (competency) {
    case '数据驱动决策': {
      const evidenceText = bullets.join(' ') + ' ' + achievements.map(a => a.description || '').join(' ');
      if (/\d+[万%＋+倍]/.test(evidenceText)) {
        evidenceList.push({ competency, source: '量化成果', detail: '简历中有数据驱动的成果描述' });
        found = true;
      }
      if (softSkills.some(s => /分析|数据/i.test(s))) {
        evidenceList.push({ competency, source: '软技能标签', detail: '标签中包含分析能力' });
        found = true;
      }
      if (!found) gaps.push('数据驱动决策：缺少量化决策证据');
      break;
    }
    case '沟通协作': {
      if (softSkills.some(s => /沟通|协作|团队/i.test(s))) {
        evidenceList.push({ competency, source: '软技能标签', detail: '标签中包含沟通协作' });
        found = true;
      }
      if (bullets.some(b => /团队|合作|跨部门|协调/.test(b))) {
        evidenceList.push({ competency, source: '经历 bullet', detail: '经历描述中体现了团队协作' });
        found = true;
      }
      if (!found) gaps.push('沟通协作：缺少直接的团队协作证据');
      break;
    }
    case '项目管理/领导力': {
      const leadershipRoles = experiences.filter(e => {
        const role = (e.role || '').toLowerCase();
        return role.includes('负责') || role.includes('经理') || role.includes('主管') || role.includes('lead');
      });
      if (leadershipRoles.length > 0) {
        evidenceList.push({ competency, source: '角色', detail: `${leadershipRoles.length}个管理/负责角色` });
        found = true;
      }
      if (!found) gaps.push('项目管理/领导力：缺少独立负责或带团队的经历');
      break;
    }
    case '产品思维': {
      if (experiences.some(e => /产品|product/.test((e.name || '') + (e.company || '') + (e.role || '')))) {
        evidenceList.push({ competency, source: '经历', detail: '有产品相关经历' });
        found = true;
      }
      if (!found) gaps.push('产品思维：缺少产品相关经历的直接证据');
      break;
    }
    case '算法建模能力': {
      const skills = [...(resume.hardSkills?.techStack || []), ...(resume.hardSkills?.tools || [])];
      if (skills.some(s => /机器学习|深度学习|算法|模型|optimization|pytorch|tensorflow/i.test(s))) {
        evidenceList.push({ competency, source: '技能标签', detail: '具备算法建模相关技能' });
        found = true;
      }
      if (bullets.some(b => /模型|算法|优化|预测/.test(b))) {
        evidenceList.push({ competency, source: '经历 bullet', detail: '经历中涉及建模工作' });
        found = true;
      }
      if (!found) gaps.push('算法建模能力：缺少算法或建模经验的直接证据');
      break;
    }
  }
}

// ===== 3. 筛选信号评估 =====

function assessScreeningSignals(job, resume) {
  const edu = (resume.education || resume.educationList || [])[0] || {};
  const experiences = resume.experiences || resume.experienceList || [];
  const workExps = experiences.filter(e => e.type === 'work' || e.type === 'internship');

  return {
    educationFit: assessEduFit(job, edu, resume),
    experienceFit: assessExpFit(job, workExps, resume),
    industryFit: assessIndustryFit(job, resume),
    skillFit: assessSkillFitSignal(job, resume),
    internshipFit: assessInternshipFit(job, resume),
    locationFit: assessLocationFit(job, resume),
    workModeFit: assessWorkModeFit(job, resume),
  };
}

function assessEduFit(job, edu, resume) {
  const profile = resume.educationProfile;
  const degree = profile?.highestDegree || edu.degree || resume.education_level || '';
  const jdDegreeRaw = job.eduRequirement || '本科';
  // 标准化 JD 学历要求
  const jdDegree = jdDegreeRaw.includes('博士') ? '博士'
    : jdDegreeRaw.includes('硕士') ? '硕士'
    : jdDegreeRaw.includes('本科') ? '本科'
    : jdDegreeRaw.includes('大专') ? '大专'
    : jdDegreeRaw;
  const ranks = { '博士': 5, '硕士': 4, '本科': 3, '大专': 2, '高中': 1, '未知': 0 };
  const resumeRank = ranks[degree] ?? 0;
  const jdRank = ranks[jdDegree] ?? 3;

  let score, evidence, risk;
  const eduEvidence = profile?.evidence?.join('；') || (edu.school ? `${edu.school} ${edu.major || ''} ${edu.degree || ''}`.trim() : '无教育信息');

  if (resumeRank >= jdRank) {
    score = Math.min(100, 60 + (resumeRank - jdRank) * 20);
    evidence = `学历达标：${degree} ≥ ${jdDegree}`;
    risk = '';
  } else if (resumeRank === jdRank - 1) {
    score = 40;
    evidence = `学历略低：${degree} < ${jdDegree}`;
    risk = '学历略低于要求，可能被严格筛选过滤';
  } else {
    score = 15;
    evidence = `学历差距大：${degree} 远低于 ${jdDegree}`;
    risk = '学历差距较大，极大概率被筛选过滤';
  }

  const TOP_UNIS = ['清华大学', '北京大学', '复旦', '上海交大', '浙大', '南京大学', '中科大', '哈佛', 'MIT', 'Stanford'];
  const schools = profile?.schools || (edu.school ? [edu.school] : []);
  if (TOP_UNIS.some(u => schools.some(s => (s || '').includes(u)))) {
    score = Math.min(100, score + 15);
    evidence += '；名校背景加分';
  }

  return {
    score,
    candidateDegree: degree,
    requiredDegree: jdDegree,
    passed: resumeRank >= jdRank,
    evidence: `简历教育经历识别到：${eduEvidence}`,
    risk,
  };
}

function assessExpFit(job, workExps, resume) {
  let totalYears = resume.experienceYears || 0;
  if (!totalYears && workExps.length > 0) {
    for (const exp of workExps) {
      if (exp.startDate) {
        const start = parseInt(exp.startDate);
        const end = (exp.endDate && exp.endDate !== '至今') ? parseInt(exp.endDate) : new Date().getFullYear();
        totalYears += Math.max(0, end - start);
      }
    }
  }

  const jdExpText = job.expRequirement || '';
  let reqYears = 0;
  const m = jdExpText.match(/(\d+)/);
  if (m) reqYears = parseInt(m[1]);

  let score = 50, evidence = '', risk = '';

  if (workExps.length === 0) {
    score = 10;
    evidence = '无正式工作或实习经历';
    risk = '缺少工作/实习经历，竞争力严重不足';
  } else if (reqYears > 0) {
    if (totalYears >= reqYears) {
      score = Math.min(100, 60 + (totalYears - reqYears) * 15);
      evidence = `工作年限达标：${totalYears}年 ≥ ${reqYears}年`;
    } else {
      score = Math.max(10, 30 - (reqYears - totalYears) * 10);
      evidence = `工作年限不足：${totalYears}年 < ${reqYears}年`;
      risk = `经验年限不足要求，可能被自动筛选淘汰`;
    }
  } else {
    score = workExps.length >= 2 ? 70 : 45;
    evidence = `${workExps.length} 段工作/实习经历`;
  }

  const pastCompanies = resume.pastCompanies || [];
  const TOP = ['字节跳动', '腾讯', '阿里巴巴', '百度', '美团', '华为', '谷歌', '微软', '麦肯锡'];
  if (pastCompanies.some(c => TOP.some(t => c.includes(t)))) {
    score = Math.min(100, score + 15);
    evidence += '；大厂背景加分';
  }

  return { score: Math.max(0, Math.min(100, score)), evidence, risk };
}

function assessIndustryFit(job, resume) {
  const domains = (resume.hardSkills || {}).domains || [];
  const jobIndustry = job.industry || '';
  const jobDomains = (job.mustHaveSkills || []).filter(s => s.length <= 6 && /[一-龥]/.test(s));

  let score = 30, evidence = '', risk = '';

  if (jobIndustry && domains.some(d => jobIndustry.includes(d) || d.includes(jobIndustry))) {
    score = 85;
    evidence = `行业匹配：${jobIndustry}`;
  } else if (domains.length > 0) {
    score = 50;
    evidence = `简历领域：${domains.slice(0, 3).join('、')}`;
    if (jobIndustry) risk = `简历领域与岗位行业（${jobIndustry}）不完全匹配`;
  } else {
    score = 25;
    risk = '简历中缺少行业/领域信息';
  }

  return { score, evidence, risk };
}

function assessSkillFitSignal(job, resume) {
  const resumeSkills = [
    ...(resume.hardSkills?.techStack || []),
    ...(resume.hardSkills?.tools || []),
  ];
  const jdMust = job.mustHaveSkills || [];
  const jdNice = job.niceToHaveSkills || [];

  let score = 40, evidence = '', risk = '';

  if (jdMust.length > 0 && resumeSkills.length > 0) {
    const matched = jdMust.filter(js =>
      resumeSkills.some(rs => rs.toLowerCase().includes(js.toLowerCase()) || js.toLowerCase().includes(rs.toLowerCase()))
    );
    const rate = matched.length / jdMust.length;
    score = Math.round(rate * 100);
    evidence = `必备技能匹配：${matched.length}/${jdMust.length}`;
    if (rate < 0.5) risk = `缺少${jdMust.length - matched.length}项必备技能，可能被直接淘汰`;
  } else if (resumeSkills.length > 0) {
    score = 60;
    evidence = `简历技能项：${resumeSkills.length}+`;
  } else {
    score = 20;
    risk = '简历中技能信息不足';
  }

  return { score: Math.max(0, Math.min(100, score)), evidence, risk };
}

function assessInternshipFit(job, resume) {
  const isInternshipJD = (job.workMode || '').includes('实习') || /实习/.test(job.jd || '');
  if (!isInternshipJD) return { score: 100, evidence: '非实习岗，不适用', risk: '' };

  const internInfo = job.internshipInfo || {};
  let score = 60, evidence = '实习岗', risk = '';

  // 出勤
  if (internInfo.attendanceDays) {
    evidence += `；要求${internInfo.attendanceDays}`;
  }

  // 时长
  if (internInfo.duration) {
    const monthsM = internInfo.duration.match(/(\d+)/);
    if (monthsM) {
      const months = parseInt(monthsM[1]);
      if (months > 3) {
        risk += `实习期要求${months}个月，需确认候选人可满足；`;
      }
    }
  }

  // 到岗
  if (internInfo.startTime) {
    const now = new Date();
    if (internInfo.startTime.includes('尽快')) {
      risk += '要求尽快到岗，需确认在途候选人可立即入职；';
    }
  }

  // 转正
  if (internInfo.conversionOpportunity) {
    evidence += '；有转正机会';
    score += 10;
  }

  return { score: Math.max(0, Math.min(100, score)), evidence, risk };
}

function assessWorkModeFit(job, resume) {
  const jdWorkMode = job.workMode || '';
  const jdText = (job.jd || '').toLowerCase();
  const isInternshipJD = jdWorkMode.includes('实习') || /实习/.test(jdText);
  const experiences = resume.experiences || resume.experienceList || [];

  // Internship JD
  if (isInternshipJD) {
    const hasInternshipExp = experiences.some(e => e.type === 'internship');
    const isStudent = resume.educationProfile?.currentEducation || !experiences.some(e => e.type === 'work');
    let score = 50, evidence = '实习岗位', risk = '';
    if (hasInternshipExp) { score += 15; evidence += '；候选人有实习经历'; }
    if (isStudent) { score += 15; evidence += '；在校生身份匹配'; }
    else { risk = '候选人可能已毕业，需确认是否接受实习岗'; }
    return { score: Math.min(100, score), jdWorkMode, evidence, risk };
  }

  // Full-time JD
  const hasFullTimeExp = experiences.some(e => e.type === 'work');
  const isRemoteMentioned = /远程|remote|线上|居家/i.test(jdText);
  const isHybridMentioned = /混合|hybrid/i.test(jdText);
  const isOnsiteMentioned = /坐班|线下|onsite/i.test(jdText);
  const resumeHasRemote = experiences.some(e => /远程|remote|线上/.test((e.company || '') + (e.name || '') + (e.role || '')));

  let score = 60, evidence = '', risk = '';

  if (jdWorkMode === '全职' || (!isRemoteMentioned && !isHybridMentioned)) {
    score = hasFullTimeExp ? 85 : 60;
    evidence = jdWorkMode ? `全职岗位` : '默认全职';
    if (!hasFullTimeExp) risk = '候选人缺少正式工作经历';
  } else if (isRemoteMentioned) {
    score = 75;
    evidence = '远程岗位';
    if (resumeHasRemote) { score += 10; evidence += '；候选人有远程经验'; }
  } else if (isHybridMentioned) {
    score = 70;
    evidence = '混合办公';
  }

  return { score: Math.max(0, Math.min(100, score)), jdWorkMode: jdWorkMode || '全职', evidence, risk };
}

function assessLocationFit(job, resume) {
  const jobLocation = job.location || '';
  if (!jobLocation) return { score: 60, evidence: 'JD未指定地点', risk: '' };

  // 从简历推断地点（过去公司所在城市、学校城市）
  const experiences = resume.experiences || resume.experienceList || [];
  const eduList = resume.educationList || resume.education || [];
  const cities = [];

  for (const exp of experiences) {
    const combined = (exp.company || '') + (exp.name || '') + (exp.role || '') + (exp.highlights || []).join(' ');
    const cityM = combined.match(/(北京|上海|广州|深圳|杭州|成都|南京|武汉|西安|苏州|天津|重庆|长沙|郑州|东莞|合肥|厦门|福州|济南|青岛|大连|沈阳|昆明|贵阳|南宁|海口|珠海|佛山|中山|惠州|香港)/g);
    if (cityM) cityM.forEach(c => { if (!cities.includes(c)) cities.push(c); });
  }
  for (const edu of eduList) {
    const school = edu.school || '';
    const cityM = school.match(/(北京|上海|广州|深圳|杭州|成都|南京|武汉|西安|苏州|天津|重庆|长沙|郑州|东莞|合肥|厦门|福州|济南|青岛|大连|沈阳|昆明|贵阳|南宁|海口|珠海|佛山|中山|惠州|香港)/);
    if (cityM) cityM.forEach(c => { if (!cities.includes(c)) cities.push(c); });
  }

  const exactMatch = cities.some(c => jobLocation.includes(c));
  const nearbyMatch = !exactMatch && cities.some(c => {
    const nearby = { '北京': ['天津'], '上海': ['苏州', '杭州', '南京'], '广州': ['深圳', '佛山', '东莞', '中山', '惠州', '珠海'], '深圳': ['广州', '东莞', '惠州', '香港'] };
    return (nearby[c] || []).some(n => jobLocation.includes(n)) || (nearby[jobLocation] || []).some(n => cities.includes(n));
  });

  if (exactMatch) {
    const matchedCity = cities.find(c => jobLocation.includes(c));
    return { score: 90, evidence: `地点匹配：${matchedCity} → ${jobLocation}`, risk: '' };
  }
  if (nearbyMatch) {
    return { score: 70, evidence: `地点相近：简历城市 ${cities.join('、')}，目标 ${jobLocation}`, risk: '需要 relocation，但距离不远' };
  }
  if (cities.length > 0) {
    return { score: 45, evidence: `简历城市 ${cities.join('、')}，目标 ${jobLocation}`, risk: '地点不匹配，需要 relocation' };
  }
  return { score: 50, evidence: `目标地点：${jobLocation}（简历中未确认所在地）`, risk: '地点不匹配可能导致面试安排困难' };
}

// ===== 4. HR 顾虑 =====

function generateHRConcerns(job, resume, skillMatch) {
  const concerns = [];
  const screeningSignals = assessScreeningSignals(job, resume);

  // 经验年限不足
  if (screeningSignals.experienceFit.risk) concerns.push(screeningSignals.experienceFit.risk);

  // 学历不达标
  if (screeningSignals.educationFit.risk) concerns.push(screeningSignals.educationFit.risk);

  // 技能缺口
  if (skillMatch) {
    const missing = skillMatch.missingSkills || [];
    if (missing.length > 0) {
      concerns.push(`缺少 ${missing.length} 项关键技能：${missing.map(s => s.jdSkill || s.label || s).slice(0, 3).join('、')}`);
    }
  }

  // 行业不匹配
  if (screeningSignals.industryFit.risk) concerns.push(screeningSignals.industryFit.risk);

  // 实习相关顾虑
  if (screeningSignals.internshipFit.risk) concerns.push(screeningSignals.internshipFit.risk);

  // 工作模式顾虑
  if (screeningSignals.workModeFit?.risk) concerns.push(screeningSignals.workModeFit.risk);

  // 经历分散
  const experiences = resume.experiences || resume.experienceList || [];
  const roleTypes = [...new Set(experiences.map(e => e.role).filter(Boolean))];
  if (roleTypes.length > 3) concerns.push(`角色经历分散（${roleTypes.length}种），职业路径不够清晰`);

  // 技能与经历不匹配
  const skillsCount = (resume.hardSkills?.techStack || []).length + (resume.hardSkills?.tools || []).length;
  if (skillsCount > 10 && experiences.length <= 1) concerns.push('技能列表丰富但缺少相应经历支撑，可信度存疑');

  return concerns;
}

// ===== 5. 面试概率估算 =====

function calculateInterviewProbability(knockoutCriteria, screeningSignals, skillMatch) {
  const failedCount = (knockoutCriteria.failed || []).length;
  const uncertainCount = (knockoutCriteria.uncertain || []).length;

  // 有关键失败项 -> 大幅降低概率
  if (failedCount > 0) {
    const hasStrictFail = knockoutCriteria.failed.some(f => f.strict);
    if (hasStrictFail) {
      return {
        score: Math.max(5, 25 - failedCount * 10),
        reason: `存在 ${failedCount} 项硬性门槛未通过，面试概率较低。建议评估是否有补充材料或例外情况。`,
      };
    }
  }

  // 基于筛选信号计算
  let baseScore = 60;
  const signals = [
    screeningSignals.educationFit,
    screeningSignals.experienceFit,
    screeningSignals.skillFit,
    screeningSignals.workModeFit,
    screeningSignals.locationFit,
  ];

  for (const sig of signals) {
    if (sig.score >= 70) baseScore += 8;
    else if (sig.score >= 50) baseScore += 3;
    else if (sig.score < 30) baseScore -= 15;
  }

  // 技能匹配加分
  if (skillMatch && skillMatch.score >= 70) baseScore += 10;
  else if (skillMatch && skillMatch.score >= 50) baseScore += 5;

  // 不定项扣分
  if (uncertainCount > 0) baseScore -= uncertainCount * 5;

  baseScore = Math.max(5, Math.min(95, baseScore));

  let reason;
  if (baseScore >= 75) reason = '简历整体匹配度较高，获得面试邀请的可能性较大';
  else if (baseScore >= 50) reason = '简历基本符合要求，但部分维度存在不确定性，建议在投递时针对性地补充信息';
  else if (baseScore >= 30) reason = '部分硬性条件存疑，面试概率中等偏低，建议优化简历后再投递';
  else reason = '多项硬性门槛未满足，获得面试的机会较小，建议先提升相关技能或寻找更匹配的岗位';

  return { score: baseScore, reason };
}

// ===== 6. 投递建议 =====

function generateRecommendation(knockoutCriteria, screeningSignals, skillMatch, interviewProbability) {
  const failedCount = (knockoutCriteria.failed || []).length;
  const hasStrictFail = (knockoutCriteria.failed || []).some(f => f.strict);
  const score = interviewProbability ? interviewProbability.score : 50;

  let decision;
  if (score >= 75) decision = 'strong_apply';
  else if (score >= 55) decision = 'apply';
  else if (score >= 35) decision = 'selective_apply';
  else decision = 'not_recommended';

  const rationale = [];
  const applicationStrategy = [];

  if (hasStrictFail) {
    rationale.push('存在硬性门槛不满足，即使投递也可能在HR初筛阶段被过滤');
    applicationStrategy.push('如有相关例外说明或补充材料，建议在简历或求职信中特别标注');
    applicationStrategy.push('可尝试通过内推渠道绕过HR初筛');
  }

  if (screeningSignals.skillFit.score < 50) {
    rationale.push('关键技能存在缺口');
    applicationStrategy.push('投递前优先补充缺失的关键技能，或寻找对技能要求更灵活的岗位');
  }

  if (screeningSignals.experienceFit.score < 50) {
    applicationStrategy.push('突出项目经历和实习经历中的亮点，弥补正式工作经验的不足');
  }

  if (screeningSignals.educationFit.score < 40) {
    rationale.push('学历与岗位要求有差距');
    applicationStrategy.push('寻找对学历要求较宽松的中小企业或创业公司');
  }

  switch (decision) {
    case 'strong_apply':
      rationale.push('简历与JD匹配度较高，建议积极投递');
      applicationStrategy.push('投递时附上定制化的求职信');
      applicationStrategy.push('准备面试时重点展示匹配的技能和项目经验');
      break;
    case 'apply':
      rationale.push('简历基本符合要求');
      applicationStrategy.push('针对性地修改简历中与JD相关的经历描述');
      applicationStrategy.push('准备1-2个相关的STAR案例');
      break;
    case 'selective_apply':
      rationale.push('部分条件不满足，建议有选择地投递');
      applicationStrategy.push('优先投递技能要求更匹配的类似岗位');
      applicationStrategy.push('如果是心仪公司，建议走内推渠道');
      break;
    case 'not_recommended':
      rationale.push('多项关键条件不满足，不建议当前投递');
      applicationStrategy.push('先针对性提升技能（3-6个月）后再投递');
      applicationStrategy.push('寻找更匹配的入门级或低要求岗位积累经验');
      break;
  }

  return {
    decision,
    rationale,
    applicationStrategy,
  };
}

module.exports = {
  analyzeHRFit,
  extractKnockoutCriteria,
  assessRoleCompetencyFit,
  assessScreeningSignals,
  generateHRConcerns,
  assessWorkModeFit,
};
