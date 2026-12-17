const api = require('../../utils/api');
const { buildAssetUrl, formatDate, normalizeItem, unwrapList } = require('../../utils/format');
const { buildQrUrl, drawLabelCard, saveCanvasToAlbum } = require('../../utils/qrcode');

Page({
  data: {
    id: '',
    name: '',
    path: '',
    nav: {},
    heroOffsetStyle: '',
    box: {},
    items: [],
    children: [],
    logs: [],
    qrVisible: false,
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
    this.setData({
      id: (options && options.id) || '',
      shareToken,
      isSharedView: Boolean(shareToken),
      name: decodeURIComponent((options && options.name) || (shareToken ? '分享的收纳盒' : '位置详情')),
      path: decodeURIComponent((options && options.path) || ''),
      nav,
      heroOffsetStyle: `margin-top:${nav.height || 88}px;`,
    });
  },

  onShow() {
    if (this.data.isSharedView) {
      this.loadSharedDetail();
      return;
    }
    if (!this.data.id) {
      return;
    }
    this.loadDetail();
  },

  async loadSharedDetail() {
    try {
      const payload = await api.getSharedLocation(this.data.shareToken);
      const current = payload.location || {};
      const items = unwrapList(payload, ['items']).map(normalizeItem);
      const detailUpdatedLabel = formatDate(current.updatedAt || current.updated_at);
      this.setData({
        shareOwnerName: payload.ownerName || '微信好友',
        shareError: '',
        box: Object.assign(
          {
            name: '分享的收纳盒',
            path: '',
            tags: [],
            itemCount: items.length,
            heroUrl: '',
          },
          current,
          {
            coverUrl: buildAssetUrl(current.coverUrl || ''),
            heroUrl: buildAssetUrl(current.coverUrl || ''),
            detailUpdatedLabel,
          },
        ),
        children: [],
        items,
        logs: [],
      });
    } catch (error) {
      this.setData({
        shareError: (error && error.message) || '该分享链接已失效或已停止分享',
        items: [],
      });
    }
  },

  async loadDetail() {
    const id = Number(this.data.id);
    try {
      const payload = await api.getLocation(id);
      const current = payload.location || payload.data || payload;
      const items = unwrapList(payload, ['items']).map(normalizeItem);
      const children = unwrapList(payload, ['children']);
      const detailUpdatedLabel = current.detailUpdatedLabel || current.updatedLabel || formatDate(
        current.updatedAt || current.updated_at || current.createdAt || current.created_at,
      );
      const logs = unwrapList(payload, ['logs']).map((log) => ({
        id: log.id,
        date: log.createdAt ? log.createdAt.slice(0, 16).replace('T', ' ') : '刚刚',
        copy: formatLogCopy(log),
      }));

      this.setData({
        box: Object.assign(
          {
            name: this.data.name,
            path: this.data.path,
            tags: [],
            itemCount: items.length,
            heroUrl: '',
          },
          current,
          {
            coverUrl: buildAssetUrl(current.coverUrl || ''),
            heroUrl: buildAssetUrl(current.coverUrl || current.heroUrl || ''),
            detailUpdatedLabel,
          },
        ),
        children,
        items,
        logs,
      });
    } catch (error) {
      this.setData({ box: { name: this.data.name, path: this.data.path, tags: [] }, children: [], items: [], logs: [] });
      wx.showToast({ title: '盒子详情加载失败', icon: 'none' });
    }
  },

  goNewItem() {
    wx.navigateTo({
      url: `/pages/item-form/index?locationId=${this.data.id}&locationPath=${encodeURIComponent(this.data.path)}`,
    });
  },

  goWithdraw() {
    if (!this.data.items.length) {
      wx.showToast({ title: '暂无可取出的物品', icon: 'none' });
      return;
    }

    const box = this.data.box || {};
    const name = box.detailTitle || box.name || this.data.name || '收纳盒';
    const path = box.detailLocation || box.path || this.data.path || '';
    wx.navigateTo({
      url: `/pages/withdraw/index?locationId=${this.data.id}&name=${encodeURIComponent(name)}&path=${encodeURIComponent(path)}`,
    });
  },

  editBox() {
    wx.navigateTo({ url: `/pages/location-form/index?id=${this.data.id}` });
  },

  showQr() {
    const box = this.data.box || {};
    const targetId = box.id || this.data.id;
    const qrCode = buildQrUrl('location', targetId);
    this.setData({ qrVisible: true, qrCode });
    setTimeout(() => {
      drawLabelCard(this, 'locationQrCanvas', {
        width: 260,
        height: 340,
        title: box.detailTitle || box.name || this.data.name || '收纳盒',
        subtitle: box.detailLocation || box.path || this.data.path || '箱里有什么',
        badge: `盒子 #${targetId}`,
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
    wx.showLoading({ title: '正在生成标签图' });
    try {
      await saveCanvasToAlbum(this, 'locationQrCanvas', 260, 340);
      wx.hideLoading();
      wx.showToast({ title: '标签已保存到相册', icon: 'success' });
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
      success: () => wx.showToast({ title: '已复制扫码内容', icon: 'success' }),
    });
  },

  noop() {},

  async openShareSheet() {
    if (!this.data.id || this.data.isSharedView) {
      return;
    }
    wx.showLoading({ title: '准备分享链接' });
    try {
      const res = await api.createLocationShare(Number(this.data.id));
      wx.hideLoading();
      this.setData({
        activeShareToken: (res && res.token) || '',
        shareVisible: true,
      });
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
      wx.showToast({ title: '已停止外部分享', icon: 'success' });
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: '操作失败，请重试', icon: 'none' });
    }
  },

  onShareAppMessage() {
    const box = this.data.box || {};
    const titleName = box.detailTitle || box.name || this.data.name || '收纳盒';
    const token = this.data.isSharedView ? this.data.shareToken : this.data.activeShareToken;
    const path = token
      ? `/pages/location-detail/index?shareToken=${encodeURIComponent(token)}`
      : '/pages/home/index';
    return {
      title: `看看我的「${titleName}」里装了什么（${this.data.items.length} 件物品）`,
      path,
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
    this.goItemDetail(event);
  },

  goOwnHome() {
    wx.reLaunch({ url: '/pages/home/index' });
  },

  goChild(event) {
    const { id, name, path } = event.currentTarget.dataset;
    wx.redirectTo({
      url: `/pages/location-detail/index?id=${id}&name=${encodeURIComponent(name)}&path=${encodeURIComponent(path)}`,
    });
  },

  goItemDetail(event) {
    wx.navigateTo({ url: `/pages/item-detail/index?id=${event.currentTarget.dataset.id}` });
  },

  goBack() {
    wx.navigateBack({
      fail: () => wx.reLaunch({ url: '/pages/home/index' }),
    });
  },
});

function formatLogCopy(log) {
  const name = log.itemName ? `“${log.itemName}”` : '物品';
  switch (log.action) {
    case 'create':
      return `已添加${name}。`;
    case 'update':
      return `已更新${name}。`;
    case 'move':
      return `已移动${name}。`;
    case 'withdraw':
      return `已取出${name}${Math.abs(Number(log.quantityDelta) || 0)}件。`;
    case 'delete':
      return `已删除${name}。`;
    default:
      return `已操作${name}。`;
  }
}
