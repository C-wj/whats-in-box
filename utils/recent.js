// 最近搜索词，本地存储，最多保留 8 个。
const STORAGE_KEY = 'whatsInBoxRecentSearches';
const MAX_SIZE = 8;

function getRecentSearches() {
  try {
    const list = wx.getStorageSync(STORAGE_KEY);
    return Array.isArray(list) ? list.filter(Boolean) : [];
  } catch (error) {
    return [];
  }
}

function pushRecentSearch(keyword) {
  const value = String(keyword || '').trim();
  if (!value) {
    return getRecentSearches();
  }
  const next = [value].concat(getRecentSearches().filter((item) => item !== value)).slice(0, MAX_SIZE);
  try {
    wx.setStorageSync(STORAGE_KEY, next);
  } catch (error) {
    // 存储失败不影响搜索
  }
  return next;
}

function clearRecentSearches() {
  try {
    wx.removeStorageSync(STORAGE_KEY);
  } catch (error) {
    // ignore
  }
}

module.exports = {
  getRecentSearches,
  pushRecentSearch,
  clearRecentSearches,
};
