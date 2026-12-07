const api = require('../../utils/api');
const { resolveQrTarget } = require('../../utils/qrcode');

Page({
  data: {
    scanning: false,
    nav: {},
    statusText: '扫描本系统盒子或物品二维码',
  },

  onLoad() {
    this.setData({ nav: getApp().globalData.nav || {} });
  },

  onReady() {
    this.startScan();
  },

  goHome() {
    wx.redirectTo({ url: '/pages/home/index' });
  },

  goSettings() {
    wx.navigateTo({ url: '/pages/settings/index' });
  },

  goLocations() {
    wx.navigateTo({ url: '/pages/locations/index' });
  },

  goManual() {
    wx.navigateTo({ url: '/pages/item-form/index' });
  },

  startScan() {
    this.openScanner(true);
  },

  openScanner(onlyFromCamera) {
    if (this.data.scanning) {
      return;
    }

    this.setData({ scanning: true, statusText: '正在打开相机' });
    wx.scanCode({
      onlyFromCamera,
      scanType: ['qrCode', 'barCode'],
      success: (res) => {
        this.handleScanResult(res.result);
      },
      fail: (error) => {
        const message = error && error.errMsg ? error.errMsg : '';
        if (message.indexOf('cancel') === -1) {
          this.setData({ statusText: '相机不可用，请检查权限后重试' });
          wx.showToast({ title: '无法打开相机', icon: 'none' });
          return;
        }
        this.setData({ statusText: '已取消扫描，点击重新扫描' });
      },
      complete: () => {
        this.setData({ scanning: false });
      },
    });
  },

  async handleScanResult(code) {
    const value = (code || '').trim();
    if (!value) {
      this.setData({ statusText: '未识别到内容，请重新扫描' });
      wx.showToast({ title: '未识别到内容', icon: 'none' });
      return;
    }

    this.setData({ statusText: '已识别，正在定位' });
    const localTarget = resolveQrTarget(value);
    if (localTarget) {
      this.navigateToTarget(localTarget);
      return;
    }

    wx.showLoading({ title: '识别中' });
    try {
      const resolved = await api.resolveScanCode(value);
      wx.hideLoading();
      if (resolved && resolved.target) {
        this.navigateToTarget(resolved.target);
        return;
      }
      this.showUnsupportedCode(value);
    } catch (error) {
      wx.hideLoading();
      this.setData({ statusText: '未识别到系统二维码' });
      this.showUnsupportedCode(value);
    }
  },

  navigateToTarget(target) {
    wx.navigateTo({
      url: target,
      fail: () => {
        this.setData({ statusText: '跳转失败，请重新扫描' });
        wx.showToast({ title: '跳转失败', icon: 'none' });
      },
    });
  },

  showUnsupportedCode(code) {
    wx.showModal({
      title: '未识别到盒子或物品',
      content: '当前只支持扫描本系统生成的盒子或物品二维码。',
      cancelText: '去搜索',
      confirmText: '手动新增',
      success: (res) => {
        if (res.confirm) {
          this.goManual();
          return;
        }
        if (res.cancel) {
          wx.navigateTo({ url: `/pages/search/index?q=${encodeURIComponent(code || '')}` });
        }
      },
    });
  },

  chooseFromAlbum() {
    this.openScanner(false);
  },
});
