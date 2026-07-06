const axios = require('axios');

const BASE_URL = 'https://open.feishu.cn/open-apis';

// ===== 固定飞书表格配置 =====
const BITABLE_APP_TOKEN = 'Dr4PwsQJii40xakFVPZczriTnUc';
const TABLE_ID = 'tbloPQQHLpQvQCUY';

let cachedToken = null;
let tokenExpireAt = 0;

// 飞书表格中的日期类型字段
const DATE_FIELDS = new Set(['投递日期', '最后同步时间']);

// 缓存飞书表格已有字段列表（避免 FieldNameNotFound）
let cachedTableFields = null;
let cachedTableFieldsAt = 0;

// ===== 格式化辅助函数 =====
function formatList(arr) {
  if (!arr || !Array.isArray(arr) || arr.length === 0) return '';
  const items = arr.map(item => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object') return item.label || item.text || item.skill || item.name || item.question || item.suggestion || '';
    return String(item || '');
  }).filter(Boolean);
  return items.join('\n');
}

function formatInternship(info) {
  if (!info || typeof info !== 'object' || !info.isInternship) return '';
  const parts = [];
  if (info.attendanceDays) parts.push(`出勤：${info.attendanceDays}`);
  if (info.duration) parts.push(`时长：${info.duration}`);
  if (info.startTime) parts.push(`到岗：${info.startTime}`);
  if (info.conversionOpportunity !== null && info.conversionOpportunity !== undefined) {
    parts.push(info.conversionOpportunity ? '可转正' : '不可转正');
  }
  if (info.remoteOption) parts.push(`方式：${info.remoteOption}`);
  return parts.join('；');
}

function formatConfidence(evidence) {
  if (!evidence || typeof evidence !== 'object') return '';
  const parts = [];
  for (const [key, entry] of Object.entries(evidence)) {
    if (entry && typeof entry.confidence === 'number' && entry.value) {
      const pct = Math.round(entry.confidence * 100);
      parts.push(`${key}: ${entry.value} (${pct}%)`);
    }
  }
  return parts.slice(0, 8).join('\n');
}

function formatEvidence(evidenceList) {
  if (!evidenceList || !Array.isArray(evidenceList)) return '';
  return evidenceList.slice(0, 5).map(e => {
    const judgment = { strong: '✅', medium: '⚠️', weak: '❌', missing: '❌' }[e.judgment] || '';
    return `${judgment} ${e.jdRequirement || ''} → ${e.resumeEvidence || ''}`;
  }).join('\n');
}

function formatProbability(prob) {
  if (!prob || typeof prob !== 'object') return '';
  const score = prob.score;
  if (typeof score !== 'number') return '';
  const label = score >= 70 ? '较高' : score >= 40 ? '中等' : '较低';
  return `${label}（${score}%）`;
}

function formatInterviewQuestions(technical, behavioral) {
  const parts = [];
  if (Array.isArray(technical)) {
    for (const q of technical) {
      parts.push(`[技术] ${q.question || q.topic || ''}`);
    }
  }
  if (Array.isArray(behavioral)) {
    for (const q of behavioral) {
      parts.push(`[行为] ${q.question || q.topic || ''}`);
    }
  }
  return parts.slice(0, 10).join('\n');
}

function sanitizeFeishuValue(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return JSON.stringify(val).substring(0, 5000);
  if (typeof val !== 'string') return String(val);
  return val;
}

