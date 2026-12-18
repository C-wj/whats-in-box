const api = require('../../utils/api');

const TAB_ROUTES = {
  home: '/pages/home/index',
  space: '/pages/space/index',
  reminders: '/pages/reminders/index',
  me: '/pages/settings/index',
};

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  properties: {
    active: {
      type: String,
      value: 'home',
    },
  },

  data: {
    badge: 0,
    captureVisible: false,
    aiRemaining: null,
    aiEnabled: true,
  },

  lifetimes: {
    attached() {
      const app = getApp();
      const cached = app && app.globalData ? app.globalData.reminderBadge : 0;
      if (cached) {
        this.setData({ badge: cached });
      }
    },
  },

  pageLifetimes: {
    show() {
      this.refreshBadge();
    },
  },

  methods: {
    async refreshBadge() {
      try {
        const summary = await api.statsSummary();
        const badge = (Number(summary.expiredCount) || 0) + (Number(summary.expiringCount) || 0);
        const app = getApp();
        if (app && app.globalData) {
          app.globalData.reminderBadge = badge;
        }
        this.setData({ badge });
      } catch (error) {
        // 角标失败时静默，不影响底栏使用
      }
    },

    onTab(event) {
      const key = event.currentTarget.dataset.key;
      if (!key || key === this.data.active) {
        return;
      }
      const url = TAB_ROUTES[key];
      if (!url) {
        return;
      }
      wx.redirectTo({
        url,
        fail: () => wx.reLaunch({ url }),
      });
    },

    async openCapture() {
      this.setData({ captureVisible: true });
      try {
        const quota = await api.getAIQuota();
        this.setData({
          aiEnabled: Boolean(quota && quota.enabled),
          aiRemaining: quota && typeof quota.remaining === 'number' ? quota.remaining : null,
        });
      } catch (error) {
        this.setData({ aiRemaining: null });
      }
    },

    closeCapture() {
      this.setData({ captureVisible: false });
    },

    noop() {},

    goCapture(event) {
      const kind = event.currentTarget.dataset.kind;
      this.setData({ captureVisible: false });
      const routes = {
        photo: '/pages/ai-intake/index?mode=vision',
        voice: '/pages/ai-intake/index?mode=text',
        scan: '/pages/scan/index',
        manual: '/pages/item-form/index',
        box: '/pages/item-form/index?mode=box',
      };
      if (routes[kind]) {
        wx.navigateTo({ url: routes[kind] });
      }
    },
  },
});
