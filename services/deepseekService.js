/**
 * DeepSeek AI 可选增强层
 * 提供 AI 增强分析能力，但系统在没有 API key 时完全正常运行
 * 不作为向量库，不强制用户配置
 */

let cachedKey = undefined;
let keyChecked = false;

function getApiKey() {
  if (keyChecked) return cachedKey;
  keyChecked = true;
  // 仅从环境变量读取，不读取 .env 文件
  cachedKey = process.env.DEEPSEEK_API_KEY || null;
  return cachedKey;
}

function isDeepSeekConfigured() {
  return !!getApiKey();
}

function getBaseURL() {
  return process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1';
}

async function callDeepSeek(messages, options = {}) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return { success: false, reason: 'DEEPSEEK_API_KEY not configured', skipped: true };
  }
  try {
    const res = await fetch(`${getBaseURL()}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: options.model || 'deepseek-chat',
        messages,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens || 2000,
      }),
      signal: AbortSignal.timeout(options.timeout || 30000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { success: false, reason: `API error ${res.status}: ${errText.slice(0, 200)}`, skipped: false };
    }
    const data = await res.json();
    return { success: true, content: data.choices?.[0]?.message?.content || '', usage: data.usage };
  } catch (err) {
    return { success: false, reason: err.message, skipped: false };
  }
}

// 脱敏简历中的敏感个人信息
function redactSensitiveInfo(text) {
  return text
    .replace(/\b1[3-9]\d{9}\b/g, '[手机号已隐藏]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[邮箱已隐藏]')
    .replace(/\b\d{17}[\dXx]\b/g, '[身份证已隐藏]')
    .replace(/\b\d{6}\s*\d{4}\s*\d{4}\s*\d{4}\b/g, '[身份证已隐藏]');
}

// AI 增强简历分析
async function analyzeResumeWithDeepSeek(resume) {
  if (!isDeepSeekConfigured()) return { success: false, skipped: true, reason: 'not configured' };

  const profile = {
    name: resume.basicInfo?.name || resume.name || '',
    education: (resume.educationList || resume.education || []).map(e =>
      `${e.school || ''} ${e.major || ''} ${e.degree || ''}`).join('; '),
    workExperience: (resume.workExperience || []).map(e =>
      `${e.company || e.organization || ''} ${e.role || ''} ${e.startDate || ''}-${e.endDate || ''}`).join('; '),
    projectExperience: (resume.projectExperience || []).map(e =>
      `${e.name || ''} ${e.role || ''}`).join('; '),
    skills: (resume.normalizedSkills || []).map(s => s.label).join(', '),
  };

  const prompt = `Analyze this resume from a career planning perspective. Return JSON:
{
  "overallAssessment": "2-3 sentence summary",
  "strengths": ["strength1", "strength2"],
  "gaps": ["gap1", "gap2"],
  "careerDirection": ["direction1", "direction2"],
  "skillLevel": "junior|mid|senior|lead",
  "marketPositioning": "how this candidate would be seen by recruiters"
}
Resume: ${JSON.stringify(profile)}`;

  return callDeepSeek([
    { role: 'system', content: 'You are a senior career coach. Respond with valid JSON only.' },
    { role: 'user', content: prompt },
  ], { maxTokens: 1500 });
}

// AI 增强 JD 分析
async function analyzeJDWithDeepSeek(job) {
  if (!isDeepSeekConfigured()) return { success: false, skipped: true, reason: 'not configured' };

  const jdInfo = {
    company: job.company || '',
    position: job.position || '',
    industry: job.industry || '',
    location: job.location || '',
    jd: (job.jd || '').slice(0, 2000),
    responsibilities: job.responsibilities || [],
    requirements: job.requirements || [],
    mustHaveSkills: job.mustHaveSkills || [],
    niceToHaveSkills: job.niceToHaveSkills || [],
  };

  const prompt = `Analyze this job description. Return JSON:
{
  "roleLevel": "junior|mid|senior|lead|executive",
  "coreRequirements": ["the 3-5 most critical requirements"],
  "niceToHaveRanking": ["ranked by importance"],
  "hiddenRequirements": ["unstated but likely expected"],
  "companyAttractiveness": "assessment of employer brand",
  "roleGrowthPotential": "career growth this role offers",
  "competitionLevel": "low|medium|high",
  "salaryCompetitiveness": "assessment"
}
JD: ${JSON.stringify(jdInfo)}`;

  return callDeepSeek([
    { role: 'system', content: 'You are a senior HR professional. Respond with valid JSON only.' },
    { role: 'user', content: prompt },
  ], { maxTokens: 1500 });
}

// AI 增强匹配判断
async function judgeFitWithDeepSeek(job, resume, localMatch) {
  if (!isDeepSeekConfigured()) return { success: false, skipped: true, reason: 'not configured' };

  const context = {
    job: {
      company: job.company, position: job.position, industry: job.industry,
      requirements: job.requirements || [], mustHaveSkills: job.mustHaveSkills || [],
    },
    candidate: {
      education: (resume.educationList || resume.education || []).slice(0, 2).map(e =>
        `${e.school} ${e.major} ${e.degree}`),
      workYears: resume.experienceYears,
      skills: (resume.normalizedSkills || []).slice(0, 15).map(s => s.label),
      pastCompanies: resume.pastCompanies || [],
    },
    localMatchScore: localMatch?.score,
    localMatchLevel: localMatch?.matchLevel,
  };

  const prompt = `You are a senior recruiter. Given a job and candidate, give your independent fit assessment. Return JSON:
{
  "fitScore": 0-100,
  "fitLevel": "strong_match|good_match|partial_match|weak_match",
  "keyMatches": ["specific matching points"],
  "keyGaps": ["specific gaps or risks"],
  "interviewRecommendation": "strong_interview|interview|maybe_interview|skip",
  "competitiveness": "how this candidate ranks vs typical applicants",
  "notes": "any other observations"
}
Job: ${JSON.stringify(context.job)}
Candidate: ${JSON.stringify(context.candidate)}
Local match: score=${context.localMatchScore}, level=${context.localMatchLevel}`;

  return callDeepSeek([
    { role: 'system', content: 'You are a senior recruiter. Respond with valid JSON only.' },
    { role: 'user', content: prompt },
  ], { maxTokens: 1500 });
}

// AI 生成简历改写建议
async function generateRewriteWithDeepSeek(resume, targetJD) {
  if (!isDeepSeekConfigured()) return { success: false, skipped: true, reason: 'not configured' };

  const context = {
    current: {
      workExperience: (resume.workExperience || []).slice(0, 3).map(e => ({
        company: e.company, role: e.role, highlights: (e.highlights || []).slice(0, 3),
      })),
      projectExperience: (resume.projectExperience || []).slice(0, 3).map(e => ({
        name: e.name, role: e.role, highlights: (e.highlights || []).slice(0, 2),
      })),
    },
    target: {
      position: targetJD?.position || '', company: targetJD?.company || '',
      requirements: targetJD?.requirements || [], mustHaveSkills: targetJD?.mustHaveSkills || [],
    },
  };

  const prompt = `Rewrite the candidate's work and project experience bullets to better match the target job. Return JSON:
{
  "workRewrites": [{"original": "...", "rewritten": "...", "reason": "..."}],
  "projectRewrites": [{"original": "...", "rewritten": "...", "reason": "..."}],
  "skillEmphasis": ["skills to highlight"],
  "overallStrategy": "summary of rewrite strategy"
}
Context: ${JSON.stringify(context)}`;

  return callDeepSeek([
    { role: 'system', content: 'You are a professional resume writer. Respond with valid JSON only.' },
    { role: 'user', content: prompt },
  ], { maxTokens: 2000 });
}

module.exports = {
  isDeepSeekConfigured,
  analyzeResumeWithDeepSeek,
  analyzeJDWithDeepSeek,
  judgeFitWithDeepSeek,
  generateRewriteWithDeepSeek,
  redactSensitiveInfo,
};
