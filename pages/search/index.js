const api = require('../../utils/api');
const { buildAssetUrl, formatDate, normalizeItem, unwrapList } = require('../../utils/format');
const { boxTint, itemEmoji } = require('../../utils/theme');
const { clearRecentSearches, getRecentSearches, pushRecentSearch } = require('../../utils/recent');

function prettyPath(path) {
  return String(path || '')
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join(' › ');
}

function normalizeResult(result) {
  result = result || {};
  const type = result.type || 'item';
  const title = result.title || result.name || '';
  return {
    type,
    id: result.id,
    title,
    subtitle: result.subtitle || (type === 'location' ? '盒子' : '物品'),
    path: prettyPath(result.path || result.locationPath || ''),
    coverUrl: buildAssetUrl(result.coverUrl || result.imageUrl || ''),
    emoji: type === 'location' ? '' : itemEmoji({ name: title, tags: result.tags }),
    art: type === 'location' ? boxTint(result.id).art : '',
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
    subtitle: `×${normalized.quantity || 0}`,
    path: normalized.locationPath,
    coverUrl: normalized.imageUrl,
    tags: normalized.tags,
    updatedAt: normalized.updatedAt,
  });
}

Page({
  data: {
    nav: {},
    subnavStyle: '',
    contentStyle: '',
    q: '',
    focus: true,
    results: [],
    hero: null,
    others: [],
    searched: false,
    searching: false,
    recentSearches: [],
    takingOut: false,
  },

  onLoad(options) {
    const nav = getApp().globalData.nav || {};
    const q = decodeURIComponent(options.q || '');
    this.setData({
      nav,
      subnavStyle: nav.subTopbarStyle || '',
      contentStyle: `padding-top:${(nav.height || 88) + 12}px;`,
      q,
      focus: !q,
      recentSearches: getRecentSearches(),
    });
  },

  onShow() {
    if (this.data.q) {
      this.search(this.data.q);
    }
  },

  onInput(event) {
    this.setData({ q: event.detail.value });
    if (!event.detail.value) {
      this.setData({ results: [], hero: null, others: [], searched: false, recentSearches: getRecentSearches() });
    }
  },

  onConfirm(event) {
    const value = event && event.detail && event.detail.value !== undefined ? event.detail.value : this.data.q;
    this.search(value);
  },

  useKeyword(event) {
    const q = event.currentTarget.dataset.q;
    this.setData({ q });
    this.search(q);
  },

  clearInput() {
    this.setData({ q: '', results: [], hero: null, others: [], searched: false, focus: true, recentSearches: getRecentSearches() });
  },

  clearHistory() {
    clearRecentSearches();
    this.setData({ recentSearches: [] });
  },

  async search(q) {
    const keyword = (q || '').trim();
    if (!keyword) {
      this.setData({ results: [], hero: null, others: [], searched: false });
      return;
    }

    pushRecentSearch(keyword);
    this.setData({ searching: true, q: keyword });

    let results = [];
    try {
      const payload = await api.searchAll(keyword, 'all');
      results = unwrapList(payload, ['results', 'data']).map(normalizeResult);
    } catch (error) {
      try {
        const payload = await api.searchItems(keyword);
        results = unwrapList(payload, ['items', 'results', 'data']).map(itemToResult);
      } catch (fallbackError) {
        wx.showToast({ title: '搜索暂时不可用', icon: 'none' });
      }
    }

    const heroSource = results.find((result) => result.type === 'item');
    let hero = null;
    if (heroSource) {
      try {
        const payload = await api.getItem(heroSource.id);
        const item = normalizeItem(payload.item || payload.data || payload);
        const tint = boxTint(item.locationId);
        const segments = String(item.locationPath || '').split('/').map((s) => s.trim()).filter(Boolean);
        hero = {
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          note: item.note || '',
          imageUrl: item.imageUrl,
          emoji: itemEmoji(item),
          locationId: item.locationId,
          boxName: segments.length ? segments[segments.length - 1] : '',
          crumb: (segments.length > 2 ? segments.slice(1, -1) : segments.slice(0, -1)).join(' › '),
          fullPath: segments.join(' › '),
          tint,
        };
      } catch (error) {
        hero = null;
      }
    }

    this.setData({
      searching: false,
      searched: true,
      results,
      hero,
      others: hero ? results.filter((result) => !(result.type === 'item' && Number(result.id) === Number(hero.id))) : results,
    });
  },

  goResult(event) {
    const target = event.currentTarget.dataset.target;
    if (target) {
      wx.navigateTo({ url: target });
    }
  },

  openHeroBox() {
    const hero = this.data.hero;
    if (!hero || !hero.locationId) {
      return;
    }
    wx.navigateTo({
      url: `/pages/location-detail/index?id=${hero.locationId}&name=${encodeURIComponent(hero.boxName)}&path=${encodeURIComponent(hero.crumb)}`,
    });
  },

  openHeroItem() {
    const hero = this.data.hero;
    if (hero) {
      wx.navigateTo({ url: `/pages/item-detail/index?id=${hero.id}` });
    }
  },

  async takeOutOne() {
    const hero = this.data.hero;
    if (!hero || this.data.takingOut || Number(hero.quantity) <= 0) {
      return;
    }
    this.setData({ takingOut: true });
    try {
      await api.withdrawItems(Number(hero.locationId), [{ itemId: Number(hero.id), quantity: 1 }]);
      wx.showToast({ title: `已拿走 1 个${hero.name}`, icon: 'none' });
      await this.search(this.data.q);
    } catch (error) {
      wx.showToast({ title: '操作失败，请重试', icon: 'none' });
    } finally {
      this.setData({ takingOut: false });
    }
  },

  goAIAsk() {
    wx.navigateTo({ url: `/pages/ai-intake/index?mode=text&hint=${encodeURIComponent(this.data.q)}` });
  },

  goBack() {
    wx.navigateBack({ fail: () => wx.redirectTo({ url: '/pages/home/index' }) });
  },
});