// ===== 核心：job → 飞书可读字段 =====
function mapJobToFeishuFields(job) {
  const f = {};

  // --- 基础字段 ---
  f['记录ID'] = job.id;
  f['公司名称'] = job.company || '';
  f['岗位名称'] = job.position || '';
  f['公司行业'] = job.industry || '';
  f['工作地点'] = job.location || '';
  f['薪资范围'] = job.salary || '';
  f['工作模式'] = job.workMode || '';
  f['经验要求'] = job.expRequirement || '';
  f['学历要求'] = job.eduRequirement || '';
  f['岗位JD'] = job.jd || '';
  f['JD原文'] = job.jdRaw || '';
  f['投递渠道'] = job.channel || '';
  f['投递日期'] = job.applyDate || '';
  f['求职进度'] = job.progress || '';
  f['自身匹配度'] = job.matchLevel || '';
  f['备注'] = job.remark || '';

  // --- JD 解析摘要 ---
  const parsed = job.parsedJD || {};
  f['JD识别公司'] = parsed.company || '';
  f['JD识别岗位'] = parsed.position || '';
  f['岗位职责摘要'] = formatList(parsed.responsibilities || job.responsibilities);
  f['任职要求摘要'] = formatList(parsed.requirements || job.requirements);
  f['必备技能'] = formatList(job.mustHaveSkills || parsed.mustHaveSkills);
  f['加分技能'] = formatList(job.niceToHaveSkills || parsed.niceToHaveSkills);
  f['软性要求'] = formatList(parsed.softRequirements);
  f['实习信息'] = formatInternship(parsed.internshipInfo);
  f['解析来源'] = job.jdParseSource || '';
  f['解析状态'] = job.jdParseStatus || '';
  f['解析警告'] = formatList(job.parseWarnings || parsed.warnings);
  f['解析置信度摘要'] = formatConfidence(parsed.fieldEvidence || job.parseConfidence);

  // --- 匹配摘要 ---
  const mr = job.matchReport || {};
  const sm = (mr && mr.skillMatch) || job.skillMatch || {};
  const lm = (mr && mr.layeredMatch) || {};
  const hf = (mr && mr.hrFit) || job.hrFit || {};

  f['简历匹配度'] = (typeof mr.totalScore === 'number') ? String(mr.totalScore) : (typeof job.resumeMatchScore === 'number' ? String(job.resumeMatchScore) : '');
  f['匹配等级'] = mr.matchLevel || '';
  f['匹配亮点'] = job.matchHighlights || '';
  f['短板不足'] = job.shortcomings || '';
  f['已匹配必备技能'] = formatList(sm.matchedSkills || (lm.coreSkillMatch && lm.coreSkillMatch.matched));
  f['缺失必备技能'] = formatList(sm.missingSkills || (lm.coreSkillMatch && lm.coreSkillMatch.missing));
  f['已匹配加分项'] = formatList((lm.niceToHaveMatch && lm.niceToHaveMatch.matched));
  f['缺失加分项'] = formatList((lm.niceToHaveMatch && lm.niceToHaveMatch.unmatched));
  f['匹配证据摘要'] = formatEvidence(mr.matchedEvidence);
  f['HR投递建议'] = (hf.recommendation && hf.recommendation.decision) || '';
  f['HR顾虑'] = formatList(hf.hrConcerns || (hf.recommendation && hf.recommendation.concerns));
  f['面试概率'] = formatProbability(hf.interviewProbability);
  f['行动建议'] = formatList(mr.recommendations);

  // --- 自我介绍 ---
  const intros = job.intros || mr.intros || {};
  f['邮件版自我介绍'] = intros.email || '';
  f['1分钟自我介绍'] = intros['1min'] || '';

  // --- 面试指导 ---
  const ig = mr.interviewPreparation || {};
  f['高频面试题'] = formatInterviewQuestions(ig.technicalQuestions, ig.behavioralQuestions);
  f['推荐STAR素材'] = formatList((mr.resumeRewriteSuggestions || []).map(s => s.suggestion));
  f['风险问题'] = formatList(ig.riskQuestions || (mr.weaknesses || []).map(w => w.detail));

  // --- 同步状态 ---
  f['飞书同步状态'] = job.feishuRecordId ? '已同步' : '未同步';
  f['最后同步时间'] = job.feishuSyncAt || '';
  f['同步错误'] = job.feishuSyncError || '';

  // --- 调试 JSON（仅当明确开启时） ---
  if (process.env.FEISHU_SYNC_DEBUG_JSON === 'true') {
    f['调试JSON'] = JSON.stringify({
      matchReport: mr,
      parsedJD: parsed,
      intros: intros,
      hrFit: hf,
    }).substring(0, 5000);
  }

  // --- 清理：确保所有值都是 Feishu 兼容的 ---
  for (const [key, val] of Object.entries(f)) {
    f[key] = sanitizeFeishuValue(val);
    // 日期字段转时间戳
    if (DATE_FIELDS.has(key) && typeof f[key] === 'string' && /^\d{4}-\d{2}-\d{2}/.test(f[key])) {
      const ts = new Date(f[key]).getTime();
      if (!isNaN(ts)) f[key] = ts;
    }
  }

  return f;
}

