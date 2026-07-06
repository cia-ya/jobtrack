/**
 * JD 智能解析器 v3.4
 * 分段 + 证据 + 置信度模型
 * 从原始岗位描述文本中提取结构化字段
 */

const { normalizeSkill, extractSkillsFromText, findSkillById } = require('./skillOntology');

// ===== 技能关键词库 =====
const KNOWN_SKILLS = {
  programming: ['Python', 'Java', 'JavaScript', 'TypeScript', 'Go', 'C++', 'C#', 'Ruby', 'PHP', 'Rust', 'Swift', 'Kotlin', 'Scala', 'MATLAB', 'R', 'SQL', 'Shell', 'Bash'],
  data: ['Excel', 'Tableau', 'Power BI', 'SPSS', 'SAS', 'Looker', 'Metabase', 'Google Analytics', 'Amplitude', 'Mixpanel', '数据可视化', '数据分析', '数据挖掘', '数据建模', 'ETL', 'Hadoop', 'Spark', 'Flink', 'Kafka', 'Airflow'],
  ai: ['机器学习', '深度学习', 'NLP', 'CV', 'LLM', '大模型', '神经网络', 'PyTorch', 'TensorFlow', 'Scikit-learn', 'XGBoost', '推荐系统', 'AIGC', 'Prompt Engineering', 'LangChain', 'RAG'],
  frontend: ['React', 'Vue', 'Angular', 'Next.js', 'Nuxt', 'HTML', 'CSS', 'Sass', 'Tailwind', 'Webpack', 'Vite', 'Node.js', 'Express', 'NestJS', 'GraphQL'],
  backend: ['Spring', 'Django', 'Flask', 'FastAPI', 'Gin', 'Rails', 'Laravel', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch', 'RabbitMQ', 'gRPC', '微服务'],
  ops: ['Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'CI/CD', 'Jenkins', 'Git', 'Terraform', 'Ansible', 'Prometheus', 'Grafana', 'Linux'],
  business: ['产品分析', '用户研究', '竞品分析', '项目管理', '需求分析', 'A/B测试', '用户增长', '商业分析', '战略规划', '市场分析', '行业研究', '财务分析', '风控', '供应链'],
};
const ALL_SKILLS = Object.values(KNOWN_SKILLS).flat();

// ===== 标准化 JD 文本 =====
function normalizeJDText(text) {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ===== 分段：将 JD 文本拆分为结构化区域 =====
function sectionizeJD(text) {
  const sections = {
    companyIntro: '',
    responsibilities: [],
    requirements: [],
    niceToHave: [],
    internship: '',
    benefits: [],
    locationAndSalary: [],
    other: [],
  };

  const sectionDefs = [
    { name: 'companyIntro', headers: [/关于我们/, /公司介绍/, /公司简介/, /关于公司/, /团队介绍/, /部门介绍/, /业务介绍/] },
    { name: 'responsibilities', headers: [/岗位职责/, /工作职责/, /工作内容/, /你将负责/, /岗位描述/, /职位描述/, /职责描述/, /职务描述/, /工作范围/, /主要职责/, /Job Description/i, /Responsibilities/i, /What you will do/i] },
    { name: 'requirements', headers: [/任职要求/, /岗位要求/, /职位要求/, /能力要求/, /基本要求/, /必要条件/, /我们希望你/, /希望你(?:具备|拥有)/, /我们需要/, /任职资格/, /Qualifications/i, /Requirements/i, /You will need/i] },
    { name: 'niceToHave', headers: [/加分项/, /优先/, /bonus/i, /nice to have/i, /preferred/i, /优先考虑/, /有以下经验者优先/, /具备以下条件者优先/, /优先条件/] },
    { name: 'internship', headers: [/实习信息/, /实习要求/, /实习说明/, /实习期/, /实习周期/, /到岗时间/, /每周出勤/, /工作时间/] },
    { name: 'benefits', headers: [/福利待遇/, /薪资福利/, /公司福利/, /薪酬福利/, /我们提供/, /你将获得/, /员工福利/, /Benefits/i, /Perks/i] },
    { name: 'locationAndSalary', headers: [/工作地点/, /办公地点/, /Base/, /薪资/, /待遇/, /日薪/, /月薪/, /年薪/] },
  ];

  const lines = text.split('\n');
  const markers = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.length > 20 || /^[\d•·\-\*]/.test(line)) continue;
    for (const def of sectionDefs) {
      if (def.headers.some(p => p.test(line))) {
        markers.push({ lineIdx: i, sectionName: def.name });
        break;
      }
    }
  }
  markers.sort((a, b) => a.lineIdx - b.lineIdx);

  if (markers.length === 0) {
    sections.other = lines.filter(l => l.trim()).map(l => l.trim());
    return sections;
  }

  const firstMarker = markers[0];
  const beforeLines = lines.slice(0, firstMarker.lineIdx).filter(l => l.trim());
  if (beforeLines.length > 0) {
    const hasCompanyLike = beforeLines.some(l => /【.+】/.test(l) || /公司/.test(l) || /招聘|诚聘/.test(l));
    if (hasCompanyLike) sections.companyIntro = beforeLines.join('\n');
    else sections.other = beforeLines;
  }

  for (let m = 0; m < markers.length; m++) {
    const current = markers[m];
    const nextLine = m + 1 < markers.length ? markers[m + 1].lineIdx : lines.length;
    const contentLines = lines.slice(current.lineIdx + 1, nextLine)
      .map(l => l.trim())
      .filter(l => l && !sectionDefs.some(d => d.headers.some(p => p.test(l))));

    const cleaned = contentLines
      .map(l => l.replace(/^[\d]+[.、．)\s]+/, '').replace(/^[-•·*\－\–\—\s]+/, '').replace(/^[\[\(（【]\s*[xX✓✔\s]*\s*[\]\)）】]\s*/, ''))
      .filter(l => l.length >= 3);

    const target = sections[current.sectionName];
    if (Array.isArray(target)) {
      target.push(...cleaned);
    } else {
      sections[current.sectionName] = cleaned.join('\n');
    }
  }

  return sections;
}

