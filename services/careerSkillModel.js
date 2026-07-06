/**
 * 猎头 / 职业规划视角简历分析模型 v1.0
 * 基于规则和证据，提供职业规划师级别的简历评估
 * 不调用外部API，基于结构化字段推断
 */

const { normalizeSkill } = require('./skillOntology');

// ===== 知名公司列表 =====
const TOP_COMPANIES = [
  '阿里巴巴', '腾讯', '字节跳动', '百度', '美团', '京东', '拼多多', '快手', '小红书', '滴滴',
  '华为', '小米', 'OPPO', 'vivo', '大疆',
  '谷歌', '苹果', '微软', '亚马逊', 'Meta', 'Facebook', 'Netflix', 'Uber', 'Airbnb', 'LinkedIn',
  '麦肯锡', 'BCG', '波士顿咨询', '贝恩', '德勤', '普华永道', '安永', '毕马威',
  '高盛', '摩根士丹利', '摩根大通', '花旗', '中金', '中信证券',
  '特斯拉', '英伟达', 'NVIDIA', 'OpenAI', 'Anthropic', 'DeepMind',
];

const TOP_UNIVERSITIES = [
  '清华大学', '北京大学', '复旦大学', '上海交通大学', '浙江大学', '南京大学', '中国科学技术大学', '中科大',
  '哈佛', 'MIT', 'Stanford', '斯坦福', 'Oxford', '牛津', 'Cambridge', '剑桥', 'CMU', 'Berkeley',
  'ETH', '帝国理工', 'Imperial', 'NUS', '东京大学', 'ETH Zurich', 'EPFL',
];

// ===== 主分析函数 =====

function analyzeCareerProfile(resume) {
  if (!resume) return null;

  const positioning = assessPositioning(resume);
  const marketability = assessMarketability(resume);
  const careerCapital = assessCareerCapital(resume);
  const transferability = assessTransferability(resume);
  const resumeNarrative = assessResumeNarrative(resume, positioning, careerCapital);

  return {
    positioning,
    marketability,
    careerCapital,
    transferability,
    resumeNarrative,
  };
}

// ===== 1. 职业定位评估 =====

function assessPositioning(resume) {
  const experiences = resume.experiences || resume.experienceList || [];
  const education = resume.education || resume.educationList || [];
  const basicInfo = resume.basicInfo || {};
  const name = basicInfo.name || resume.name || '';
  const skills = resume.hardSkills || {};
  const domains = skills.domains || [];

  // 判断当前阶段
  const workExps = experiences.filter(e => e.type === 'work' || e.type === 'internship');
  const hasFullTime = experiences.some(e => e.type === 'work');
  const hasInternship = experiences.some(e => e.type === 'internship');
  const totalWorkYears = computeWorkYears(workExps);

  let seniorityLevel = 'unknown';
  if (totalWorkYears >= 8) seniorityLevel = 'senior';
  else if (totalWorkYears >= 4) seniorityLevel = 'mid';
  else if (totalWorkYears >= 1) seniorityLevel = 'junior';
  else if (hasInternship || experiences.some(e => e.type === 'project')) seniorityLevel = 'entry';
  else if (experiences.length === 0) seniorityLevel = 'intern';

  // 推断目标角色
  const targetRoles = inferTargetRoles(experiences, skills, domains);

  // 定位清晰度
  let targetClarity = 50;
  if (targetRoles.length >= 2) targetClarity += 15;
  if (domains.length >= 2) targetClarity += 15;
  if (basicInfo.github || resume.github) targetClarity += 5;
  if (totalWorkYears > 0) targetClarity += 10;
  targetClarity = Math.min(100, targetClarity);
  if (targetRoles.length === 0) targetClarity = Math.min(targetClarity, 30);
  if (domains.length === 0) targetClarity = Math.min(targetClarity, 25);

  const risks = [];
  if (targetRoles.length === 0) risks.push('无法从经历中推断目标岗位方向，求职定位不明确');
  if (domains.length === 0) risks.push('缺少明确的行业/领域定位');
  if (!hasFullTime && !hasInternship && experiences.length > 0) {
    risks.push('全部为项目经历，缺少正式工作或实习经验，竞争力偏弱');
  }
  if (targetRoles.length > 4) risks.push('目标方向过多，建议聚焦1-2个核心方向');

  const rolesStr = targetRoles.length > 0 ? targetRoles.slice(0, 3).join('、') : '待明确';
  const domainsStr = domains.length > 0 ? domains.slice(0, 3).join('、') : '待明确';

  return {
    targetClarity,
    seniorityLevel,
    targetRoles,
    positioningStatement: targetRoles.length > 0
      ? `${name || '候选人'}定位于${rolesStr}方向，${domainsStr}领域，${seniorityLevel === 'intern' ? '处于求职初期' : seniorityLevel === 'senior' ? '具备资深经验' : seniorityLevel === 'mid' ? '具备一定经验' : '处于成长阶段'}`
      : `${name || '候选人'}的职业定位尚不清晰，建议明确目标方向`,
    risks,
  };
}

