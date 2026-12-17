const api = require('../../utils/api');
const { buildAssetUrl, flattenLocations, formatDate, normalizeItem, unwrapList } = require('../../utils/format');

const typeLabels = {
  home: '家',
  room: '房间',
  cabinet: '柜子',
  box: '箱子',
  drawer: '抽屉',
};

const fixedFilters = [
  { type: 'all', label: '全部', locationId: null, key: 'all' },
  { type: 'recent', label: '最近添加', locationId: null, key: 'recent' },
];

const defaultStarterTemplates = [
  {
    id: 'home-basic',
    name: '居家基础收纳',
    description: '客厅药箱、常用工具盒、卧室换季箱、书房数码线材盒',
  },
  {
    id: 'moving',
    name: '租房搬家装箱',
    description: '1～3 号搬家纸箱 + 随身重要证件袋，贴码搬家不翻箱',
  },
  {
    id: 'medicine-beauty',
    name: '药箱与囤货防过期',
    description: '常备药箱、护肤美妆囤货盒、常温食品囤货箱',
  },
];

function normalizeHomeFilters(payload) {
  const roomFilters = unwrapList(payload, ['filters', 'data'])
    .map((filter) => {
      const type = filter.type === 'room' ? 'room' : '';
      const locationId = filter.locationId === undefined ? filter.location_id : filter.locationId;
      return {
        type,
        label: filter.label || filter.name || '房间',
        locationId: type === 'room' ? Number(locationId) || null : null,
        key: `room-${Number(locationId) || ''}`,
      };
    })
    .filter((filter) => filter.type === 'room' && filter.locationId);

  return fixedFilters.concat(roomFilters);
}

function buildLocationMap(locations) {
  return (locations || []).reduce((acc, location) => {
    acc[Number(location.id)] = location;
    return acc;
  }, {});
}

function isInsideLocation(location, ancestorId, byId) {
  let current = location;
  while (current) {
    if (Number(current.id) === Number(ancestorId)) {
      return true;
    }
    current = byId[Number(current.parentId)];
  }
  return false;
}

