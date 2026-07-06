/**
 * 深度简历结构化解析器 v3.1 (build: 2026-05-23-skills-v3)
 * 从简历文本中提取所有结构化信息：基础信息、教育、荣誉、证书、硬技能、软技能、量化成果、经历
 * 集成标准化 skills 本体
 */
const PARSER_BUILD = '2026-05-23-skills-v3';

const { normalizeSkill, extractSkillsFromText, normalizeSkillsFromResume } = require('./skillOntology');

// ===== 硬技能关键词库（分三类） =====
const HARD_SKILLS_DB = {
  techStack: [
    'Python', 'R', 'SQL', 'Java', 'JavaScript', 'TypeScript', 'C++', 'C#', 'Go', 'Golang',
    'Rust', 'Scala', 'MATLAB', 'Stata', 'SPSS', 'SAS', 'VBA',
    '机器学习', '深度学习', '自然语言处理', 'NLP', '计算机视觉', 'CV', '强化学习',
    'LDA主题模型', '回归建模', '分类模型', '聚类分析', '时间序列', '预测建模',
    '决策树', '随机森林', 'XGBoost', 'LightGBM', '神经网络', 'CNN', 'RNN', 'Transformer',
    'PyTorch', 'TensorFlow', 'Keras', 'Scikit-learn', 'Pandas', 'NumPy', 'SciPy',
    'Matplotlib', 'Seaborn', 'Plotly', '数据可视化', 'Tableau', 'Power BI',
    'React', 'Vue', 'Angular', 'Node.js', 'Django', 'Flask', 'FastAPI',
    'Spring', 'SpringBoot', 'Express', 'HTML', 'CSS', 'RESTful', 'GraphQL',
    'Spark', 'Hadoop', 'Flink', 'Kafka', 'RabbitMQ', 'Hive', 'HBase',
    'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch', 'Oracle',
    'Docker', 'Kubernetes', 'K8s', 'AWS', '阿里云', '腾讯云', 'Azure', 'GCP',
    'Git', 'Linux', 'Nginx', 'Jenkins', 'CI/CD', 'DevOps', 'MLOps',
    '爬虫', 'Scrapy', 'Selenium', 'BeautifulSoup', 'Requests',
  ],
  tools: [
    'Gurobi', 'CPLEX', 'Jupyter Notebook', 'Jupyter', 'VS Code', 'PyCharm', 'IntelliJ',
    'Microsoft Office', 'Excel', 'PowerPoint', 'Word', 'WPS',
    'Figma', 'Sketch', 'Axure', '墨刀', '蓝湖',
    'Postman', 'Swagger', 'Jira', 'Confluence', 'Trello', 'Notion', '飞书', '钉钉',
    'Google Analytics', '百度统计', '神策', 'GrowingIO',
    'Xmind', 'ProcessOn', 'Draw.io',
    '爬虫技术', '自动化脚本', 'Shell', 'Bash',
  ],
  domains: [
    '物流工程', '供应链', '无人机', '路径优化', '低空经济', '风险建模', '运筹学',
    'AI教育', '教育科技', 'EdTech', '在线教育', '智能教育',
    '商业分析', '行业研究', '市场分析', '竞品分析', '战略咨询',
    '金融科技', '量化交易', '风控建模', '信用评估',
    '智能制造', '工业4.0', '物联网', 'IoT',
    '新能源', '碳中和', 'ESG', '碳交易',
    '电商', '新零售', '社交电商', '直播电商',
    '自动驾驶', '车联网', '智能交通',
    '医疗AI', '生物信息', '药物研发',
    '政务数字化', '智慧城市', '数字政府',
  ],
};

// ===== 软技能关键词库（分三类） =====
const SOFT_SKILLS_DB = {
  business: [
    '商业模式', '商业设计', '商业分析', '商业闭环', '商业化',
    '获客', '转化', '用户增长', '增长黑客', 'AARRR', '用户获取',
    '渠道BD', '渠道拓展', '商务拓展', '商务谈判', '合作洽谈',
    '用户分层', '用户运营', '用户画像', '用户研究', '用户洞察',
    '收入增长', '营收', '变现', '盈利模式', '定价策略',
    '市场推广', '品牌建设', '品牌营销', '整合营销',
    '产品定位', 'GTM', '市场进入', '竞品分析',
  ],
  analysis: [
    '数据分析', '数据建模', '统计分析', '回归分析', '假设检验',
    '行业研究', '市场研究', '报告撰写', '研究报告', '白皮书',
    '财务分析', '财务建模', 'ROI分析', '成本分析', '预算管理',
    'SQL查询', '数据清洗', '特征工程', 'A/B测试', '实验设计',
    '信息搜集', '信息整理', '文献综述', '政策研究',
  ],
  management: [
    '团队管理', '项目管理', '项目统筹', '进度管理', '风险管理',
    '跨部门', '跨团队', '资源整合', '资源协调',
    '领导力', '决策能力', '战略规划', '目标拆解', 'OKR', 'KPI',
    '沟通表达', '演讲汇报', 'PPT制作', '方案呈现',
    '创业经验', '创业精神', '0到1', '从零搭建',
  ],
};

