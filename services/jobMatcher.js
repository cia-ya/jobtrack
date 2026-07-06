/**
 * 6维度加权人岗匹配引擎 v3.1
 * 总分100分：硬技能30% | 行业经验20% | 项目经历20% | 学历背景10% | 软技能10% | 成果量化10%
 * 输出：匹配报告 + skillMatch + hrFit + 3版自我介绍
 * 集成标准化 skills 本体 + HR 筛选视角
 */

const { findSkillById, findSkillByLabel } = require('./skillOntology');
const { analyzeHRFit } = require('./hrFitModel');

// ===== JD关键词提取 =====
function extractJdKeywords(jdText, position) {
  const text = (jdText + ' ' + position).toLowerCase();

  const techSkills = [];
  const skillPatterns = [
    'python', 'r\\b', 'sql', 'java', 'javascript', 'typescript', 'react', 'vue', 'angular',
    'node', 'django', 'flask', 'spring', 'golang', 'rust', 'docker', 'kubernetes', 'k8s',
    'mysql', 'postgresql', 'mongodb', 'redis', 'elasticsearch', 'aws', '阿里云', 'git', 'linux',
    '机器学习', '深度学习', 'nlp', '自然语言处理', '计算机视觉', '数据挖掘', '预测建模',
    'tableau', 'power bi', '数据可视化', 'spark', 'hadoop', 'kafka', 'hive',
    'pytorch', 'tensorflow', 'scikit-learn', 'pandas', 'numpy', '爬虫',
    'gurobi', 'cplex', '运筹', '优化', 'jupyter', 'matlab',
    '微服务', '分布式', '高并发', '性能优化', '敏捷', 'scrum', '自动化测试',
    'aigc', '大模型', 'llm', 'langchain', 'prompt', 'rag',
  ];
  for (const s of skillPatterns) {
    if (text.includes(s)) techSkills.push(s);
  }

  const domains = [];
  const domainPatterns = [
    '物流', '供应链', '无人机', '低空', '交通', '出行', '自动驾驶',
    '教育', '在线教育', 'ai教育', '教育科技', 'edtech',
    '电商', '零售', '新零售', 'o2o', '本地生活',
    '金融', '银行', '保险', '证券', '支付', '信贷', '风控',
    '医疗', '健康', '制药', '生物', '医药',
    '能源', '新能源', '碳中和', '碳交易', 'esg',
    '政府', '政务', '数字化', '智慧城市', '数字政府',
    '咨询', '战略', '管理咨询', '行业研究',
    '互联网', '科技', '软件', 'saas', 'paas', '云计算',
    '制造', '工业', '智能制造', '工业互联网',
    '游戏', '娱乐', '社交', '社区', '内容', '短视频',
    '汽车', '车联网', '新能源车',
  ];
  for (const d of domainPatterns) {
    if (text.includes(d)) domains.push(d);
  }

  const softReqs = [];
  if (/沟通|表达|协作|团队|协调|合作/.test(text)) softReqs.push('沟通协作');
  if (/领导|管理|带领|团队管理|项目[经管]/.test(text)) softReqs.push('领导管理');
  if (/分析|数据|研究|调研|报告/.test(text)) softReqs.push('分析研究');
  if (/商业|业务|产品|运营|市场/.test(text)) softReqs.push('商业思维');
  if (/创新|创业|0到1|从零|搭建/.test(text)) softReqs.push('创新搭建');
  if (/逻辑|结构化|系统|框架/.test(text)) softReqs.push('逻辑思维');

  const eduReqs = {};
  if (/博士/.test(text)) eduReqs.degree = '博士';
  else if (/硕士|研究生/.test(text)) eduReqs.degree = '硕士';
  else if (/本科|学士/.test(text)) eduReqs.degree = '本科';
  if (/985|211|双一流|名校|重点/.test(text)) eduReqs.prestige = true;
  const majorM = text.match(/(?:计算机|软件|数据|人工智能|金融|经济|管理|物流|工程|数学|统计|物理|化学|生物)[^\s,，]{0,10}/);
  if (majorM) eduReqs.majorHint = majorM[0];

  const expYearsM = text.match(/(\d+)[-~至到]?\s*(\d+)?\s*年(?:以上)?(?:工作)?经验/);
  const expYears = expYearsM ? parseInt(expYearsM[1]) : null;

  return { techSkills, domains, softReqs, eduReqs, expYears, fullText: text };
}

// ===== 维度1: 硬技能匹配 (30%) =====
function calcHardSkillMatch(jdKeywords, resume) {
  const jdSkills = jdKeywords.techSkills.map(s => s.toLowerCase());
  const resumeSkills = [
    ...(resume.hardSkills?.techStack || []),
    ...(resume.hardSkills?.tools || []),
  ].map(s => s.toLowerCase());

  if (jdSkills.length === 0) return { score: 50, weight: 0.30, details: 'JD中未识别到明确技能要求', matched: [], unmatched: [] };

  const matched = [];
  const partialMatched = [];
  const unmatched = [];

  for (const js of jdSkills) {
    const exactMatch = resumeSkills.some(rs => rs === js || rs.includes(js) || js.includes(rs));
    if (exactMatch) {
      matched.push(js);
    } else {
      // 部分匹配：同一领域
      const related = resumeSkills.some(rs => {
        const pairs = [
          ['python', 'pandas'], ['python', 'numpy'], ['python', 'scikit-learn'],
          ['sql', 'mysql'], ['sql', 'postgresql'], ['机器学习', 'pytorch'],
          ['机器学习', 'tensorflow'], ['react', 'vue'], ['docker', 'kubernetes'],
          ['tableau', 'power bi'], ['power bi', 'powerbi'],
        ];
        return pairs.some(([a, b]) =>
          (js.includes(a) || a.includes(js)) && (rs.includes(b) || b.includes(rs)) ||
          (js.includes(b) || b.includes(js)) && (rs.includes(a) || a.includes(rs))
        );
      });
      if (related) partialMatched.push(js);
      else unmatched.push(js);
    }
  }

  const effectiveTotal = jdSkills.length;
  const effectiveMatched = matched.length + partialMatched.length * 0.5;
  const rate = effectiveMatched / effectiveTotal;
  const score = Math.round(rate * 100);

  return {
    score,
    weight: 0.30,
    details: matched.length > 0
      ? `匹配 ${matched.length} 项（${matched.slice(0, 5).join('、')}）${partialMatched.length > 0 ? '，部分匹配 ' + partialMatched.length + ' 项' : ''}`
      : '未找到明确技能匹配',
    matched,
    partialMatched,
    unmatched,
  };
}

