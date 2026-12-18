const config = require('./config');

const VERSION = 4;
const SIZE = VERSION * 4 + 17;
const DATA_CODEWORDS = 80;
const EC_CODEWORDS = 20;
const ALIGNMENT_CENTER = 26;
const FORMAT_BITS_L_MASK_0 = '111011111000100';

function buildQrUrl(type, id) {
  const normalizedType = type === 'item' ? 'item' : 'location';
  const baseUrl = (config.webBaseUrl || config.uploadBaseUrl || '').replace(/\/$/, '');
  return `${baseUrl}/q?type=${encodeURIComponent(normalizedType)}&id=${encodeURIComponent(id)}`;
}

function resolveQrTarget(value) {
  const parsed = parseQrUrl(value);
  if (!parsed) {
    return '';
  }
  if (parsed.type === 'location') {
    return `/pages/location-detail/index?id=${parsed.id}`;
  }
  if (parsed.type === 'item') {
    return `/pages/item-detail/index?id=${parsed.id}`;
  }
  return '';
}

function parseQrUrl(value) {
  const raw = String(value || '').trim();
  const match = /^https?:\/\/[^/]+\/q\?(.+)$/.exec(raw);
  if (!match) {
    return null;
  }

  const query = parseQuery(match[1]);
  const type = query.type;
  const id = Number(query.id);
  if ((type !== 'location' && type !== 'item') || !Number.isInteger(id) || id <= 0) {
    return null;
  }
  return { type, id };
}

function parseQuery(queryString) {
  return queryString.split('&').reduce((acc, part) => {
    const pieces = part.split('=');
    const key = decodeURIComponent(pieces[0] || '');
    const value = decodeURIComponent(pieces.slice(1).join('=') || '');
    if (key) {
      acc[key] = value;
    }
    return acc;
  }, {});
}

function drawQrCode(page, canvasId, value, size) {
  const matrix = createQrMatrix(value || '');
  const ctx = wx.createCanvasContext(canvasId, page);
  const quiet = 4;
  const moduleCount = matrix.length + quiet * 2;
  const moduleSize = size / moduleCount;

  ctx.setFillStyle('#ffffff');
  ctx.fillRect(0, 0, size, size);
  ctx.setFillStyle('#0B1220');

  matrix.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (!dark) {
        return;
      }
      ctx.fillRect(
        Math.round((x + quiet) * moduleSize),
        Math.round((y + quiet) * moduleSize),
        Math.ceil(moduleSize),
        Math.ceil(moduleSize),
      );
    });
  });
  ctx.draw();
}

function drawLabelCard(page, canvasId, options, done) {
  const width = (options && options.width) || 230;
  const height = (options && options.height) || 296;
  const title = truncateText((options && options.title) || '收纳标签', 13);
  const subtitle = truncateText((options && options.subtitle) || '箱里有什么', 18);
  const badge = (options && options.badge) || '标签';
  const value = (options && options.value) || '';
  const matrix = createQrMatrix(value);
  const ctx = wx.createCanvasContext(canvasId, page);

  ctx.setFillStyle('#ffffff');
  ctx.fillRect(0, 0, width, height);

  // Outer printable cut frame
  ctx.setStrokeStyle('#D5D9E0');
  ctx.setLineWidth(1.2);
  ctx.strokeRect(7, 7, width - 14, height - 14);

  // Top emerald accent bar
  ctx.setFillStyle('#2F6BFF');
  ctx.fillRect(14, 14, width - 28, 30);
  ctx.setFillStyle('#ffffff');
  ctx.setFontSize(12);
  ctx.setTextAlign('left');
  ctx.fillText('箱里有什么', 22, 33);
  ctx.setTextAlign('right');
  ctx.setFontSize(10);
  ctx.fillText(badge, width - 22, 33);

  // Title & location subtitle
  ctx.setTextAlign('center');
  ctx.setFillStyle('#0B1220');
  ctx.setFontSize(16);
  ctx.fillText(title, width / 2, 66);

  ctx.setFillStyle('#6B7280');
  ctx.setFontSize(11);
  ctx.fillText(subtitle, width / 2, 84);

  // Proportional QR code area
  const qrSize = Math.min(width - 66, height - 136);
  const qrX = Math.round((width - qrSize) / 2);
  const qrY = 96;
  const quiet = 3;
  const moduleCount = matrix.length + quiet * 2;
  const moduleSize = qrSize / moduleCount;

  ctx.setFillStyle('#F5F6F8');
  ctx.fillRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12);
  ctx.setFillStyle('#ffffff');
  ctx.fillRect(qrX, qrY, qrSize, qrSize);
  ctx.setFillStyle('#0B1220');

  matrix.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (!dark) {
        return;
      }
      ctx.fillRect(
        qrX + Math.round((x + quiet) * moduleSize),
        qrY + Math.round((y + quiet) * moduleSize),
        Math.ceil(moduleSize),
        Math.ceil(moduleSize),
      );
    });
  });

  // Footer hint
  ctx.setFillStyle('#6B7280');
  ctx.setFontSize(10);
  ctx.setTextAlign('center');
  ctx.fillText('打开「箱里有什么」小程序扫码查看', width / 2, height - 16);

  ctx.draw(false, () => {
    if (typeof done === 'function') {
      done();
    }
  });
}

