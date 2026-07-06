/**
 * 标准化技能本体 v1.0
 * 两层技能模型：标准词库 + 标准化函数
 * 用于简历解析、JD解析、人岗匹配
 */

// ===== 标准技能本体 =====
const SKILL_ONTOLOGY = {
  programming: [
    { id: 'python', label: 'Python', aliases: ['python3', 'py', 'python2'], related: ['pandas', 'numpy', 'scikit-learn', 'django', 'flask', 'pytorch', 'tensorflow'], weight: 1.0 },
    { id: 'javascript', label: 'JavaScript', aliases: ['js', 'es6', 'es2015', 'node.js', 'nodejs'], related: ['react', 'vue', 'angular', 'typescript'], weight: 1.0 },
    { id: 'java', label: 'Java', aliases: ['jdk', 'jvm', 'java8', 'java11'], related: ['spring', 'springboot', 'android'], weight: 1.0 },
    { id: 'cpp', label: 'C++', aliases: ['c++', 'cpp', 'cplusplus', 'c plus plus'], related: ['qt', 'unreal', 'embedded'], weight: 1.0 },
    { id: 'sql', label: 'SQL', aliases: ['mysql', 'postgresql', 'sqlserver', 'oracle sql', 'hive sql', 'spark sql', 't-sql', 'plsql'], related: ['database', 'data warehouse', 'etl'], weight: 1.0 },
    { id: 'typescript', label: 'TypeScript', aliases: ['ts', 'typescript'], related: ['javascript', 'react', 'angular', 'node.js'], weight: 0.9 },
    { id: 'golang', label: 'Go', aliases: ['go', 'golang'], related: ['docker', 'kubernetes', 'microservices'], weight: 0.9 },
    { id: 'rust', label: 'Rust', aliases: ['rustlang'], related: ['systems', 'wasm', 'blockchain'], weight: 0.9 },
    { id: 'r_lang', label: 'R', aliases: ['r language', 'r script', 'rstudio'], related: ['statistics', 'data analysis', 'ggplot'], weight: 0.9 },
    { id: 'scala', label: 'Scala', aliases: ['scala lang'], related: ['spark', 'functional programming', 'akka'], weight: 0.8 },
    { id: 'matlab', label: 'MATLAB', aliases: ['matlab', 'octave'], related: ['simulink', 'signal processing', 'numerical analysis'], weight: 0.8 },
    { id: 'php', label: 'PHP', aliases: ['php5', 'php7', 'php8'], related: ['laravel', 'wordpress', 'symfony'], weight: 0.8 },
    { id: 'ruby', label: 'Ruby', aliases: ['ruby lang', 'ruby on rails'], related: ['rails', 'sinatra', 'jekyll'], weight: 0.8 },
    { id: 'kotlin', label: 'Kotlin', aliases: ['kotlin lang'], related: ['android', 'spring boot', 'java'], weight: 0.8 },
    { id: 'swift', label: 'Swift', aliases: ['swift lang', 'swiftui'], related: ['ios', 'macos', 'xcode'], weight: 0.8 },
  ],
  dataAnalysis: [
    { id: 'excel', label: 'Excel', aliases: ['microsoft excel', 'ms excel', '电子表格', '数据透视表', 'vlookup', 'xlookup', 'power query'], related: ['data visualization', 'pivot table', 'vba'], weight: 0.9 },
    { id: 'tableau', label: 'Tableau', aliases: ['tableau desktop', 'tableau server', 'tableau online', 'tableau prep'], related: ['data visualization', 'dashboard', 'bi'], weight: 0.9 },
    { id: 'power_bi', label: 'Power BI', aliases: ['powerbi', 'power bi desktop', 'dax', 'power query'], related: ['data visualization', 'dashboard', 'excel'], weight: 0.9 },
    { id: 'pandas', label: 'Pandas', aliases: ['python pandas', 'pd'], related: ['python', 'numpy', 'data analysis', 'dataframe'], weight: 0.9 },
    { id: 'numpy', label: 'NumPy', aliases: ['numpy', 'np'], related: ['python', 'pandas', 'scipy', 'numerical'], weight: 0.85 },
    { id: 'data_analysis', label: '数据分析', aliases: ['data analysis', '数据分析师', '分析数据', '数据挖掘', '数据洞察', '数据处理'], related: ['sql', 'excel', 'tableau', 'python'], weight: 0.85 },
    { id: 'ab_test', label: 'A/B Test', aliases: ['a/b testing', 'a/b test', 'ab testing', 'ab实验', '对照实验', '实验设计'], related: ['hypothesis testing', 'statistical analysis', 'experiment'], weight: 0.85 },
    { id: 'metric_system', label: '指标体系', aliases: ['指标体系', '指标体系建设', '数据指标体系', '核心指标', '北极星指标', 'okr', 'kpi'], related: ['data analysis', 'business intelligence', 'product analytics'], weight: 0.8 },
    { id: 'data_visualization', label: '数据可视化', aliases: ['数据可视化', '可视化', '图表', 'dashboard', '看板', '数据看板'], related: ['tableau', 'power bi', 'excel', 'matplotlib', 'plotly'], weight: 0.85 },
    { id: 'statistics', label: '统计学', aliases: ['统计', '统计学', '概率统计', '统计模型', '假设检验', '回归分析', '方差分析'], related: ['r', 'python', 'spss', 'data analysis'], weight: 0.85 },
    { id: 'etl', label: 'ETL', aliases: ['etl', 'elt', '数据清洗', '数据管道', '数据加工', '数据采集'], related: ['sql', 'spark', 'airflow', 'data warehouse'], weight: 0.8 },
  ],
  ai: [
    { id: 'machine_learning', label: '机器学习', aliases: ['机器学习', 'machine learning', 'ml', '监督学习', '无监督学习', '集成学习'], related: ['python', 'scikit-learn', 'pytorch', 'tensorflow', 'deep learning'], weight: 1.0 },
    { id: 'deep_learning', label: '深度学习', aliases: ['深度学习', 'deep learning', 'dl', '神经网络', 'dnn', 'deep neural network'], related: ['pytorch', 'tensorflow', 'cnn', 'rnn', 'transformer'], weight: 1.0 },
    { id: 'nlp', label: 'NLP', aliases: ['nlp', '自然语言处理', '自然语言理解', 'nlu', '文本挖掘', 'text mining', '文本分析', '语义分析'], related: ['bert', 'gpt', 'transformer', 'llm', 'tokenization'], weight: 1.0 },
    { id: 'llm', label: 'LLM', aliases: ['llm', '大模型', '大语言模型', 'large language model', 'gpt', 'chatgpt', 'claude', 'llama', 'qwen', 'baichuan', '文心一言', '通义千问'], related: ['nlp', 'transformer', 'prompt engineering', 'rag', 'fine-tuning'], weight: 1.0 },
    { id: 'prompt_engineering', label: 'Prompt Engineering', aliases: ['prompt engineering', '提示工程', 'prompt设计', '提示词工程', 'few-shot', 'chain-of-thought', 'cot'], related: ['llm', 'nlp', 'ai application'], weight: 0.85 },
    { id: 'lda', label: 'LDA', aliases: ['lda', '主题模型', 'latent dirichlet allocation', 'lda主题模型', '文档主题'], related: ['nlp', 'topic modeling', 'text mining', 'clustering'], weight: 0.8 },
    { id: 'scikit_learn', label: 'scikit-learn', aliases: ['scikit-learn', 'sklearn', 'scikit learn', 'sklearn库'], related: ['python', 'machine learning', 'pandas', 'numpy'], weight: 0.85 },
    { id: 'pytorch', label: 'PyTorch', aliases: ['pytorch', 'torch', 'pytorch lightning'], related: ['python', 'deep learning', 'tensorflow', 'cuda'], weight: 0.9 },
    { id: 'tensorflow', label: 'TensorFlow', aliases: ['tensorflow', 'tf', 'tensorflow 2', 'keras'], related: ['python', 'deep learning', 'pytorch', 'tpu'], weight: 0.9 },
    { id: 'computer_vision', label: '计算机视觉', aliases: ['计算机视觉', 'cv', 'computer vision', '图像识别', '目标检测', '图像处理', 'opencv'], related: ['cnn', 'pytorch', 'deep learning', 'yolo'], weight: 0.85 },
    { id: 'recommendation', label: '推荐系统', aliases: ['推荐系统', '推荐算法', '推荐引擎', '个性化推荐', '协同过滤', '内容推荐'], related: ['machine learning', 'nlp', 'big data', 'ab test'], weight: 0.85 },
    { id: 'aigc', label: 'AIGC', aliases: ['aigc', 'ai生成', '生成式ai', 'generative ai', 'gen ai', 'ai绘画', 'stable diffusion', 'midjourney'], related: ['llm', 'deep learning', 'diffusion'], weight: 0.85 },
    { id: 'rag', label: 'RAG', aliases: ['rag', '检索增强生成', 'retrieval augmented generation', '知识库', '向量检索', '向量数据库', 'embedding'], related: ['llm', 'nlp', 'langchain', 'prompt engineering'], weight: 0.85 },
  ],
  product: [
    { id: 'user_research', label: '用户研究', aliases: ['用户研究', '用户调研', '用户访谈', '用户洞察', '用户需求分析', '用户画像', '用户分群'], related: ['product design', 'data analysis', 'ab test', 'ux'], weight: 0.85 },
    { id: 'competitive_analysis', label: '竞品分析', aliases: ['竞品分析', '竞争分析', '竞品调研', '市场调研', 'benchmark', '行业对标'], related: ['product strategy', 'market research', 'user research'], weight: 0.85 },
    { id: 'prd', label: 'PRD', aliases: ['prd', '产品需求文档', '需求文档', '产品需求', '需求规格说明书', '需求分析'], related: ['product management', 'user stories', 'wireframe', 'prototype'], weight: 0.85 },
    { id: 'user_growth', label: '用户增长', aliases: ['用户增长', '增长运营', '增长策略', '用户获取', '用户留存', '用户激活', '裂变增长', '增长黑客'], related: ['data analysis', 'ab test', 'marketing', 'product analytics'], weight: 0.85 },
    { id: 'data_driven_product', label: '数据驱动产品', aliases: ['数据驱动产品', '数据驱动决策', '数据产品', '产品数据', '产品分析', 'product analytics'], related: ['data analysis', 'metric system', 'ab test', 'sql'], weight: 0.85 },
    { id: 'product_planning', label: '产品规划', aliases: ['产品规划', '产品策略', '产品路线图', 'roadmap', '产品定位', '版本规划'], related: ['product management', 'competitive analysis', 'user research'], weight: 0.85 },
    { id: 'product_design', label: '产品设计', aliases: ['产品设计', '原型设计', '交互设计', '功能设计', '信息架构', '流程设计'], related: ['figma', 'axure', 'sketch', 'ux', 'prd'], weight: 0.8 },
  ],
  business: [
    { id: 'business_analysis', label: '商业分析', aliases: ['商业分析', 'business analysis', '商业分析师', '业务分析', '营收分析', '盈利分析', '成本分析'], related: ['data analysis', 'sql', 'excel', 'financial modeling'], weight: 0.85 },
    { id: 'industry_research', label: '行业研究', aliases: ['行业研究', '行业分析', '产业研究', '市场研究', '行业报告', '行研', 'market research'], related: ['competitive analysis', 'business analysis', 'consulting'], weight: 0.85 },
    { id: 'market_analysis', label: '市场分析', aliases: ['市场分析', '市场调研', '市场规模', '市场趋势', '市场份额', 'market sizing', 'tam'], related: ['industry research', 'competitive analysis', 'business analysis'], weight: 0.85 },
    { id: 'operations_analysis', label: '运营分析', aliases: ['运营分析', '运营数据分析', '运营策略', '业务运营', '运营指标', '运营报告'], related: ['data analysis', 'metric system', 'business analysis'], weight: 0.8 },
    { id: 'growth_strategy', label: '增长策略', aliases: ['增长策略', '增长方法论', 'growth strategy', 'growth hacking', '北极星指标', '增长模型'], related: ['user growth', 'ab test', 'data analysis', 'product analytics'], weight: 0.8 },
    { id: 'consulting', label: '咨询', aliases: ['管理咨询', '战略咨询', 'consulting', '咨询顾问', '咨询项目', '管理顾问'], related: ['business analysis', 'industry research', 'presentation', 'problem solving'], weight: 0.85 },
  ],
  tools: [
    { id: 'git', label: 'Git', aliases: ['git', 'gitlab', 'github', 'gitee', '版本控制', 'git flow'], related: ['github actions', 'jenkins', 'ci/cd', 'devops'], weight: 0.9 },
    { id: 'docker', label: 'Docker', aliases: ['docker', 'docker-compose', 'container', '容器化', 'dockerfile'], related: ['kubernetes', 'microservices', 'devops', 'ci/cd'], weight: 0.9 },
    { id: 'figma', label: 'Figma', aliases: ['figma', 'figma设计'], related: ['product design', 'ux', 'prototype', 'sketch'], weight: 0.8 },
    { id: 'axure', label: 'Axure', aliases: ['axure', 'axure rp', 'axure原型'], related: ['product design', 'prd', 'prototype', 'wireframe'], weight: 0.8 },
    { id: 'jupyter', label: 'Jupyter', aliases: ['jupyter', 'jupyter notebook', 'jupyterlab', 'ipynb', 'jupyter hub'], related: ['python', 'data analysis', 'machine learning', 'pandas'], weight: 0.85 },
    { id: 'notion', label: 'Notion', aliases: ['notion', 'notion笔记'], related: ['documentation', 'project management', 'knowledge management'], weight: 0.7 },
    { id: 'vscode', label: 'VS Code', aliases: ['vscode', 'visual studio code', 'vs code编辑器'], related: ['git', 'docker', 'javascript', 'typescript'], weight: 0.9 },
    { id: 'linux', label: 'Linux', aliases: ['linux', 'ubuntu', 'centos', 'debian', 'unix', 'shell脚本', 'bash'], related: ['docker', 'git', 'devops', 'server'], weight: 0.85 },
    { id: 'ci_cd', label: 'CI/CD', aliases: ['ci/cd', 'cicd', '持续集成', '持续部署', '持续交付', 'github actions', 'jenkins', 'gitlab ci'], related: ['git', 'docker', 'devops', 'kubernetes'], weight: 0.85 },
  ],
  supplyChain: [
    { id: 'logistics', label: '物流', aliases: ['物流', '物流管理', '物流工程', '物流系统', '物流规划', '物流网络', '仓配', '仓储'], related: ['supply chain', 'route optimization', 'transportation'], weight: 0.9 },
    { id: 'supply_chain', label: '供应链', aliases: ['供应链', 'supply chain', '供应链管理', '供应链优化', '供应链金融', 'scm', '供应链网络'], related: ['logistics', 'operations research', 'procurement'], weight: 0.9 },
    { id: 'route_optimization', label: '路径优化', aliases: ['路径优化', '路径规划', '路线优化', 'route optimization', 'vrp', 'tsp', '车辆路径', '配送路径'], related: ['operations research', 'gurobi', 'cplex', 'logistics'], weight: 0.85 },
    { id: 'operations_research', label: '运筹优化', aliases: ['运筹优化', '运筹学', 'operations research', 'or', '最优化', '线性规划', '整数规划', '混合整数规划', '非线性规划', '随机优化'], related: ['gurobi', 'cplex', 'supply chain', 'logistics'], weight: 0.9 },
    { id: 'gurobi', label: 'Gurobi', aliases: ['gurobi', 'gurobi optimizer', 'gurobipy'], related: ['operations research', 'optimization', 'cplex', 'python'], weight: 0.85 },
    { id: 'cplex', label: 'CPLEX', aliases: ['cplex', 'ibm cplex', 'ilog cplex', 'cplex optimizer'], related: ['operations research', 'optimization', 'gurobi', 'java'], weight: 0.85 },
    { id: 'inventory', label: '库存管理', aliases: ['库存管理', '库存优化', '安全库存', '库存控制', '库存预测', '补货策略'], related: ['supply chain', 'logistics', 'data analysis'], weight: 0.8 },
    { id: 'demand_forecasting', label: '需求预测', aliases: ['需求预测', '需求预测模型', '销量预测', 'demand forecasting', 'forecast'], related: ['machine learning', 'time series', 'supply chain', 'data analysis'], weight: 0.8 },
  ],
};