// ===== 维度2: 行业经验匹配 (20%) =====
function calcIndustryMatch(jdKeywords, resume) {
  const jdDomains = jdKeywords.domains;
  const resumeDomains = (resume.hardSkills?.domains || []).map(d => d.toLowerCase());
  const experienceText = (resume.experiences || []).map(e =>
    (e.company || '') + (e.name || '') + (e.description || '') + (e.highlights || []).join(' ')
  ).join(' ').toLowerCase();

  const matched = [];
  const related = [];

  for (const d of jdDomains) {
    if (resumeDomains.some(rd => rd.includes(d) || d.includes(rd))) {
      matched.push(d);
    } else if (experienceText.includes(d)) {
      related.push(d);
    }
  }

  const total = jdDomains.length || 1;
  const effective = matched.length + related.length * 0.5;
  const rate = effective / total;
  const score = jdDomains.length === 0 ? 50 : Math.round(rate * 100);

  return {
    score,
    weight: 0.20,
    details: matched.length > 0
      ? `匹配 ${matched.length} 个行业领域（${matched.join('、')}）`
      : related.length > 0 ? `相关领域：${related.join('、')}` : '行业经验无直接匹配',
    matched,
    related,
  };
}

// ===== 维度3: 项目经历匹配 (20%) =====
function calcProjectMatch(jdKeywords, resume) {
  const jdText = jdKeywords.fullText;
  const experiences = resume.experiences || [];
  if (experiences.length === 0) return { score: 0, weight: 0.20, details: '未检测到项目经历', topProjects: [] };

  // 提取JD核心职责关键词
  const responsibilityKeywords = [];
  const respPatterns = [
    /(?:负责|主导|参与|承担|完成)[^。，,\n]{5,60}/g,
    /(?:要求|需要|具备|熟悉|掌握|了解)[^。，,\n]{5,60}/g,
  ];
  for (const p of respPatterns) {
    let m;
    while ((m = p.exec(jdText)) !== null) {
      responsibilityKeywords.push(m[0].toLowerCase());
    }
  }

  // 计算每个经历与JD的相关性
  const scored = experiences.map(exp => {
    const text = ((exp.company || '') + ' ' + (exp.name || '') + ' ' + (exp.role || '') + ' ' +
      (exp.description || '') + ' ' + (exp.highlights || []).join(' ')).toLowerCase();

    let relevance = 0;
    for (const kw of jdKeywords.techSkills) {
      if (text.includes(kw)) relevance += 2;
    }
    for (const kw of jdKeywords.domains) {
      if (text.includes(kw)) relevance += 3;
    }
    for (const kw of responsibilityKeywords) {
      const kwWords = kw.split(/\s+/).filter(w => w.length > 1);
      const matchCount = kwWords.filter(w => text.includes(w)).length;
      if (matchCount >= kwWords.length * 0.5) relevance += 4;
    }
    // 量化成果加分
    if (exp.quantifiedResults?.length > 0) relevance += exp.quantifiedResults.length * 2;

    return { ...exp, relevance };
  });

  scored.sort((a, b) => b.relevance - a.relevance);
  const top3 = scored.slice(0, 3);
  const avgRelevance = top3.length > 0 ? top3.reduce((s, e) => s + e.relevance, 0) / top3.length : 0;
  const maxPossible = 20;
  const score = Math.min(100, Math.round((avgRelevance / maxPossible) * 100));

  return {
    score,
    weight: 0.20,
    details: top3.length > 0
      ? `最相关经历：${top3.map(e => (e.company || e.name || '未命名') + `（关联度${e.relevance}）`).join('、')}`
      : '无相关项目经历',
    topProjects: top3.map(e => ({
      name: e.company || e.name || '',
      role: e.role || '',
      relevance: e.relevance,
      quantifiedResults: e.quantifiedResults || [],
      highlights: (e.highlights || []).slice(0, 3),
    })),
  };
}

// ===== 维度4: 学历背景匹配 (10%) =====
function calcEducationMatch(jdKeywords, resume) {
  const ranks = { '博士': 5, '硕士': 4, '本科': 3, '大专': 2, '高中': 1, '未知': 0 };

  // 优先使用 educationProfile，其次 education_level，最后 education[0]
  const profile = resume.educationProfile;
  const resumeDegree = profile?.highestDegree || resume.education_level || '';
  const resumeRank = ranks[resumeDegree] ?? 0;

  const jdDegree = jdKeywords.eduReqs.degree || '本科';
  const jdRank = ranks[jdDegree] || 3;

  // 从 educationList 中找最高学历对应的学校
  const eduList = resume.educationList || resume.education || [];
  const sortedEdu = [...eduList].sort((a, b) => (ranks[b.degree] ?? 0) - (ranks[a.degree] ?? 0));
  const highestEdu = sortedEdu[0] || {};

  if (eduList.length === 0 && !resumeDegree) {
    return { score: 30, weight: 0.10, details: '未检测到教育背景' };
  }

  let score = 0;
  const details = [];

  // 学历层级
  if (resumeRank >= jdRank) {
    score += 60;
    details.push(`学历达标（${resumeDegree} ≥ ${jdDegree}）`);
  } else if (resumeRank === jdRank - 1) {
    score += 40;
    details.push(`学历略低于要求（${resumeDegree} < ${jdDegree}）`);
  } else {
    score += 30;
    details.push(`学历低于要求（${resumeDegree} < ${jdDegree}）`);
  }

  // 学校加分
  if (highestEdu.school) {
    const isTop = UNIVERSITIES.some(u => highestEdu.school.includes(u));
    if (isTop) { score += 25; details.push(`名校背景（${highestEdu.school}）`); }
    else { score += 10; details.push(`学校：${highestEdu.school}`); }
  }

  // 交换经历加分（任意一条有交换即可）
  const hasExchange = eduList.some(e => e.exchange);
  if (hasExchange) {
    score += 15;
    details.push('有海外交换经历');
  }

  return {
    score: Math.min(100, score),
    weight: 0.10,
    details: details.join('；'),
    highestEducation: highestEdu,
  };
}

// ===== 维度5: 软技能匹配 (10%) =====
function calcSoftSkillMatch(jdKeywords, resume) {
  const jdSoftReqs = jdKeywords.softReqs;
  const resumeSoft = [
    ...(resume.softSkills?.business || []),
    ...(resume.softSkills?.analysis || []),
    ...(resume.softSkills?.management || []),
  ].map(s => s.toLowerCase());

  if (jdSoftReqs.length === 0) return { score: 60, weight: 0.10, details: 'JD中未明确软技能要求' };

  const matched = [];
  for (const req of jdSoftReqs) {
    const reqLower = req.toLowerCase();
    if (resumeSoft.some(rs => rs.includes(reqLower) || reqLower.includes(rs))) {
      matched.push(req);
    }
  }

  const rate = matched.length / jdSoftReqs.length;
  const score = Math.round(rate * 100);

  return {
    score,
    weight: 0.10,
    details: matched.length > 0 ? `匹配：${matched.join('、')}` : '软技能匹配度较低',
    matched,
  };
}