function truncateText(text, maxChars) {
  const value = String(text || '').trim();
  if (value.length <= maxChars) {
    return value;
  }
  return `${value.slice(0, maxChars - 1)}…`;
}

function saveCanvasToAlbum(page, canvasId, width, height) {
  return new Promise((resolve, reject) => {
    const w = width || 260;
    const h = height || 340;
    wx.canvasToTempFilePath(
      {
        canvasId,
        width: w,
        height: h,
        destWidth: w * 3,
        destHeight: h * 3,
        fileType: 'png',
        success(res) {
          wx.saveImageToPhotosAlbum({
            filePath: res.tempFilePath,
            success() {
              resolve(res.tempFilePath);
            },
            fail(saveErr) {
              const msg = (saveErr && saveErr.errMsg) || '';
              if (msg.indexOf('auth deny') !== -1 || msg.indexOf('authorize') !== -1) {
                wx.showModal({
                  title: '需要相册权限',
                  content: '保存二维码标签图需要访问系统相册，是否前往设置开启？',
                  confirmText: '去设置',
                  confirmColor: '#2F6BFF',
                  success(modalRes) {
                    if (modalRes.confirm) {
                      wx.openSetting({});
                    }
                  },
                });
              }
              reject(saveErr);
            },
          });
        },
        fail(err) {
          reject(err);
        },
      },
      page,
    );
  });
}

function createQrMatrix(value) {
  const data = encodeData(value);
  const ec = reedSolomon(data, EC_CODEWORDS);
  const bits = bytesToBits(data.concat(ec));
  const matrix = blankMatrix();
  const reserved = blankMatrix(false);

  drawFunctionPatterns(matrix, reserved);
  placeDataBits(matrix, reserved, bits);
  drawFormatBits(matrix);
  return matrix;
}

function encodeData(value) {
  const bytes = stringToUtf8Bytes(value);
  if (bytes.length > DATA_CODEWORDS - 2) {
    throw new Error('QR content is too long');
  }

  const bits = [];
  appendBits(bits, 0x4, 4);
  appendBits(bits, bytes.length, 8);
  bytes.forEach((byte) => appendBits(bits, byte, 8));
  appendBits(bits, 0, Math.min(4, DATA_CODEWORDS * 8 - bits.length));
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const data = [];
  for (let index = 0; index < bits.length; index += 8) {
    let valueByte = 0;
    for (let offset = 0; offset < 8; offset += 1) {
      valueByte = (valueByte << 1) | bits[index + offset];
    }
    data.push(valueByte);
  }
  for (let pad = 0; data.length < DATA_CODEWORDS; pad += 1) {
    data.push(pad % 2 === 0 ? 0xec : 0x11);
  }
  return data;
}

function stringToUtf8Bytes(value) {
  const encoded = encodeURIComponent(value);
  const bytes = [];
  for (let index = 0; index < encoded.length; index += 1) {
    if (encoded[index] === '%') {
      bytes.push(parseInt(encoded.slice(index + 1, index + 3), 16));
      index += 2;
    } else {
      bytes.push(encoded.charCodeAt(index));
    }
  }
  return bytes;
}

function appendBits(bits, value, length) {
  for (let index = length - 1; index >= 0; index -= 1) {
    bits.push((value >>> index) & 1);
  }
}

function bytesToBits(bytes) {
  const bits = [];
  bytes.forEach((byte) => appendBits(bits, byte, 8));
  return bits;
}

function blankMatrix(fill) {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => Boolean(fill)));
}

function reserve(reserved, row, col, value) {
  if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) {
    return;
  }
  reserved[row][col] = true;
  if (value !== undefined) {
    return;
  }
}