// ===== 获取表格已有字段列表（带缓存） =====
async function getTableFields() {
  const now = Date.now();
  if (cachedTableFields && now - cachedTableFieldsAt < 300000) {
    return cachedTableFields;
  }

  try {
    const token = await getTenantAccessToken();
    const res = await axios.get(
      `${BASE_URL}/bitable/v1/apps/${BITABLE_APP_TOKEN}/tables/${TABLE_ID}/fields`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.data.code === 0 && res.data.data?.items) {
      cachedTableFields = new Set(res.data.data.items.map(f => f.field_name));
      cachedTableFieldsAt = now;
      return cachedTableFields;
    }
  } catch (err) {
    console.error('获取飞书表格字段列表失败:', err.message);
  }
  return null;
}

// ===== Token 管理 =====
async function getTenantAccessToken() {
  const now = Date.now();
  if (cachedToken && now < tokenExpireAt - 60000) {
    return cachedToken;
  }

  const appId = process.env.FEISHU_APP_ID;
  const appSecret = process.env.FEISHU_APP_SECRET;

  if (!appId || !appSecret) {
    throw new Error('缺少飞书应用配置: FEISHU_APP_ID 或 FEISHU_APP_SECRET 未设置');
  }

  const res = await axios.post(`${BASE_URL}/auth/v3/tenant_access_token/internal`, {
    app_id: appId,
    app_secret: appSecret,
  });

  if (res.data.code !== 0) {
    throw new Error(`获取飞书 token 失败: ${res.data.msg}`);
  }

  cachedToken = res.data.tenant_access_token;
  tokenExpireAt = now + res.data.expire * 1000;
  return cachedToken;
}

function isConfigured() {
  return !!(process.env.FEISHU_APP_ID && process.env.FEISHU_APP_SECRET);
}

// ===== 过滤仅保留表格已有字段 =====
function filterExistingFields(fields, existingFieldNames) {
  if (!existingFieldNames) return fields;
  const filtered = {};
  for (const [key, val] of Object.entries(fields)) {
    if (existingFieldNames.has(key)) {
      filtered[key] = val;
    }
  }
  return filtered;
}