// ===== 维度6: 成果量化匹配 (10%) =====
function calcAchievementMatch(jdKeywords, resume) {
  const achievements = resume.achievements || [];
  const jdText = jdKeywords.fullText;

  if (achievements.length === 0) return { score: 0, weight: 0.10, details: '未检测到量化成果' };

  // 检查JD中是否有业绩/成果要求
  const hasPerformanceReq = /业绩|KPI|OKR|目标|指标|增长|提升|降低|完成|达成|营收|用户|GMV|转化/.test(jdText);

  // 量化成果质量评估
  let qualityScore = 0;
  const topAchievements = [];

  for (const a of achievements) {
    let q = 0;
    const desc = a.description.toLowerCase();
    if (/万/.test(desc)) q += 3;
    if (/100|200|300|500|1000|万\+/.test(desc)) q += 3;
    if (/营收|收入|gmv|流水/.test(desc)) q += 2;
    if (/用户|粉丝|客户/.test(desc)) q += 2;
    if (/增长|提升|提高/.test(desc)) q += 1;
    if (/冠军|一等|第一|全国|金牌/.test(desc)) q += 2;
    if (/报告|研究|分析|发表/.test(desc)) q += 1;
    qualityScore += q;
    topAchievements.push({ ...a, quality: q });
  }

  topAchievements.sort((a, b) => b.quality - a.quality);

  const score = hasPerformanceReq
    ? Math.min(100, Math.round(qualityScore / Math.max(1, achievements.length) * 15))
    : Math.min(80, Math.round(qualityScore / Math.max(1, achievements.length) * 12));

  return {
    score,
    weight: 0.10,
    details: `识别到 ${achievements.length} 个量化成果（${topAchievements.slice(0, 3).map(a => a.description.substring(0, 30)).join('；')}）`,
    topAchievements: topAchievements.slice(0, 5),
    hasPerformanceReq,
  };
}

// ===== 综合评分 =====
function calcTotalScore(dimensions) {
  let total = 0;
  for (const dim of Object.values(dimensions)) {
    total += dim.score * dim.weight;
  }
  return Math.round(total);
}

// ===== 匹配亮点提取 =====
function extractHighlights(dimensions, resume, job) {
  const highlights = [];

  // 硬技能亮点
  if (dimensions.hardSkills.matched?.length >= 3) {
    highlights.push(`硬技能高度匹配：${dimensions.hardSkills.matched.slice(0, 5).join('、')} 等核心技术均符合岗位要求`);
  } else if (dimensions.hardSkills.matched?.length >= 1) {
    highlights.push(`核心技能匹配：${dimensions.hardSkills.matched.join('、')} 与岗位要求一致`);
  }

  // 行业经验亮点
  if (dimensions.industryExp.matched?.length > 0) {
    highlights.push(`行业经验对口：在${dimensions.industryExp.matched.join('、')}领域有实际经验积累`);
  }

  // 项目经历亮点
  if (dimensions.projectExp.topProjects?.length > 0) {
    const top = dimensions.projectExp.topProjects[0];
    const snippet = top.quantifiedResults?.[0] || top.highlights?.[0] || '';
    highlights.push(`项目经历匹配：${top.name}${snippet ? '（' + snippet.substring(0, 40) + '...）' : ''}`);
  }

  // 学历亮点
  if (dimensions.education.score >= 80) {
    highlights.push(`学历背景优秀：${dimensions.education.details}`);
  }

  // 量化成果亮点
  if (dimensions.achievements.score >= 60) {
    highlights.push(`成果量化突出：${dimensions.achievements.details}`);
  }

  // 公司背景
  const companies = resume.pastCompanies || [];
  if (companies.length > 0) {
    highlights.push(`大厂背景：${companies.slice(0, 3).join('、')}等工作经历`);
  }

  return highlights.slice(0, 5);
}

// ===== 待提升点 =====
function extractImprovements(dimensions) {
  const improvements = [];
  if (dimensions.hardSkills.unmatched?.length > 0) {
    improvements.push(`技能缺口：${dimensions.hardSkills.unmatched.slice(0, 3).join('、')} 等技能需要补充学习`);
  }
  if (dimensions.softSkills.score < 50) {
    improvements.push('软技能匹配度偏低，建议在简历中补充相关能力描述');
  }
  if (dimensions.achievements.score < 30) {
    improvements.push('量化成果较少，建议补充具体数据和业绩指标');
  }
  return improvements.slice(0, 2);
}

// ===== 自我介绍生成器 =====
function generateIntros(resume, job, dimensions, totalScore) {
  const rawName = resume.name || resume.basicInfo?.name || '';
  // 已知测试模板名或缺失名 → 使用中性称呼
  const knownTestNames = ['张三', '李四', '王五', '赵六', 'test', 'Test', '测试', '姓名'];
  const name = rawName && !knownTestNames.includes(rawName) ? rawName : '候选人';
  const topEdu = resume.education?.[0] || {};
  const school = topEdu.school || '';
  const major = topEdu.major || '';
  const degree = topEdu.degree || '';

  const topSkills = [
    ...(resume.hardSkills?.techStack || []).slice(0, 5),
    ...(resume.hardSkills?.tools || []).slice(0, 3),
  ];

  const topProjects = dimensions.projectExp.topProjects || [];
  const topAchievements = dimensions.achievements.topAchievements || [];

  // 定位描述
  const domains = resume.hardSkills?.domains || [];
  const domainStr = domains.length > 0 ? `专注${domains.slice(0, 2).join('、')}领域` : '';

  // === 1分钟面试版 (~150字) ===
  let intro1min = `我是${name}，${school ? `来自${school}${major ? ' ' + major : ''}${degree ? ' ' + degree : ''}。` : ''}`;
  const hookProject = topProjects[0];
  if (hookProject?.quantifiedResults?.[0]) {
    intro1min += `${hookProject.name ? `在${hookProject.name}项目中，` : ''}我${hookProject.quantifiedResults[0].replace(/[我本人]/g, '')}。`;
  } else if (topAchievements[0]) {
    intro1min += `${topAchievements[0].description}。`;
  }
  if (topSkills.length > 0) {
    intro1min += `我擅长${topSkills.slice(0, 5).join('、')}等技术，${domainStr}。`;
  }
  intro1min += `我对${job.company || '贵公司'}的${job.position || '该岗位'}非常感兴趣，相信我的${dimensions.hardSkills.matched?.length || 0}项匹配技能能为团队创造价值。`;

  // === 3分钟面试版 (~400字, STAR结构) ===
  let intro3min = `感谢面试官，我是${name}。`;
  if (school) intro3min += `我${degree}毕业于${school}${major ? '，主修' + major : ''}。`;
  intro3min += `${domainStr}，${resume.experienceYears ? '拥有' + resume.experienceYears + '年相关经验' : '有丰富实践经验'}。\n\n`;

  // STAR经历 1
  if (topProjects[0]) {
    const p = topProjects[0];
    intro3min += `以${p.name || p.role || '一个核心项目'}为例${p.role ? '，我担任' + p.role : ''}。`;
    if (p.highlights?.[0]) intro3min += `面对${p.highlights[0].substring(0, 50)}的挑战，`;
    if (p.quantifiedResults?.[0]) intro3min += `最终${p.quantifiedResults[0]}。`;
    intro3min += '\n\n';
  }

  // STAR经历 2
  if (topProjects[1]) {
    const p = topProjects[1];
    intro3min += `另外在${p.name || p.role || '另一个项目'}中，`;
    if (p.highlights?.[0]) intro3min += `我负责${p.highlights[0].substring(0, 50)}，`;
    if (p.quantifiedResults?.[0]) intro3min += `实现了${p.quantifiedResults[0]}。`;
    intro3min += '\n\n';
  }

  intro3min += `总结来说，我的核心优势是：${dimensions.hardSkills.matched?.slice(0, 3).join('、') || '技术能力'}等硬技能的扎实功底，${dimensions.industryExp.matched?.length > 0 ? '在' + dimensions.industryExp.matched.slice(0, 2).join('、') + '领域的实战经验，' : ''}以及${dimensions.achievements.score >= 50 ? '用数据驱动结果的' : ''}工作习惯。`;

  intro3min += `我非常看好${job.company || '贵公司'}在${job.industry || job.position || '相关领域'}的发展前景，希望有机会加入团队，贡献自己的力量。`;

  // === 邮件/网申版 (~200字) ===
  let introEmail = `尊敬的${job.company || '贵公司'}招聘负责人，您好！\n\n`;
  introEmail += `我在${job.channel || '招聘平台'}上看到${job.company || '贵公司'}正在招聘${job.position || '相关岗位'}，特此投递。\n\n`;
  introEmail += `我是${name}，${degree}${school ? '毕业于' + school : ''}${major ? '，' + major : ''}。`;
  if (topSkills.length > 0) {
    introEmail += `具备${topSkills.slice(0, 5).join('、')}等技术能力`;
  }
  if (domainStr) introEmail += `${topSkills.length > 0 ? '，' : ''}${domainStr}。`;
  introEmail += '\n\n';

  if (topProjects[0]) {
    const p = topProjects[0];
    introEmail += `在${p.name || p.company || '过往经历'}中${p.role ? '，我作为' + p.role : ''}${p.quantifiedResults?.[0] ? '，' + p.quantifiedResults[0] : ''}。`;
  }
  if (topAchievements.length >= 2) {
    introEmail += `此外，${topAchievements[1].description}。`;
  }

  introEmail += `\n\n随信附上我的简历，详细介绍了我的工作经历和项目成果。期待有机会进一步沟通！\n\n此致\n敬礼\n${name}`;

  return {
    '1min': intro1min.trim(),
    '3min': intro3min.trim(),
    email: introEmail.trim(),
  };
}

