const api = require('../../utils/api');
const { unwrapList } = require('../../utils/format');

Page({
  data: {
    nav: {},
    tags: [],
    loading: false,
    editingName: '',
    newName: '',
  },

  onLoad() {
    this.setData({ nav: getApp().globalData.nav || {} });
  },

  onShow() {
    this.loadTags();
  },

  async loadTags() {
    this.setData({ loading: true });
    try {
      const payload = await api.listTags();
      this.setData({
        tags: unwrapList(payload, ['tags', 'data']),
        loading: false,
      });
    } catch (error) {
      this.setData({ tags: [], loading: false });
      wx.showToast({ title: '标签加载失败', icon: 'none' });
    }
  },

  startRename(event) {
    const name = event.currentTarget.dataset.name || '';
    this.setData({ editingName: name, newName: name });
  },

  onNewNameInput(event) {
    this.setData({ newName: event.detail.value });
  },

  cancelRename() {
    this.setData({ editingName: '', newName: '' });
  },

  async saveRename() {
    const oldName = this.data.editingName;
    const newName = (this.data.newName || '').trim();
    if (!oldName || !newName) {
      wx.showToast({ title: '请输入标签名', icon: 'none' });
      return;
    }
    try {
      await api.renameTag(oldName, newName);
      wx.showToast({ title: '已更新标签', icon: 'success' });
      this.cancelRename();
      this.loadTags();
    } catch (error) {
      wx.showToast({ title: '标签更新失败', icon: 'none' });
    }
  },

  deleteTag(event) {
    const name = event.currentTarget.dataset.name || '';
    if (!name) {
      return;
    }
    wx.showModal({
      title: '删除标签',
      content: `确认从所有盒子和物品中移除“${name}”？`,
      confirmText: '删除',
      confirmColor: '#ba1a1a',
      success: async (res) => {
        if (!res.confirm) {
          return;
        }
        try {
          await api.deleteTag(name);
          wx.showToast({ title: '已删除标签', icon: 'success' });
          this.loadTags();
        } catch (error) {
          wx.showToast({ title: '标签删除失败', icon: 'none' });
        }
      },
    });
  },

  goBack() {
    wx.navigateBack();
  },
});