// ===== 飞书记录 CRUD =====
async function createRecord(job) {
  if (!isConfigured()) {
    console.warn('飞书未配置，跳过同步');
    return null;
  }

  const token = await getTenantAccessToken();
  const allFields = mapJobToFeishuFields(job);
  const existingFields = await getTableFields();
  const fields = filterExistingFields(allFields, existingFields);

  const res = await axios.post(
    `${BASE_URL}/bitable/v1/apps/${BITABLE_APP_TOKEN}/tables/${TABLE_ID}/records`,
    { fields },
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (res.data.code !== 0) {
    throw new Error(`飞书创建记录失败: ${res.data.msg}`);
  }

  return res.data.data.record.record_id;
}

async function updateRecord(job) {
  if (!isConfigured() || !job.feishuRecordId) return null;

  const token = await getTenantAccessToken();
  const allFields = mapJobToFeishuFields(job);
  const existingFields = await getTableFields();
  const fields = filterExistingFields(allFields, existingFields);

  const res = await axios.put(
    `${BASE_URL}/bitable/v1/apps/${BITABLE_APP_TOKEN}/tables/${TABLE_ID}/records/${job.feishuRecordId}`,
    { fields },
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (res.data.code !== 0) {
    throw new Error(`飞书更新记录失败: ${res.data.msg}`);
  }

  return job.feishuRecordId;
}

async function deleteRecord(feishuRecordId) {
  if (!isConfigured() || !feishuRecordId) return null;

  const token = await getTenantAccessToken();
  const res = await axios.delete(
    `${BASE_URL}/bitable/v1/apps/${BITABLE_APP_TOKEN}/tables/${TABLE_ID}/records/${feishuRecordId}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (res.data.code !== 0) {
    throw new Error(`飞书删除记录失败: ${res.data.msg}`);
  }

  return true;
}

// ===== 飞书消息推送 =====
async function sendProgressReminder(job) {
  if (!isConfigured()) {
    console.warn('飞书未配置，无法发送提醒');
    return null;
  }

  const receiveId = process.env.FEISHU_RECEIVE_ID;
  if (!receiveId) {
    console.warn('未配置 FEISHU_RECEIVE_ID，跳过消息推送');
    return null;
  }

  const token = await getTenantAccessToken();
  const progressMsgs = {
    '终面': `🎯 关键节点提醒：${job.company} - ${job.position} 已进入终面阶段，请做好准备！`,
    '待 offer': `💰 关键节点提醒：${job.company} - ${job.position} 已进入待 offer 阶段，请保持通讯畅通！`,
  };

  const content = progressMsgs[job.progress];
  if (!content) return null;

  try {
    const res = await axios.post(
      `${BASE_URL}/im/v1/messages`,
      {
        receive_id: receiveId,
        msg_type: 'text',
        content: JSON.stringify({ text: content }),
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (res.data.code !== 0) {
      console.error(`飞书消息推送失败: ${res.data.msg}`);
      return null;
    }

    console.log(`已推送提醒: ${job.company} - ${job.position} (${job.progress})`);
    return res.data;
  } catch (err) {
    console.error('飞书消息推送异常:', err.message);
    return null;
  }
}

async function sendStaleReminders(staleJobs) {
  if (!isConfigured() || staleJobs.length === 0) return [];

  const receiveId = process.env.FEISHU_RECEIVE_ID;
  if (!receiveId) {
    console.warn('未配置 FEISHU_RECEIVE_ID，跳过未跟进提醒');
    return [];
  }

  const token = await getTenantAccessToken();
  const results = [];

  for (const job of staleJobs) {
    const days = Math.floor((Date.now() - new Date(job.applyDate).getTime()) / (1000 * 60 * 60 * 24));
    const content = `⚠️ 未跟进提醒：${job.company} - ${job.position} 已投递 ${days} 天，建议及时跟进！`;

    try {
      const res = await axios.post(
        `${BASE_URL}/im/v1/messages`,
        {
          receive_id: receiveId,
          msg_type: 'text',
          content: JSON.stringify({ text: content }),
        },
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
      );
      results.push({ jobId: job.id, sent: res.data.code === 0 });
    } catch (err) {
      console.error(`未跟进提醒推送失败 [${job.id}]:`, err.message);
      results.push({ jobId: job.id, sent: false });
    }
  }

  return results;
}

// ===== 批量同步 =====
async function syncAll(jobs) {
  if (!isConfigured()) return { synced: 0, failed: 0, errors: [] };
  const results = { synced: 0, failed: 0, errors: [] };
  for (const job of jobs) {
    try {
      if (job.feishuRecordId) {
        await updateRecord(job);
      } else {
        const recordId = await createRecord(job);
        if (recordId) {
          const storage = require('./storage');
          storage.updateFeishuSync(job.id, recordId);
        }
      }
      results.synced++;
    } catch (err) {
      results.failed++;
      results.errors.push({ id: job.id, error: err.message });
    }
  }
  return results;
}

module.exports = {
  isConfigured, createRecord, updateRecord, deleteRecord,
  sendProgressReminder, sendStaleReminders, syncAll,
  mapJobToFeishuFields, // 导出供测试
  BITABLE_APP_TOKEN, TABLE_ID,
};