// ===== 匹配证据收集 =====
function collectMatchedEvidence(jdKeywords, dimensions, resume, job) {
  const evidence = [];

  // 硬技能证据
  if (dimensions.hardSkills.matched?.length > 0) {
    for (const skill of dimensions.hardSkills.matched.slice(0, 5)) {
      const ctx = findResumeSkillContext(resume, skill);
      evidence.push({
        jdRequirement: `要求掌握 ${skill}`,
        resumeEvidence: ctx?.snippet || `简历技能列表中含 ${skill}`,
        sourceType: ctx?.sourceType || 'skills',
        sourceTitle: ctx?.sourceTitle || '技能列表',
        judgment: 'strong',
        risk: '',
      });
    }
  }
  if (dimensions.hardSkills.partialMatched?.length > 0) {
    for (const skill of dimensions.hardSkills.partialMatched.slice(0, 3)) {
      evidence.push({
        jdRequirement: `要求掌握 ${skill}`,
        resumeEvidence: '简历中有相关但非精确匹配的技能',
        sourceType: 'skills',
        sourceTitle: '技能列表',
        judgment: 'medium',
        risk: '可能需要短期学习以完全满足岗位要求',
      });
    }
  }
  if (dimensions.hardSkills.unmatched?.length > 0) {
    for (const skill of dimensions.hardSkills.unmatched.slice(0, 3)) {
      evidence.push({
        jdRequirement: `要求掌握 ${skill}`,
        resumeEvidence: '简历中未找到对应技能',
        sourceType: 'missing',
        sourceTitle: '',
        judgment: 'missing',
        risk: `缺少 ${skill} 技能可能导致无法通过初筛`,
      });
    }
  }

  // 行业经验证据（优先工作经历）
  if (dimensions.industryExp.matched?.length > 0) {
    for (const domain of dimensions.industryExp.matched.slice(0, 3)) {
      const ctx = findResumeDomainContext(resume, domain);
      evidence.push({
        jdRequirement: `${domain} 领域经验`,
        resumeEvidence: ctx?.snippet || `简历中有 ${domain} 相关经历`,
        sourceType: ctx?.sourceType || 'experienceList',
        sourceTitle: ctx?.sourceTitle || '',
        judgment: 'strong',
        risk: ctx?.sourceType === 'projectExperience' ? '领域经验来自项目，非正式工作场景' : '',
      });
    }
  }

  // 学历证据
  const topEdu = dimensions.education.highestEducation || {};
  if (topEdu.school) {
    const jdDegree = job.eduRequirement || '本科';
    evidence.push({
      jdRequirement: `学历要求 ${jdDegree}`,
      resumeEvidence: `${topEdu.degree || ''} - ${topEdu.school} ${topEdu.major || ''}`,
      sourceType: 'education',
      sourceTitle: topEdu.school,
      judgment: (dimensions.education.score >= 70) ? 'strong' : (dimensions.education.score >= 40) ? 'medium' : 'weak',
      risk: dimensions.education.score < 40 ? '学历与岗位要求有差距' : '',
    });
  }

  // 经验年限证据
  if (jdKeywords.expYears && resume.experienceYears) {
    const jdYears = jdKeywords.expYears;
    const resumeYears = resume.experienceYears;
    const match = resumeYears >= jdYears ? 'strong' : resumeYears >= jdYears * 0.7 ? 'medium' : 'weak';
    const hasOnlyProjects = !resume.workExperience?.length && resume.projectExperience?.length > 0;
    evidence.push({
      jdRequirement: `要求 ${jdYears} 年以上经验`,
      resumeEvidence: `简历显示约 ${resumeYears} 年经验`,
      sourceType: 'workExperience',
      sourceTitle: '工作年限统计',
      judgment: match,
      risk: match === 'weak' ? '经验年限不足，可能影响面试机会'
        : match === 'medium' ? '经验年限略低于要求，可用项目经验弥补'
        : hasOnlyProjects ? '仅有项目经历，无正式工作年限' : '',
    });
  }

  return evidence;
}