// ===== 知名公司/机构库 =====
const KNOWN_ORGS = [
  '字节跳动', '阿里巴巴', '腾讯', '百度', '美团', '京东', '拼多多', '滴滴',
  '快手', '网易', '小米', '华为', 'OPPO', 'vivo', '哔哩哔哩', '小红书',
  '谷歌', 'Google', '微软', 'Microsoft', '亚马逊', 'Amazon', 'Meta', 'Facebook',
  '苹果', 'Apple', '英伟达', 'NVIDIA', '英特尔', 'Intel', 'AMD',
  '麦肯锡', '波士顿咨询', 'BCG', '贝恩', 'Bain', '德勤', '普华永道', '安永', '毕马威',
  '中金', '中信', '华泰', '国泰君安', '高盛', '摩根士丹利', '摩根大通',
  '清华大学', '北京大学', '复旦大学', '上海交大', '浙江大学', '南京大学',
  'Harvard', 'MIT', 'Stanford', 'Oxford', 'Cambridge',
];

// ===== 国内高校库 =====
const UNIVERSITIES = [
  '清华大学', '北京大学', '复旦大学', '上海交通大学', '浙江大学', '南京大学',
  '中国科学技术大学', '哈尔滨工业大学', '西安交通大学', '武汉大学', '华中科技大学',
  '中山大学', '同济大学', '北京航空航天大学', '中国人民大学', '东南大学',
  '南开大学', '天津大学', '北京理工大学', '北京师范大学', '华东师范大学',
  '对外经济贸易大学', '上海财经大学', '中央财经大学', '西南财经大学',
];

// ===== 奖项含金量排序 =====
const AWARD_RANKS = {
  '国际': 5, '全球': 5, '世界': 5,
  '全国': 4, '国家': 4, '中国': 4,
  '省': 3, '省级': 3, '市级': 2, '校级': 1, '院系': 0,
};

// ===== 辅助函数 =====
function norm(s) { return (s || '').replace(/\s+/g, ' ').trim(); }

function extractSection(text, headerPattern, endPatterns) {
  const escaped = headerPattern.source || headerPattern;
  const sectionBoundary = `\\n\\s*(?:${endPatterns.join('|')})[^\\n]*\\n`;
  const fullPattern = new RegExp(
    `(?:^|\\n)\\s*(?:${escaped})[：:]*\\s*\\n([\\s\\S]*?)(?:${sectionBoundary}|$)`,
    'i'
  );
  const m = text.match(fullPattern);
  if (m) return m[1].trim();
  const fallback = new RegExp(`(?:^|\\n)\\s*(?:${escaped})[：:]*\\s*([\\s\\S]*?)(?:\\n\\n|$)`, 'i');
  const f = text.match(fallback);
  return f ? f[1].trim() : '';
}

