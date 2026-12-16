'use strict';
/* Xử lý ảnh.
 * - Có sharp (máy tính, VPS, Render): đổi mọi ảnh sang WebP, thu nhỏ về chiều ngang hợp lý và cắt dải dài
 *   (manhwa) thành nhiều đoạn -> trang tải nhanh hơn rất nhiều.
 * - Không có sharp (vd Android / Termux, một số host dùng chung): giữ nguyên ảnh gốc (JPG/PNG/WebP/GIF),
 *   chỉ kiểm tra đúng là ảnh và đọc kích thước. Web vẫn chạy bình thường, chỉ là ảnh không được nén. */
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./db');
const { randomToken, HttpError } = require('./util');

let sharp = null;
if (process.env.NO_SHARP !== '1') {
  try {
    sharp = require('sharp');
    sharp.cache(false);          // không giữ ảnh trong RAM
    sharp.concurrency(2);        // máy chủ nhỏ: đừng ăn hết CPU
  } catch {
    sharp = null;
  }
}
if (!sharp) console.log('[Ảnh] Không có thư viện sharp: lưu ảnh gốc, không nén (vẫn dùng bình thường).');

const PAGE_WIDTH = 1000;     // chiều ngang tối đa của trang truyện
const SLICE_HEIGHT = 3000;   // dải cao hơn mức này sẽ bị cắt thành nhiều ảnh
const QUALITY = 80;
const MAX_SIDE = 60000;

/* ---------- Đọc loại ảnh + kích thước từ phần đầu file (không cần thư viện) ---------- */
function sniff(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(65536);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    const b = buf.subarray(0, n);
    if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) {
      return { ext: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    }
    if (b.length > 10 && b.toString('ascii', 0, 4) === 'GIF8') {
      return { ext: 'gif', width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
    }
    if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      const kind = b.toString('ascii', 12, 16);
      if (kind === 'VP8 ') return { ext: 'webp', width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
      if (kind === 'VP8L') { const v = b.readUInt32LE(21); return { ext: 'webp', width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 }; }
      if (kind === 'VP8X') return { ext: 'webp', width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
    }
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m === 0xff) { i++; continue; }
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
          return { ext: 'jpg', width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
        }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
    return null;
  } finally { fs.closeSync(fd); }
}

async function readMeta(file) {
  const bad = () => new HttpError(400, 'Có file không phải ảnh hợp lệ (chỉ nhận JPG, PNG, WebP, GIF)');
  if (!sharp) {
    const m = sniff(file);
    if (!m || !m.width || !m.height || m.width > MAX_SIDE || m.height > MAX_SIDE) throw bad();
    return m;
  }
  try {
    const m = await sharp(file, { limitInputPixels: 300e6 }).metadata();
    if (!m.width || !m.height) throw new Error('bad');
    // ảnh xoay theo EXIF: hoán đổi kích thước
    if (m.orientation && m.orientation >= 5) return { width: m.height, height: m.width };
    return { width: m.width, height: m.height };
  } catch {
    throw bad();
  }
}

async function processCover(tmpFile) {
  const meta = await readMeta(tmpFile);
  if (!sharp) {
    const name = `${randomToken(9)}.${meta.ext}`;
    fs.copyFileSync(tmpFile, path.join(DATA_DIR, 'covers', name));
    return name;
  }
  const name = `${randomToken(9)}.webp`;
  await sharp(tmpFile, { limitInputPixels: 300e6 }).rotate()
    .resize(360, 504, { fit: 'cover', position: 'attention' })
    .webp({ quality: 82 }).toFile(path.join(DATA_DIR, 'covers', name));
  return name;
}

/* Trả về [{f, w, h}] theo đúng thứ tự file truyền vào. */
async function processPages(tmpFiles, dir) {
  const outDir = path.join(DATA_DIR, 'pages', dir);
  fs.mkdirSync(outDir, { recursive: true });
  const pages = [];
  let n = 0;
  for (const file of tmpFiles) {
    const meta = await readMeta(file);
    const { width, height } = meta;
    if (!sharp) {
      const f = `${String(++n).padStart(3, '0')}-${randomToken(6)}.${meta.ext}`;
      fs.copyFileSync(file, path.join(outDir, f));
      pages.push({ f, w: width, h: height });
      continue;
    }
    const tw = Math.min(width, PAGE_WIDTH);
    const scale = tw / width;
    const th = Math.max(1, Math.round(height * scale));
    // số đoạn cần cắt (theo chiều cao sau khi thu nhỏ)
    const slices = Math.max(1, Math.ceil(th / SLICE_HEIGHT));
    const srcSlice = Math.ceil(height / slices);
    for (let i = 0; i < slices; i++) {
      const top = i * srcSlice;
      const h = Math.min(srcSlice, height - top);
      if (h <= 0) break;
      const f = `${String(++n).padStart(3, '0')}-${randomToken(6)}.webp`;
      let img = sharp(file, { limitInputPixels: 300e6 }).rotate();
      if (slices > 1) img = img.extract({ left: 0, top, width, height: h });
      const info = await img.resize({ width: tw, withoutEnlargement: true })
        .webp({ quality: QUALITY, effort: 4 }).toFile(path.join(outDir, f));
      pages.push({ f, w: info.width, h: info.height });
    }
  }
  return pages;
}

const FILE_RE = /^[A-Za-z0-9_-]+\.(webp|jpg|png|gif)$/;

function removeChapterDir(dir) {
  if (!dir || !/^[A-Za-z0-9_-]+$/.test(dir)) return;
  fs.rmSync(path.join(DATA_DIR, 'pages', dir), { recursive: true, force: true });
}
function removeCover(name) {
  if (!name || !FILE_RE.test(name)) return;
  fs.rmSync(path.join(DATA_DIR, 'covers', name), { force: true });
}
function cleanupTmp(files) {
  for (const f of files || []) fs.rm(f.path || f, { force: true }, () => {});
}

module.exports = { processCover, processPages, removeChapterDir, removeCover, cleanupTmp, hasSharp: !!sharp };
