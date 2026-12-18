const api = require('../../utils/api');
const { normalizeItem, unwrapList } = require('../../utils/format');
const { expiryInfo, itemEmoji } = require('../../utils/theme');

const GROUPS = [
  { key: 'over', title: '已经过期', color: '#E5484D' },
  { key: 'week', title: '7 天内', color: '#F5A524' },
  { key: 'month', title: '30 天内', color: '#10B981' },
  { key: 'later', title: '更晚一些', color: '#B8BEC8' },
];

function groupKey(days) {
  if (days <= 0) {
    return 'over';
  }
  if (days <= 7) {
    return 'week';
  }
  if (days <= 30) {
    return 'month';
  }
  return 'later';
}

function prettyPath(path) {
  const segments = String(path || '').split('/').map((s) => s.trim()).filter(Boolean);
  return (segments.length > 2 ? segments.slice(1) : segments).join(' · ');
}

Page({
  data: {
    nav: {},
    loading: true,
    groups: [],
    urgentCount: 0,
    totalCount: 0,
    busyId: 0,
    subscribing: false,
    subscribeConfig: {
      enabled: false,
      templateId: '',
      pendingCount: 0,
    },
  },

  onLoad() {
    this.setData({ nav: getApp().globalData.nav || {} });
  },

  onShow() {
    this.loadReminders();
    this.loadSubscriptionConfig();
  },

  onPullDownRefresh() {
    this.loadReminders().finally(() => wx.stopPullDownRefresh());
  },

  async loadReminders() {
    try {
      await getApp().ensureLogin();
      const payload = await api.listReminders({ status: 'all' });
      const items = unwrapList(payload, ['items', 'data'])
        .map(normalizeItem)
        .map((item) => Object.assign({}, item, {
          emoji: itemEmoji(item),
          expiry: expiryInfo(item.expireAt),
          place: prettyPath(item.locationPath),
        }))
        .filter((item) => item.expiry)
        .sort((a, b) => a.expiry.days - b.expiry.days);

      const buckets = {};
      items.forEach((item) => {
        const key = groupKey(item.expiry.days);
        buckets[key] = buckets[key] || [];
        buckets[key].push(item);
      });
      const groups = GROUPS
        .filter((group) => buckets[group.key] && buckets[group.key].length)
        .map((group) => Object.assign({}, group, { items: buckets[group.key] }));

      this.setData({
        loading: false,
        groups,
        totalCount: items.length,
        urgentCount: items.filter((item) => item.expiry.days <= 30).length,
      });
    } catch (error) {
      this.setData({ loading: false });
      wx.showToast({ title: '提醒加载失败', icon: 'none' });
    }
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
            wx.showToast({ title: '到期前会微信提醒你', icon: 'none' });
            this.loadSubscriptionConfig();
          } catch (error) {
            wx.showToast({ title: '订阅失败', icon: 'none' });
          }
          return;
        }
        wx.showToast({ title: '没有授权提醒', icon: 'none' });
      },
      fail: () => wx.showToast({ title: '暂时无法订阅', icon: 'none' }),
      complete: () => this.setData({ subscribing: false }),
    });
  },

  findItem(id) {
    for (let i = 0; i < this.data.groups.length; i += 1) {
      const found = this.data.groups[i].items.find((item) => Number(item.id) === Number(id));
      if (found) {
        return found;
      }
    }
    return null;
  },

  async markUsedUp(event) {
    const item = this.findItem(event.currentTarget.dataset.id);
    if (!item || this.data.busyId) {
      return;
    }
    this.setData({ busyId: item.id });
    try {
      await api.withdrawItems(Number(item.locationId), [{ itemId: Number(item.id), quantity: Number(item.quantity) || 1 }]);
      wx.showToast({ title: '已记为用完', icon: 'none' });
      await this.loadReminders();
    } catch (error) {
      wx.showToast({ title: '操作失败，请重试', icon: 'none' });
    } finally {
      this.setData({ busyId: 0 });
    }
  },

  markThrown(event) {
    const item = this.findItem(event.currentTarget.dataset.id);
    if (!item || this.data.busyId) {
      return;
    }
    wx.showModal({
      title: '扔掉了？',
      content: `「${item.name}」会从清单里移除。`,
      confirmText: '扔掉了',
      confirmColor: '#C73A3F',
      success: async (res) => {
        if (!res.confirm) {
          return;
        }
        this.setData({ busyId: item.id });
        try {
          await api.deleteItem(item.id);
          wx.showToast({ title: '已移除', icon: 'none' });
          await this.loadReminders();
        } catch (error) {
          wx.showToast({ title: '操作失败，请重试', icon: 'none' });
        } finally {
          this.setData({ busyId: 0 });
        }
      },
    });
  },

  goItemDetail(event) {
    wx.navigateTo({ url: `/pages/item-detail/index?id=${event.currentTarget.dataset.id}` });
  },
});