// ===== 1. 基础信息提取 =====
function extractName(text) {
  const firstLine = text.split('\n')[0]?.trim();
  if (firstLine && firstLine.length >= 2 && firstLine.length <= 6 && !/[：:，,。.!！?？@#\d]/.test(firstLine)) {
    return firstLine;
  }
  const m = text.match(/(?:姓名|名字)[：:]\s*(.+)/);
  return m ? m[1].trim() : (firstLine || null);
}

function extractPhone(text) {
  const m = text.match(/1[3-9]\d{9}/);
  return m ? m[0] : null;
}

function extractEmail(text) {
  const m = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  return m ? m[0] : null;
}

function extractGithub(text) {
  // Match "github.com/username" or "GitHub: username"
  const urlMatch = text.match(/github\.com\/([a-zA-Z0-9\-_]+)/i);
  if (urlMatch) return urlMatch[1];
  const labelMatch = text.match(/(?:github|GitHub)[：:]\s*([a-zA-Z0-9\-_]+)/);
  if (labelMatch) return labelMatch[1];
  return null;
}

// ===== 2. 教育背景提取 =====
function extractEducation(text) {
  const edu = [];
  const section = extractSection(text, '(?:教育背景|教育经历|学历|教育)', ['工作', '实习', '项目', '技能', '荣誉', '证书', '科研']);
  if (!section) return edu;

  // 匹配每个学校块
  const blocks = section.split(/\n(?=\d{4}|\d{2}\s*年|(?:\S+大学|\S+学院))/);
  for (const block of blocks) {
    const entry = { school: '', major: '', degree: '', startDate: '', endDate: '', exchange: '', scholarships: [] };

    // 学校
    const schoolM = block.match(/((?:\S+大学|\S+学院|Harvard|MIT|Stanford|Oxford|Cambridge)[^\n,，]*)/);
    if (schoolM) entry.school = schoolM[1].trim();

    // 专业
    const majorM = block.match(/(?:专业|学院|系)[：:]\s*([^\n,，]+)/);
    if (!majorM) {
      const m2 = block.match(/(?:计算机|软件|数据|人工智能|金融|经济|管理|物流|工程|数学|统计|物理|化学|生物|法学|医学|设计|新闻|中文|英语)[^\n,，]{0,15}/);
      if (m2) entry.major = m2[0].trim();
    } else {
      entry.major = majorM[1].trim();
    }

    // 学历
    if (/博士/.test(block)) entry.degree = '博士';
    else if (/硕士|研究生/.test(block)) entry.degree = '硕士';
    else if (/本科|学士|大学/.test(block)) entry.degree = '本科';
    else if (/大专|专科/.test(block)) entry.degree = '大专';

    // 时间
    const dateM = block.match(/(\d{4})[年.\-/]\s*(?:\d{1,2}[月]?\s*)?[-~至到]\s*(?:至今|现在|(\d{4}))/);
    if (dateM) {
      entry.startDate = dateM[1];
      entry.endDate = dateM[2] || '至今';
    } else {
      const yearM = block.match(/(\d{4})\s*年/);
      if (yearM) entry.startDate = yearM[1];
    }

    // 交换经历 - match full phrase
    const exchangeM = block.match(/(?:交换|交流|访学|暑校|暑研)[：:]*\s*([^\n]+)/);
    if (exchangeM) {
      entry.exchange = exchangeM[1].trim();
      // If exchange is just a fragment, try to get more context
      if (entry.exchange.length < 8) {
        const contextM = block.match(/([^\n]{0,30}(?:交换|交流|访学|暑校|暑研)[^\n]{0,30})/);
        if (contextM) entry.exchange = contextM[1].trim();
      }
    }

    // 奖学金 - match regardless of context
    const scholarshipPatterns = [
      /((?:国家|校级|学院|一等|二等|三等|优秀|特等|[一-龥]+)\s*(?:奖学金|奖|学者|计划))/g,
      /([一-龥]{2,10}(?:奖学金))/g,
    ];
    for (const re of scholarshipPatterns) {
      let sm;
      while ((sm = re.exec(block)) !== null) {
        const name = sm[1].trim();
        if (!entry.scholarships.includes(name)) entry.scholarships.push(name);
      }
    }

    if (entry.school || entry.major) edu.push(entry);
  }

  return edu;
}

// ===== 3. 荣誉奖项提取 =====
function extractHonors(text) {
  const honors = [];
  const section = extractSection(text, '(?:荣誉奖项|获奖|所获荣誉|奖励|荣誉)', ['工作', '实习', '项目', '技能', '证书', '科研', '教育']);
  const searchText = section || text;

  // 常见奖项模式
  const awardPatterns = [
    // 竞赛类
    /((?:清华|北大|全国|亚太|国际|美国|中国|省级|市级)?\s*(?:大学[生]?|青年|高校)?[一-龥]{0,10}(?:大赛|竞赛|挑战赛|锦标赛))(?:.*?(?:冠军|一等奖|金牌|第一名|特等奖|全国冠军|总冠军))/g,
    /(?:获得|荣获|斩获|取得)\s*([^。，,\n]{5,50}?(?:冠军|一等奖|金牌|第一名|特等奖|全国\d+强|Top\s*\d+))/g,
    // 常规奖项
    /((?:国家|省|市|校|院)[一-龥]{2,10}(?:奖学金|奖|称号|荣誉))/g,
    /((?:优秀|先进|三好|十佳|杰出)[一-龥]{2,10}(?:称号|奖|荣誉|毕业生))/g,
  ];

  const found = new Set();
  for (const pattern of awardPatterns) {
    let m;
    while ((m = pattern.exec(searchText)) !== null) {
      const name = m[1].trim();
      if (!found.has(name) && name.length >= 2 && !/奖学金/.test(name)) {
        found.add(name);
        let rank = 1;
        for (const [key, val] of Object.entries(AWARD_RANKS)) {
          if (name.includes(key)) { rank = Math.max(rank, val); break; }
        }
        honors.push({ name, level: rank >= 4 ? '国家级' : rank >= 3 ? '省级' : rank >= 2 ? '市级' : '校级', rank });
      }
    }
  }

  // Also search for award patterns in the full text (line-by-line approach for missed awards)
  const lines = searchText.split('\n');
  for (const line of lines) {
    // Match patterns like "XX大赛 冠军" or "XX竞赛 一等奖"
    const awardMatch = line.match(/(.{4,50}?(?:大赛|竞赛|挑战赛).{0,15}?(?:冠军|一等奖|金牌|特等奖|全国\d+强|Top\s*\d+))/);
    if (awardMatch) {
      const name = awardMatch[1].trim();
      if (!found.has(name) && name.length >= 3) {
        found.add(name);
        let rank = 1;
        for (const [key, val] of Object.entries(AWARD_RANKS)) {
          if (name.includes(key)) { rank = Math.max(rank, val); break; }
        }
        honors.push({ name, level: rank >= 4 ? '国家级' : rank >= 3 ? '省级' : rank >= 2 ? '市级' : '校级', rank });
      }
    }
    // Also simple: "XX大赛" as a standalone match
    const simpleAward = line.match(/[-•·\-\s]*([一-龥A-Za-z0-9]{4,40}(?:大赛|竞赛|挑战赛|比赛))/);
    if (simpleAward && !found.has(simpleAward[1])) {
      found.add(simpleAward[1]);
      let rank = 1;
      for (const [key, val] of Object.entries(AWARD_RANKS)) {
        if (simpleAward[1].includes(key)) { rank = Math.max(rank, val); break; }
      }
      honors.push({ name: simpleAward[1], level: rank >= 4 ? '国家级' : rank >= 3 ? '省级' : rank >= 2 ? '市级' : '校级', rank });
    }
  }

  // 按含金量排序
  honors.sort((a, b) => b.rank - a.rank);
  return honors.map(({ name, level }) => ({ name, level }));
}

// ===== 4. 等级证书提取 =====
function extractCertificates(text) {
  const certs = [];
  const section = extractSection(text, '(?:证书|资格证书|技能证书|等级证书|语言能力|考试)', ['工作', '实习', '项目', '荣誉', '科研', '教育']);
  const searchText = section || text;

  const certPatterns = [
    /(CET[-\s]*(?:4|6|四|六)\s*(?:级)?\s*\d*分?)/gi,
    /(TEM[-\s]*(?:4|8|四|八)\s*(?:级)?)/gi,
    /(雅思\s*\d+\.?\d*|托福\s*\d{2,3}|GRE\s*\d{3}|GMAT\s*\d{3})/gi,
    /(JLPT\s*N\d|TOPIK\s*\d|HSK\s*\d)/gi,
    /(计算机\s*(?:二级|一级|三级|四级)?\s*(?:证书|考试|通过)?)/g,
    /((?:Python|Java|AWS|Azure|GCP|Cisco|华为|红帽|微软)[\w\s]{0,10}(?:认证|证书))/g,
    /(PMP|CFA|FRM|ACCA|CPA|证券从业|基金从业|期货从业|法律职业)/gi,
    /((?:英语|日语|韩语|德语|法语|西班牙语)[一-龥]{0,5}(?:四级|六级|八级|N\d|B\d|C\d|流利|熟练|精通|母语))/g,
  ];

  const found = new Set();
  for (const pattern of certPatterns) {
    let m;
    while ((m = pattern.exec(searchText)) !== null) {
      const name = m[1].trim();
      if (!found.has(name) && name.length >= 2) {
        found.add(name);
        certs.push({ name, relevance: name.includes('英语') || name.includes('CET') || name.includes('计算机') ? '高' : '中' });
      }
    }
  }

  return certs;
}

// ===== 5. 技能提取（分类） =====
function extractHardSkills(text) {
  const techStack = new Set();
  const tools = new Set();
  const domains = new Set();

  const lowerText = text.toLowerCase();
  for (const [category, keywords] of Object.entries(HARD_SKILLS_DB)) {
    for (const kw of keywords) {
      const kwLower = kw.toLowerCase();
      let matched = false;
      // Short keywords (<=2 chars) need word boundaries to avoid false positives
      if (kw.length <= 2) {
        const escaped = kwLower.replace(/[.+*?^${}()|[\]\\]/g, '\\$&');
        matched = new RegExp(`\\b${escaped}\\b`, 'i').test(text);
      } else {
        matched = lowerText.includes(kwLower);
      }
      if (matched) {
        const target = category === 'techStack' ? techStack : category === 'tools' ? tools : domains;
        target.add(kw);
      }
    }
  }

  // 从技能区块额外提取
  const skillSection = extractSection(text, '(?:技能|技术栈|专业技能|核心能力|技术能力)', ['工作', '实习', '项目', '教育', '荣誉', '证书']);
  if (skillSection) {
    const items = skillSection.split(/[,，、/;；\n|·•·-]/);
    for (const item of items) {
      const s = item.trim();
      if (s && s.length >= 2 && s.length < 30 && !/^(?:技能|技术栈|专业|核心)/.test(s)) {
        if (![...techStack, ...tools, ...domains].some(existing =>
          existing.toLowerCase() === s.toLowerCase())) {
          techStack.add(s);
        }
      }
    }
  }

  return {
    techStack: [...techStack],
    tools: [...tools],
    domains: [...domains],
  };
}

function extractSoftSkills(text) {
  const result = { business: [], analysis: [], management: [] };
  const lowerText = text.toLowerCase();

  for (const [category, keywords] of Object.entries(SOFT_SKILLS_DB)) {
    for (const kw of keywords) {
      if (lowerText.includes(kw.toLowerCase())) {
        result[category].push(kw);
      }
    }
  }

  return result;
}

// ===== 6. 量化成果提取 =====
function extractAchievements(text) {
  const achievements = [];

  // 数字+单位的量化成果模式
  const patterns = [
    /(\d+(?:\.\d+)?\s*万?\s*[+＋]\s*)(?:营收|收入|GMV|销售额|流水|交易额)/g,
    /(?:营收|收入|GMV|销售额|流水|交易额)[^\d]{0,10}(\d+(?:\.\d+)?\s*万?\s*[+＋]?\s*[元块]?)/g,
    /(?:用户|粉丝|会员|DAU|MAU|注册|关注)[^\d]{0,10}(\d+(?:\.\d+)?\s*万?\s*[+＋]?\s*[人位个]?)/g,
    /(?:完成|撰写|编写|输出|发表)[^\d]{0,10}(\d+(?:\.\d+)?\s*万?\s*[+＋]?\s*(?:字|篇|份|页))/g,
    /(?:搭建|建立|管理|运营)[^\d]{0,10}(\d+(?:\.\d+)?\s*[+＋]?\s*(?:个|支|人|群))/g,
    /(?:增长|提升|提高|增加|降低|减少)[^\d]{0,10}(\d+(?:\.\d+)?\s*%?\s*[+＋]?)/g,
    /(\d+(?:\.\d+)?\s*万?\s*[+＋]\s*)(?:用户|粉丝|客户|学员)/g,
    /(?:规模|数量|人次)[^\d]{0,10}(\d+(?:\.\d+)?\s*万?\s*[+＋]?)/g,
    /(?:排名|位列|TOP|Top)\s*(\d+)/g,
  ];

  const found = new Set();
  for (const pattern of patterns) {
    let m;
    while ((m = pattern.exec(text)) !== null) {
      const val = m[0].trim();
      if (!found.has(val) && val.length >= 2) {
        found.add(val);
        achievements.push({ description: val, value: parseFloat(m[1]?.replace(/[万+＋%\s]/g, '') || '0'), unit: '' });
      }
    }
  }

  // 提取上下文（前后各20字）
  return achievements.map(a => {
    const idx = text.indexOf(a.description);
    const context = idx >= 0 ? text.substring(Math.max(0, idx - 20), Math.min(text.length, idx + a.description.length + 20)).trim() : a.description;
    return { description: context, value: a.value };
  });
}

// ===== 7. 经历提取（工作+项目+科研，分类存储） =====
function extractExperiences(text) {
  const workExperience = [];
  const projectExperience = [];

  // 提取工作经历 section
  const workSectionHeaders = /(?:工作经历|工作经验|实习经历|任职经历|Work Experience|Internship Experience|Professional Experience)/i;
  const workExclude = ['教育', '项目', '技能', '荣誉', '证书', '科研', '自我评价', '校园'];
  const workSection = extractSection(text, workSectionHeaders, workExclude);

  if (workSection) {
    const workBlocks = workSection.split(/\n(?=\d{4}|20\d{2}|19\d{2})/);
    for (const block of workBlocks) {
      const exp = parseExperienceBlock(block, 'work');
      if (exp.company || exp.role) workExperience.push(exp);
      else {
        // 尝试识别为 internship
        const exp2 = parseExperienceBlock(block, 'internship');
        if (exp2.company || exp2.role) workExperience.push(exp2);
      }
    }
  }

  // 提取项目经历 section
  const projectSectionHeaders = /(?:项目经历|项目经验|科研经历|研究经历|课程项目|竞赛经历|个人项目|Project Experience|Research Experience)/i;
  const projExclude = ['教育', '工作', '实习', '技能', '荣誉', '证书', '自我评价'];
  const projSection = extractSection(text, projectSectionHeaders, projExclude);

  if (projSection) {
    const projBlocks = projSection.split(/\n(?=\d{4}|20\d{2}|19\d{2}|(?:\S+项目|\S+系统|\S+平台))/);
    for (const block of projBlocks) {
      const exp = parseExperienceBlock(block, 'project');
      if (exp.name || exp.role) projectExperience.push(exp);
      else {
        // 尝试识别为 research/course_project/competition/personal_project
        const exp2 = parseExperienceBlock(block, 'research');
        if (exp2.name || exp2.role) projectExperience.push(exp2);
      }
    }
  }

  // 如果没有明确章节标题，则用启发式扫描全文
  if (workExperience.length === 0 && projectExperience.length === 0) {
    const heuristicExps = extractExperiencesHeuristic(text);
    for (const exp of heuristicExps) {
      if (exp.type === 'work' || exp.type === 'internship' || exp.type === 'parttime') {
        workExperience.push(exp);
      } else {
        projectExperience.push(exp);
      }
    }
  }

  // 自动分类与去重
  const classifyExp = (exp) => {
    const combined = (exp.description || '') + (exp.highlights || []).join(' ');
    if (/AI|人工智能|机器学|深度学|神经网|NLP|LLM|大模型|GPT|ChatGPT|智能|算法|模型/.test(combined)) {
      exp.category = 'AI';
    } else if (/商业|营收|收入|GMV|获客|转化|运营|市场|营销|销售|商务/.test(combined)) {
      exp.category = 'business';
    } else if (/开发|编程|代码|架构|系统|平台|前端|后端|数据库|API|部署|上线/.test(combined)) {
      exp.category = 'tech';
    } else {
      exp.category = 'other';
    }
  };

  for (const exp of workExperience) classifyExp(exp);
  for (const exp of projectExperience) classifyExp(exp);

  // 按时间倒序
  const sortFn = (a, b) => {
    const da = a.startDate || '0000';
    const db = b.startDate || '0000';
    return db.localeCompare(da);
  };
  workExperience.sort(sortFn);
  projectExperience.sort(sortFn);

  return { workExperience, projectExperience };
}

// 无章节标题时的启发式扫描
function extractExperiencesHeuristic(text) {
  const allExps = [];
  // 寻找日期 + 公司/项目名 的模式
  const dateLineRE = /(\d{4})[年.\-/]\s*(?:\d{1,2}[月]?\s*)?[-~至到]\s*(?:至今|现在|(\d{4}))/g;
  const lines = text.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = dateLineRE.exec(line);
    dateLineRE.lastIndex = 0;
    if (!m) continue;

    // 收集后续内容直到下一个日期行
    let block = line + '\n';
    let j = i + 1;
    while (j < lines.length && j < i + 12) {
      const nextLine = lines[j];
      if (dateLineRE.test(nextLine)) { dateLineRE.lastIndex = 0; break; }
      block += nextLine + '\n';
      j++;
    }
    dateLineRE.lastIndex = 0;

    const combined = block.toLowerCase();
    // 判断是工作还是项目
    const isWork = /公司|集团|科技|实习|经理|专员|助理|运营|分析师|产品|咨询|任职|部门|团队|负责|管理|业务/.test(combined);
    const isProject = /项目|课题|研究|模型|系统|平台|竞赛|论文|算法|课程设计|搭建|开发|设计|实现/.test(combined);

    if (isWork && !isProject) {
      const exp = parseExperienceBlock(block, 'work');
      if (exp.company || exp.role) allExps.push(exp);
    } else if (isProject) {
      const exp = parseExperienceBlock(block, 'project');
      if (exp.name || exp.role) allExps.push(exp);
    } else {
      // 默认尝试 work
      const exp = parseExperienceBlock(block, 'work');
      if (exp.company || exp.role || exp.name) {
        if (exp.company) allExps.push(exp);
        else { exp.type = 'project'; exp.name = exp.name || exp.role || ''; allExps.push(exp); }
      }
    }
  }
  return allExps;
}

