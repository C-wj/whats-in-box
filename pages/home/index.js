const api = require('../../utils/api');
const { formatDate, normalizeItem, unwrapList } = require('../../utils/format');
const { normalizeLocationPayload } = require('../../utils/boxes');
const { expiryInfo, greeting, itemEmoji } = require('../../utils/theme');
const { getRecentSearches } = require('../../utils/recent');
const { getProfile } = require('../../utils/profile');

const STARTER_TEMPLATES = [
  {
    id: 'home-basic',
    name: '居家基础',
    description: '药箱、工具盒、换季箱、线材盒',
    arts: ['/assets/box/peach.svg', '/assets/box/kraft.svg', '/assets/box/sky.svg'],
  },
  {
    id: 'moving',
    name: '租房搬家',
    description: '1～3 号纸箱 + 随身证件袋',
    arts: ['/assets/box/kraft.svg', '/assets/box/butter.svg', '/assets/box/kraft.svg'],
  },
  {
    id: 'medicine-beauty',
    name: '药箱与囤货',
    description: '常备药、护肤囤货、零食补给',
    arts: ['/assets/box/peach.svg', '/assets/box/butter.svg', '/assets/box/sage.svg'],
  },
];

function displayName() {
  const profile = getProfile();
  if (!profile.profileName || profile.profileName === '我的收纳') {
    return '';
  }
  return profile.profileName;
}

Page({
  data: {
    nav: {},
    loading: true,
    isEmpty: false,
    greetingText: '你好',
    recentSearches: [],
    dueItems: [],
    dueCount: 0,
    dueEmojis: [],
    dueSummary: '',
    commonBoxes: [],
    boxCount: 0,
    recentItems: [],
    templates: STARTER_TEMPLATES,
    applyingTemplateId: '',
  },

  onLoad() {
    this.setData({ nav: getApp().globalData.nav || {} });
  },

  onShow() {
    const name = displayName();
    this.setData({
      greetingText: name ? `${greeting()}，${name}` : `${greeting()}`,
      recentSearches: getRecentSearches().slice(0, 6),
    });
    this.loadDashboard();
  },

  onPullDownRefresh() {
    this.loadDashboard().finally(() => wx.stopPullDownRefresh());
  },

  async loadDashboard() {
    try {
      await getApp().ensureLogin();
      const [locationPayload, itemPayload] = await Promise.all([
        api.listLocations(),
        api.listItems(),
      ]);

      const { boxes, byId } = normalizeLocationPayload(locationPayload);
      const items = unwrapList(itemPayload, ['items', 'data']).map(normalizeItem);

      const dueItems = items
        .map((item) => Object.assign({}, item, { expiry: expiryInfo(item.expireAt) }))
        .filter((item) => item.expiry && item.expiry.days <= 30 && Number(item.quantity) > 0)
        .sort((a, b) => a.expiry.days - b.expiry.days);
      const firstOver = dueItems.find((item) => item.expiry.level === 'over');
      const firstWarn = dueItems.find((item) => item.expiry.level !== 'over');
      const dueSummary = [
        firstOver ? `${firstOver.name}${firstOver.expiry.label}` : '',
        firstWarn ? `${firstWarn.name}${firstWarn.expiry.label}` : '',
      ].filter(Boolean).join(' · ');

      const commonBoxes = boxes
        .slice()
        .sort((a, b) => b.updatedTs - a.updatedTs || b.itemCount - a.itemCount)
        .slice(0, 6);

      const recentItems = items
        .slice()
        .sort((a, b) => (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0))
        .slice(0, 5)
        .map((item) => {
          const created = Date.parse(item.createdAt || '') || 0;
          const updated = Date.parse(item.updatedAt || '') || 0;
          const box = byId[Number(item.locationId)];
          return Object.assign({}, item, {
            emoji: itemEmoji(item),
            verb: Math.abs(updated - created) < 60 * 1000 ? '放入' : '更新',
            boxName: box ? box.name : item.locationPath,
            timeLabel: formatDate(item.updatedAt || item.createdAt),
          });
        });

      const recentSearches = this.data.recentSearches.length
        ? this.data.recentSearches
        : recentItems.slice(0, 4).map((item) => item.name);

      this.setData({
        loading: false,
        isEmpty: boxes.length === 0 && items.length === 0,
        dueItems,
        dueCount: dueItems.length,
        dueEmojis: dueItems.slice(0, 3).map((item) => itemEmoji(item)),
        dueSummary,
        commonBoxes,
        boxCount: boxes.length,
        recentItems,
        recentSearches,
      });
    } catch (error) {
      this.setData({ loading: false });
      wx.showToast({ title: '网络不太好，稍后再试', icon: 'none' });
    }
  },

  goSearch(event) {
    const q = (event && event.currentTarget && event.currentTarget.dataset.q) || '';
    wx.navigateTo({ url: `/pages/search/index?q=${encodeURIComponent(q)}` });
  },

  goScan() {
    wx.navigateTo({ url: '/pages/scan/index' });
  },

  goReminders() {
    wx.redirectTo({ url: '/pages/reminders/index' });
  },

  goSpace() {
    wx.redirectTo({ url: '/pages/space/index' });
  },

  goBox(event) {
    const { id, name, path } = event.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/location-detail/index?id=${id}&name=${encodeURIComponent(name || '')}&path=${encodeURIComponent(path || '')}`,
    });
  },

  goItemDetail(event) {
    wx.navigateTo({ url: `/pages/item-detail/index?id=${event.currentTarget.dataset.id}` });
  },

  goCreateFirstBox() {
    wx.navigateTo({ url: '/pages/item-form/index?mode=box' });
  },

  async applyStarterTemplate(event) {
    const templateId = event.currentTarget.dataset.id;
    const templateName = event.currentTarget.dataset.name || '模板';
    if (!templateId || this.data.applyingTemplateId) {
      return;
    }

    this.setData({ applyingTemplateId: templateId });
    wx.showLoading({ title: '正在生成' });
    try {
      const result = await api.applyOnboardingTemplate(templateId);
      wx.hideLoading();
      const created = (result && result.createdCount) || 0;
      wx.showToast({ title: created > 0 ? `已生成「${templateName}」` : '这些盒子已经有了', icon: 'none' });
      await this.loadDashboard();
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: '生成失败，请稍后重试', icon: 'none' });
    } finally {
      this.setData({ applyingTemplateId: '' });
    }
  },
});
