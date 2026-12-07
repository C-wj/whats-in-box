const api = require('../../utils/api');
const { normalizeItem, unwrapList } = require('../../utils/format');

const filters = [
  { key: 'upcoming', name: '即将过期' },
  { key: 'expired', name: '已过期' },
  { key: 'all', name: '全部' },
];

Page({
  data: {
    nav: {},
    filters,
    activeStatus: 'upcoming',
    items: [],
    loading: false,
  },

  onLoad(options) {
    const status = options.status || 'upcoming';
    this.setData({
      nav: getApp().globalData.nav || {},
      activeStatus: status,
    });
  },

  onShow() {
    this.loadReminders();
  },

  async loadReminders() {
    this.setData({ loading: true });
    try {
      const payload = await api.listReminders({
        status: this.data.activeStatus,
        days: 30,
      });
      this.setData({
        items: unwrapList(payload, ['items', 'data']).map(normalizeItem),
        loading: false,
      });
    } catch (error) {
      this.setData({ items: [], loading: false });
      wx.showToast({ title: '提醒加载失败', icon: 'none' });
    }
  },

  onFilterTap(event) {
    this.setData({ activeStatus: event.currentTarget.dataset.key }, () => this.loadReminders());
  },

  goItemDetail(event) {
    wx.navigateTo({ url: `/pages/item-detail/index?id=${event.currentTarget.dataset.id}` });
  },

  goBack() {
    wx.navigateBack();
  },
});