function inferTargetRoles(experiences, skills, domains) {
  const roles = new Set();
  const techStack = skills.techStack || [];
  const allSkills = [...techStack, ...(skills.tools || []), ...domains].join(' ').toLowerCase();

  // 从经历角色推断
  for (const exp of experiences) {
    const role = (exp.role || '').toLowerCase();
    if (role.includes('数据') || role.includes('分析') || role.includes('data')) roles.add('数据分析师');
    if (role.includes('产品') || role.includes('product')) roles.add('产品经理');
    if (role.includes('开发') || role.includes('工程') || role.includes('研发') || role.includes('软件')) roles.add('软件工程师');
    if (role.includes('算法') || role.includes('ai') || role.includes('人工智能')) roles.add('算法工程师');
    if (role.includes('运营')) roles.add('运营');
    if (role.includes('市场') || role.includes('营销')) roles.add('市场营销');
    if (role.includes('咨询') || role.includes('顾问')) roles.add('咨询顾问');
    if (role.includes('设计')) roles.add('设计师');
    if (role.includes('管理') || role.includes('经理') || role.includes('总监')) roles.add('管理者');
  }

  // 从技能推断
  if (allSkills.includes('python') && allSkills.includes('sql') && allSkills.includes('机器学习')) roles.add('数据科学家');
  if (allSkills.includes('python') && allSkills.includes('sql') && !allSkills.includes('机器学习')) roles.add('数据分析师');
  if (allSkills.includes('react') || allSkills.includes('vue') || allSkills.includes('angular')) roles.add('前端工程师');
  if (allSkills.includes('java') || allSkills.includes('go') || allSkills.includes('spring')) roles.add('后端工程师');
  if (allSkills.includes('gurobi') || allSkills.includes('cplex') || allSkills.includes('运筹') || allSkills.includes('路径优化')) roles.add('运筹优化工程师');

  return [...roles];
}

// ===== 2. 市场竞争力评估 =====