Page({
  data: {
    query: '',
    activeFilterKey: 'all',
    activeFilterLabel: '全部收纳盒',
    filters: fixedFilters,
    allBoxCards: [],
    boxCards: [],
    allRecentItems: [],
    isRecentMode: false,
    locations: [],
    recentItems: [],
    stats: {
      boxCount: 0,
      itemCount: 0,
      locationCount: 0,
    },
    starterTemplates: defaultStarterTemplates,
    applyingTemplateId: '',
    nav: {},
  },

  onLoad() {
    this.setData({ nav: getApp().globalData.nav || {} });
  },

  onShow() {
    this.loadDashboard();
  },

  async loadDashboard() {
    const app = getApp();
    try {
      await app.ensureLogin();
      const [locationPayload, itemPayload, filterPayload] = await Promise.all([
        api.listLocations(),
        api.listItems(),
        api.homeFilters(),
      ]);

      const tree = unwrapList(locationPayload, ['locations', 'data']);
      const flatLocations = flattenLocations(tree).map((location) =>
        Object.assign({}, location, {
          typeLabel: typeLabels[location.type] || '位置',
          initial: (location.name || '盒').slice(0, 1),
          coverUrl: buildAssetUrl(location.coverUrl || location.imageUrl || ''),
          updatedLabel: location.updatedLabel || formatDate(location.updatedAt || location.updated_at || location.createdAt || location.created_at),
        }),
      );
      const boxCards = flatLocations.filter((location) => location.type === 'box');
      const allBoxCards = boxCards;

      const items = unwrapList(itemPayload, ['items', 'data']).map(normalizeItem);
      const filters = normalizeHomeFilters(filterPayload);
      const activeFilterKey = filters.some((filter) => filter.key === this.data.activeFilterKey) ? this.data.activeFilterKey : 'all';

      this.setData({
        filters,
        activeFilterKey,
        allBoxCards,
        allRecentItems: items,
        locations: flatLocations,
        stats: {
          boxCount: allBoxCards.length,
          itemCount: items.length,
          locationCount: flatLocations.length,
        },
      });
      this.applyFilter(activeFilterKey);
    } catch (error) {
      this.setData({ allBoxCards: [], boxCards: [], allRecentItems: [], locations: [], recentItems: [], stats: { boxCount: 0, itemCount: 0, locationCount: 0 } });
      wx.showToast({ title: '后端接口不可用', icon: 'none' });
    }
  },

  onQueryInput(event) {
    this.setData({ query: event.detail.value });
  },

  onSearchConfirm(event) {
    const q = event.detail.value || this.data.query;
    wx.navigateTo({ url: `/pages/search/index?q=${encodeURIComponent(q)}` });
  },

  goSearch() {
    wx.navigateTo({ url: `/pages/search/index?q=${encodeURIComponent(this.data.query)}` });
  },

  onFilterTap(event) {
    this.applyFilter(event.currentTarget.dataset.key);
  },

  applyFilter(filterKey) {
    const activeFilterKey = filterKey || 'all';
    const filter = this.data.filters.find((item) => item.key === activeFilterKey) || this.data.filters[0];
    const byId = buildLocationMap(this.data.locations);
    const isRecentMode = filter && filter.type === 'recent';
    const isAll = !filter || filter.type === 'all';
    let boxCards = [];
    let recentItems = [];

    if (isRecentMode) {
      recentItems = this.data.allRecentItems;
    } else if (isAll) {
      boxCards = this.data.allBoxCards;
    } else {
      boxCards = this.data.allBoxCards.filter((location) => isInsideLocation(location, filter.locationId, byId));
    }

    this.setData({
      activeFilterKey: filter ? filter.key : 'all',
      activeFilterLabel: !filter || filter.type === 'all' ? '全部收纳盒' : `${filter.label}的盒子`,
      boxCards,
      isRecentMode,
      recentItems: recentItems.slice(0, 20),
    });
  },

  noop() {},

  goReminders() {
    wx.navigateTo({ url: '/pages/reminders/index?status=upcoming' });
  },

  goNewItem() {
    wx.showActionSheet({
      itemList: ['AI 拍照 / 一句话录入', '新建收纳盒', '手动添加物品', '扫码找盒 / 扫条码'],
      success: (res) => {
        if (res.tapIndex === 0) {
          wx.navigateTo({ url: '/pages/ai-intake/index' });
          return;
        }
        if (res.tapIndex === 1) {
          wx.navigateTo({ url: '/pages/item-form/index?mode=box' });
          return;
        }
        if (res.tapIndex === 2) {
          wx.navigateTo({ url: '/pages/item-form/index' });
          return;
        }
        if (res.tapIndex === 3) {
          wx.navigateTo({ url: '/pages/scan/index' });
        }
      },
    });
  },

  async applyStarterTemplate(event) {
    const templateId = event.currentTarget.dataset.id;
    const templateName = event.currentTarget.dataset.name || '常用模板';
    if (!templateId || this.data.applyingTemplateId) {
      return;
    }

    this.setData({ applyingTemplateId: templateId });
    wx.showLoading({ title: '正在生成' });
    try {
      const result = await api.applyOnboardingTemplate(templateId);
      wx.hideLoading();
      const created = (result && result.createdCount) || 0;
      wx.showToast({ title: created > 0 ? `已生成${templateName}` : '模板已存在', icon: 'success' });
      await this.loadDashboard();
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: '模板生成失败，请稍后重试', icon: 'none' });
    } finally {
      this.setData({ applyingTemplateId: '' });
    }
  },

  goLocations() {
    wx.navigateTo({ url: '/pages/locations/index' });
  },

  goScan() {
    wx.navigateTo({ url: '/pages/scan/index' });
  },

  goSettings() {
    wx.navigateTo({ url: '/pages/settings/index' });
  },

  goLocationDetail(event) {
    const { id, name, path } = event.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/location-detail/index?id=${id}&name=${encodeURIComponent(name)}&path=${encodeURIComponent(path)}`,
    });
  },

  goItemDetail(event) {
    wx.navigateTo({ url: `/pages/item-detail/index?id=${event.currentTarget.dataset.id}` });
  },
});