function findResumeSkillContext(resume, skill) {
  // 先搜工作经历
  const workExperience = resume.workExperience || [];
  for (const exp of workExperience) {
    const text = [exp.company || '', exp.organization || '', exp.role || '', ...(exp.highlights || [])].join(' ');
    if (text.toLowerCase().includes(skill.toLowerCase())) {
      const idx = text.toLowerCase().indexOf(skill.toLowerCase());
      const snippet = text.slice(Math.max(0, idx - 30), idx + skill.length + 30).trim().substring(0, 80);
      return { snippet, sourceType: 'workExperience', sourceTitle: exp.company || exp.organization || exp.role || '工作经历' };
    }
  }
  // 再搜项目经历
  const projectExperience = resume.projectExperience || [];
  for (const exp of projectExperience) {
    const text = [exp.name || '', exp.role || '', ...(exp.highlights || [])].join(' ');
    if (text.toLowerCase().includes(skill.toLowerCase())) {
      const idx = text.toLowerCase().indexOf(skill.toLowerCase());
      const snippet = text.slice(Math.max(0, idx - 30), idx + skill.length + 30).trim().substring(0, 80);
      return { snippet, sourceType: 'projectExperience', sourceTitle: exp.name || '项目经历' };
    }
  }
  // 搜兼容字段
  const experiences = resume.experiences || resume.experienceList || [];
  for (const exp of experiences) {
    const text = [exp.company || '', exp.name || '', ...(exp.highlights || [])].join(' ');
    if (text.toLowerCase().includes(skill.toLowerCase())) {
      const idx = text.toLowerCase().indexOf(skill.toLowerCase());
      const snippet = text.slice(Math.max(0, idx - 30), idx + skill.length + 30).trim().substring(0, 80);
      const sourceType = exp.type === 'work' || exp.type === 'internship' ? 'workExperience' : 'projectExperience';
      return { snippet, sourceType, sourceTitle: exp.company || exp.name || '' };
    }
  }
  return null;
}

function findResumeDomainContext(resume, domain) {
  // 搜工作经历
  const workExperience = resume.workExperience || [];
  for (const exp of workExperience) {
    const text = [exp.company || '', exp.role || '', ...(exp.highlights || [])].join(' ');
    if (text.includes(domain)) {
      return { snippet: text.slice(0, 80), sourceType: 'workExperience', sourceTitle: exp.company || exp.role || '' };
    }
  }
  // 搜项目经历
  const projectExperience = resume.projectExperience || [];
  for (const exp of projectExperience) {
    const text = [exp.name || '', ...(exp.highlights || [])].join(' ');
    if (text.includes(domain)) {
      return { snippet: text.slice(0, 80), sourceType: 'projectExperience', sourceTitle: exp.name || '' };
    }
  }
  return null;
}

// ===== 弱点分析 =====
function analyzeWeaknesses(dimensions, resume, job) {
  const weaknesses = [];

  if (dimensions.hardSkills.unmatched?.length > 0) {
    weaknesses.push({
      area: '硬技能',
      detail: `缺少以下 JD 要求技能：${dimensions.hardSkills.unmatched.slice(0, 5).join('、')}`,
      severity: dimensions.hardSkills.score < 30 ? 'high' : dimensions.hardSkills.score < 60 ? 'medium' : 'low',
      improvement: `建议通过在线课程或项目实践补充 ${dimensions.hardSkills.unmatched.slice(0, 3).join('、')} 等技能`,
    });
  }

  if (dimensions.industryExp.score < 50) {
    weaknesses.push({
      area: '行业经验',
      detail: '行业背景与目标岗位匹配度不高',
      severity: 'medium',
      improvement: '可在简历中强调可迁移能力和通用技能，弱化行业差异',
    });
  }

  if (dimensions.projectExp.score < 40) {
    weaknesses.push({
      area: '项目经历',
      detail: '项目经验与 JD 关联度较低',
      severity: 'high',
      improvement: '重新梳理项目经历，用目标岗位的关键词重新描述；若可能，补充一个与目标领域相关的个人项目',
    });
  }

  if (dimensions.achievements.score < 30) {
    weaknesses.push({
      area: '成果量化',
      detail: '量化成果较少，难以体现个人价值',
      severity: 'medium',
      improvement: '用 STAR 法则重写经历：情境-任务-行动-结果，每段至少一处量化数据',
    });
  }

  return weaknesses;
}

// ===== 简历改写建议 =====
function generateResumeRewriteSuggestions(dimensions, resume, job) {
  const suggestions = [];

  // 技能关键词优化
  if (dimensions.hardSkills.unmatched?.length > 0) {
    suggestions.push({
      section: '技能列表',
      currentIssue: '缺少部分 JD 关键词',
      suggestion: `建议在技能栏显式添加：${dimensions.hardSkills.unmatched.slice(0, 5).join('、')}（如有相关经验）`,
      priority: 'high',
    });
  }

  // 经历重写建议
  if (dimensions.projectExp.topProjects?.length > 0) {
    const top = dimensions.projectExp.topProjects[0];
    if (top.quantifiedResults?.length === 0) {
      suggestions.push({
        section: '项目经历',
        currentIssue: `"${top.name || '核心项目'}" 缺少量化成果`,
        suggestion: '建议补充：提升/降低 XX %，影响用户规模 XX 万，完成 XX 个需求等具体数字',
        priority: 'high',
      });
    }
  }

  // 行业关键词
  if (dimensions.industryExp.score < 50 && dimensions.industryExp.matched?.length === 0) {
    const jdDomains = (job.jd || '').match(/(?:物流|供应链|电商|金融|教育|医疗|AI|人工智能|制造|新能源|游戏|社交|内容)/g) || [];
    suggestions.push({
      section: '个人总结',
      currentIssue: '未体现目标行业经验',
      suggestion: `建议在简历开头添加行业相关描述，如"对${[...new Set(jdDomains)].slice(0, 2).join('、')}行业有深入理解"`,
      priority: 'medium',
    });
  }

  // 格式建议
  if ((resume.achievements || []).length < 2) {
    suggestions.push({
      section: '整体格式',
      currentIssue: '量化成果不足',
      suggestion: '每段工作/项目经历至少包含 1 个量化成果，用"通过XX手段，实现YY提升ZZ%"的句式',
      priority: 'medium',
    });
  }

  return suggestions;
}

// ===== 面试准备建议 =====
function generateInterviewPreparation(dimensions, resume, job) {
  const prep = {
    technicalQuestions: [],
    behavioralQuestions: [],
    questionsToAsk: [],
    focusAreas: [],
  };

  // 技术问题准备
  if (dimensions.hardSkills.unmatched?.length > 0) {
    prep.technicalQuestions.push({
      topic: '技能补强',
      question: `如果你被问到 ${dimensions.hardSkills.unmatched[0]} 相关问题，你如何展示学习能力和快速上手的经验？`,
      tip: '提前准备 1-2 个快速学习新技术/工具的真实案例',
    });
  }
  if (dimensions.hardSkills.matched?.length > 0) {
    const topSkill = dimensions.hardSkills.matched.slice(0, 3);
    prep.technicalQuestions.push({
      topic: '核心技术深挖',
      question: `你可能会被深入询问 ${topSkill.join('、')} 的实践经验`,
      tip: '准备每个核心技能的实战案例，最好有具体场景、解决方案和量化结果',
    });
  }

  // 行为问题
  prep.behavioralQuestions.push({
    question: '请分享一个你主导的最有挑战性的项目',
    tip: `${(dimensions.projectExp.topProjects || [])[0]?.name ? '可重点准备 "' + dimensions.projectExp.topProjects[0].name + '" 的详细复盘' : '使用 STAR 法则准备答案'}`,
  });

  if (resume.pastCompanies?.length > 0) {
    prep.behavioralQuestions.push({
      question: `为什么离开 ${resume.pastCompanies[0]}？为什么选择我们？`,
      tip: `正面表述职业规划，强调对${job.company || '目标公司'}业务方向的认同`,
    });
  }

  // 反问环节
  prep.questionsToAsk.push(
    `团队目前的技术栈和 ${job.position || '该岗位'} 当前最优先要解决的问题是什么？`,
    '团队对这个岗位的期望是什么？入职后前 3 个月的重点是什么？',
  );

  // 重点准备方向
  if (dimensions.hardSkills.score < 50) {
    prep.focusAreas.push('技术能力：提前刷题或复习核心技能，准备好"虽然经验不足但学习能力强"的回答框架');
  }
  if (dimensions.achievements.score < 50) {
    prep.focusAreas.push('成果展示：梳理所有经历中的数据成果，制作简洁的作品集或案例汇总');
  }
  if (dimensions.education.score < 50) {
    prep.focusAreas.push('学历说明：准备实践能力弥补学历差距的具体案例');
  }
  prep.focusAreas.push(`岗位研究：深度了解${job.company || '目标公司'}的业务模式、竞品动态和近期新闻`);

  return prep;
}

