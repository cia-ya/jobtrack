/**
 * 文件文本提取器
 * 统一处理 PDF / DOCX / TXT 文件提取，供简历上传和 JD 上传共用
 */
const path = require('path');

/** 支持的文件格式 */
const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.txt'];

/**
 * 从 multer memoryStorage 得到的 req.file 提取文本
 * @param {Object} file - multer req.file { buffer, originalname, size, mimetype }
 * @returns {Promise<{text: string, ext: string}>}
 */
async function extractTextFromUpload(file) {
  if (!file) {
    throw Object.assign(new Error('未收到上传文件'), { status: 400 });
  }

  if (!file.buffer || file.buffer.length === 0) {
    throw Object.assign(new Error('上传的文件为空'), { status: 400 });
  }

  const ext = path.extname(file.originalname).toLowerCase();
  let text = '';

  if (ext === '.pdf') {
    const pdfParse = require('pdf-parse');
    const data = await pdfParse(file.buffer);
    text = data.text;
  } else if (ext === '.docx') {
    const mammoth = require('mammoth');
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    text = result.value;
  } else if (ext === '.doc') {
    throw Object.assign(
      new Error('暂不支持旧版 .doc 格式，请用 Word 另存为 .docx 后再上传'),
      { status: 400 }
    );
  } else if (ext === '.txt') {
    text = file.buffer.toString('utf-8');
  } else {
    throw Object.assign(
      new Error(`不支持的文件格式 "${ext}"，请上传 PDF、DOCX 或 TXT 文件`),
      { status: 400 }
    );
  }

  if (!text || !text.trim()) {
    throw Object.assign(new Error('未能从文件中提取到文本内容，请确认文件不是纯图片扫描件'), { status: 400 });
  }

  return { text: text.trim(), ext };
}

module.exports = { extractTextFromUpload, SUPPORTED_EXTENSIONS };