function assessMarketability(resume) {
  let score = 50;
  const strengths = [];
  const weaknesses = [];
  const recruiterConcerns = [];

  const workExperience = resume.workExperience || [];
  const projectExperience = resume.projectExperience || [];
  const experiences = resume.experiences || resume.experienceList || [...workExperience, ...projectExperience];
  const education = resume.education || resume.educationList || [];
  const achievements = resume.achievements || resume.quantifiedAchievements || [];
  const skills = resume.hardSkills || {};
  const techStack = skills.techStack || [];
  const domains = skills.domains || [];

  // 大厂经验 (基于 workExperience)
  const pastCompanies = resume.pastCompanies || [];
  const topCompanies = pastCompanies.filter(c => TOP_COMPANIES.some(tc => c.includes(tc)));
  if (topCompanies.length > 0) {
    score += 10;
    strengths.push(`大厂背景：${topCompanies.join('、')}`);
  } else if (pastCompanies.length > 0) {
    score += 3;
  } else if (workExperience.length === 0 && projectExperience.length > 0) {
    weaknesses.push('缺少正式工作经历');
    recruiterConcerns.push('候选人无正式工作经历，仅有项目经验');
  } else if (pastCompanies.length === 0) {
    weaknesses.push('缺少知名企业背景');
    recruiterConcerns.push('候选人无大厂或知名企业工作经历，简历筛选阶段可能被过滤');
  }

  // 学历
  const hasTopUni = education.some(e => TOP_UNIVERSITIES.some(u => (e.school || '').includes(u)));
  if (hasTopUni) {
    score += 8;
    strengths.push('名校背景，在简历初筛阶段有优势');
  }

  // 技能数量和质量
  if (techStack.length >= 8) { score += 5; strengths.push(`技能栈丰富（${techStack.length}+ 技术项）`); }
  else if (techStack.length >= 5) { score += 3; }
  else { weaknesses.push('技能栈较窄'); recruiterConcerns.push('技术技能项偏少，可能无法满足多样化岗位需求'); }

  // 行业专注度
  if (domains.length >= 2) { score += 5; strengths.push(`行业聚焦：${domains.slice(0, 3).join('、')}`); }
  else { weaknesses.push('行业/领域定位不清晰'); recruiterConcerns.push('没有明确的行业方向，HR难以判断候选人与岗位的匹配度'); }

  // 量化成果
  if (achievements.length >= 5) { score += 7; strengths.push(`量化成果丰富（${achievements.length}项）`); }
  else if (achievements.length >= 2) { score += 3; }
  else { weaknesses.push('缺少量化成果'); recruiterConcerns.push('简历缺少数据支撑的成果描述，说服力不足'); }

  // 项目经验 (区分于工作经历)
  if (projectExperience.length >= 3) { score += 5; strengths.push(`项目经历丰富（${projectExperience.length}个）`); }
  else if (projectExperience.length > 0 && workExperience.length === 0) {
    strengths.push(`有 ${projectExperience.length} 个项目经历`);
    recruiterConcerns.push('项目经历较强，但正式工作/实习场景证据不足');
  } else if (experiences.length === 0) {
    weaknesses.push('缺少可展示的项目或工作经历');
    recruiterConcerns.push('简历几乎为空，无法评估实际能力');
  }

  // 经历分散度检查
  const allRoles = [...new Set(experiences.map(e => e.role).filter(Boolean))];
  if (allRoles.length > 3) {
    weaknesses.push('经历涉及角色过多，职业路径不够聚焦');
    recruiterConcerns.push(`角色跨度大（${allRoles.length}种），HR可能认为缺乏职业规划`);
  }

  score = Math.max(0, Math.min(100, score));

  return { score, strengths, weaknesses, recruiterConcerns };
}

// ===== 3. 职业资本评估 =====

function assessCareerCapital(resume) {
  const education = resume.education || resume.educationList || [];
  const workExperience = resume.workExperience || [];
  const projectExperience = resume.projectExperience || [];
  const experiences = resume.experiences || resume.experienceList || [...workExperience, ...projectExperience];
  const achievements = resume.achievements || resume.quantifiedAchievements || [];
  const skills = resume.hardSkills || {};
  const pastCompanies = resume.pastCompanies || [];

  const educationSignal = assessEducationSignal(education);
  const companySignal = assessCompanySignal(pastCompanies, experiences);
  const workExperienceSignal = assessWorkExperienceSignal(workExperience);
  const projectExperienceSignal = assessProjectExperienceSignal(projectExperience);
  const projectSignal = assessProjectSignal(experiences); // 兼容旧字段
  const quantificationSignal = assessQuantificationSignal(achievements);
  const domainSignal = assessDomainSignal(skills, experiences);
  const leadershipSignal = assessLeadershipSignal(experiences);

  return {
    educationSignal,
    companySignal,
    workExperienceSignal,
    projectExperienceSignal,
    projectSignal,
    quantificationSignal,
    domainSignal,
    leadershipSignal,
  };
}

