const api = require('../../utils/api');
const { buildAssetUrl, formatDate, normalizeItem, unwrapList } = require('../../utils/format');
const { buildQrUrl, drawBoxLabel, saveCanvasToAlbum } = require('../../utils/qrcode');
const { boxTint, expiryInfo, itemEmoji } = require('../../utils/theme');

const LABEL_WIDTH = 308;
const LABEL_HEIGHT = 220;

function prettyPath(path) {
  return String(path || '')
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join(' › ');
}

function decorateItems(rawItems) {
  return rawItems.map((raw) => {
    const item = normalizeItem(raw);
    return Object.assign({}, item, {
      emoji: itemEmoji(item),
      expiry: expiryInfo(item.expireAt),
    });
  });
}

function formatLogCopy(log) {
  const name = log.itemName ? `「${log.itemName}」` : '物品';
  switch (log.action) {
    case 'create':
      return `放进了${name}`;
    case 'update':
      return `更新了${name}`;
    case 'move':
      return `移动了${name}`;
    case 'withdraw':
      return `拿走了${name} ${Math.abs(Number(log.quantityDelta) || 0)} 个`;
    case 'delete':
      return `删除了${name}`;
    default:
      return `整理了${name}`;
  }
}

Page({
  data: {
    id: '',
    name: '',
    path: '',
    nav: {},
    subnavStyle: '',
    heroStyle: '',
    tint: boxTint(0),
    box: {},
    crumb: '',
    items: [],
    visibleItems: [],
    dueCount: 0,
    filter: 'all',
    children: [],
    logs: [],
    loaded: false,
    labelVisible: false,
    qrCode: '',
    savingQr: false,
    isSharedView: false,
    shareToken: '',
    shareOwnerName: '微信好友',
    shareError: '',
    shareVisible: false,
    activeShareToken: '',
  },

  onLoad(options) {
    const nav = getApp().globalData.nav || {};
    const shareToken = options && options.shareToken ? decodeURIComponent(options.shareToken) : '';
    const id = (options && options.id) || '';
    this.setData({
      id,
      shareToken,
      isSharedView: Boolean(shareToken),
      name: decodeURIComponent((options && options.name) || (shareToken ? '分享的收纳盒' : '')),
      path: decodeURIComponent((options && options.path) || ''),
      nav,
      subnavStyle: nav.subTopbarStyle || '',
      heroStyle: `padding-top:${(nav.height || 88) + 8}px;`,
      tint: boxTint(id),
    });
  },

  onShow() {
    if (this.data.isSharedView) {
      this.loadSharedDetail();
      return;
    }
    if (this.data.id) {
      this.loadDetail();
    }
  },

  applyData(current, rawItems, extra) {
    const items = decorateItems(rawItems);
    const dueCount = items.filter((item) => item.expiry && item.expiry.days <= 30).length;
    const tint = boxTint(current.id || this.data.id);
    const box = Object.assign({}, current, {
      name: current.name || this.data.name || '收纳盒',
      coverUrl: buildAssetUrl(current.coverUrl || ''),
      tags: Array.isArray(current.tags) ? current.tags : [],
      itemCount: Number(current.itemCount) || items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
      updatedLabel: formatDate(current.updatedAt || current.updated_at || current.createdAt || current.created_at),
    });
    const segments = prettyPath(current.path || this.data.path).split(' › ').filter(Boolean);
    const crumbSegments = segments.length && segments[segments.length - 1] === box.name ? segments.slice(0, -1) : segments;
    this.setData(Object.assign({
      loaded: true,
      tint,
      box,
      crumb: (crumbSegments.length > 1 ? crumbSegments.slice(1) : crumbSegments).join(' › '),
      items,
      dueCount,
    }, extra || {}));
    this.applyFilter(this.data.filter);
  },

  async loadSharedDetail() {
    try {
      const payload = await api.getSharedLocation(this.data.shareToken);
      this.applyData(payload.location || {}, unwrapList(payload, ['items']), {
        shareOwnerName: payload.ownerName || '微信好友',
        shareError: '',
        children: [],
        logs: [],
      });
    } catch (error) {
      this.setData({
        loaded: true,
        shareError: (error && error.message) || '这个分享已经失效了',
        items: [],
        visibleItems: [],
      });
    }
  },

  async loadDetail() {
    try {
      const payload = await api.getLocation(Number(this.data.id));
      const current = payload.location || payload.data || payload;
      const logs = unwrapList(payload, ['logs']).slice(0, 6).map((log) => ({
        id: log.id,
        time: formatDate(log.createdAt),
        copy: formatLogCopy(log),
      }));
      this.applyData(current, unwrapList(payload, ['items']), {
        children: unwrapList(payload, ['children']).map((child) => Object.assign({}, child, { art: boxTint(child.id).art })),
        logs,
      });
    } catch (error) {
      this.setData({ loaded: true });
      wx.showToast({ title: '盒子加载失败', icon: 'none' });
    }
  },

  onFilterTap(event) {
    this.applyFilter(event.currentTarget.dataset.key);
  },

  applyFilter(key) {
    const filter = key === 'due' ? 'due' : 'all';
    const visibleItems = filter === 'due'
      ? this.data.items.filter((item) => item.expiry && item.expiry.days <= 30)
      : this.data.items;
    this.setData({ filter, visibleItems });
  },

  goPutIn() {
    wx.navigateTo({ url: `/pages/ai-intake/index?mode=vision&locationId=${this.data.id}` });
  },

  goManualAdd() {
    wx.navigateTo({
      url: `/pages/item-form/index?locationId=${this.data.id}&locationPath=${encodeURIComponent(this.data.crumb)}`,
    });
  },

  goWithdraw() {
    if (!this.data.items.length) {
      wx.showToast({ title: '盒子里还没有东西', icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/withdraw/index?locationId=${this.data.id}&name=${encodeURIComponent(this.data.box.name || '')}&path=${encodeURIComponent(this.data.crumb)}`,
    });
  },

  editBox() {
    wx.navigateTo({ url: `/pages/location-form/index?id=${this.data.id}` });
  },

  showLabel() {
    const box = this.data.box || {};
    const targetId = box.id || this.data.id;
    const qrCode = buildQrUrl('location', targetId);
    const names = this.data.items.map((item) => item.name);
    const preview = names.length
      ? `${names.slice(0, 3).join('、')}${names.length > 3 ? ` 等 ${names.length} 样` : ''}`
      : '';
    this.setData({ labelVisible: true, qrCode });
    setTimeout(() => {
      drawBoxLabel(this, 'boxLabelCanvas', {
        width: LABEL_WIDTH,
        height: LABEL_HEIGHT,
        title: box.name || '收纳盒',
        subtitle: this.data.crumb,
        badge: `No.${targetId}`,
        preview,
        value: qrCode,
      });
    }, 80);
  },

  hideLabel() {
    this.setData({ labelVisible: false });
  },

  async saveLabel() {
    if (this.data.savingQr) {
      return;
    }
    this.setData({ savingQr: true });
    wx.showLoading({ title: '正在生成标签' });
    try {
      await saveCanvasToAlbum(this, 'boxLabelCanvas', LABEL_WIDTH, LABEL_HEIGHT);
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

  copyQr() {
    wx.setClipboardData({
      data: this.data.qrCode,
      success: () => wx.showToast({ title: '已复制链接', icon: 'success' }),
    });
  },

  noop() {},

  async openShareSheet() {
    if (!this.data.id || this.data.isSharedView) {
      return;
    }
    wx.showLoading({ title: '准备分享' });
    try {
      const res = await api.createLocationShare(Number(this.data.id));
      wx.hideLoading();
      this.setData({ activeShareToken: (res && res.token) || '', shareVisible: true });
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: '生成分享失败，请重试', icon: 'none' });
    }
  },

  hideShareSheet() {
    this.setData({ shareVisible: false });
  },

  async revokeShare() {
    if (!this.data.id) {
      return;
    }
    wx.showLoading({ title: '正在停止分享' });
    try {
      await api.revokeLocationShare(Number(this.data.id));
      wx.hideLoading();
      this.setData({ activeShareToken: '', shareVisible: false });
      wx.showToast({ title: '已停止分享', icon: 'success' });
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: '操作失败，请重试', icon: 'none' });
    }
  },

  onShareAppMessage() {
    const box = this.data.box || {};
    const token = this.data.isSharedView ? this.data.shareToken : this.data.activeShareToken;
    return {
      title: `看看「${box.name || '这个盒子'}」里装了什么（${this.data.items.length} 样东西）`,
      path: token ? `/pages/location-detail/index?shareToken=${encodeURIComponent(token)}` : '/pages/home/index',
      imageUrl: box.coverUrl || undefined,
    };
  },

  onItemRowTap(event) {
    if (this.data.isSharedView) {
      const img = event.currentTarget.dataset.image;
      if (img) {
        wx.previewImage({ urls: [img], current: img });
      }
      return;
    }
    wx.navigateTo({ url: `/pages/item-detail/index?id=${event.currentTarget.dataset.id}` });
  },

  goChild(event) {
    const { id, name } = event.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/location-detail/index?id=${id}&name=${encodeURIComponent(name || '')}`,
    });
  },

  goOwnHome() {
    wx.reLaunch({ url: '/pages/home/index' });
  },

  goBack() {
    wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/home/index' }) });
  },
});