// Flattened lookup map: alias -> skill entry
let _aliasMap = null;
function getAliasMap() {
  if (_aliasMap) return _aliasMap;
  _aliasMap = {};
  for (const category of Object.values(SKILL_ONTOLOGY)) {
    for (const skill of category) {
      _aliasMap[skill.id.toLowerCase()] = skill;
      for (const alias of (skill.aliases || [])) {
        _aliasMap[alias.toLowerCase()] = skill;
      }
    }
  }
  return _aliasMap;
}

// ===== 技能标准化 =====

/**
 * Normalize a raw skill string to canonical label.
 * Uses alias matching, substring matching, and fuzzy matching.
 */
function normalizeSkill(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (cleaned.length < 2) return null;

  const aliasMap = getAliasMap();
  const lower = cleaned.toLowerCase();

  // Exact alias match
  if (aliasMap[lower]) return aliasMap[lower].label;

  // Substring match (e.g. "Python开发" -> Python)
  for (const [alias, skill] of Object.entries(aliasMap)) {
    if (lower.includes(alias) || alias.includes(lower)) {
      return skill.label;
    }
  }

  // Category-level fuzzy match for common variations
  const fuzzyPatterns = [
    { pattern: /python/i, skill: 'Python' },
    { pattern: /javascript|js\b/i, skill: 'JavaScript' },
    { pattern: /java\b(?!script)/i, skill: 'Java' },
    { pattern: /sql\b|mysql|postgres/i, skill: 'SQL' },
    { pattern: /c\+\+/i, skill: 'C++' },
    { pattern: /typescript/i, skill: 'TypeScript' },
    { pattern: /go(lang)?\b/i, skill: 'Go' },
    { pattern: /rust\b/i, skill: 'Rust' },
    { pattern: /\br\b.*(?:语言|编程|统计)|^r$/i, skill: 'R' },
    { pattern: /tableau/i, skill: 'Tableau' },
    { pattern: /power\s*bi/i, skill: 'Power BI' },
    { pattern: /excel|电子表格|数据透视/i, skill: 'Excel' },
    { pattern: /pandas/i, skill: 'Pandas' },
    { pattern: /numpy/i, skill: 'NumPy' },
    { pattern: /机器学习/i, skill: '机器学习' },
    { pattern: /深度学习/i, skill: '深度学习' },
    { pattern: /nlp|自然语言/i, skill: 'NLP' },
    { pattern: /llm|大模型|gpt|chatgpt/i, skill: 'LLM' },
    { pattern: /pytorch/i, skill: 'PyTorch' },
    { pattern: /tensorflow/i, skill: 'TensorFlow' },
    { pattern: /docker/i, skill: 'Docker' },
    { pattern: /git\b/i, skill: 'Git' },
    { pattern: /linux/i, skill: 'Linux' },
    { pattern: /figma/i, skill: 'Figma' },
    { pattern: /axure/i, skill: 'Axure' },
    { pattern: /jupyter/i, skill: 'Jupyter' },
    { pattern: /gurobi/i, skill: 'Gurobi' },
    { pattern: /cplex/i, skill: 'CPLEX' },
    { pattern: /scikit.learn/i, skill: 'scikit-learn' },
    { pattern: /供应链/i, skill: '供应链' },
    { pattern: /物流/i, skill: '物流' },
    { pattern: /运筹/i, skill: '运筹优化' },
    { pattern: /路径优化|vrp|tsp/i, skill: '路径优化' },
    { pattern: /数据分析|数据挖掘|数据处理/i, skill: '数据分析' },
    { pattern: /数据可视化|数据看板/i, skill: '数据可视化' },
    { pattern: /ab\s*测试|a\/b/i, skill: 'A/B Test' },
    { pattern: /用户研究|用户调研/i, skill: '用户研究' },
    { pattern: /竞品分析|竞争分析/i, skill: '竞品分析' },
    { pattern: /prd|产品需求文档/i, skill: 'PRD' },
    { pattern: /用户增长|增长黑客/i, skill: '用户增长' },
    { pattern: /商业分析|业务分析/i, skill: '商业分析' },
    { pattern: /行业研究|行研/i, skill: '行业研究' },
    { pattern: /市场分析|market\s*sizing/i, skill: '市场分析' },
    { pattern: /推荐系统|推荐算法/i, skill: '推荐系统' },
    { pattern: /aigc|生成式ai/i, skill: 'AIGC' },
    { pattern: /rag|检索增强/i, skill: 'RAG' },
    { pattern: /prompt\s*engine/i, skill: 'Prompt Engineering' },
  ];

  for (const { pattern, skill } of fuzzyPatterns) {
    if (pattern.test(lower)) return skill;
  }

  return cleaned; // Return as-is if no match
}