// 新增：工作经历信号（公司/岗位可信度、职场场景证明、业务落地经验）
function assessWorkExperienceSignal(workExperience) {
  const evidence = [];
  let score = 20;
  let risk = '';

  if (workExperience.length === 0) {
    risk = '无正式工作经历，企业认可度存疑';
    return { score: 0, evidence: [], risk };
  }

  score = 35 + workExperience.length * 10;
  evidence.push(`${workExperience.length} 段工作/实习经历`);

  const topCompanies = workExperience.filter(e =>
    TOP_COMPANIES.some(tc => (e.company || e.organization || '').includes(tc))
  );
  if (topCompanies.length > 0) {
    score = Math.min(100, score + 20);
    evidence.push(`含 ${topCompanies.length} 段知名企业经历`);
  }

  const hasSeniorRole = workExperience.some(e => {
    const role = e.role || '';
    return /高级|资深|经理|总监|主管|负责人|专家/.test(role);
  });
  if (hasSeniorRole) { score = Math.min(100, score + 10); evidence.push('有高级/管理角色'); }

  const withQuant = workExperience.filter(e => (e.metrics || e.quantifiedResults || []).length > 0);
  if (withQuant.length > 0) {
    score = Math.min(100, score + 8);
    evidence.push(`${withQuant.length} 段经历有量化成果`);
  }

  if (workExperience.length === 1 && workExperience[0]?.type === 'internship') {
    risk = '仅有实习经历，无正式全职工作经验';
  }

  return { score: Math.min(100, score), evidence, risk };
}

// 新增：项目经历信号（含金量、技术复杂度、成果量化、岗位卖点转化）
function assessProjectExperienceSignal(projectExperience) {
  const evidence = [];
  let score = 10;
  let risk = '';

  if (projectExperience.length === 0) {
    risk = '无项目经历，无法通过项目评估实际能力';
    return { score: 0, evidence: [], risk };
  }

  score = 25 + projectExperience.length * 10;
  evidence.push(`${projectExperience.length} 个项目/研究经历`);

  const withQuant = projectExperience.filter(p => (p.metrics || p.quantifiedResults || []).length > 0);
  if (withQuant.length > 0) {
    score = Math.min(100, score + 12);
    evidence.push(`${withQuant.length} 个项目有量化成果`);
  }

  const hasComplex = projectExperience.some(p => {
    const text = [(p.name || ''), ...(p.highlights || [])].join(' ');
    return /系统|平台|架构|模型|算法|大模型|AI|深度学习|高并发|大数据/.test(text);
  });
  if (hasComplex) { score = Math.min(100, score + 10); evidence.push('含高技术复杂度项目'); }

  const hasCompetition = projectExperience.some(p => p.type === 'competition');
  if (hasCompetition) { score = Math.min(100, score + 5); evidence.push('有竞赛经历'); }

  return { score: Math.min(100, score), evidence, risk };
}

function assessEducationSignal(education) {
  if (education.length === 0) return { score: 0, evidence: [], risk: '未检测到教育背景，这是重大信号缺失' };

  // 取最高学历，而非第一条
  const ranks = { '博士': 90, '硕士': 75, '本科': 55, '大专': 30, '高中': 15, '未知': 20 };
  const degreeRank = { '博士': 5, '硕士': 4, '本科': 3, '大专': 2, '高中': 1, '未知': 0 };
  const sorted = [...education].sort((a, b) => (degreeRank[b.degree] ?? 0) - (degreeRank[a.degree] ?? 0));
  const top = sorted[0];

  const isTopSchool = TOP_UNIVERSITIES.some(u => (top.school || '').includes(u));
  const evidence = [`${top.degree || '未知学位'} - ${top.school || '未知学校'} ${top.major || ''}`];

  let score = 40;
  if (top.degree) {
    score = ranks[top.degree] || 40;
  }
  if (isTopSchool) score = Math.min(100, score + 20);
  if (top.exchange) { score = Math.min(100, score + 10); evidence.push(`交换经历：${top.exchange}`); }
  if (top.gpa) evidence.push(`GPA: ${top.gpa}`);

  let risk = '';
  if (score < 40) risk = '学历背景偏弱，可能无法通过部分企业的学历门槛';
  if (!top.school && !top.degree) risk = '缺少完整教育信息';

  return { score, evidence, risk };
}

