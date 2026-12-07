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
  ctx.setFillStyle('#111515');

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

module.exports = {
  buildQrUrl,
  drawQrCode,
  resolveQrTarget,
};
