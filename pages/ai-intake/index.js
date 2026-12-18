const api = require('../../utils/api');
const { buildAssetUrl } = require('../../utils/format');
const { normalizeLocationPayload } = require('../../utils/boxes');
const { itemEmoji } = require('../../utils/theme');

const samplePrompts = [
  '两盒布洛芬和一盒创可贴放进药箱，布洛芬明年五月过期',
  '数码盒里有 2 根 Type-C 线、1 个读卡器、1 个充电宝',
  '换季箱收进 2 件羽绒服和 3 条围巾',
];

function locationLabel(loc) {
  return [loc.crumb, loc.name].filter(Boolean).join(' › ');
}

function parseTags(value) {
  return String(value || '')
    .split(/[,，]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

Page({
  data: {
    nav: {},
    subnavStyle: '',
    contentStyle: '',
    mode: 'text',
    inputText: '',
    photoUrl: '',
    photoImageId: 0,
    attachPhotoToItems: false,
    samplePrompts,
    quotaLoaded: false,
    quota: {
      enabled: false,
      textEnabled: false,
      visionEnabled: false,
      monthlyLimit: 20,
      usedThisMonth: 0,
      remaining: 0,
      textModel: '',
      visionModel: '',
    },
    locations: [],
    locationNames: [],
    locationIndex: 0,
    selectedLocation: {},
    suggestedBoxName: '',
    draftItems: [],
    selectedCount: 0,
    parsing: false,
    submitting: false,
  },

  async onLoad(options) {
    const mode = options && options.mode === 'vision' ? 'vision' : 'text';
    const nav = getApp().globalData.nav || {};
    this.setData({
      nav,
      subnavStyle: nav.subTopbarStyle || '',
      contentStyle: `padding-top:${(nav.height || 88) + 12}px;`,
      mode,
      inputText: options && options.hint ? decodeURIComponent(options.hint) : '',
    });
    await Promise.all([
      this.loadLocations(options && options.locationId),
      this.loadQuota(),
    ]);
  },

  onShow() {
    if (!this.data.locations.length) {
      this.loadLocations();
    }
  },

  async loadQuota() {
    try {
      const quota = await api.getAIQuota();
      this.setData({
        quotaLoaded: true,
        quota: Object.assign({}, this.data.quota, quota || {}),
      });
    } catch (error) {
      this.setData({ quotaLoaded: true });
    }
  },

  async loadLocations(defaultLocationId) {
    try {
      const payload = await api.listLocations();
      const allLocations = normalizeLocationPayload(payload).all.filter((loc) => loc.type !== 'home');
      const boxesFirst = allLocations
        .filter((loc) => loc.type === 'box')
        .concat(allLocations.filter((loc) => loc.type !== 'box'));
      const targetId = Number(defaultLocationId) || 0;
      const idx = targetId
        ? Math.max(0, boxesFirst.findIndex((loc) => Number(loc.id) === targetId))
        : 0;
      this.setData({
        locations: boxesFirst,
        locationNames: boxesFirst.map(locationLabel),
        locationIndex: idx,
        selectedLocation: boxesFirst[idx] || {},
      });
    } catch (error) {
      this.setData({ locations: [], locationNames: [], locationIndex: 0, selectedLocation: {} });
    }
  },

  switchMode(event) {
    const mode = event.currentTarget.dataset.mode;
    if ((mode !== 'text' && mode !== 'vision') || this.data.draftItems.length) {
      return;
    }
    this.setData({ mode });
  },

  onTextInput(event) {
    this.setData({ inputText: event.detail.value });
  },

  fillSample(event) {
    this.setData({ inputText: event.currentTarget.dataset.text || '' });
  },

  onLocationChange(event) {
    const locationIndex = Number(event.detail.value);
    const selectedLocation = this.data.locations[locationIndex] || {};
    this.setData({ locationIndex, selectedLocation });
  },

  onAttachPhotoChange(event) {
    this.setData({ attachPhotoToItems: Boolean(event.detail.value) });
  },

  choosePhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'],
      sizeType: ['compressed'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (!file) {
          return;
        }
        wx.showLoading({ title: '上传图片中' });
        try {
          const uploaded = await api.uploadImage(file.tempFilePath, 'item_image');
          const id = uploaded && (uploaded.id || (uploaded.data && uploaded.data.id));
          const rawUrl = uploaded && (uploaded.url || (uploaded.data && uploaded.data.url));
          wx.hideLoading();
          this.setData({
            photoImageId: Number(id) || 0,
            photoUrl: buildAssetUrl(rawUrl) || file.tempFilePath,
          });
        } catch (error) {
          wx.hideLoading();
          wx.showToast({ title: '图片上传失败', icon: 'none' });
        }
      },
    });
  },

  async runParse() {
    if (this.data.parsing) {
      return;
    }
    const mode = this.data.mode;
    const text = (this.data.inputText || '').trim();
    if (mode === 'text' && !text) {
      wx.showToast({ title: '请先输入要录入的内容', icon: 'none' });
      return;
    }
    if (mode === 'vision' && !this.data.photoImageId) {
      wx.showToast({ title: '请先拍摄或选择一张照片', icon: 'none' });
      return;
    }

    this.setData({ parsing: true });
    wx.showLoading({ title: 'AI 识别中...' });
    try {
      const result = await api.parseAI({
        mode,
        text,
        imageId: mode === 'vision' ? this.data.photoImageId : 0,
        preferredLocationId: Number(this.data.selectedLocation.id) || 0,
      });
      wx.hideLoading();

      const items = ((result && result.items) || []).map((item, idx) => ({
        uid: `draft-${Date.now()}-${idx}`,
        selected: true,
        emoji: itemEmoji(item),
        name: item.name || '',
        quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
        tagsText: Array.isArray(item.tags) ? item.tags.join('，') : '',
        note: item.note || '',
        expireAt: item.expireAt || '',
      }));

      let nextLocationIndex = this.data.locationIndex;
      let nextSelectedLocation = this.data.selectedLocation;
      if (result && result.suggestedLocationId) {
        const foundIdx = this.data.locations.findIndex(
          (loc) => Number(loc.id) === Number(result.suggestedLocationId),
        );
        if (foundIdx >= 0) {
          nextLocationIndex = foundIdx;
          nextSelectedLocation = this.data.locations[foundIdx];
        }
      }

      this.setData({
        draftItems: items,
        selectedCount: items.length,
        suggestedBoxName: (result && result.suggestedBoxName) || '',
        locationIndex: nextLocationIndex,
        selectedLocation: nextSelectedLocation,
        quota: result && result.quota ? Object.assign({}, this.data.quota, result.quota) : this.data.quota,
      });

      if (!items.length) {
        wx.showToast({ title: '未识别到明确物品，请补充描述重试', icon: 'none' });
      }
    } catch (error) {
      wx.hideLoading();
      wx.showToast({
        title: (error && error.message) || 'AI 识别失败，请稍后重试',
        icon: 'none',
      });
    } finally {
      this.setData({ parsing: false });
    }
  },

  recountSelected(draftItems) {
    return (draftItems || []).filter((item) => item.selected && String(item.name || '').trim()).length;
  },

  toggleItem(event) {
    const idx = Number(event.currentTarget.dataset.index);
    const list = this.data.draftItems.slice();
    if (!list[idx]) {
      return;
    }
    list[idx] = Object.assign({}, list[idx], { selected: !list[idx].selected });
    this.setData({ draftItems: list, selectedCount: this.recountSelected(list) });
  },

  toggleSelectAll() {
    const allSelected = this.data.selectedCount === this.data.draftItems.length;
    const list = this.data.draftItems.map((item) => Object.assign({}, item, { selected: !allSelected }));
    this.setData({ draftItems: list, selectedCount: this.recountSelected(list) });
  },

  onDraftNameInput(event) {
    const idx = Number(event.currentTarget.dataset.index);
    const list = this.data.draftItems.slice();
    if (!list[idx]) {
      return;
    }
    list[idx] = Object.assign({}, list[idx], { name: event.detail.value, emoji: itemEmoji({ name: event.detail.value }) });
    this.setData({ draftItems: list, selectedCount: this.recountSelected(list) });
  },

  addBlankDraft() {
    const list = this.data.draftItems.concat([{
      uid: `draft-${Date.now()}-manual`,
      selected: true,
      emoji: '📦',
      name: '',
      quantity: 1,
      tagsText: '',
      note: '',
      expireAt: '',
    }]);
    this.setData({ draftItems: list, selectedCount: this.recountSelected(list) });
  },

  resetDraft() {
    this.setData({ draftItems: [], selectedCount: 0, suggestedBoxName: '' });
    if (this.data.mode === 'vision') {
      this.choosePhoto();
    }
  },

  stepQty(event) {
    const idx = Number(event.currentTarget.dataset.index);
    const delta = Number(event.currentTarget.dataset.delta) || 0;
    const list = this.data.draftItems.slice();
    if (!list[idx]) {
      return;
    }
    const nextQty = Math.max(1, (Number(list[idx].quantity) || 1) + delta);
    list[idx] = Object.assign({}, list[idx], { quantity: nextQty });
    this.setData({ draftItems: list });
  },

  onDraftTagsInput(event) {
    const idx = Number(event.currentTarget.dataset.index);
    const list = this.data.draftItems.slice();
    if (!list[idx]) {
      return;
    }
    list[idx] = Object.assign({}, list[idx], { tagsText: event.detail.value });
    this.setData({ draftItems: list });
  },

  onDraftExpireChange(event) {
    const idx = Number(event.currentTarget.dataset.index);
    const list = this.data.draftItems.slice();
    if (!list[idx]) {
      return;
    }
    list[idx] = Object.assign({}, list[idx], { expireAt: event.detail.value });
    this.setData({ draftItems: list });
  },

  onDraftNoteInput(event) {
    const idx = Number(event.currentTarget.dataset.index);
    const list = this.data.draftItems.slice();
    if (!list[idx]) {
      return;
    }
    list[idx] = Object.assign({}, list[idx], { note: event.detail.value });
    this.setData({ draftItems: list });
  },

  async confirmBatchCreate() {
    if (this.data.submitting) {
      return;
    }
    const locationId = Number(this.data.selectedLocation.id);
    if (!locationId) {
      wx.showToast({ title: '请先选择存入的收纳盒', icon: 'none' });
      return;
    }

    const chosen = this.data.draftItems
      .filter((item) => item.selected && String(item.name || '').trim())
      .map((item) => {
        const entry = {
          name: String(item.name).trim(),
          quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
          tags: parseTags(item.tagsText),
          note: String(item.note || '').trim(),
          expireAt: item.expireAt || null,
        };
        if (this.data.mode === 'vision' && this.data.attachPhotoToItems && this.data.photoImageId) {
          entry.imageIds = [this.data.photoImageId];
        }
        return entry;
      });

    if (!chosen.length) {
      wx.showToast({ title: '请至少勾选 1 件物品', icon: 'none' });
      return;
    }

    this.setData({ submitting: true });
    wx.showLoading({ title: '正在批量入库' });
    try {
      const result = await api.batchCreateItems(locationId, chosen);
      wx.hideLoading();
      const count = (result && result.createdCount) || chosen.length;
      wx.showToast({ title: `放好了 ${count} 件`, icon: 'success' });
      setTimeout(() => {
        wx.redirectTo({
          url: `/pages/location-detail/index?id=${locationId}&name=${encodeURIComponent(this.data.selectedLocation.name || '')}&path=${encodeURIComponent(this.data.selectedLocation.crumb || '')}`,
        });
      }, 450);
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: (error && error.message) || '入库失败，请重试', icon: 'none' });
    } finally {
      this.setData({ submitting: false });
    }
  },

  goCreateBox() {
    wx.navigateTo({ url: '/pages/item-form/index?mode=box' });
  },

  goManual() {
    wx.redirectTo({ url: '/pages/item-form/index' });
  },

  goBack() {
    wx.navigateBack({
      fail: () => wx.redirectTo({ url: '/pages/home/index' }),
    });
  },
});
