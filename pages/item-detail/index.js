const api = require('../../utils/api');
const { formatDate, formatFullDate, normalizeItem } = require('../../utils/format');
const { normalizeLocationPayload } = require('../../utils/boxes');
const { boxTint, expiryInfo, itemEmoji } = require('../../utils/theme');
const { buildQrUrl, drawLabelCard, saveCanvasToAlbum } = require('../../utils/qrcode');

Page({
  data: {
    id: '',
    nav: {},
    subnavStyle: '',
    contentStyle: '',
    loaded: false,
    item: { name: '', quantity: 0, tags: [] },
    emoji: '📦',
    tint: boxTint(0),
    expiry: null,
    place: { name: '', crumb: '' },
    createdLabel: '',
    updatedLabel: '',
    locations: [],
    locationNames: [],
    busy: false,
    subscribeEnabled: false,
    subscribeTemplateId: '',
    qrVisible: false,
    qrCode: '',
    savingQr: false,
  },

  onLoad(options) {
    const nav = getApp().globalData.nav || {};
    this.setData({
      id: options.id,
      nav,
      subnavStyle: nav.subTopbarStyle || '',
      contentStyle: `padding-top:${(nav.height || 88) + 16}px;`,
    });
  },

  onShow() {
    this.loadDetail();
    this.loadSubscribeConfig();
  },

  async loadDetail() {
    try {
      const [itemPayload, locationPayload] = await Promise.all([
        api.getItem(this.data.id),
        api.listLocations(),
      ]);
      const item = normalizeItem(itemPayload.item || itemPayload.data || itemPayload);
      const { all, byId } = normalizeLocationPayload(locationPayload);
      const location = byId[Number(item.locationId)] || {};
      const targets = all.filter((loc) => Number(loc.id) !== Number(item.locationId));

      this.setData({
        loaded: true,
        item,
        emoji: itemEmoji(item),
        tint: boxTint(item.locationId),
        expiry: expiryInfo(item.expireAt),
        place: {
          name: location.name || '',
          crumb: [location.crumb, location.name].filter(Boolean).join(' › ') || item.locationPath,
        },
        createdLabel: formatFullDate(item.createdAt),
        updatedLabel: formatDate(item.updatedAt),
        locations: targets,
        locationNames: targets.map((loc) => [loc.crumb, loc.name].filter(Boolean).join(' › ')),
      });
    } catch (error) {
      this.setData({ loaded: true });
      wx.showToast({ title: '物品加载失败', icon: 'none' });
    }
  },

  async loadSubscribeConfig() {
    try {
      const cfg = await api.getReminderSubscriptionConfig();
      this.setData({
        subscribeEnabled: Boolean(cfg && cfg.enabled && cfg.templateId),
        subscribeTemplateId: (cfg && cfg.templateId) || '',
      });
    } catch (error) {
      this.setData({ subscribeEnabled: false });
    }
  },

  goBox() {
    const item = this.data.item;
    if (!item.locationId) {
      return;
    }
    wx.navigateTo({
      url: `/pages/location-detail/index?id=${item.locationId}&name=${encodeURIComponent(this.data.place.name)}`,
    });
  },

  async takeOne() {
    const item = this.data.item;
    if (this.data.busy || Number(item.quantity) <= 0) {
      return;
    }
    this.setData({ busy: true });
    try {
      await api.withdrawItems(Number(item.locationId), [{ itemId: Number(item.id), quantity: 1 }]);
      wx.showToast({ title: '已拿走 1 个', icon: 'none' });
      await this.loadDetail();
    } catch (error) {
      wx.showToast({ title: '操作失败，请重试', icon: 'none' });
    } finally {
      this.setData({ busy: false });
    }
  },

  async putBackOne() {
    const item = this.data.item;
    if (this.data.busy) {
      return;
    }
    this.setData({ busy: true });
    try {
      await api.updateItem(item.id, {
        name: item.name,
        quantity: (Number(item.quantity) || 0) + 1,
        locationId: Number(item.locationId),
        tags: item.tags || [],
        note: item.note || '',
      });
      wx.showToast({ title: '已放回 1 个', icon: 'none' });
      await this.loadDetail();
    } catch (error) {
      wx.showToast({ title: '操作失败，请重试', icon: 'none' });
    } finally {
      this.setData({ busy: false });
    }
  },

  onMovePick(event) {
    const target = this.data.locations[Number(event.detail.value)];
    if (!target) {
      return;
    }
    wx.showModal({
      title: '换个地方放',
      content: `把「${this.data.item.name}」移到「${target.name}」？`,
      confirmText: '移过去',
      confirmColor: '#2F6BFF',
      success: async (res) => {
        if (!res.confirm) {
          return;
        }
        try {
          await api.moveItem(this.data.id, Number(target.id));
          wx.showToast({ title: '已移动', icon: 'success' });
          this.loadDetail();
        } catch (error) {
          wx.showToast({ title: '移动失败', icon: 'none' });
        }
      },
    });
  },

  subscribeReminder() {
    const templateId = this.data.subscribeTemplateId;
    if (!templateId) {
      return;
    }
    wx.requestSubscribeMessage({
      tmplIds: [templateId],
      success: async (res) => {
        if (res && res[templateId] === 'accept') {
          try {
            await api.createReminderSubscription({ templateId, itemId: Number(this.data.id), remindDaysBefore: 7 });
            wx.showToast({ title: '到期前会提醒你', icon: 'none' });
          } catch (error) {
            wx.showToast({ title: '订阅失败', icon: 'none' });
          }
        }
      },
    });
  },

  editItem() {
    wx.navigateTo({ url: `/pages/item-form/index?id=${this.data.id}` });
  },

  previewImage() {
    const urls = (this.data.item.images || []).map((image) => image.url).filter(Boolean);
    if (urls.length) {
      wx.previewImage({ urls, current: urls[0] });
    }
  },

  showQr() {
    const item = this.data.item;
    const qrCode = buildQrUrl('item', item.id || this.data.id);
    this.setData({ qrVisible: true, qrCode });
    setTimeout(() => {
      drawLabelCard(this, 'itemQrCanvas', {
        width: 230,
        height: 296,
        title: item.name || '物品',
        subtitle: this.data.place.crumb || '箱里有什么',
        badge: `物品 #${item.id || this.data.id}`,
        value: qrCode,
      });
    }, 60);
  },

  hideQr() {
    this.setData({ qrVisible: false });
  },

  async saveQrLabel() {
    if (this.data.savingQr) {
      return;
    }
    this.setData({ savingQr: true });
    wx.showLoading({ title: '正在生成标签' });
    try {
      await saveCanvasToAlbum(this, 'itemQrCanvas', 230, 296);
      wx.hideLoading();
      wx.showToast({ title: '已保存到相册', icon: 'success' });
    } catch (error) {
      wx.hideLoading();
      const msg = (error && error.errMsg) || '';
      if (msg.indexOf('auth deny') === -1 && msg.indexOf('authorize') === -1 && msg.indexOf('cancel') === -1) {
        wx.showToast({ title: '保存失败，请重试', icon: 'none' });
      }
    } finally {
      this.setData({ savingQr: false });
    }
  },

  noop() {},

  deleteItem() {
    wx.showModal({
      title: '删除这件东西？',
      content: '删除后不会出现在列表和搜索里。',
      confirmText: '删除',
      confirmColor: '#C73A3F',
      success: async (res) => {
        if (!res.confirm) {
          return;
        }
        try {
          await api.deleteItem(this.data.id);
          wx.showToast({ title: '已删除', icon: 'success' });
          setTimeout(() => wx.navigateBack(), 500);
        } catch (error) {
          wx.showToast({ title: '删除失败', icon: 'none' });
        }
      },
    });
  },

  goBack() {
    wx.navigateBack({ fail: () => wx.redirectTo({ url: '/pages/home/index' }) });
  },
});