// ===== v3.4 分层匹配：knockout / core / nice-to-have / soft =====
function analyzeLayeredMatch(job, resume, dimensions, jdKeywords) {
  const parsedJD = job.parsedJD || {};
  const fieldEvidence = parsedJD.fieldEvidence || {};
  const resumeExpYears = resume.experienceYears || 0;

  // ---- 1. Knockout (hard constraints) ----
  const knockout = { passed: [], failed: [], uncertain: [] };

  // Education knockout
  const ranks = { '博士': 5, '硕士': 4, '本科': 3, '大专': 2, '高中': 1, '未知': 0 };
  const resumeDegree = resume.educationProfile?.highestDegree || resume.education_level || '';
  const resumeRank = ranks[resumeDegree] ?? 0;
  const jdEdu = job.eduRequirement || parsedJD.eduRequirement || '';
  const jdEduNorm = jdEdu.includes('博士') ? '博士' : jdEdu.includes('硕士') ? '硕士' : jdEdu.includes('本科') ? '本科' : jdEdu.includes('大专') ? '大专' : '本科';
  const jdEduRank = ranks[jdEduNorm] ?? 3;
  const eduEv = fieldEvidence.eduRequirement?.evidence || jdEdu;
  if (resumeRank >= jdEduRank) {
    knockout.passed.push({ type: 'education', requirement: `学历 ≥ ${jdEduNorm}`, resumeValue: resumeDegree, evidence: eduEv, judgment: 'strong' });
  } else if (resumeRank === jdEduRank - 1) {
    knockout.uncertain.push({ type: 'education', requirement: `学历 ≥ ${jdEduNorm}`, resumeValue: resumeDegree, evidence: eduEv, judgment: 'medium', risk: '学历略低于要求' });
  } else {
    knockout.failed.push({ type: 'education', requirement: `学历 ≥ ${jdEduNorm}`, resumeValue: resumeDegree, evidence: eduEv, judgment: 'missing', risk: '学历差距较大' });
  }

  // Experience knockout
  const jdExp = job.expRequirement || parsedJD.expRequirement || '';
  const expYearsM = jdExp.match(/(\d+)/);
  const jdExpYears = expYearsM ? parseInt(expYearsM[1]) : 0;
  const expEv = fieldEvidence.expRequirement?.evidence || jdExp;
  if (jdExpYears > 0) {
    if (resumeExpYears >= jdExpYears) {
      knockout.passed.push({ type: 'experience_years', requirement: `经验 ≥ ${jdExpYears}年`, resumeValue: `${resumeExpYears}年`, evidence: expEv, judgment: 'strong' });
    } else if (resumeExpYears >= jdExpYears * 0.7) {
      knockout.uncertain.push({ type: 'experience_years', requirement: `经验 ≥ ${jdExpYears}年`, resumeValue: `${resumeExpYears}年`, evidence: expEv, judgment: 'medium', risk: '经验年限略低' });
    } else {
      const hasProjects = (resume.projectExperience || []).length > 0 || (resume.experiences || []).some(e => e.type === 'project');
      knockout.failed.push({ type: 'experience_years', requirement: `经验 ≥ ${jdExpYears}年`, resumeValue: resumeExpYears ? `${resumeExpYears}年` : '无正式经验', evidence: expEv, judgment: 'missing', risk: hasProjects ? '经验年限不足，可用项目经验弥补' : '经验年限严重不足' });
    }
  }

  // Location knockout
  const jdLocation = job.location || parsedJD.location || '';
  if (jdLocation) {
    const locEv = fieldEvidence.location?.evidence || jdLocation;
    const experiences = resume.experiences || resume.experienceList || [];
    const resumeCities = new Set();
    for (const exp of experiences) {
      const combined = (exp.company || '') + (exp.name || '') + (exp.role || '') + (exp.highlights || []).join(' ');
      const cityM = combined.match(/(北京|上海|广州|深圳|杭州|成都|南京|武汉|西安|苏州|天津|重庆|长沙|郑州|东莞|合肥|厦门|福州|济南|青岛|大连|沈阳|昆明|贵阳|南宁|海口|珠海|佛山|中山|惠州|香港)/g);
      if (cityM) cityM.forEach(c => resumeCities.add(c));
    }
    const cityList = [...resumeCities];
    if (cityList.some(c => jdLocation.includes(c))) {
      knockout.passed.push({ type: 'location', requirement: `工作地点：${jdLocation}`, resumeValue: cityList.join('、'), evidence: locEv, judgment: 'strong' });
    } else {
      knockout.uncertain.push({ type: 'location', requirement: `工作地点：${jdLocation}`, resumeValue: cityList.length ? cityList.join('、') : '未识别', evidence: locEv, judgment: 'medium', risk: '简历中未确认当前所在地' });
    }
  }

  // Work mode knockout
  const jdWorkMode = job.workMode || parsedJD.workMode || '';
  if (jdWorkMode && jdWorkMode.includes('实习')) {
    const internInfo = parsedJD.internshipInfo || job.internshipInfo || {};
    if (internInfo.attendanceDays) {
      knockout.uncertain.push({ type: 'attendance', requirement: internInfo.attendanceDays, resumeValue: '待确认', evidence: internInfo.attendanceDays, judgment: 'medium' });
    }
    if (internInfo.conversionOpportunity !== null) {
      knockout.passed.push({ type: 'conversion', requirement: internInfo.conversionOpportunity ? '可转正' : '无转正', resumeValue: '-', evidence: internInfo.conversionOpportunity ? '可转正' : '不可转正', judgment: 'strong' });
    }
  }

  // ---- 2. Core skill match (must-have from parsedJD or JD text) ----
  const mustHaveSkills = job.mustHaveSkills || parsedJD.mustHaveSkills || [];
  const resumeSkills = [
    ...(resume.hardSkills?.techStack || []),
    ...(resume.hardSkills?.tools || []),
    ...(resume.normalizedSkills || []).map(s => s.label),
  ].map(s => typeof s === 'string' ? s.toLowerCase() : s);

  const coreSkillMatch = { matched: [], partialMatched: [], missing: [], score: 0 };
  if (mustHaveSkills.length > 0) {
    for (const skill of mustHaveSkills) {
      const s = typeof skill === 'string' ? skill.toLowerCase() : (skill.skill || skill.label || '').toLowerCase();
      const exact = resumeSkills.some(rs => rs === s || rs.includes(s) || s.includes(rs));
      if (exact) {
        coreSkillMatch.matched.push(typeof skill === 'string' ? skill : skill.skill || skill.label);
      } else {
        // Check partial/related match
        const relatedPairs = [
          ['python', 'pandas'], ['python', 'numpy'], ['sql', 'mysql'], ['sql', 'postgresql'],
          ['react', 'vue'], ['docker', 'kubernetes'], ['tableau', 'power bi'],
          ['机器学习', 'pytorch'], ['机器学习', 'tensorflow'], ['excel', 'wps'],
        ];
        const related = relatedPairs.some(([a, b]) =>
          (s.includes(a) || a.includes(s)) && resumeSkills.some(rs => rs.includes(b) || b.includes(rs))
        );
        if (related) {
          coreSkillMatch.partialMatched.push(typeof skill === 'string' ? skill : skill.skill || skill.label);
        } else {
          coreSkillMatch.missing.push(typeof skill === 'string' ? skill : skill.skill || skill.label);
        }
      }
    }
    const total = mustHaveSkills.length;
    const effective = coreSkillMatch.matched.length + coreSkillMatch.partialMatched.length * 0.5;
    coreSkillMatch.score = Math.round((effective / total) * 100);
  }

  // ---- 3. Nice-to-have match ----
  const niceToHaveSkills = job.niceToHaveSkills || parsedJD.niceToHaveSkills || [];
  const niceToHaveMatch = { matched: [], unmatched: [], score: 0 };
  if (niceToHaveSkills.length > 0) {
    for (const skill of niceToHaveSkills) {
      const s = typeof skill === 'string' ? skill.toLowerCase() : (skill.skill || skill.label || '').toLowerCase();
      if (resumeSkills.some(rs => rs === s || rs.includes(s) || s.includes(rs))) {
        niceToHaveMatch.matched.push(typeof skill === 'string' ? skill : skill.skill || skill.label);
      } else {
        niceToHaveMatch.unmatched.push(typeof skill === 'string' ? skill : skill.skill || skill.label);
      }
    }
    niceToHaveMatch.score = Math.round((niceToHaveMatch.matched.length / niceToHaveSkills.length) * 100);
  }

  // ---- 4. Soft skill match ----
  const softRequirements = parsedJD.softRequirements || [];
  const resumeSoft = [
    ...(resume.softSkills?.business || []),
    ...(resume.softSkills?.analysis || []),
    ...(resume.softSkills?.management || []),
  ].map(s => s.toLowerCase());
  const softSkillMatch = { matched: [], missing: [], score: 0 };
  if (softRequirements.length > 0) {
    for (const req of softRequirements) {
      const r = req.toLowerCase();
      if (resumeSoft.some(rs => rs.includes(r) || r.includes(rs))) {
        softSkillMatch.matched.push(req);
      } else {
        softSkillMatch.missing.push(req);
      }
    }
    softSkillMatch.score = Math.round((softSkillMatch.matched.length / softRequirements.length) * 100);
  }

  // ---- 5. Responsibility evidence ----
  const jdResponsibilities = parsedJD.responsibilities || job.responsibilities || [];
  const jdRequirements = parsedJD.requirements || job.requirements || [];
  const responsibilityEvidence = [];
  const allExperiences = resume.experiences || resume.experienceList || [];
  for (const resp of jdResponsibilities) {
    const respText = typeof resp === 'object' ? (resp.text || '') : resp;
    if (!respText) continue;
    const keywords = respText.split(/[\s，,、。]+/).filter(w => w.length >= 2);
    for (const exp of allExperiences.slice(0, 8)) {
      const expText = [exp.company || '', exp.name || '', exp.role || '', exp.description || '', ...(exp.highlights || [])].join(' ').toLowerCase();
      const matchCount = keywords.filter(kw => expText.includes(kw.toLowerCase())).length;
      if (matchCount >= keywords.length * 0.4) {
        responsibilityEvidence.push({
          jdResponsibility: respText.substring(0, 80),
          resumeEvidence: (exp.company || exp.name || exp.role || '').substring(0, 60),
          matchCount,
          sourceType: exp.type === 'work' || exp.type === 'internship' ? 'workExperience' : 'projectExperience',
        });
        break;
      }
    }
  }

  return {
    knockout,
    coreSkillMatch,
    niceToHaveMatch,
    softSkillMatch,
    responsibilityEvidence,
    // Composite scores
    knockoutPassed: knockout.failed.length === 0,
    knockoutScore: knockout.failed.length === 0 ? (knockout.uncertain.length === 0 ? 100 : 70) : Math.max(10, 50 - knockout.failed.length * 20),
  };
}