function parseExperienceBlock(block, type) {
  const lines = block.split('\n').filter(l => l.trim());
  if (lines.length === 0) return {};

  const exp = {
    type,
    name: '',
    company: '',
    organization: '',
    role: '',
    startDate: '',
    endDate: '',
    description: '',
    highlights: [],
    quantifiedResults: [],
    metrics: [],
    domainTags: [],
    skills: [],
    category: 'other',
  };

  // 第一行：时间 + 公司/项目 + 角色
  const firstLine = lines[0];
  // Try "XXXX-至今" pattern first
  let dateM = firstLine.match(/(\d{4})[年.\-/]\s*(?:\d{1,2}[月]?\s*[-~至到]\s*)?(?:至今|现在)/);
  if (dateM) {
    exp.startDate = dateM[1];
    exp.endDate = '至今';
  } else {
    // Try "XXXX-YYYY" or "XXXX.MM-YYYY.MM" pattern
    dateM = firstLine.match(/(\d{4})[年.\-/]\s*(?:\d{1,2}[月]?\s*[-~至到]\s*)?(\d{4})/);
    if (dateM) {
      exp.startDate = dateM[1];
      exp.endDate = dateM[2];
    }
  }

  const isWorkType = type === 'work' || type === 'internship' || type === 'parttime';

  if (isWorkType) {
    // 公司名
    for (const org of KNOWN_ORGS) {
      if (firstLine.includes(org)) { exp.company = org; break; }
    }
    if (!exp.company) {
      const cm = firstLine.match(/([一-龥]{2,15}(?:公司|集团|科技|网络|软件|信息|咨询|银行|证券|基金|保险))/);
      if (cm) exp.company = cm[1];
    }
    exp.organization = exp.company;
    // 角色
    const rm = firstLine.match(/((?:高级|资深|实习|助理|初级)?[一-龥]{1,12}(?:工程师|经理|总监|负责人|专家|顾问|分析师|设计师|运营|产品|开发|专员|主管|架构师|研究员))/);
    if (rm) exp.role = rm[1];
  } else {
    // 项目名
    const nm = firstLine.match(/([一-龥A-Za-z0-9]{3,40}(?:项目|系统|平台|产品|工具|方案|模型|算法|课题|研究))/);
    if (nm) exp.name = nm[1];
    // 组织（可能是不带"公司"后缀的）
    for (const org of KNOWN_ORGS) {
      if (firstLine.includes(org)) { exp.organization = org; break; }
    }
    const rm = firstLine.match(/(?:负责人|组长|核心成员|成员|主要参与者|独立完成|主导|队长)/);
    if (rm) exp.role = rm[0];
  }

  // 后续行：亮点提取
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].replace(/^[\s·•·\-\*\d\.、]+/, '').trim();
    if (line && line.length > 5) {
      exp.highlights.push(line);
      // 检查量化成果
      if (/\d+(?:\.\d+)?\s*[万%＋+倍个项人位篇次]/.test(line)) {
        exp.quantifiedResults.push(line);
        exp.metrics.push(line);
      }
    }
  }

  exp.description = exp.highlights.slice(0, 3).join('；');
  return exp;
}

