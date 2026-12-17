const ENV_HOSTS = {
  // 开发版与体验版默认走测试域名；正式上线前将 release 替换为你的正式 HTTPS 域名
  develop: 'https://test.nfsqydt.ggff.net',
  trial: 'https://test.nfsqydt.ggff.net',
  release: 'https://test.nfsqydt.ggff.net',
};

function resolveEnvVersion() {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getAccountInfoSync === 'function') {
      const info = wx.getAccountInfoSync();
      const env = info && info.miniProgram && info.miniProgram.envVersion;
      if (env && ENV_HOSTS[env]) {
        return env;
      }
    }
  } catch (error) {
    // 非小程序运行环境或基础库不支持时回退 develop
  }
  return 'develop';
}

const envVersion = resolveEnvVersion();
const baseOrigin = ENV_HOSTS[envVersion] || ENV_HOSTS.develop;

module.exports = {
  envVersion,
  apiBaseUrl: `${baseOrigin}/api/v1`,
  uploadBaseUrl: baseOrigin,
  webBaseUrl: baseOrigin,
  useMock: false,
  tokenStorageKey: 'whatsInBoxToken',
  userStorageKey: 'whatsInBoxUser',
  requestTimeout: 12000,
};