function drawFunctionPatterns(matrix, reserved) {
  drawFinder(matrix, reserved, 0, 0);
  drawFinder(matrix, reserved, SIZE - 7, 0);
  drawFinder(matrix, reserved, 0, SIZE - 7);
  drawTiming(matrix, reserved);
  drawAlignment(matrix, reserved, ALIGNMENT_CENTER, ALIGNMENT_CENTER);
  reserveFormatAreas(reserved);
  matrix[SIZE - 8][8] = true;
  reserved[SIZE - 8][8] = true;
}

function drawFinder(matrix, reserved, left, top) {
  for (let row = -1; row <= 7; row += 1) {
    for (let col = -1; col <= 7; col += 1) {
      const y = top + row;
      const x = left + col;
      if (y < 0 || x < 0 || y >= SIZE || x >= SIZE) {
        continue;
      }
      reserved[y][x] = true;
      const inPattern = row >= 0 && row <= 6 && col >= 0 && col <= 6;
      const isBorder = row === 0 || row === 6 || col === 0 || col === 6;
      const isCenter = row >= 2 && row <= 4 && col >= 2 && col <= 4;
      matrix[y][x] = inPattern && (isBorder || isCenter);
    }
  }
}

function drawTiming(matrix, reserved) {
  for (let index = 8; index <= SIZE - 9; index += 1) {
    const dark = index % 2 === 0;
    matrix[6][index] = dark;
    matrix[index][6] = dark;
    reserved[6][index] = true;
    reserved[index][6] = true;
  }
}

function drawAlignment(matrix, reserved, centerRow, centerCol) {
  for (let row = -2; row <= 2; row += 1) {
    for (let col = -2; col <= 2; col += 1) {
      const y = centerRow + row;
      const x = centerCol + col;
      const isBorder = Math.abs(row) === 2 || Math.abs(col) === 2;
      const isCenter = row === 0 && col === 0;
      matrix[y][x] = isBorder || isCenter;
      reserved[y][x] = true;
    }
  }
}

function reserveFormatAreas(reserved) {
  for (let index = 0; index <= 8; index += 1) {
    if (index !== 6) {
      reserved[8][index] = true;
      reserved[index][8] = true;
    }
  }
  for (let index = 0; index < 8; index += 1) {
    reserved[SIZE - 1 - index][8] = true;
  }
  for (let index = 8; index < 15; index += 1) {
    reserved[8][SIZE - 15 + index] = true;
  }
}

function placeDataBits(matrix, reserved, bits) {
  let bitIndex = 0;
  let upward = true;
  for (let col = SIZE - 1; col > 0; col -= 2) {
    if (col === 6) {
      col -= 1;
    }
    for (let offset = 0; offset < SIZE; offset += 1) {
      const row = upward ? SIZE - 1 - offset : offset;
      for (let pair = 0; pair < 2; pair += 1) {
        const x = col - pair;
        if (reserved[row][x]) {
          continue;
        }
        const raw = bitIndex < bits.length ? bits[bitIndex] === 1 : false;
        const masked = raw !== ((row + x) % 2 === 0);
        matrix[row][x] = masked;
        bitIndex += 1;
      }
    }
    upward = !upward;
  }
}

function drawFormatBits(matrix) {
  const bits = FORMAT_BITS_L_MASK_0.split('').map((bit) => bit === '1');
  for (let index = 0; index <= 5; index += 1) {
    matrix[8][index] = bits[index];
  }
  matrix[8][7] = bits[6];
  matrix[8][8] = bits[7];
  matrix[7][8] = bits[8];
  for (let index = 9; index < 15; index += 1) {
    matrix[14 - index][8] = bits[index];
  }

  for (let index = 0; index < 8; index += 1) {
    matrix[SIZE - 1 - index][8] = bits[index];
  }
  for (let index = 8; index < 15; index += 1) {
    matrix[8][SIZE - 15 + index] = bits[index];
  }
  matrix[SIZE - 8][8] = true;
}

function reedSolomon(data, degree) {
  const generator = generatorPolynomial(degree);
  const result = Array.from({ length: degree }, () => 0);
  data.forEach((byte) => {
    const factor = byte ^ result[0];
    result.shift();
    result.push(0);
    for (let index = 0; index < degree; index += 1) {
      result[index] ^= gfMultiply(generator[index + 1], factor);
    }
  });
  return result;
}

function generatorPolynomial(degree) {
  let result = [1];
  for (let index = 0; index < degree; index += 1) {
    result = polyMultiply(result, [1, gfPow(index)]);
  }
  return result;
}

