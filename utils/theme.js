// V4「暖」设计令牌与展示辅助函数：盒子配色、物品插画 emoji、到期文案。

const TINT_KEYS = ['peach', 'sky', 'sage', 'butter', 'lilac', 'kraft'];

const TINTS = {
  peach: { key: 'peach', soft: '#FBE9DD', body: '#F2C9A8', ink: '#B9623A' },
  sky: { key: 'sky', soft: '#E2EDF2', body: '#C4D9E4', ink: '#4F7A90' },
  sage: { key: 'sage', soft: '#E4EEE2', body: '#C9DCC3', ink: '#557A5A' },
  butter: { key: 'butter', soft: '#FBF3DC', body: '#F1DCA0', ink: '#9A7A22' },
  lilac: { key: 'lilac', soft: '#EFE8F3', body: '#DACBE5', ink: '#7D6491' },
  kraft: { key: 'kraft', soft: '#F3E6D3', body: '#E2BD8E', ink: '#8F6534' },
};

function boxTint(id) {
  const n = Math.abs(Number(id) || 0);
  const key = TINT_KEYS[n % TINT_KEYS.length];
  return Object.assign({}, TINTS[key], { art: `/assets/box/${key}.svg` });
}

const EMOJI_RULES = [
  [/布洛芬|胶囊|药片|片剂|颗粒|感冒|退烧|止痛|药/, '💊'],
  [/创可贴|绷带|纱布/, '🩹'],
  [/碘伏|酒精|棉签|消毒/, '🧪'],
  [/体温|温度计/, '🌡️'],
  [/口罩/, '😷'],
  [/泡腾|维C|维生素/, '🍊'],
  [/数据线|充电线|type-?c|lightning|线材|网线/i, '🔌'],
  [/充电宝|电池|充电器/, '🔋'],
  [/耳机/, '🎧'],
  [/手机|平板|ipad/i, '📱'],
  [/电脑|笔记本|键盘|鼠标/, '💻'],
  [/相机|镜头/, '📷'],
  [/硬盘|u盘|读卡器|存储卡/i, '💾'],
  [/螺丝|扳手|锤|钳|工具|胶带|卷尺/, '🔧'],
  [/灯泡|手电/, '💡'],
  [/羽绒|外套|大衣|夹克/, '🧥'],
  [/围巾|毛线/, '🧣'],
  [/袜/, '🧦'],
  [/手套/, '🧤'],
  [/帽/, '🧢'],
  [/鞋/, '👟'],
  [/衣|裤|裙|t恤|衬衫/i, '👕'],
  [/被|枕|床单|床品/, '🛏️'],
  [/面膜|精华|乳液|面霜|护肤|防晒|洗面|爽肤/, '🧴'],
  [/口红|粉底|眼影|化妆/, '💄'],
  [/牙刷|牙膏/, '🪥'],
  [/纸巾|卫生纸|抽纸/, '🧻'],
  [/牛奶|奶片|奶粉|酸奶/, '🥛'],
  [/零食|饼干|薯片/, '🍪'],
  [/糖|巧克力/, '🍫'],
  [/茶/, '🍵'],
  [/咖啡/, '☕'],
  [/米|面条|挂面/, '🍚'],
  [/罐头/, '🥫'],
  [/护照|身份证|证件|驾照|户口/, '🪪'],
  [/钥匙/, '🔑'],
  [/书|笔记本|手账/, '📚'],
  [/笔/, '🖊️'],
  [/玩具|积木|手办|娃/, '🧸'],
  [/球|拍|运动/, '🏸'],
  [/帐篷|露营|睡袋/, '⛺'],
  [/礼物|礼盒/, '🎁'],
  [/猫|狗|宠物/, '🐾'],
];

const TAG_EMOJI = [
  [/药/, '💊'],
  [/数码|电子|线材/, '🔌'],
  [/衣|服/, '👕'],
  [/护肤|美妆/, '🧴'],
  [/食|零食|囤货/, '🍪'],
  [/工具/, '🔧'],
  [/证件/, '🪪'],
];

function itemEmoji(item) {
  const name = String((item && item.name) || '');
  for (let i = 0; i < EMOJI_RULES.length; i += 1) {
    if (EMOJI_RULES[i][0].test(name)) {
      return EMOJI_RULES[i][1];
    }
  }
  const tags = ((item && item.tags) || []).join(' ');
  for (let i = 0; i < TAG_EMOJI.length; i += 1) {
    if (TAG_EMOJI[i][0].test(tags)) {
      return TAG_EMOJI[i][1];
    }
  }
  return '📦';
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function daysUntil(value) {
  if (!value) {
    return null;
  }
  const raw = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00`) : new Date(raw);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return Math.round((startOfDay(date) - startOfDay(new Date())) / (24 * 60 * 60 * 1000));
}

// level: over（已过期）/ warn（7 天内）/ soon（30 天内）/ ok（更久）
function expiryInfo(value) {
  const days = daysUntil(value);
  if (days === null) {
    return null;
  }
  if (days < 0) {
    return { days, level: 'over', label: `过期 ${Math.abs(days)} 天` };
  }
  if (days === 0) {
    return { days, level: 'over', label: '今天到期' };
  }
  if (days <= 7) {
    return { days, level: 'warn', label: `还有 ${days} 天` };
  }
  if (days <= 30) {
    return { days, level: 'soon', label: `还有 ${days} 天` };
  }
  const raw = String(value).slice(0, 7);
  return { days, level: 'ok', label: `${raw} 到期` };
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) {
    return '夜深了';
  }
  if (hour < 11) {
    return '早上好';
  }
  if (hour < 13) {
    return '中午好';
  }
  if (hour < 18) {
    return '下午好';
  }
  return '晚上好';
}

module.exports = {
  TINTS,
  TINT_KEYS,
  boxTint,
  itemEmoji,
  daysUntil,
  expiryInfo,
  greeting,
};