// ===== 8. 提取总工作年限（仅统计工作/实习经历，排除教育/项目/科研） =====
function extractExperienceYears(text) {
  const m = text.match(/(\d+)\s*年(?:以上)?(?:工作)?经验/);
  if (m) return parseInt(m[1]);

  // Approach: scan line-by-line for date ranges in work/experience context
  const lines = text.split('\n');
  const years = [];
  let inWorkSection = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Detect section headers
    if (/^(?:工作经历|工作经验|实习经历|工作|实习)$/i.test(trimmed) && trimmed.length < 15) {
      inWorkSection = true;
      continue;
    }
    if (/^(?:教育背景|教育经历|项目经历|项目经验|技能|证书|荣誉|获奖|自我评价|在校|校园|科研|语言)/i.test(trimmed) && trimmed.length < 15) {
      inWorkSection = false;
      continue;
    }

    if (inWorkSection) {
      const dateM = trimmed.match(/(\d{4})[年.\-/]\s*(?:\d{1,2}[月]?\s*)?[-~至到]\s*(?:至今|现在|(\d{4}))/);
      if (dateM) {
        const start = parseInt(dateM[1]);
        const end = dateM[2] ? parseInt(dateM[2]) : new Date().getFullYear();
        years.push(Math.max(0, end - start));
      }
    }
  }

  // If no work section found, try matching dates near company/role keywords
  if (years.length === 0) {
    const workContextPattern = /(\d{4})[年.\-/]\s*(?:\d{1,2}[月]?\s*)?[-~至到]\s*(?:至今|现在|(\d{4}))[^\n]{0,120}?(?:公司|集团|科技|咨询|银行|证券|基金|保险|实习|经理|工程师|负责人|总监|分析师)/g;
    let cm;
    while ((cm = workContextPattern.exec(text)) !== null) {
      const start = parseInt(cm[1]);
      const end = cm[2] ? parseInt(cm[2]) : new Date().getFullYear();
      years.push(Math.max(0, end - start));
    }
  }

  if (years.length === 0) return null;
  const totalYears = years.reduce((a, b) => a + b, 0);
  if (totalYears < 0.3) return null;
  return Math.round(totalYears * 10) / 10;
}

