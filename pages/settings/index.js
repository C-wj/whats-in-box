const api = require('../../utils/api');
const config = require('../../utils/config');
const { normalizeItem, unwrapList } = require('../../utils/format');
const {
  getProfile,
  isDefaultProfile,
  normalizeProfile,
  saveProfile,
} = require('../../utils/profile');

const EMPTY_STATS = {
  itemCount: 0,
  boxCount: 0,
  labelCount: 0,
  dueCount: 0,
};

Page({
  data: {
    nav: {},
    serviceStatus: '检测中',
    isLoggedIn: false,
    profile: getProfile(),
    stats: EMPTY_STATS,
    monthLabel: `${new Date().getMonth() + 1} 月`,
    month: {
      added: 0,
      aiUsed: 0,
      aiEnabled: false,
    },
  },

  onLoad() {
    this.setData({ nav: getApp().globalData.nav || {} });
  },

  onShow() {
    this.setData({ isLoggedIn: !!wx.getStorageSync(config.tokenStorageKey) });
    this.loadProfile();
    this.checkHealth(false);
    this.loadStats();
    this.loadMonth();
  },

  async loadProfile() {
    const localProfile = getProfile();
    this.setData({ profile: localProfile });
    try {
      const payload = await api.getProfile();
      const remoteProfile = normalizeProfile(payload.profile || payload.data || payload);
      const nextPayload = isDefaultProfile(remoteProfile) && !isDefaultProfile(localProfile)
        ? await api.updateProfile(localProfile)
        : { profile: remoteProfile };
      const profile = saveProfile(nextPayload.profile || nextPayload.data || nextPayload);
      this.setData({ profile });
    } catch (error) {
      // 保留本地缓存展示
    }
  },

  async loadStats() {
    try {
      const summary = await api.statsSummary();
      this.setData({
        stats: {
          itemCount: summary.itemCount || 0,
          boxCount: summary.boxCount || 0,
          labelCount: summary.labelCount || 0,
          dueCount: (summary.expiringCount || 0) + (summary.expiredCount || 0),
        },
      });
    } catch (error) {
      this.setData({ stats: EMPTY_STATS });
    }
  },

  async loadMonth() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    try {
      const [itemPayload, quota] = await Promise.all([
        api.listItems({ includeZero: true }),
        api.getAIQuota().catch(() => null),
      ]);
      const items = unwrapList(itemPayload, ['items', 'data']).map(normalizeItem);
      const added = items.filter((item) => (Date.parse(item.createdAt || '') || 0) >= monthStart).length;
      this.setData({
        month: {
          added,
          aiUsed: (quota && quota.usedThisMonth) || 0,
          aiEnabled: Boolean(quota && quota.enabled),
        },
      });
    } catch (error) {
      // 小结失败不影响页面
    }
  },

  async checkHealth(showToast = true) {
    try {
      await api.health();
      this.setData({ serviceStatus: '正常' });
      if (showToast) {
        wx.showToast({ title: '服务正常', icon: 'success' });
      }
    } catch (error) {
      this.setData({ serviceStatus: '离线' });
      if (showToast) {
        wx.showToast({ title: '服务暂时不可用', icon: 'none' });
      }
    }
  },

  async exportData() {
    try {
      const data = await api.exportData();
      wx.setClipboardData({
        data: JSON.stringify(data, null, 2),
        success: () => wx.showToast({ title: '备份已复制', icon: 'success' }),
      });
    } catch (error) {
      wx.showToast({ title: '导出失败', icon: 'none' });
    }
  },

  async login() {
    wx.showLoading({ title: '登录中' });
    try {
      await getApp().ensureLogin();
      wx.hideLoading();
      this.setData({ isLoggedIn: true });
      wx.showToast({ title: '登录成功', icon: 'success' });
      this.loadStats();
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: '登录失败，请重试', icon: 'none' });
    }
  },

  goSpace() {
    wx.redirectTo({ url: '/pages/space/index' });
  },

  goLocations() {
    wx.navigateTo({ url: '/pages/locations/index' });
  },

  goLabels() {
    wx.navigateTo({ url: '/pages/tags/index' });
  },

  goReminders() {
    wx.redirectTo({ url: '/pages/reminders/index' });
  },

  goProfileEdit() {
    wx.navigateTo({ url: '/pages/profile/index' });
  },

  goAbout() {
    wx.showModal({
      title: '箱里有什么',
      content: '给家里每个箱子建一份小清单。\n拍一拍、说一说就能记，搜一下就知道东西在哪。',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#2F6BFF',
    });
  },
});