function assessCompanySignal(pastCompanies, experiences) {
  const topCompanies = pastCompanies.filter(c => TOP_COMPANIES.some(tc => c.includes(tc)));
  const evidence = [];
  let score = 20;

  if (pastCompanies.length > 0) {
    evidence.push(`过往雇主：${pastCompanies.join('、')}`);
    score = 35;
  }
  if (topCompanies.length > 0) {
    score = 60 + topCompanies.length * 10;
    evidence.push(`知名企业：${topCompanies.join('、')}`);
  }
  if (pastCompanies.length >= 3) { score = Math.min(100, score + 10); evidence.push('多家企业经历，适应性强'); }

  let risk = '';
  if (pastCompanies.length === 0) risk = '无正式工作经历，企业认可度存疑';
  else if (topCompanies.length === 0) risk = '缺少头部企业背景，在竞争激烈岗位中处于劣势';

  return { score: Math.min(100, score), evidence, risk };
}

function assessProjectSignal(experiences) {
  const projects = experiences.filter(e => e.type === 'project' || e.type === 'research');
  const workExps = experiences.filter(e => e.type === 'work' || e.type === 'internship');
  const evidence = [];
  let score = 30;

  if (projects.length > 0) {
    score = 50;
    evidence.push(`${projects.length} 个项目/研究经历`);
    const withQuant = projects.filter(p => (p.quantifiedResults || []).length > 0);
    if (withQuant.length > 0) { score += 10; evidence.push(`${withQuant.length} 个项目有量化成果`); }
  }

  if (workExps.length > 0) {
    score += workExps.length * 8;
    const seniorRoles = workExps.filter(e => {
      const role = (e.role || '').toLowerCase();
      return role.includes('高级') || role.includes('资深') || role.includes('经理') || role.includes('主管');
    });
    if (seniorRoles.length > 0) { score += 15; evidence.push(`${seniorRoles.length} 个高级/管理角色`); }
  }

  let risk = '';
  if (projects.length + workExps.length === 0) risk = '无任何项目或工作经历，无法评估实际能力';
  else if (projects.length > 3 && workExps.length === 0) risk = '仅有项目经验无正式工作经历，实战经验待验证';

  return { score: Math.min(100, Math.max(0, score)), evidence, risk };
}

function assessQuantificationSignal(achievements) {
  let score = 0;
  const evidence = [];

  if (achievements.length > 0) {
    score = 30 + achievements.length * 5;
    evidence.push(`${achievements.length} 个量化成果`);
    const highImpact = achievements.filter(a => {
      const desc = (a.description || '').toLowerCase();
      return /万|亿|1000|500|翻倍|增长.*[3-9]\d|提升.*[3-9]\d%/.test(desc);
    });
    if (highImpact.length > 0) { score += 15; evidence.push(`${highImpact.length} 个高影响力成果`); }
  }

  let risk = '';
  if (achievements.length === 0) risk = '简历缺少量化成果，无法证明工作产出和影响力';
  else if (achievements.length < 3) risk = '量化成果偏少，建议补充更多数据驱动的成果描述';

  return { score: Math.min(100, score), evidence, risk };
}