// ===== 9. 领域经验提取 =====
function extractDomainExperience(experiences, hardSkills) {
  const domains = hardSkills.domains || [];
  const primary = [];
  const secondary = [];
  const domainMap = {};

  for (const exp of experiences) {
    const combined = [exp.company || '', exp.name || '', ...(exp.highlights || [])].join(' ');
    for (const domain of domains) {
      if (combined.includes(domain)) {
        domainMap[domain] = (domainMap[domain] || 0) + 1;
      }
    }
  }

  const sorted = Object.entries(domainMap).sort((a, b) => b[1] - a[1]);
  for (const [domain, count] of sorted) {
    if (count >= 2) primary.push(domain);
    else secondary.push(domain);
  }

  return {
    primary,
    secondary,
    domainEvidence: sorted.map(([domain, count]) => ({ domain, mentionCount: count })),
    totalDomains: domains.length,
  };
}

// ===== 10. 简历质量检测 =====
function assessResumeQuality(result) {
  const issues = [];
  let score = 0;

  // 基础信息 (25分)
  if (result.name) score += 10; else issues.push('缺少姓名');
  if (result.phone) score += 8; else issues.push('缺少手机号');
  if (result.email) score += 7; else issues.push('缺少邮箱');

  // 教育背景 (15分)
  if (result.education.length > 0) {
    score += 10;
    if (result.education[0].startDate) score += 5;
    else issues.push('教育经历缺少起止时间');
  } else {
    issues.push('未检测到教育背景');
  }

  // 工作/项目经历 (25分)
  const workExps = (result.experiences || []).filter(e => e.type === 'work');
  const projExps = (result.experiences || []).filter(e => e.type === 'project');
  if (workExps.length > 0) {
    score += 12;
    const hasDetailedWork = workExps.some(e => (e.highlights || []).length >= 2);
    if (hasDetailedWork) score += 5;
    else issues.push('工作经历描述过于简略，建议补充具体工作内容');
  } else {
    issues.push('未检测到工作经历');
  }
  if (projExps.length > 0) {
    score += 8;
  }

  // 量化成果 (15分)
  if (result.achievements.length >= 3) score += 15;
  else if (result.achievements.length >= 1) { score += 8; issues.push('量化成果较少，建议补充具体数据和业绩指标'); }
  else { issues.push('未检测到量化成果，建议用数字体现工作价值'); }

  // 技能 (10分)
  const totalSkills = (result.hardSkills?.techStack || []).length + (result.hardSkills?.tools || []).length;
  if (totalSkills >= 8) score += 10;
  else if (totalSkills >= 4) score += 6;
  else issues.push('技能描述较少，建议列出核心技术栈');

  // 荣誉/证书 (10分)
  const hasAwards = (result.honors || []).length > 0;
  const hasCerts = (result.certificates || []).length > 0;
  if (hasAwards && hasCerts) score += 10;
  else if (hasAwards || hasCerts) score += 5;

  return {
    score: Math.min(100, score),
    issues,
    completenessLevel: score >= 80 ? '优秀' : score >= 60 ? '良好' : score >= 40 ? '一般' : '需大幅完善',
  };
}

