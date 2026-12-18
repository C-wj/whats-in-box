const api = require('../../utils/api');
const { normalizeItem, unwrapList } = require('../../utils/format');
const { isInside, normalizeLocationPayload } = require('../../utils/boxes');
const { TINTS, TINT_KEYS, expiryInfo } = require('../../utils/theme');

function roomOf(location) {
  if (location.type === 'room') {
    return location.name;
  }
  return location.roomName || '其他';
}

Page({
  data: {
    nav: {},
    loading: true,
    rooms: [],
    activeRoomId: 0,
    allBoxes: [],
    boxes: [],
    totalItems: 0,
    boxCount: 0,
    roomCount: 0,
    distribution: [],
  },

  onLoad() {
    this.setData({ nav: getApp().globalData.nav || {} });
  },

  onShow() {
    this.load();
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  async load() {
    try {
      await getApp().ensureLogin();
      const [locationPayload, itemPayload] = await Promise.all([api.listLocations(), api.listItems()]);
      const { all, boxes, rooms, byId } = normalizeLocationPayload(locationPayload);
      const items = unwrapList(itemPayload, ['items', 'data']).map(normalizeItem);

      const dueByLocation = {};
      items.forEach((item) => {
        const info = expiryInfo(item.expireAt);
        if (info && info.days <= 30) {
          const key = Number(item.locationId);
          dueByLocation[key] = (dueByLocation[key] || 0) + 1;
        }
      });

      const decoratedBoxes = boxes
        .map((box) => Object.assign({}, box, { dueCount: dueByLocation[Number(box.id)] || 0 }))
        .sort((a, b) => b.updatedTs - a.updatedTs);

      const roomTotals = {};
      let totalItems = 0;
      all.forEach((location) => {
        if (!location.itemCount) {
          return;
        }
        totalItems += location.itemCount;
        const name = roomOf(location);
        roomTotals[name] = (roomTotals[name] || 0) + location.itemCount;
      });
      const distribution = Object.keys(roomTotals)
        .map((name, index) => ({
          name,
          value: roomTotals[name],
          color: TINTS[TINT_KEYS[index % TINT_KEYS.length]].body,
        }))
        .sort((a, b) => b.value - a.value);

      this.byId = byId;
      this.setData({
        loading: false,
        rooms: [{ id: 0, name: '全部' }].concat(rooms.map((room) => ({ id: room.id, name: room.name }))),
        allBoxes: decoratedBoxes,
        totalItems,
        boxCount: boxes.length,
        roomCount: rooms.length,
        distribution,
      });
      this.applyRoom(this.data.activeRoomId);
    } catch (error) {
      this.setData({ loading: false });
      wx.showToast({ title: '网络不太好，稍后再试', icon: 'none' });
    }
  },

  onRoomTap(event) {
    this.applyRoom(Number(event.currentTarget.dataset.id) || 0);
  },

  applyRoom(roomId) {
    const exists = !roomId || this.data.rooms.some((room) => Number(room.id) === Number(roomId));
    const activeRoomId = exists ? roomId : 0;
    const boxes = activeRoomId
      ? this.data.allBoxes.filter((box) => isInside(box, activeRoomId, this.byId || {}))
      : this.data.allBoxes;
    this.setData({ activeRoomId, boxes });
  },

  goBox(event) {
    const { id, name, path } = event.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/location-detail/index?id=${id}&name=${encodeURIComponent(name || '')}&path=${encodeURIComponent(path || '')}`,
    });
  },

  goNewBox() {
    wx.navigateTo({ url: '/pages/item-form/index?mode=box' });
  },

  goManage() {
    wx.navigateTo({ url: '/pages/locations/index' });
  },
});