function assessDomainSignal(skills, experiences) {
  const domains = skills.domains || [];
  const evidence = [];
  let score = 10;

  if (domains.length > 0) {
    score = 40 + domains.length * 10;
    evidence.push(`领域标签：${domains.slice(0, 5).join('、')}`);
  }
  if (domains.length >= 3) { score += 10; evidence.push('多领域交叉背景'); }

  let risk = '';
  if (domains.length === 0) risk = '缺少领域标签，职业方向不够聚焦';
  else if (domains.length > 5) risk = '涉及领域过多（' + domains.length + '个），可能显得不够专注';

  return { score: Math.min(100, score), evidence, risk };
}

function assessLeadershipSignal(experiences) {
  const leadershipRoles = experiences.filter(e => {
    const role = (e.role || '').toLowerCase();
    return role.includes('负责') || role.includes('经理') || role.includes('主管') || role.includes('总监')
      || role.includes('lead') || role.includes('team lead') || role.includes('head');
  });
  const evidence = [];
  let score = 0;

  if (leadershipRoles.length > 0) {
    score = 30 + leadershipRoles.length * 15;
    evidence.push(`${leadershipRoles.length} 个管理/负责角色：${leadershipRoles.map(e => e.role).slice(0, 3).join('、')}`);
  }

  let risk = '';
  if (leadershipRoles.length === 0) risk = '缺少带团队或负责项目的角色经验';

  return { score: Math.min(100, score), evidence, risk };
}

// ===== 4. 可迁移性评估 =====

function assessTransferability(resume) {
  const skills = resume.hardSkills || {};
  const techStack = skills.techStack || [];
  const domains = skills.domains || [];
  const experiences = resume.experiences || resume.experienceList || [];

  const transferableSkills = [];

  // 通用技能
  if (techStack.some(s => /python|sql|excel/i.test(s))) transferableSkills.push('数据分析能力（可跨行业复用）');
  if (techStack.some(s => /react|vue|javascript|typescript/i.test(s))) transferableSkills.push('前端开发能力（需求广泛）');
  if (techStack.some(s => /java|go|python|node/i.test(s))) transferableSkills.push('后端开发能力（行业通用）');
  if (techStack.some(s => /docker|kubernetes|git|ci/i.test(s))) transferableSkills.push('DevOps 能力（工程技术通用）');

  // 软技能
  const softSkills = [...(resume.softSkills?.business || []), ...(resume.softSkills?.analysis || []), ...(resume.softSkills?.management || [])];
  if (softSkills.length > 0) transferableSkills.push(`软技能：${softSkills.slice(0, 5).join('、')}`);

  // 邻接角色分析
  const adjacentRoles = [];
  const allRoles = experiences.map(e => e.role || '').filter(Boolean).map(r => r.toLowerCase());
  if (allRoles.some(r => r.includes('数据') || r.includes('分析'))) {
    adjacentRoles.push('数据分析师 → 数据科学家 / 商业分析师 / 产品分析师');
  }
  if (allRoles.some(r => r.includes('产品'))) {
    adjacentRoles.push('产品经理 → 增长产品 / 技术产品 / AI产品');
  }
  if (allRoles.some(r => r.includes('开发') || r.includes('工程') || r.includes('软件'))) {
    adjacentRoles.push('软件工程师 → 技术管理 / 架构师 / 技术产品经理');
  }
  if (allRoles.some(r => r.includes('咨询'))) {
    adjacentRoles.push('咨询顾问 → 商业分析 / 战略 / 投资分析');
  }

  const riskyRoleTransitions = [];
  if (allRoles.length > 3) riskyRoleTransitions.push('角色经验分散，转换到单一专业岗位时可能被视为"经验不聚焦"');
  if (domains.length > 5) riskyRoleTransitions.push('涉及过多行业领域，深扎某一领域时可能需要重新积累');

  return { transferableSkills, adjacentRoles, riskyRoleTransitions };
}

// ===== 5. 简历叙事分析 =====