/**
 * Extract skills from arbitrary text.
 * @param {string} text - Text to scan
 * @param {object} options - { categories?: string[], minConfidence?: number }
 * @returns {Array} Array of { id, label, category, evidence, confidence, source }
 */
function extractSkillsFromText(text, options = {}) {
  if (!text || typeof text !== 'string') return [];
  const { categories, minConfidence = 0.5 } = options;
  const lower = text.toLowerCase();
  const results = [];
  const seenIds = new Set();

  const targetCategories = categories
    ? Object.entries(SKILL_ONTOLOGY).filter(([cat]) => categories.includes(cat))
    : Object.entries(SKILL_ONTOLOGY);

  // Word boundary match for short strings (≤3 chars) to avoid matching "R" inside "React"
  function containsWord(txt, term) {
    if (term.length <= 3) {
      const escaped = term.replace(/[+#.]/g, '\\$&');
      return new RegExp('\\b' + escaped + '\\b', 'i').test(txt);
    }
    return txt.toLowerCase().includes(term.toLowerCase());
  }

  for (const [category, skills] of targetCategories) {
    for (const skill of skills) {
      if (seenIds.has(skill.id)) continue;

      let confidence = 0;
      let evidence = '';
      let source = '';

      // Exact label match
      if (containsWord(text, skill.label)) {
        confidence = 0.9;
        evidence = skill.label;
        source = 'exact_label';
      }

      // Alias match
      if (confidence === 0) {
        for (const alias of skill.aliases) {
          if (containsWord(lower, alias)) {
            confidence = alias.length > 4 ? 0.85 : 0.7;
            evidence = alias;
            source = 'alias';
            break;
          }
        }
      }

      // Related match (lower confidence)
      if (confidence === 0 && skill.related) {
        for (const rel of skill.related) {
          if (containsWord(lower, rel)) {
            confidence = 0.5;
            evidence = rel + ' (related to ' + skill.label + ')';
            source = 'related';
            break;
          }
        }
      }

      if (confidence >= minConfidence) {
        results.push({
          id: skill.id,
          label: skill.label,
          category,
          evidence,
          confidence,
          source,
        });
        seenIds.add(skill.id);
      }
    }
  }

  // Sort by confidence desc
  results.sort((a, b) => b.confidence - a.confidence);
  return results;
}

/**
 * Normalize skills from a parsed resume into standardized format.
 */
function normalizeSkillsFromResume(resume) {
  if (!resume) return [];

  const skillSet = new Map();

  // Collect skills from structured fields
  const techStack = resume.hardSkills?.techStack || [];
  const tools = resume.hardSkills?.tools || [];
  const skillsLegacy = resume.skills || [];

  for (const raw of [...techStack, ...tools, ...skillsLegacy]) {
    const normalized = normalizeSkill(raw);
    if (!normalized) continue;

    const skill = findSkillByLabel(normalized);
    if (skill && !skillSet.has(skill.id)) {
      skillSet.set(skill.id, {
        id: skill.id,
        label: skill.label,
        category: skill.category,
        confidence: 0.8,
        source: 'resume_structured',
      });
    }
  }

  return Array.from(skillSet.values());
}

/**
 * Normalize skills from a parsed JD into standardized format.
 */
function normalizeSkillsFromJD(parsedJDOrJob) {
  if (!parsedJDOrJob) return [];

  const skillSet = new Map();
  const mustHave = parsedJDOrJob.mustHaveSkills || [];
  const niceToHave = parsedJDOrJob.niceToHaveSkills || [];

  for (const raw of [...mustHave, ...niceToHave]) {
    const normalized = normalizeSkill(raw);
    if (!normalized) continue;

    const skill = findSkillByLabel(normalized);
    if (skill && !skillSet.has(skill.id)) {
      skillSet.set(skill.id, {
        id: skill.id,
        label: skill.label,
        category: skill.category,
        confidence: mustHave.includes(raw) ? 0.9 : 0.7,
        source: mustHave.includes(raw) ? 'jd_required' : 'jd_nice_to_have',
      });
    }
  }

  return Array.from(skillSet.values());
}

/**
 * Find a skill entry by label or id.
 */
function findSkillByLabel(label) {
  if (!label) return null;
  const lower = label.toLowerCase();
  for (const [category, skills] of Object.entries(SKILL_ONTOLOGY)) {
    for (const skill of skills) {
      if (skill.label.toLowerCase() === lower || skill.id === lower) {
        return { ...skill, category };
      }
    }
  }
  return null;
}

/**
 * Find a skill entry by id.
 */
function findSkillById(id) {
  if (!id) return null;
  const lower = id.toLowerCase();
  for (const [category, skills] of Object.entries(SKILL_ONTOLOGY)) {
    for (const skill of skills) {
      if (skill.id.toLowerCase() === lower) {
        return { ...skill, category };
      }
    }
  }
  return null;
}

/**
 * Get all categories.
 */
function getCategories() {
  return Object.keys(SKILL_ONTOLOGY);
}

module.exports = {
  SKILL_ONTOLOGY,
  normalizeSkill,
  extractSkillsFromText,
  normalizeSkillsFromResume,
  normalizeSkillsFromJD,
  findSkillByLabel,
  findSkillById,
  getCategories,
};
