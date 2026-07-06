const express = require('express');
const router = express.Router();
const storage = require('../services/storage');
const feishu = require('../services/feishu');

const EDITABLE_FIELDS = Object.keys(storage.DEFAULT_FIELDS);
const uuidRE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

// 特殊路径分发：Express 5 路由排序不可靠，在 :id 处理器内统一判断
function routeByParam(req, res, next) {
  const id = req.params.id;

  // GET /stats → 数据统计
  if (id === 'stats' && req.method === 'GET') {
    try {
      const stats = storage.getStats();
      return res.json({ success: true, data: stats });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  // GET /stale → 超 7 天未跟进
  if (id === 'stale' && req.method === 'GET') {
    try {
      const stale = storage.getStaleApplications();
      return res.json({ success: true, data: stale, total: stale.length });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  // POST /reminders/stale → 手动触发未跟进提醒
  if (id === 'reminders' && req.method === 'POST') {
    if (!feishu.isConfigured()) {
      return res.status(400).json({ success: false, message: '飞书未配置' });
    }
    const stale = storage.getStaleApplications();
    feishu.sendStaleReminders(stale)
      .then((results) => res.json({ success: true, data: { reminded: results.length, results } }))
      .catch((err) => res.status(500).json({ success: false, message: err.message }));
    return;
  }

  // 非 UUID 的 :id 一律 404
  if (!uuidRE.test(id)) {
    return res.status(404).json({ success: false, message: '记录不存在' });
  }

  // 有效 UUID，继续后续处理
  req.jobId = id;
  next();
}

// GET /api/jobs - 获取所有记录
router.get('/', (req, res) => {
  try {
    const { company, position, progress, channel, dateFrom, dateTo } = req.query;
    const jobs = storage.getAll({ company, position, progress, channel, dateFrom, dateTo });
    res.json({ success: true, data: jobs, total: jobs.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/jobs/:id → 获取单条（含 /stats /stale 分发）
router.get('/:id', routeByParam, (req, res) => {
  try {
    const job = storage.getById(req.jobId);
    if (!job) return res.status(404).json({ success: false, message: '记录不存在' });
    res.json({ success: true, data: job });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/jobs - 新增记录
router.post('/', async (req, res) => {
  try {
    const data = {};
    for (const f of EDITABLE_FIELDS) {
      if (req.body[f] !== undefined) data[f] = req.body[f];
    }

    if (!data.company) {
      return res.status(400).json({ success: false, message: '公司名称为必填项' });
    }

    const job = storage.create(data);

    let feishuSynced = false;
    if (feishu.isConfigured()) {
      try {
        const recordId = await feishu.createRecord(job);
        storage.updateFeishuSync(job.id, recordId);
        job.feishuRecordId = recordId;
        job.feishuSyncAt = new Date().toISOString();
        feishuSynced = true;
      } catch (fsErr) {
        console.error('飞书同步失败，数据已本地保存:', fsErr.message);
        storage.updateFeishuSyncError(job.id, fsErr.message);
      }
    }

    res.status(201).json({
      success: true,
      data: job,
      feishuSynced,
      message: feishuSynced ? '已保存并同步到飞书' : '已本地保存（飞书同步失败或未配置）',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/jobs/:id - 更新记录
router.put('/:id', routeByParam, async (req, res) => {
  try {
    const existing = storage.getById(req.jobId);
    if (!existing) return res.status(404).json({ success: false, message: '记录不存在' });

    const data = {};
    for (const f of EDITABLE_FIELDS) {
      if (req.body[f] !== undefined) data[f] = req.body[f];
    }

    const job = storage.update(req.jobId, data);

    let feishuSynced = false;
    if (feishu.isConfigured()) {
      try {
        await feishu.updateRecord(job);
        feishuSynced = true;
      } catch (fsErr) {
        console.error('飞书更新同步失败:', fsErr.message);
      }
    }

    let reminderSent = false;
    if (job.progress === '终面' || job.progress === '待 offer') {
      try {
        await feishu.sendProgressReminder(job);
        reminderSent = true;
      } catch (rErr) {
        console.error('提醒发送失败:', rErr.message);
      }
    }

    res.json({
      success: true,
      data: job,
      feishuSynced,
      reminderSent,
      message: feishuSynced ? '已更新并同步到飞书' : '已本地更新（飞书同步失败或未配置）',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/jobs/:id - 删除记录
router.delete('/:id', routeByParam, async (req, res) => {
  try {
    const existing = storage.getById(req.jobId);
    if (!existing) return res.status(404).json({ success: false, message: '记录不存在' });

    if (feishu.isConfigured() && existing.feishuRecordId) {
      try { await feishu.deleteRecord(existing.feishuRecordId); } catch (e) { console.error('飞书删除同步失败:', e.message); }
    }

    storage.remove(req.jobId);
    res.json({ success: true, message: '已删除' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/jobs/:id/sync - 手动同步单条
router.post('/:id/sync', routeByParam, async (req, res) => {
  try {
    if (!feishu.isConfigured()) {
      return res.status(400).json({ success: false, message: '飞书未配置' });
    }

    const job = storage.getById(req.jobId);
    if (!job) return res.status(404).json({ success: false, message: '记录不存在' });

    let recordId;
    if (job.feishuRecordId) {
      recordId = await feishu.updateRecord(job);
    } else {
      recordId = await feishu.createRecord(job);
      storage.updateFeishuSync(job.id, recordId);
    }

    res.json({ success: true, message: '同步成功', feishuRecordId: recordId });
  } catch (err) {
    res.status(500).json({ success: false, message: `同步失败: ${err.message}` });
  }
});

module.exports = router;