// ===== 11. 技能结构化重组 =====
function buildSkillsStructured(hardSkills, softSkills) {
  const result = {
    programming: [],
    data_ai: [],
    frontend: [],
    backend: [],
    devops: [],
    tools: [...(hardSkills.tools || [])],
    domains: [...(hardSkills.domains || [])],
    business: [...(softSkills.business || [])],
    analysis: [...(softSkills.analysis || [])],
    management: [...(softSkills.management || [])],
  };

  const techStack = hardSkills.techStack || [];
  const progKeywords = ['Python', 'Java', 'JavaScript', 'TypeScript', 'Go', 'C++', 'C#', 'Ruby', 'PHP', 'Rust', 'Swift', 'Kotlin', 'Scala', 'MATLAB', 'R', 'SQL', 'VBA', 'Shell', 'Bash'];
  const dataAIKeywords = ['机器学习', '深度学习', 'NLP', 'CV', 'LLM', '大模型', '神经网络', 'PyTorch', 'TensorFlow', 'Scikit-learn', 'XGBoost', 'Pandas', 'NumPy', 'SciPy', '数据可视化', 'Tableau', 'Power BI', '推荐系统', 'AIGC', 'Spark', 'Hadoop', 'Kafka', 'Hive', 'Flink', 'Airflow'];
  const frontendKeywords = ['React', 'Vue', 'Angular', 'Next.js', 'Nuxt', 'HTML', 'CSS', 'Sass', 'Tailwind', 'Webpack', 'Vite'];
  const backendKeywords = ['Node.js', 'Express', 'Django', 'Flask', 'FastAPI', 'Spring', 'SpringBoot', 'Gin', 'Rails', 'Laravel', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch', 'GraphQL', 'RESTful', 'RabbitMQ', 'gRPC', '微服务'];
  const devopsKeywords = ['Docker', 'Kubernetes', 'K8s', 'AWS', 'Azure', 'GCP', 'CI/CD', 'Jenkins', 'Git', 'Terraform', 'Ansible', 'Prometheus', 'Grafana', 'Linux', 'Nginx', 'DevOps', 'MLOps'];

  for (const skill of techStack) {
    if (progKeywords.some(k => skill.toLowerCase() === k.toLowerCase() || skill.includes(k))) result.programming.push(skill);
    else if (dataAIKeywords.some(k => skill.toLowerCase() === k.toLowerCase() || skill.includes(k))) result.data_ai.push(skill);
    else if (frontendKeywords.some(k => skill.toLowerCase() === k.toLowerCase() || skill.includes(k))) result.frontend.push(skill);
    else if (backendKeywords.some(k => skill.toLowerCase() === k.toLowerCase() || skill.includes(k))) result.backend.push(skill);
    else if (devopsKeywords.some(k => skill.toLowerCase() === k.toLowerCase() || skill.includes(k))) result.devops.push(skill);
    else result.programming.push(skill);
  }

  return result;
}

// ===== 主解析函数 =====
function parseResume(text) {
  if (!text || !text.trim()) {
    throw new Error('简历内容为空');
  }

  const name = extractName(text);
  const phone = extractPhone(text);
  const email = extractEmail(text);
  const github = extractGithub(text);
  const education = extractEducation(text);
  const honors = extractHonors(text);
  const certificates = extractCertificates(text);
  const hardSkills = extractHardSkills(text);
  const softSkills = extractSoftSkills(text);
  const achievements = extractAchievements(text);
  const { workExperience, projectExperience } = extractExperiences(text);
  const experienceList = [...workExperience, ...projectExperience];
  const experiences = experienceList; // 兼容旧字段
  const skills = [...hardSkills.techStack, ...hardSkills.tools];
  const pastCompanies = workExperience.map(e => e.company).filter(Boolean);

  // 工作年限仅基于 workExperience（work/internship/parttime）
  let experienceYears = null;
  let totalWorkYears = 0;
  for (const exp of workExperience) {
    if (exp.startDate) {
      const start = parseInt(exp.startDate);
      const end = (exp.endDate && exp.endDate !== '至今') ? parseInt(exp.endDate) : new Date().getFullYear();
      totalWorkYears += Math.max(0, end - start);
    }
  }
  if (totalWorkYears > 0.3) {
    experienceYears = Math.round(totalWorkYears * 10) / 10;
  }
  // 如果没有 workExperience，不计算项目经历的时间
  // experienceYears 保持 null

  // v3.2: 统一教育画像 — 从 educationList 中取最高学历
  const DEGREE_RANK = { '博士': 5, '硕士': 4, '本科': 3, '大专': 2, '高中': 1, '未知': 0 };
  function rankDegree(d) { return DEGREE_RANK[d] ?? 0; }
  const sortedByDegree = [...education].sort((a, b) => rankDegree(b.degree) - rankDegree(a.degree));
  const highestEdu = sortedByDegree[0] || {};
  const highestDegree = highestEdu.degree && rankDegree(highestEdu.degree) > 0 ? highestEdu.degree : '未知';
  const highestDegreeRank = DEGREE_RANK[highestDegree] || 0;
  const educationProfile = {
    highestDegree,
    highestDegreeRank,
    schools: education.map(e => e.school).filter(Boolean),
    majors: education.map(e => e.major).filter(Boolean),
    degrees: education.map(e => e.degree).filter(Boolean),
    currentEducation: highestEdu.endDate === '至今' ? [highestEdu.school, highestEdu.major, highestEdu.degree].filter(Boolean).join(' ') : '',
    graduationYear: highestEdu.endDate && highestEdu.endDate !== '至今' ? highestEdu.endDate : '',
    evidence: education.map(e => [e.school, e.major, e.degree].filter(Boolean).join(' ')).filter(Boolean),
    confidence: education.length > 0 ? 0.9 : 0,
  };
  const education_level = highestDegree;
  // 同步 basicInfo
  if (name || phone || email || github) {
    // basicInfo already defined below; we'll set highestDegree on it after creation
  }
  const skillsStructured = buildSkillsStructured(hardSkills, softSkills);
  const domainExperience = extractDomainExperience(experiences, hardSkills);

  // 标准化 skills 提取
  const normalizedSkills = normalizeSkillsFromResume({
    hardSkills, softSkills, skills,
    experiences,
  });

  // 从每条经历 bullet 中提取 skills
  for (const exp of experienceList) {
    const bulletText = (exp.highlights || []).join(' ');
    const expSkills = extractSkillsFromText(bulletText, { minConfidence: 0.6 });
    exp.skills = (exp.skills || []).concat(expSkills.map(s => s.label));
    exp.skills = [...new Set(exp.skills)];
  }

  const preQualityResult = {
    name, phone, email, github, education, honors, certificates,
    hardSkills, softSkills, achievements, experiences,
    skills, pastCompanies, experienceYears, education_level,
  };
  const quality = assessResumeQuality(preQualityResult);

  const result = {
    // v3.2 新增：工作/项目经历分离
    basicInfo: { name, phone, email, github, highestDegree },
    educationList: education,
    educationProfile,
    workExperience,
    projectExperience,
    experienceList,
    skillsStructured,
    quantifiedAchievements: achievements.map(a => {
      const desc = (a.description || '').toLowerCase();
      let category = 'other';
      if (/营收|收入|gmv|流水|变现|盈利|利润/.test(desc)) category = 'revenue';
      else if (/用户|粉丝|客户|dau|mau|会员|注册|增长|留存/.test(desc)) category = 'user_growth';
      else if (/效率|降低|缩短|减少|节省|提升|优化|性能/.test(desc)) category = 'efficiency';
      else if (/成本|费用|预算/.test(desc)) category = 'cost';
      else if (/冠军|一等|第一|排名|top|全国|金牌|获奖/.test(desc)) category = 'ranking';
      else if (/报告|研究|发表|论文|专利|分析/.test(desc)) category = 'publication';
      return { ...a, category };
    }),
    domainExperience,
    resumeQualityIssues: quality.issues,
    qualityScore: quality.score,
    normalizedSkills,

    // 基础信息（兼容旧字段）
    name,
    phone,
    email,
    github,

    // 教育
    education,

    // 荣誉奖项（按含金量排序）
    honors,

    // 等级证书（按相关性排序）
    certificates,

    // 核心能力标签（分类）
    hardSkills,
    softSkills,

    // 量化成果
    achievements,

    // 经历（按时间倒序，自动分类）
    experiences,
    pastCompanies,
    experienceYears,
    education_level,

    // 兼容旧字段
    skills,

    // 元数据
    rawText: text.substring(0, 15000),
    parsedAt: new Date().toISOString(),
  };

  return result;
}

module.exports = { parseResume, PARSER_BUILD };