// ===== 提取基础字段（含证据 + 置信度） =====
function extractJDFieldsFromSections(sections, rawText) {
  const text = rawText || '';
  const fieldEvidence = {};
  const confidence = {};
  const warnings = [];

  // Helper to create field result
  function setField(field, value, conf, evidence, sourceSection) {
    fieldEvidence[field] = { value, confidence: conf, evidence, sourceSection };
    confidence[field] = conf;
    if (conf < 0.7 && conf > 0) {
      const labels = { company: '公司名称', position: '岗位名称', location: '工作地点', salary: '薪资范围', workMode: '工作模式', expRequirement: '经验要求', eduRequirement: '学历要求' };
      warnings.push(`${labels[field] || field} 置信度较低（${Math.round(conf * 100)}%），建议人工确认`);
    }
  }

  // 公司名称
  let companyVal = '', companyConf = 0, companyEv = '';
  const bracketM = text.match(/【(.+?)】/);
  if (bracketM) { companyVal = bracketM[1].trim(); companyConf = 0.9; companyEv = bracketM[0]; }
  else {
    const labelM = text.match(/公司名称[：:]\s*(.+)/i) || text.match(/公司[：:]\s*(.+)/i);
    if (labelM) { companyVal = labelM[1].trim(); companyConf = 0.85; companyEv = labelM[0]; }
    else {
      const prefixM = text.match(/^(.+?)(?:招聘|诚聘|急聘|高薪)/m);
      if (prefixM) { companyVal = prefixM[1].trim(); companyConf = 0.6; companyEv = prefixM[0]; }
      else {
        const recruitM = text.match(/(.+?)(?:招聘|诚聘|急聘)/);
        if (recruitM) { companyVal = recruitM[1].trim(); companyConf = 0.5; companyEv = recruitM[0]; }
      }
    }
  }
  setField('company', companyVal, companyConf, companyEv, 'companyIntro');

  // 岗位名称
  let posVal = '', posConf = 0, posEv = '';
  const posLabelM = text.match(/(?:岗位名称|职位名称|招聘职位|招聘岗位|岗位|职位)[：:]\s*(.+)/i);
  if (posLabelM) { posVal = posLabelM[1].trim(); posConf = 0.85; posEv = posLabelM[0]; }
  else {
    const posPatterns = [
      /(?:招聘|诚聘|急聘|高薪)(?:一[名位个])?\s*(.+?)(?:（|\(|$|\n|，|,|。|要求|职责)/,
      /(?:招聘|诚聘|急聘)\s*(.+?(?:工程师|经理|专员|设计师|运营|开发|测试|产品|架构|前端|后端|全栈|算法|数据|运维|安全|实习|助理|总监|主管|负责人))/,
      // Company - Position format: "XX科技 - 前端开发工程师（React方向）"
      /^.+?\s*[-—]\s*(.+?(?:工程师|经理|专员|设计师|运营|开发|测试|产品|架构|前端|后端|全栈|算法|数据|运维|安全|实习|助理|总监|主管|负责人))(?:[（(]|$)/m,
      /^(.+?(?:工程师|经理|专员|设计师|运营|开发|测试|产品|架构|前端|后端|全栈|算法|数据|运维|安全|实习|助理|总监|主管|负责人))[\s\)）]/m,
    ];
    for (const p of posPatterns) {
      const m = text.match(p);
      if (m) { posVal = m[1].trim(); posConf = 0.65; posEv = m[0]; break; }
    }
  }
  setField('position', posVal, posConf, posEv, 'companyIntro');

  // 工作地点
  let locVal = '', locConf = 0, locEv = '';
  const locLabelM = text.match(/(?:工作地点|办公地点|地点|坐标|base)[：:]\s*(.+)/i);
  if (locLabelM) { locVal = locLabelM[1].trim(); locConf = 0.8; locEv = locLabelM[0]; }
  else {
    const cityM = text.match(/(北京|上海|广州|深圳|杭州|成都|武汉|南京|苏州|西安|长沙|重庆|天津|郑州|东莞|合肥|厦门|福州|济南|青岛|大连|沈阳|昆明|贵阳|南宁|海口|珠海|佛山|中山|惠州|香港)/g);
    if (cityM) { locVal = [...new Set(cityM)].join('/'); locConf = 0.6; locEv = cityM.join('、'); }
  }
  if (locVal) {
    const cityMatch = locVal.match(/(北京|上海|广州|深圳|杭州|成都|武汉|南京|苏州|西安|长沙|重庆|天津|郑州|东莞|合肥|厦门|福州|济南|青岛|大连|沈阳|昆明|贵阳|南宁|海口|珠海|佛山|中山|惠州|香港)/);
    if (cityMatch && cityMatch[1] !== locVal && locVal.split('/').length <= 1) locVal = cityMatch[1];
  }
  setField('location', locVal, locConf, locEv, 'locationAndSalary');

  // 薪资
  let salVal = '', salConf = 0, salEv = '';
  const salLabelM = text.match(/(?:薪资范围|薪资|[薪酬]资|待遇|月薪|年薪|日薪)[：:]\s*(.+)/i);
  if (salLabelM) { salVal = salLabelM[1].trim(); salConf = 0.8; salEv = salLabelM[0]; }
  else {
    const embeddedM = text.match(/(\d{1,3}\s*k\s*[-~至到]\s*\d{1,3}\s*k)/i)
      || text.match(/(\d+\s*[-~至到]\s*\d+\s*(?:万|w))/i)
      || text.match(/日薪[：:]?\s*(\d{2,4})/i);
    if (embeddedM) { salVal = embeddedM[1] || embeddedM[0]; salConf = 0.55; salEv = embeddedM[0]; }
  }
  setField('salary', salVal, salConf, salEv, 'locationAndSalary');

  // 经验要求
  let expVal = '', expConf = 0, expEv = '';
  const expLabelM = text.match(/(?:经验要求|工作年限)[：:]\s*(.+)/i);
  if (expLabelM) { expVal = expLabelM[1].trim(); expConf = 0.75; expEv = expLabelM[0]; }
  else {
    if (/应届/.test(text) || /不限经验/.test(text) || /经验不限/.test(text)) { expVal = '应届生'; expConf = 0.7; expEv = text.match(/应届|不限经验|经验不限/)[0]; }
    else if (text.match(/1\s*[-~至到]\s*3\s*年/)) { expVal = '1-3 年'; expConf = 0.6; expEv = text.match(/1\s*[-~至到]\s*3\s*年/)[0]; }
    else if (text.match(/3\s*[-~至到]\s*5\s*年/)) { expVal = '3-5 年'; expConf = 0.6; expEv = text.match(/3\s*[-~至到]\s*5\s*年/)[0]; }
    else if (text.match(/5\s*(?:年)?以上/)) { expVal = '5 年以上'; expConf = 0.6; expEv = text.match(/5\s*(?:年)?以上/)[0]; }
    else {
      const yearsM = text.match(/(\d+)[-~至到]?\s*(\d+)?\s*年(?:以上)?(?:工作)?经验/);
      if (yearsM) { expVal = yearsM[2] ? `${yearsM[1]}-${yearsM[2]} 年` : `${yearsM[1]} 年以上`; expConf = 0.5; expEv = yearsM[0]; }
    }
  }
  setField('expRequirement', expVal, expConf, expEv, 'requirements');

  // 学历要求
  let eduVal = '', eduConf = 0, eduEv = '';
  const eduLabelM = text.match(/(?:学历要求|学历)[：:]\s*(.+)/i);
  if (eduLabelM) { eduVal = eduLabelM[1].trim(); eduConf = 0.75; eduEv = eduLabelM[0]; }
  else {
    if (/博士/.test(text)) { eduVal = '博士'; eduConf = 0.7; eduEv = text.match(/博士/)[0]; }
    else if (/硕士|研究生/.test(text)) { eduVal = '硕士'; eduConf = 0.7; eduEv = text.match(/(?:硕士|研究生)/)[0]; }
    else if (/本科|学士/.test(text)) { eduVal = '本科'; eduConf = 0.65; eduEv = text.match(/(?:本科|学士)/)[0]; }
    else if (/大专/.test(text)) { eduVal = '大专'; eduConf = 0.6; eduEv = '大专'; }
    else if (/学历不限/.test(text)) { eduVal = '不限'; eduConf = 0.5; eduEv = '学历不限'; }
  }
  // Normalize
  if (eduVal.includes('博士')) eduVal = '博士';
  else if (eduVal.includes('硕士') || eduVal.includes('研究生')) eduVal = '硕士';
  else if (eduVal.includes('本科') || eduVal.includes('学士')) eduVal = '本科';
  else if (eduVal.includes('大专')) eduVal = '大专';
  setField('eduRequirement', eduVal, eduConf, eduEv, 'requirements');

  // 工作模式
  let wmVal = '', wmConf = 0, wmEv = '';
  const wmLabelM = text.match(/(?:工作模式|工作性质)[：:]\s*(.+)/i);
  if (wmLabelM) { wmVal = wmLabelM[1].trim(); wmConf = 0.75; wmEv = wmLabelM[0]; }
  else {
    const lower = text.toLowerCase();
    if (/实习/.test(text)) { wmVal = '实习'; wmConf = 0.7; wmEv = text.match(/实习/)[0]; }
    else if (/远程|居家|remote/i.test(lower)) { wmVal = '远程'; wmConf = 0.6; wmEv = text.match(/远程|居家|remote/i)[0]; }
    else if (/兼职/.test(text)) { wmVal = '兼职'; wmConf = 0.5; wmEv = '兼职'; }
    else if (/混合|hybrid/i.test(lower)) { wmVal = '混合'; wmConf = 0.5; wmEv = text.match(/混合|hybrid/i)[0]; }
    else if (/全职|坐班|线下|onsite/i.test(lower)) { wmVal = '全职'; wmConf = 0.5; wmEv = text.match(/全职|坐班|线下|onsite/i)[0]; }
  }
  setField('workMode', wmVal, wmConf, wmEv, 'companyIntro');

  // 行业
  let indVal = '', indConf = 0, indEv = '';
  const indLabelM = text.match(/(?:公司行业|行业)[：:]\s*(.+)/i);
  if (indLabelM) { indVal = indLabelM[1].trim(); indConf = 0.7; indEv = indLabelM[0]; }
  else {
    const indPatterns = ['互联网', '电商', '金融', '教育', '医疗', '游戏', '人工智能', 'AI', '区块链', '新能源', '汽车', '制造', '零售', '物流', '房地产', '广告', '媒体', '通信', '半导体', '芯片', '云计算', '大数据', '物联网', '咨询', 'SaaS', '企服'];
    for (const ind of indPatterns) {
      if (text.includes(ind)) { indVal = ind; indConf = 0.4; indEv = ind; break; }
    }
  }
  setField('industry', indVal, indConf, indEv, 'companyIntro');

  return { fieldEvidence, confidence, warnings };
}

// ===== 提取职责列表（含证据） =====
function extractResponsibilities(sections) {
  if (sections.responsibilities && sections.responsibilities.length > 0) {
    return sections.responsibilities.map(text => ({
      text,
      evidence: text,
      sourceSection: 'responsibilities',
    }));
  }
  return [];
}

// ===== 提取要求列表（含证据 + 类型分类） =====
function extractRequirements(sections) {
  const reqs = [];
  const items = sections.requirements || [];
  for (const text of items) {
    const lower = text.toLowerCase();
    let requirementType = 'skill';
    if (/学历|本科|硕士|博士|大专|全日制/.test(text)) requirementType = 'education';
    else if (/\d+年|经验|年限|应届/.test(text)) requirementType = 'experience';
    else if (/地点|base|北京|上海|深圳|广州/.test(lower)) requirementType = 'location';
    else if (/实习|出勤|到岗|转正/.test(text)) requirementType = 'internship';
    else if (/沟通|协作|团队|抗压|学习能力|责任|逻辑|创新|主动/.test(text)) requirementType = 'soft';
    reqs.push({ text, evidence: text, sourceSection: 'requirements', requirementType });
  }
  return reqs;
}

// ===== 增强版实习信息提取 =====
function extractInternshipInfo(sections, rawText) {
  const text = rawText || (sections.internship ? String(sections.internship) : '')
    + ' ' + (sections.requirements || []).join(' ');
  const lower = text.toLowerCase();
  const isInternship = /实习/.test(text) || /intern/i.test(lower);
  const evidence = [];

  const info = { isInternship, attendanceDays: '', duration: '', startTime: '', conversionOpportunity: null, evidence: [] };

  if (!isInternship) return info;

  // 出勤天数
  const daysPatterns = [
    { p: /(?:每周|一周|周出勤)\s*[^\d]{0,5}?(\d+)\s*[-~至到]\s*(\d+)\s*(?:天|日)/, format: (m) => `每周 ${m[1]}-${m[2]} 天` },
    { p: /(?:每周|一周|周出勤)\s*[^\d]{0,5}?(\d+)\s*(?:天|日)(?:以上)?/, format: (m) => `每周至少 ${m[1]} 天` },
    { p: /(?:出勤|到岗)\s*[^\d]{0,3}?(\d+)\s*(?:天|日)/, format: (m) => `每周 ${m[1]} 天` },
    { p: /(\d+)\s*(?:天|日)\s*(?:每|一)周/, format: (m) => `每周 ${m[1]} 天` },
  ];
  for (const { p, format } of daysPatterns) {
    const m = text.match(p);
    if (m) { info.attendanceDays = format(m); evidence.push(m[0].trim()); break; }
  }

  // 实习时长
  const durPatterns = [
    { p: /实习(?:周期|时长|时间|期)?[：:]?\s*[^\d]{0,5}?(\d+)\s*[-~至到]\s*(\d+)\s*(?:个)?月/, format: (m) => `${m[1]}-${m[2]} 个月` },
    { p: /实习(?:周期|时长|时间|期)?[：:]?\s*[^\d]{0,5}?(\d+)\s*(?:个)?月(?:以上)?/, format: (m) => m[0].includes('以上') ? `${m[1]} 个月以上` : `${m[1]} 个月` },
    { p: /(?:至少|不少于)\s*(\d+)\s*(?:个)?月/, format: (m) => `至少 ${m[1]} 个月` },
    { p: /(\d+)\s*(?:个)?月(?:以上)?的?实[习期]/, format: (m) => m[0].includes('以上') ? `${m[1]} 个月以上` : `${m[1]} 个月` },
    { p: /连续实习\s*(\d+)\s*(?:个)?月/, format: (m) => `连续 ${m[1]} 个月` },
  ];
  for (const { p, format } of durPatterns) {
    const m = text.match(p);
    if (m) { info.duration = format(m); evidence.push(m[0].trim()); break; }
  }

  // 到岗时间
  const startPatterns = [
    /(?:尽快|立即|随时)到岗/,
    /\d{1,2}\s*月(?:中旬|初|底|下旬|份)?(?:之前|之后|以内)?到岗/,
    /\d{4}\s*[年.\-/]\s*\d{1,2}\s*月?(?:之前|之后)?到岗/,
  ];
  for (const p of startPatterns) {
    const m = text.match(p);
    if (m) { info.startTime = m[0].trim(); evidence.push(m[0].trim()); break; }
  }

  // 转正
  const hasNegative = /不可转正|不能转正|无法转正|无转正|没有转正|不提供转正/.test(text);
  const hasPositive = /可转正|转正机会|有转正|留用机会|return offer|可留用|提供转正|表现优秀.*转正/.test(text);
  info.conversionOpportunity = hasPositive && !hasNegative ? true : hasNegative ? false : null;
  if (hasPositive || hasNegative) evidence.push(text.match(/(?:不?可转正|转正机会|有转正|留用机会|提供转正)[^,\n。]*/)?.[0] || '');

  // 远程/线下
  if (/远程/.test(text) || /线上/.test(text) || /remote/i.test(lower)) { info.remoteOption = '远程'; evidence.push('远程'); }
  else if (/线下/.test(text) || /坐班/.test(text) || /onsite/i.test(lower)) { info.remoteOption = '线下'; evidence.push('线下'); }
  else if (/混合/.test(text) || /hybrid/i.test(lower)) { info.remoteOption = '混合'; evidence.push('混合'); }

  info.evidence = evidence.filter(Boolean);
  return info;
}

// ===== 按区域提取技能（必备从 requirements+responsibilities，加分从 niceToHave） =====
function extractSkillsBySection(sections) {
  let reqRespText = (sections.requirements || []).join('\n') + '\n' + (sections.responsibilities || []).join('\n');
  // Fallback: when no explicit sections, use all text (other + companyIntro + locationAndSalary)
  if (!reqRespText.trim()) {
    reqRespText = [
      ...(sections.other || []),
      sections.companyIntro || '',
      ...(sections.locationAndSalary || []),
    ].filter(Boolean).join('\n');
  }
  let niceToHaveText = (sections.niceToHave || []).join('\n');
  // Fallback: also check benefits section for skills
  if (!niceToHaveText.trim()) {
    niceToHaveText = (sections.benefits || []).join('\n');
  }

  // Must-have skills only from requirements + responsibilities
  const mustHaveSkills = [];
  const mustSeen = new Set();
  const lowerReq = reqRespText.toLowerCase();
  for (const skill of ALL_SKILLS) {
    const skillLower = skill.toLowerCase();
    const matched = skillLower.length <= 3
      ? new RegExp('\\b' + skillLower.replace(/[+#.]/g, '\\$&') + '\\b', 'i').test(lowerReq)
      : lowerReq.includes(skillLower);
    if (!mustSeen.has(skillLower) && matched) {
      mustHaveSkills.push({ skill, evidence: skill, sourceSection: 'requirements' });
      mustSeen.add(skill.toLowerCase());
    }
  }

  // Nice-to-have skills only from niceToHave section
  const niceToHaveSkills = [];
  const lowerNice = niceToHaveText.toLowerCase();
  for (const skill of ALL_SKILLS) {
    const skillLower = skill.toLowerCase();
    const matchedNice = skillLower.length <= 3
      ? new RegExp('\\b' + skillLower.replace(/[+#.]/g, '\\$&') + '\\b', 'i').test(lowerNice)
      : lowerNice.includes(skillLower);
    if (!mustSeen.has(skillLower) && matchedNice) {
      niceToHaveSkills.push({ skill, evidence: skill, sourceSection: 'niceToHave' });
      mustSeen.add(skill.toLowerCase());
    }
  }

  // Soft requirements
  const softRequirements = [];
  const softPatterns = [
    { keyword: '沟通协作', patterns: [/沟通/, /表达/, /协作/, /团队合作/] },
    { keyword: '抗压能力', patterns: [/抗压/, /压力/, /快节奏/] },
    { keyword: '学习能力', patterns: [/学习能力/, /快速学习/, /自学/] },
    { keyword: '责任心', patterns: [/责任心/, /负责/, /owner/] },
    { keyword: '逻辑思维', patterns: [/逻辑/, /结构化思维/, /系统思维/] },
    { keyword: '创新', patterns: [/创新/, /创造性/, /从零/] },
    { keyword: '积极主动', patterns: [/主动/, /自驱/, /积极性/] },
  ];
  for (const { keyword, patterns } of softPatterns) {
    if (patterns.some(p => p.test(reqRespText))) {
      softRequirements.push(keyword);
    }
  }

  // Normalized skills from requirements text
  const normalizedSkills = extractSkillsFromText(reqRespText, { minConfidence: 0.6 });
  const requiredSkillIds = normalizedSkills.map(s => s.id);

  const niceNormalized = extractSkillsFromText(niceToHaveText, { minConfidence: 0.6 });
  const mustIds = new Set(requiredSkillIds);
  const niceToHaveSkillIds = niceNormalized.filter(s => !mustIds.has(s.id)).map(s => s.id);

  return {
    mustHaveSkills: mustHaveSkills.map(s => s.skill),
    niceToHaveSkills: niceToHaveSkills.map(s => s.skill),
    softRequirements,
    normalizedSkills,
    requiredSkillIds,
    niceToHaveSkillIds,
  };
}

// ===== 主解析函数 =====
function parseJD(rawText) {
  const text = normalizeJDText(rawText || '');
  const sections = sectionizeJD(text);
  const { fieldEvidence, confidence, warnings: fieldWarnings } = extractJDFieldsFromSections(sections, text);
  const allWarnings = [...fieldWarnings];

  const result = {
    // Basic fields
    company: fieldEvidence.company?.value || '',
    position: fieldEvidence.position?.value || '',
    industry: fieldEvidence.industry?.value || '',
    location: fieldEvidence.location?.value || '',
    salary: fieldEvidence.salary?.value || '',
    workMode: fieldEvidence.workMode?.value || '',
    expRequirement: fieldEvidence.expRequirement?.value || '',
    eduRequirement: fieldEvidence.eduRequirement?.value || '',
    jd: text,

    // Structured data
    sections,
    fieldEvidence,
    responsibilities: extractResponsibilities(sections),
    requirements: extractRequirements(sections),

    // Skills
    ...extractSkillsBySection(sections),

    // Internship
    internshipInfo: extractInternshipInfo(sections, text),

    // Confidence
    confidence: {
      company: confidence.company || 0,
      position: confidence.position || 0,
      location: confidence.location || 0,
      salary: confidence.salary || 0,
      workMode: confidence.workMode || 0,
      expRequirement: confidence.expRequirement || 0,
      eduRequirement: confidence.eduRequirement || 0,
    },

    // Warnings
    warnings: allWarnings.filter((w, i, arr) => arr.indexOf(w) === i),
  };

  // Additional warnings
  if (!result.company || confidence.company < 0.5) allWarnings.push('公司名称未识别或置信度低，建议从JD标题或落款中确认');
  if (!result.salary && !confidence.salary) allWarnings.push('薪资信息不明确');
  result.warnings = allWarnings.filter((w, i, arr) => arr.indexOf(w) === i);

  // Defaults
  if (!result.progress) result.progress = '已投递';

  return result;
}

const PARSER_VERSION = 'v3.4-evidence';

module.exports = { parseJD, PARSER_VERSION, normalizeJDText, sectionizeJD, extractInternshipInfo, extractSkillsBySection, extractJDFieldsFromSections };