function assessResumeNarrative(resume, positioning, careerCapital) {
  const experiences = resume.experiences || resume.experienceList || [];
  const achievements = resume.achievements || resume.quantifiedAchievements || [];
  const domains = (resume.hardSkills || {}).domains || [];

  let mainStoryline = '';
  const fragmentedSignals = [];
  const missingEvidence = [];
  const rewritePriorities = [];

  // 判断主线
  if (positioning.targetRoles.length >= 2 && domains.length >= 2) {
    mainStoryline = `候选人呈现"${domains.slice(0, 2).join('+')}领域${positioning.targetRoles[0]}"的职业主线`;
  } else if (positioning.targetRoles.length >= 1) {
    mainStoryline = `职业方向偏向${positioning.targetRoles[0]}，但定位有待强化`;
  } else {
    mainStoryline = '职业叙事不清晰，建议思考"我想成为什么样的专业人才"';
    fragmentedSignals.push('经历之间缺少职业发展主线');
  }

  // 碎片化信号
  const roleTypes = [...new Set(experiences.map(e => e.type))];
  if (roleTypes.length > 3) fragmentedSignals.push('经历类型过于多样（' + roleTypes.join('、') + '），建议聚焦');

  const allBullets = experiences.flatMap(e => e.highlights || e.bullets || []);
  if (allBullets.length > 20) fragmentedSignals.push(`bullet数量过多（${allBullets.length}条），建议精简到每个经历3-5个核心点`);

  // 缺失证据
  if (careerCapital.quantificationSignal.score < 40) {
    missingEvidence.push('缺少可量化的成果描述（如：提升XX%、降低YY成本、增长ZZ万用户）');
    rewritePriorities.push({ priority: 1, area: '量化成果', action: '为每条经历添加至少1个量化结果，用数字说话' });
  }

  if (careerCapital.companySignal.score < 40) {
    missingEvidence.push('缺少有说服力的公司/组织背书');
    rewritePriorities.push({ priority: 2, area: '背景展示', action: '补充实习/项目中接触到的知名客户或合作方' });
  }

  if (positioning.targetClarity < 50) {
    missingEvidence.push('求职方向不够明确，未在简历中传达职业目标');
    rewritePriorities.push({ priority: 3, area: '职业定位', action: '在简历开头增加职业目标陈述（1-2句）' });
  }

  if (careerCapital.projectSignal.score < 50) {
    missingEvidence.push('项目/工作经历展示不够充分');
    rewritePriorities.push({ priority: 4, area: '经历展示', action: '用STAR结构重写经历：情境-任务-行动-结果' });
  }

  if (careerCapital.leadershipSignal.score < 30) {
    missingEvidence.push('缺少领导力或主动性的证据');
    rewritePriorities.push({ priority: 5, area: '主动性展示', action: '补充独立负责、主导或推动的项目细节' });
  }

  return {
    mainStoryline,
    fragmentedSignals,
    missingEvidence,
    rewritePriorities,
  };
}

// ===== 辅助函数 =====

function computeWorkYears(workExps) {
  if (workExps.length === 0) return 0;
  let total = 0;
  for (const exp of workExps) {
    if (exp.startDate) {
      const start = parseInt(exp.startDate);
      const end = (exp.endDate && exp.endDate !== '至今') ? parseInt(exp.endDate) : new Date().getFullYear();
      total += Math.max(0, end - start);
    }
  }
  return total > 0.3 ? Math.round(total * 10) / 10 : 0;
}

// ===== 便捷函数 =====

function assessMarketabilityShort(resume) {
  return assessMarketability(resume);
}

function assessCareerCapitalShort(resume) {
  return assessCareerCapital(resume);
}

function assessTransferabilityShort(resume) {
  return assessTransferability(resume);
}

function generateCareerRewritePriorities(resume) {
  const positioning = assessPositioning(resume);
  const careerCapital = assessCareerCapital(resume);
  const narrative = assessResumeNarrative(resume, positioning, careerCapital);
  return narrative.rewritePriorities;
}

module.exports = {
  analyzeCareerProfile,
  assessMarketability: assessMarketabilityShort,
  assessCareerCapital: assessCareerCapitalShort,
  assessTransferability: assessTransferabilityShort,
  generateCareerRewritePriorities,
};