// ===== 主分析函数 =====
// ===== 标准化技能匹配 =====
function analyzeSkillMatchFromJob(job, resume) {
  const requiredSkills = [];
  const niceToHaveSkills = [];
  const matchedSkills = [];
  const partiallyMatchedSkills = [];
  const missingSkills = [];
  const evidenceMap = [];

  // 收集 JD 技能要求
  const jdMustHave = job.mustHaveSkills || [];
  const jdNiceToHave = job.niceToHaveSkills || [];
  const jdNormalized = job.normalizedSkills || [];

  // 收集简历技能
  const resumeNormalized = resume.normalizedSkills || [];
  const resumeSkillsLegacy = [
    ...(resume.hardSkills?.techStack || []),
    ...(resume.hardSkills?.tools || []),
    ...(resume.skills || []),
  ];

  // 用 JD 标准化技能做匹配
  if (jdNormalized.length > 0) {
    for (const jdSkill of jdNormalized) {
      const entry = { jdSkill: jdSkill.label, resumeSkill: '', matchType: 'missing', judgment: 'missing', evidence: '', risk: '' };
      requiredSkills.push(jdSkill);

      // 精确匹配
      const exactMatch = resumeNormalized.find(r => r.id === jdSkill.id);
      if (exactMatch) {
        entry.resumeSkill = exactMatch.label;
        entry.matchType = 'exact';
        entry.judgment = 'strong';
        entry.evidence = `简历中明确标注 ${exactMatch.label}`;
        matchedSkills.push(jdSkill);
        evidenceMap.push(entry);
        continue;
      }

      // Alias 匹配
      const aliasMatch = resumeNormalized.find(r =>
        jdSkill.aliases && jdSkill.aliases.some(a => r.label.toLowerCase().includes(a.toLowerCase()))
      );
      if (aliasMatch) {
        entry.resumeSkill = aliasMatch.label;
        entry.matchType = 'alias';
        entry.judgment = 'strong';
        entry.evidence = `别名匹配：${aliasMatch.label}`;
        matchedSkills.push(jdSkill);
        evidenceMap.push(entry);
        continue;
      }

      // Related 匹配
      if (jdSkill.related) {
        const relatedMatch = resumeNormalized.find(r =>
          jdSkill.related.some(rel => rel.toLowerCase() === r.id.toLowerCase() || r.label.toLowerCase().includes(rel.toLowerCase()))
        );
        if (relatedMatch) {
          entry.resumeSkill = relatedMatch.label;
          entry.matchType = 'related';
          entry.judgment = 'medium';
          entry.evidence = `相关技能：${relatedMatch.label} (关联于 ${jdSkill.label})`;
          entry.risk = '需要确认实际掌握程度';
          partiallyMatchedSkills.push(jdSkill);
          evidenceMap.push(entry);
          continue;
        }
      }

      // 同类别匹配
      const sameCategory = resumeNormalized.find(r => r.category === jdSkill.category);
      if (sameCategory) {
        entry.resumeSkill = sameCategory.label;
        entry.matchType = 'category';
        entry.judgment = 'weak';
        entry.evidence = `同类别技能：${sameCategory.label} (${jdSkill.category})`;
        entry.risk = `缺少 ${jdSkill.label}，仅靠同类技能${sameCategory.label}可能不够`;
        partiallyMatchedSkills.push(jdSkill);
        evidenceMap.push(entry);
        continue;
      }

      // 缺失
      entry.risk = `缺少 ${jdSkill.label} 技能，可能影响匹配结果`;
      missingSkills.push(jdSkill);
      evidenceMap.push(entry);
    }
  } else {
    // Fallback: 用 legacy mustHaveSkills
    for (const raw of jdMustHave) {
      const skill = findSkillByLabel(raw);
      const entry = { jdSkill: raw, resumeSkill: '', matchType: 'missing', judgment: 'missing', evidence: '', risk: '' };
      requiredSkills.push({ id: raw, label: raw, category: 'unknown' });

      const match = resumeSkillsLegacy.find(rs =>
        rs.toLowerCase().includes(raw.toLowerCase()) || raw.toLowerCase().includes(rs.toLowerCase())
      );
      if (match) {
        entry.resumeSkill = match;
        entry.matchType = 'exact';
        entry.judgment = 'strong';
        entry.evidence = `简历包含 ${match}`;
        matchedSkills.push({ id: raw, label: raw, category: 'unknown' });
      } else {
        entry.risk = `缺少 ${raw} 技能`;
        missingSkills.push({ id: raw, label: raw, category: 'unknown' });
      }
      evidenceMap.push(entry);
    }
  }

  for (const raw of jdNiceToHave) {
    const skill = findSkillByLabel(raw);
    if (skill) niceToHaveSkills.push(skill);
  }

  // 计算分数
  const totalRequired = requiredSkills.length;
  const matchedCount = matchedSkills.length + partiallyMatchedSkills.length * 0.5;
  const score = totalRequired > 0 ? Math.round((matchedCount / totalRequired) * 100) : 60;

  return {
    requiredSkills,
    niceToHaveSkills,
    matchedSkills,
    partiallyMatchedSkills,
    missingSkills,
    evidenceMap,
    score: Math.min(100, score),
  };
}

