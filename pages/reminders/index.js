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
    subscribing: false,
    subscribeConfig: {
      enabled: false,
      templateId: '',
      pendingCount: 0,
    },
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
    this.loadSubscriptionConfig();
  },

  async loadSubscriptionConfig() {
    try {
      const cfg = await api.getReminderSubscriptionConfig();
      this.setData({
        subscribeConfig: {
          enabled: Boolean(cfg && cfg.enabled && cfg.templateId),
          templateId: (cfg && cfg.templateId) || '',
          pendingCount: (cfg && cfg.pendingCount) || 0,
        },
      });
    } catch (error) {
      // 未配置订阅模板时静默隐藏
    }
  },

  subscribeReminder() {
    const templateId = this.data.subscribeConfig.templateId;
    if (!templateId || this.data.subscribing) {
      return;
    }
    this.setData({ subscribing: true });
    wx.requestSubscribeMessage({
      tmplIds: [templateId],
      success: async (res) => {
        if (res && res[templateId] === 'accept') {
          try {
            await api.createReminderSubscription({ templateId, remindDaysBefore: 7 });
            wx.showToast({ title: '已开启到期提醒', icon: 'success' });
            this.loadSubscriptionConfig();
          } catch (error) {
            wx.showToast({ title: '保存订阅失败', icon: 'none' });
          }
          return;
        }
        wx.showToast({ title: '未授权提醒消息', icon: 'none' });
      },
      fail: () => {
        wx.showToast({ title: '无法调起订阅授权', icon: 'none' });
      },
      complete: () => {
        this.setData({ subscribing: false });
      },
    });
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
