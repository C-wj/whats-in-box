const config = require('./config');

function buildAssetUrl(value) {
  if (!value) {
    return '';
  }
  if (/^(https?:)?\/\//.test(value) || /^wxfile:\/\//.test(value) || /^\/assets\//.test(value)) {
    return value;
  }
  if (value.indexOf('/uploads/') === 0) {
    return `${config.uploadBaseUrl}${value}`;
  }
  return value;
}

function unwrapList(payload, keys) {
  if (Array.isArray(payload)) {
    return payload;
  }

  for (let i = 0; i < keys.length; i += 1) {
    const value = payload && payload[keys[i]];
    if (Array.isArray(value)) {
      return value;
    }
  }

  return [];
}

function flattenLocations(locations, parentPath) {
  return (locations || []).reduce((acc, location) => {
    const path = location.path || [parentPath, location.name].filter(Boolean).join(' / ');
    const normalized = Object.assign({}, location, {
      parentId: location.parentId === undefined ? location.parent_id : location.parentId,
      path,
    });
    acc.push(normalized);
    return acc.concat(flattenLocations(location.children || [], path));
  }, []);
}

function formatDate(value) {
  if (!value) {
    return '刚刚';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const minuteMs = 60 * 1000;
  const hourMs = 60 * minuteMs;
  const dayMs = 24 * hourMs;
  if (Math.abs(diffMs) < minuteMs) {
    return '刚刚';
  }
  if (diffMs > 0 && diffMs < hourMs) {
    return `${Math.floor(diffMs / minuteMs)}分钟前`;
  }
  if (diffMs > 0 && diffMs < dayMs) {
    return `${Math.floor(diffMs / hourMs)}小时前`;
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDiff = Math.floor((today.getTime() - targetDay.getTime()) / dayMs);
  if (dayDiff === 0) {
    return '今天';
  }
  if (dayDiff === 1) {
    return '昨天';
  }
  if (dayDiff > 1 && dayDiff < 7) {
    return `${dayDiff}天前`;
  }
  if (dayDiff >= 7 && dayDiff < 30) {
    return `${Math.floor(dayDiff / 7)}周前`;
  }

  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  if (date.getFullYear() !== now.getFullYear()) {
    return `${date.getFullYear()}-${month}-${day}`;
  }
  return `${month}-${day}`;
}

function formatFullDate(value) {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value).slice(0, 10);
  }

  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeItem(item) {
  item = item || {};
  const name = item.name || '';
  const images = (item.images || item.imageUrls || []).map((image) => {
    if (typeof image === 'string') {
      return { url: buildAssetUrl(image) };
    }
    return Object.assign({}, image, {
      url: buildAssetUrl(image.url || image.filePath),
      filePath: image.filePath || image.url,
    });
  });
  const firstImage = item.imageUrl || item.coverUrl || (images[0] && (images[0].url || images[0].filePath));

  return Object.assign({}, item, {
    id: item.id,
    name,
    initial: name ? name.slice(0, 1) : '物',
    locationId: item.locationId === undefined ? item.location_id : item.locationId,
    locationPath: item.locationPath || item.location_path || item.path || item.locationName || '未选择位置',
    imageUrl: buildAssetUrl(firstImage),
    coverUrl: buildAssetUrl(item.coverUrl),
    tags: Array.isArray(item.tags) ? item.tags : [],
    images,
    updatedLabel: item.updatedLabel || formatDate(item.updatedAt || item.updated_at || item.createdAt || item.created_at),
    expireAt: item.expireAt || item.expire_at || '',
    expireLabel: formatFullDate(item.expireAt || item.expire_at),
    scanCode: item.scanCode || item.scan_code || '',
  });
}

module.exports = {
  unwrapList,
  buildAssetUrl,
  flattenLocations,
  formatDate,
  formatFullDate,
  normalizeItem,
};