function analyzeMatch(job, resume) {
  const jdKeywords = extractJdKeywords(job.jd || '', job.position || '');

  const dimensions = {
    hardSkills: calcHardSkillMatch(jdKeywords, resume),
    industryExp: calcIndustryMatch(jdKeywords, resume),
    projectExp: calcProjectMatch(jdKeywords, resume),
    education: calcEducationMatch(jdKeywords, resume),
    softSkills: calcSoftSkillMatch(jdKeywords, resume),
    achievements: calcAchievementMatch(jdKeywords, resume),
  };

  // 标准化技能匹配
  const skillMatch = analyzeSkillMatchFromJob(job, resume);

  // 将 skillMatch.score 纳入 hardSkills 维度
  if (skillMatch.score > 0) {
    const blendedScore = Math.round(dimensions.hardSkills.score * 0.5 + skillMatch.score * 0.5);
    dimensions.hardSkills.score = blendedScore;
    if (skillMatch.matchedSkills.length > 0) {
      dimensions.hardSkills.details += ` | 技能模型匹配 ${skillMatch.matchedSkills.length} 项`;
    }
  }

  const totalScore = calcTotalScore(dimensions);
  const matchLevel = totalScore >= 85 ? '高度匹配' : totalScore >= 65 ? '基本匹配' : totalScore >= 45 ? '部分匹配' : '匹配度低';

  const highlights = extractHighlights(dimensions, resume, job);
  const improvements = extractImprovements(dimensions);
  const intros = generateIntros(resume, job, dimensions, totalScore);

  // v3.1 new fields
  const matchedEvidence = collectMatchedEvidence(jdKeywords, dimensions, resume, job);
  const weaknesses = analyzeWeaknesses(dimensions, resume, job);
  const resumeRewriteSuggestions = generateResumeRewriteSuggestions(dimensions, resume, job);
  const interviewPreparation = generateInterviewPreparation(dimensions, resume, job);

  // HR fit 分析
  let hrFit = null;
  try {
    hrFit = analyzeHRFit(job, resume, skillMatch);
  } catch (e) { /* 非关键 */ }

  // v3.4 分层匹配
  const layeredMatch = analyzeLayeredMatch(job, resume, dimensions, jdKeywords);

  // 合并 HR fit 建议到 recommendations
  const hrRecommendations = hrFit?.recommendation?.applicationStrategy || [];
  const allRecommendations = [
    ...weaknesses.map(w => w.improvement),
    ...resumeRewriteSuggestions.map(s => s.suggestion),
    ...hrRecommendations,
  ].slice(0, 8);

  return {
    // v3.0 旧字段（保持兼容）
    score: totalScore,
    matchLevel,
    dimensions,
    highlights,
    improvements,
    suggestions: [
      improvements.length > 0 ? `建议重点提升：${improvements.join('；')}` : '各方面匹配良好，可重点关注面试准备',
      highlights.length > 0 ? `核心竞争力：${highlights.slice(0, 2).join('；')}` : '',
    ].filter(Boolean),
    intros,

    // v3.1 新字段
    matchedEvidence,
    weaknesses,
    recommendations: allRecommendations,
    resumeRewriteSuggestions,
    interviewPreparation,

    // 标准化 skills 匹配
    skillMatch,

    // HR 筛选视角
    hrFit,

    // v3.4 分层匹配
    layeredMatch,
  };
}

// 兼容旧接口
const UNIVERSITIES = [
  '清华大学', '北京大学', '复旦大学', '上海交通大学', '浙江大学', '南京大学',
  '中国科学技术大学', '哈尔滨工业大学', '西安交通大学', '武汉大学', '华中科技大学',
  '中山大学', '同济大学', '北京航空航天大学', '中国人民大学', '东南大学',
  '南开大学', '天津大学', '北京理工大学', '北京师范大学', '华东师范大学',
];

module.exports = { analyzeMatch };
