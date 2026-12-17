const { request, uploadImage } = require('./request');

function withQuery(path, query) {
  const params = Object.keys(query || {})
    .filter((key) => query[key] !== undefined && query[key] !== null && query[key] !== '')
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(query[key])}`)
    .join('&');

  return params ? `${path}?${params}` : path;
}

module.exports = {
  health() {
    return request({ url: '/health' });
  },

  wechatLogin(code) {
    return request({
      url: '/auth/wechat-login',
      method: 'POST',
      data: { code },
    });
  },

  getProfile() {
    return request({ url: '/user/profile' });
  },

  updateProfile(data) {
    return request({ url: '/user/profile', method: 'PATCH', data });
  },

  homeFilters() {
    return request({ url: '/home/filters' });
  },

  listOnboardingTemplates() {
    return request({ url: '/onboarding/templates' });
  },

  applyOnboardingTemplate(templateId) {
    return request({
      url: '/onboarding/templates',
      method: 'POST',
      data: { templateId },
    });
  },

  listLocations() {
    return request({ url: '/locations' });
  },

  getLocation(id) {
    return request({ url: `/locations/${id}` });
  },

  createLocation(data) {
    return request({ url: '/locations', method: 'POST', data });
  },

  updateLocation(id, data) {
    return request({ url: `/locations/${id}`, method: 'PATCH', data });
  },

  deleteLocation(id) {
    return request({ url: `/locations/${id}`, method: 'DELETE' });
  },

  createLocationShare(id) {
    return request({ url: `/locations/${id}/share`, method: 'POST' });
  },

  revokeLocationShare(id) {
    return request({ url: `/locations/${id}/share`, method: 'DELETE' });
  },

  getSharedLocation(token) {
    return request({ url: `/shares/${encodeURIComponent(token)}` });
  },

  listItems(query) {
    return request({ url: withQuery('/items', query || {}) });
  },

  createItem(data) {
    return request({ url: '/items', method: 'POST', data });
  },

  batchCreateItems(locationId, items) {
    return request({
      url: '/items/batch',
      method: 'POST',
      data: { locationId, items },
    });
  },

  getItem(id) {
    return request({ url: `/items/${id}` });
  },

  updateItem(id, data) {
    return request({ url: `/items/${id}`, method: 'PATCH', data });
  },

  moveItem(id, toLocationId) {
    return request({
      url: `/items/${id}/move`,
      method: 'POST',
      data: { toLocationId },
    });
  },

  withdrawItems(locationId, items) {
    return request({
      url: '/items/withdraw',
      method: 'POST',
      data: { locationId, items },
    });
  },

  deleteItem(id) {
    return request({ url: `/items/${id}`, method: 'DELETE' });
  },

  searchItems(q) {
    return request({ url: withQuery('/search/items', { q }) });
  },

  searchAll(q, type, includeZero) {
    return request({
      url: withQuery('/search', {
        q,
        type: type || 'all',
        includeZero,
      }),
    });
  },

  listTags() {
    return request({ url: '/tags' });
  },

  renameTag(name, nextName) {
    return request({
      url: `/tags/${encodeURIComponent(name)}`,
      method: 'PATCH',
      data: { name: nextName },
    });
  },

  deleteTag(name) {
    return request({
      url: `/tags/${encodeURIComponent(name)}`,
      method: 'DELETE',
    });
  },

  statsSummary() {
    return request({ url: '/stats/summary' });
  },

  listReminders(query) {
    return request({ url: withQuery('/reminders', query || {}) });
  },

  getReminderSubscriptionConfig() {
    return request({ url: '/reminders/subscription-config' });
  },

  createReminderSubscription(data) {
    return request({
      url: '/reminders/subscriptions',
      method: 'POST',
      data: data || {},
    });
  },

  resolveScanCode(code) {
    return request({ url: withQuery('/scan/resolve', { code }) });
  },

  lookupBarcode(code) {
    return request({ url: withQuery('/scan/barcode', { code }) });
  },

  getAIQuota() {
    return request({ url: '/ai/quota' });
  },

  parseAI(data) {
    return request({
      url: '/ai/parse',
      method: 'POST',
      data,
      timeout: 35000,
    });
  },

  uploadImage,

  exportData() {
    return request({ url: '/export' });
  },
};