function polyMultiply(left, right) {
  const result = Array.from({ length: left.length + right.length - 1 }, () => 0);
  left.forEach((leftValue, leftIndex) => {
    right.forEach((rightValue, rightIndex) => {
      result[leftIndex + rightIndex] ^= gfMultiply(leftValue, rightValue);
    });
  });
  return result;
}

function gfPow(power) {
  initTables();
  return expTable[power];
}

function gfMultiply(left, right) {
  if (left === 0 || right === 0) {
    return 0;
  }
  initTables();
  return expTable[(logTable[left] + logTable[right]) % 255];
}

let expTable = null;
let logTable = null;

function initTables() {
  if (expTable && logTable) {
    return;
  }
  expTable = Array.from({ length: 255 }, () => 0);
  logTable = Array.from({ length: 256 }, () => 0);
  let value = 1;
  for (let index = 0; index < 255; index += 1) {
    expTable[index] = value;
    logTable[value] = index;
    value <<= 1;
    if (value & 0x100) {
      value ^= 0x11d;
    }
  }
}

function wrapByChars(text, perLine, maxLines) {
  const value = String(text || '').trim();
  const lines = [];
  for (let i = 0; i < value.length && lines.length < maxLines; i += perLine) {
    lines.push(value.slice(i, i + perLine));
  }
  if (value.length > perLine * maxLines && lines.length) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = `${last.slice(0, Math.max(0, perLine - 1))}…`;
  }
  return lines;
}

// 横版盒子标签（适配 70×50mm 标签纸）：左侧二维码，右侧盒名、位置和物品预览。
function drawBoxLabel(page, canvasId, options, done) {
  const width = (options && options.width) || 308;
  const height = (options && options.height) || 220;
  const value = (options && options.value) || '';
  const badge = (options && options.badge) || '';
  const titleLines = wrapByChars((options && options.title) || '收纳盒', 7, 2);
  const crumb = truncateText((options && options.subtitle) || '', 11);
  const previewLines = wrapByChars((options && options.preview) || '', 11, 2);
  const matrix = createQrMatrix(value);
  const ctx = wx.createCanvasContext(canvasId, page);

  ctx.setFillStyle('#ffffff');
  ctx.fillRect(0, 0, width, height);

  ctx.setStrokeStyle('#D5D9E0');
  ctx.setLineWidth(1.2);
  ctx.setLineDash([5, 4], 0);
  ctx.strokeRect(6, 6, width - 12, height - 12);
  ctx.setLineDash([], 0);

  const qrSize = Math.min(height - 44, 150);
  const qrX = 18;
  const qrY = Math.round((height - qrSize) / 2);
  const quiet = 2;
  const moduleCount = matrix.length + quiet * 2;
  const moduleSize = qrSize / moduleCount;
  ctx.setFillStyle('#0B1220');
  matrix.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (!dark) {
        return;
      }
      ctx.fillRect(
        qrX + Math.round((x + quiet) * moduleSize),
        qrY + Math.round((y + quiet) * moduleSize),
        Math.ceil(moduleSize),
        Math.ceil(moduleSize),
      );
    });
  });

  const textX = qrX + qrSize + 14;
  let cursorY = 38;
  ctx.setTextAlign('left');
  ctx.setFillStyle('#1F54E0');
  ctx.setFontSize(11);
  ctx.fillText(badge ? `箱里有什么 · ${badge}` : '箱里有什么', textX, cursorY);

  cursorY += 26;
  ctx.setFillStyle('#0B1220');
  ctx.setFontSize(19);
  titleLines.forEach((line) => {
    ctx.fillText(line, textX, cursorY);
    cursorY += 24;
  });

  if (crumb) {
    cursorY += 2;
    ctx.setFillStyle('#4B5563');
    ctx.setFontSize(11);
    ctx.fillText(crumb, textX, cursorY);
    cursorY += 18;
  }

  if (previewLines.length) {
    ctx.setFillStyle('#6B7280');
    ctx.setFontSize(10);
    previewLines.forEach((line) => {
      ctx.fillText(line, textX, cursorY);
      cursorY += 15;
    });
  }

  ctx.setFillStyle('#9AA3AF');
  ctx.setFontSize(9);
  ctx.fillText('微信扫码看看里面有什么', textX, height - 20);

  ctx.draw(false, () => {
    if (typeof done === 'function') {
      done();
    }
  });
}

module.exports = {
  buildQrUrl,
  drawQrCode,
  drawLabelCard,
  drawBoxLabel,
  saveCanvasToAlbum,
  resolveQrTarget,
};
