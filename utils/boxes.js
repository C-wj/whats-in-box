const { buildAssetUrl, flattenLocations, formatDate, unwrapList } = require('./format');
const { boxTint } = require('./theme');

function buildLocationMap(locations) {
  return (locations || []).reduce((acc, location) => {
    acc[Number(location.id)] = location;
    return acc;
  }, {});
}

// 返回位置的房间名、房间内位置、面包屑（不含「家」根节点）。
function describeLocation(location, byId) {
  const chain = [];
  const seen = {};
  let current = byId[Number(location.parentId)];
  while (current && !seen[current.id]) {
    seen[current.id] = true;
    chain.unshift(current);
    current = byId[Number(current.parentId)];
  }

  const roomIndex = chain.findIndex((node) => node.type === 'room');
  const roomName = roomIndex >= 0
    ? chain[roomIndex].name
    : (chain.length ? chain[chain.length - 1].name : '');
  const spotName = roomIndex >= 0
    ? chain.slice(roomIndex + 1).map((node) => node.name).join(' · ')
    : '';
  const crumbNodes = chain.filter((node) => node.type !== 'home');

  return {
    roomName,
    spotName,
    placeText: [roomName, spotName].filter(Boolean).join(' · ') || '还没放到房间里',
    crumb: crumbNodes.map((node) => node.name).join(' › ') || roomName || '',
  };
}

function decorateLocation(location, byId) {
  const tint = boxTint(location.id);
  return Object.assign({}, location, describeLocation(location, byId), {
    tint,
    tintKey: tint.key,
    art: tint.art,
    coverUrl: buildAssetUrl(location.coverUrl || ''),
    itemCount: Number(location.itemCount) || 0,
    tags: Array.isArray(location.tags) ? location.tags : [],
    updatedLabel: formatDate(location.updatedAt || location.updated_at || location.createdAt || location.created_at),
    updatedTs: Date.parse(location.updatedAt || location.updated_at || location.createdAt || location.created_at || '') || 0,
  });
}

function normalizeLocationPayload(payload) {
  const flat = flattenLocations(unwrapList(payload, ['locations', 'data'])).map((location) => Object.assign({}, location, {
    parentId: location.parentId === undefined ? location.parent_id : location.parentId,
  }));
  const byId = buildLocationMap(flat);
  const all = flat.map((location) => decorateLocation(location, byId));
  return {
    all,
    byId: buildLocationMap(all),
    boxes: all.filter((location) => location.type === 'box'),
    rooms: all.filter((location) => location.type === 'room'),
  };
}

function isInside(location, ancestorId, byId) {
  let current = location;
  const seen = {};
  while (current && !seen[current.id]) {
    if (Number(current.id) === Number(ancestorId)) {
      return true;
    }
    seen[current.id] = true;
    current = byId[Number(current.parentId)];
  }
  return false;
}

module.exports = {
  buildLocationMap,
  describeLocation,
  decorateLocation,
  normalizeLocationPayload,
  isInside,
};
