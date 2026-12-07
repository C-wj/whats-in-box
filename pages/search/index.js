const api = require('../../utils/api');
const {
  buildAssetUrl,
  formatDate,
  normalizeItem,
  unwrapList,
} = require('../../utils/format');

function normalizeResult(result) {
  result = result || {};
  const type = result.type || 'item';
  const title = result.title || result.name || '';
  const coverUrl = buildAssetUrl(result.coverUrl || result.imageUrl || '');
  return {
    type,
    id: result.id,
    title,
    subtitle: result.subtitle || (type === 'location' ? '位置' : '物品'),
    path: result.path || result.locationPath || '',
    coverUrl,
    initial: title ? title.slice(0, 1) : type === 'location' ? '盒' : '物',
    tags: Array.isArray(result.tags) ? result.tags : [],
    updatedLabel: formatDate(result.updatedAt || result.updated_at),
    target: result.target || (type === 'location'
      ? `/pages/location-detail/index?id=${result.id}`
      : `/pages/item-detail/index?id=${result.id}`),
  };
}

function itemToResult(item) {
  const normalized = normalizeItem(item);
  return normalizeResult({
    type: 'item',
    id: normalized.id,
    title: normalized.name,
    subtitle: `物品 · ${normalized.quantity || 0}件`,
    path: normalized.locationPath,
    coverUrl: normalized.imageUrl,
    tags: normalized.tags,
    updatedAt: normalized.updatedAt || normalized.updated_at,
    target: `/pages/item-detail/index?id=${normalized.id}`,
  });
}

Page({
  data: {
    nav: {},
    q: '',
    results: [],
    searched: false,
  },

  onLoad(options) {
    const q = decodeURIComponent(options.q || '');
    this.setData({
      nav: getApp().globalData.nav || {},
      q,
    });
  },

  onShow() {
    const q = this.data.q;
    if (q) {
      this.search(q);
    }
  },

  onInput(event) {
    this.setData({ q: event.detail.value });
  },

  onConfirm(event) {
    const value = event && event.detail && event.detail.value !== undefined ? event.detail.value : this.data.q;
    this.search(value);
  },

  async search(q) {
    const keyword = (q || '').trim();
    if (!keyword) {
      this.setData({ results: [], searched: false });
      return;
    }

    try {
      const payload = await api.searchAll(keyword, 'all');
      this.setData({
        q: keyword,
        results: unwrapList(payload, ['results', 'data']).map(normalizeResult),
        searched: true,
      });
    } catch (error) {
      try {
        const payload = await api.searchItems(keyword);
        this.setData({
          q: keyword,
          results: unwrapList(payload, ['items', 'results', 'data']).map(itemToResult),
          searched: true,
        });
      } catch (fallbackError) {
        this.setData({ q: keyword, results: [], searched: true });
        wx.showToast({ title: '搜索接口不可用', icon: 'none' });
      }
    }
  },

  goResult(event) {
    const target = event.currentTarget.dataset.target;
    if (target) {
      wx.navigateTo({ url: target });
    }
  },

  goBack() {
    wx.navigateBack();
  },
});
