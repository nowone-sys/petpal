/* 宠物模型与照片分析：体素模板 + 配色提取（纯前端，无外部 AI 依赖） */

const KEY = (x, y, z) => `${x},${y},${z}`

export const SPECIES = [
  { key: 'cat', label: '猫猫' },
  { key: 'dog', label: '狗狗' },
  { key: 'bunny', label: '兔兔' },
]

export const SPECIES_LABEL = Object.fromEntries(SPECIES.map((s) => [s.key, s.label]))

export const DEFAULT_PALETTE = ['#c9b6ff', '#8f7bff', '#efe9ff', '#ff9db5']

export const BASE_PETS = [
  {
    key: 'mochi',
    species: 'cat',
    name: '麻薯',
    title: '橘子猫',
    palette: ['#f2c14e', '#ffdf9e', '#fff2d0', '#ff9db5'],
    intro: '一只爱晒太阳的橘子猫，呼噜声像小马达。',
  },
  {
    key: 'cocoa',
    species: 'dog',
    name: '可可',
    title: '奶茶犬',
    palette: ['#a9714b', '#e2b48c', '#f7e3cd', '#ff9db5'],
    intro: '摇尾巴频率与见到你的次数成正比。',
  },
  {
    key: 'sakura',
    species: 'bunny',
    name: '樱樱',
    title: '樱花兔',
    palette: ['#f2a9bd', '#ffdfe9', '#fff6f9', '#ff9db5'],
    intro: '安静、好奇，喜欢用鼻子碰你的指尖。',
  },
  {
    key: 'nebula',
    species: 'cat',
    name: '夜夜',
    title: '星云猫',
    palette: ['#7c83ff', '#b6bbff', '#e9eaff', '#ff9db5'],
    intro: '从星屑里醒来，尾巴会掉下微小光点。',
  },
  {
    // 示例款：领养时直接按预设等级发放经验（Lv.8 满级 + 1 颗亲密度星星），
    // 8 个待机动作全部解锁，并附带 7 天示例陪伴记录，用来演示满级状态与成就墙。
    key: 'manman',
    species: 'cat',
    name: '小满',
    title: '满级示例款',
    palette: ['#8b6cff', '#5ee7e0', '#efe9ff', '#ff9db5'],
    intro: '满级示例：领养后直接是 Lv.8「心意相通」+ 1 颗亲密度星星，全部动作已解锁，还附带 7 天示例陪伴记录。',
    level: 8,
    stars: 1,
    // 星星之外再多给 260 点经验，让「距下一颗星」的进度条停在 52%，演示进度条不是空的
    expBonus: 260,
    demo: true,
  },
]

/* ---------- 随机数与颜色工具 ---------- */

export function mulberry32(seed) {
  let a = seed >>> 0
  return function rng() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

function hexToRgb(hex) {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

function rgbToHex(r, g, b) {
  const to = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

export function mixHex(hex, target, amount) {
  const a = hexToRgb(hex)
  const b = hexToRgb(target)
  return rgbToHex(
    a.r + (b.r - a.r) * amount,
    a.g + (b.g - a.g) * amount,
    a.b + (b.b - a.b) * amount
  )
}

export function lighten(hex, amount) {
  return mixHex(hex, '#ffffff', amount)
}

export function darken(hex, amount) {
  return mixHex(hex, '#000000', amount)
}

function colorDistance(c1, c2) {
  const a = hexToRgb(c1)
  const b = hexToRgb(c2)
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2)
}

function luminance(r, g, b) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

/* ---------- 体素模板 ---------- */

function box(map, x0, x1, y0, y1, z0, z1, part) {
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        map.set(KEY(x, y, z), part)
      }
    }
  }
}

function dots(map, part, points) {
  points.forEach(([x, y, z]) => map.set(KEY(x, y, z), part))
}

function buildCat() {
  const m = new Map()
  box(m, -2, 2, 0, 4, -3, 2, 'body') // 身体
  box(m, -1, 1, 0, 3, 2, 2, 'belly') // 胸口
  box(m, -3, 3, 5, 9, -2, 3, 'body') // 头
  box(m, -1, 1, 5, 6, 4, 4, 'belly') // 口鼻
  dots(m, 'nose', [[0, 6, 4]])
  dots(m, 'eye', [
    [-2, 8, 4],
    [2, 8, 4],
  ])
  box(m, -3, -2, 9, 12, 0, 2, 'accent') // 左耳
  box(m, 2, 3, 9, 12, 0, 2, 'accent') // 右耳
  dots(m, 'belly', [
    [-2, 10, 2],
    [2, 10, 2],
  ])
  box(m, -2, -1, -2, -1, -1, 1, 'body') // 前腿
  box(m, 1, 2, -2, -1, -1, 1, 'body') // 后腿
  dots(m, 'accent', [
    [-2, -2, 1],
    [-1, -2, 1],
    [1, -2, 1],
    [2, -2, 1],
  ])
  dots(m, 'accent', [
    [3, 1, -1],
    [4, 2, -1],
    [4, 3, -1],
    [4, 4, -1],
  ]) // 尾巴
  return m
}

function buildDog() {
  const m = new Map()
  box(m, -2, 2, 0, 4, -3, 2, 'body')
  box(m, -1, 1, 0, 3, 2, 2, 'belly')
  box(m, -3, 3, 5, 9, -2, 3, 'body') // 头
  box(m, -1, 1, 4, 5, 4, 4, 'belly') // 嘴筒
  dots(m, 'nose', [[0, 5, 4]])
  dots(m, 'eye', [
    [-2, 7, 4],
    [2, 7, 4],
  ])
  box(m, -4, -3, 5, 8, 0, 2, 'accent') // 垂耳
  box(m, 3, 4, 5, 8, 0, 2, 'accent')
  box(m, -2, 2, 4, 4, 3, 3, 'accent') // 项圈
  box(m, -2, -1, -2, -1, -1, 1, 'body')
  box(m, 1, 2, -2, -1, -1, 1, 'body')
  dots(m, 'belly', [
    [-2, -2, 1],
    [-1, -2, 1],
    [1, -2, 1],
    [2, -2, 1],
  ])
  dots(m, 'accent', [
    [3, 3, -1],
    [4, 4, -1],
    [4, 5, -1],
    [4, 6, -1],
  ])
  return m
}

function buildBunny() {
  const m = new Map()
  box(m, -2, 2, 0, 4, -3, 2, 'body')
  box(m, -1, 1, 0, 3, 2, 2, 'belly')
  box(m, -3, 3, 5, 8, -2, 3, 'body')
  box(m, -1, 1, 5, 5, 4, 4, 'belly')
  dots(m, 'nose', [[0, 6, 4]])
  dots(m, 'eye', [
    [-2, 7, 4],
    [2, 7, 4],
  ])
  box(m, -2, -1, 8, 14, 0, 1, 'accent') // 长耳
  box(m, 1, 2, 8, 14, 0, 1, 'accent')
  box(m, -2, -2, 10, 12, 2, 2, 'nose') // 内耳
  box(m, 2, 2, 10, 12, 2, 2, 'nose')
  box(m, -2, -1, -2, -1, -1, 1, 'body')
  box(m, 1, 2, -2, -1, -1, 1, 'body')
  dots(m, 'belly', [
    [-2, -2, 1],
    [-1, -2, 1],
    [1, -2, 1],
    [2, -2, 1],
  ])
  dots(m, 'accent', [
    [3, 1, -2],
    [4, 1, -1],
    [4, 2, -1],
  ])
  return m
}

const BUILDERS = { cat: buildCat, dog: buildDog, bunny: buildBunny }

/**
 * 根据物种 / 照片图案生成体素模型。
 * 返回完整实体集合（solid）与只保留表面的体素列表（surface）。
 * pet.pattern 为 8x8 的亮度矩阵（0~1），用于把照片纹理映射成宠物身上的斑纹。
 */
export function buildVoxelModel(pet) {
  const builder = BUILDERS[pet.species] || buildCat
  const map = builder()
  const pattern = Array.isArray(pet.pattern) && pet.pattern.length >= 64 ? pet.pattern : null

  if (pattern) {
    // 计算包围盒，把体素坐标映射到 8x8 图案网格
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const key of map.keys()) {
      const [x, y] = key.split(',').map(Number)
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
    const w = Math.max(1, maxX - minX)
    const h = Math.max(1, maxY - minY)
    for (const [key, part] of map.entries()) {
      if (part !== 'body') continue
      const [x, y] = key.split(',').map(Number)
      const gx = clamp(Math.round(((x - minX) / w) * 7), 0, 7)
      const gy = clamp(Math.round(((maxY - y) / h) * 7), 0, 7)
      if (pattern[gy * 8 + gx] > 0.62) map.set(key, 'accent')
    }
  }

  // 只保留表面体素：内部体素在粒子/像素视角中都不可见，剔除后轮廓更清晰
  const surface = []
  for (const [key, part] of map.entries()) {
    const [x, y, z] = key.split(',').map(Number)
    const exposed =
      !map.has(KEY(x + 1, y, z)) ||
      !map.has(KEY(x - 1, y, z)) ||
      !map.has(KEY(x, y + 1, z)) ||
      !map.has(KEY(x, y - 1, z)) ||
      !map.has(KEY(x, y, z + 1)) ||
      !map.has(KEY(x, y, z - 1))
    if (exposed) surface.push({ x, y, z, part })
  }
  return { solid: map, surface }
}

export function buildVoxels(pet) {
  return buildVoxelModel(pet).surface
}

export function resolveColors(pet) {
  const palette = Array.isArray(pet.palette) && pet.palette.length ? pet.palette : DEFAULT_PALETTE
  const body = palette[0]
  const accent = palette[1] && colorDistance(palette[1], body) > 12 ? palette[1] : darken(body, 0.22)
  const belly = palette[2] || lighten(body, 0.4)
  return {
    body,
    accent,
    belly,
    eye: '#171226',
    nose: palette[3] || '#ff9db5',
  }
}

export function petSeed(pet) {
  const base = `${pet.id || ''}${pet.name || ''}${pet.species || ''}`
  let h = 2166136261
  for (let i = 0; i < base.length; i += 1) {
    h ^= base.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) || 20241210
}

/* ---------- 等级与每日上限 ---------- */

/** 八个等级：经验门槛依次递增，满级后不再升级，改为累积「亲密度星星」。 */
export const LEVELS = [
  { level: 1, name: '初见', need: 0, note: '刚刚认识，还在偷偷打量你' },
  { level: 2, name: '熟悉', need: 80, note: '会主动凑过来，听到名字会抬头' },
  { level: 3, name: '亲密', need: 220, note: '愿意在你面前露出肚皮' },
  { level: 4, name: '默契', need: 420, note: '你抬手它就知道要摸摸头' },
  { level: 5, name: '心有灵犀', need: 700, note: '不用说话也知道你在想什么' },
  { level: 6, name: '形影不离', need: 1100, note: '走到哪跟到哪，连你起身它都要抬头' },
  { level: 7, name: '朝夕相伴', need: 1600, note: '见过你所有的样子，依然每天等你回来' },
  { level: 8, name: '心意相通', need: 2300, note: '一个眼神它就懂，满级之后继续攒亲密度星星' },
]

/** 满级后的亲密感：每再攒 500 点经验，点亮一颗亲密度星星（不封顶）。 */
export const AFFINITY_STAR_STEP = 500
export const MAX_LEVEL = LEVELS[LEVELS.length - 1].level
export const MAX_LEVEL_EXP = LEVELS[LEVELS.length - 1].need

/** 每天可获得的经验上限：陪伴 30、投喂 40。 */
export const DAILY_CAP = { pet: 30, feed: 40 }

/** 待机动作：等级越高，会的小动作越多（每升一级解锁一个）。 */
export const IDLE_ACTIONS = [
  { key: 'breathe', label: '呼吸摇尾', level: 1 },
  { key: 'hop', label: '跳一下', level: 2 },
  { key: 'lick', label: '舔爪子', level: 3 },
  { key: 'groom', label: '梳理毛发', level: 4 },
  { key: 'roll', label: '翻个滚', level: 5 },
  { key: 'stretch', label: '伸懒腰', level: 6 },
  { key: 'spin', label: '转圈圈', level: 7 },
  { key: 'wave', label: '挥挥手', level: 8 },
]

export const CARE_LABEL = { pet: '陪伴', feed: '投喂' }

export function petExp(pet) {
  const value = Number(pet?.exp)
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

/** 按等级 / 星星数反推经验值（用于示例宠物预设满级）。 */
export function expForLevel(level = 1, stars = 0) {
  const index = clamp(Math.round(Number(level) || 1), 1, LEVELS.length) - 1
  const starCount = Math.max(0, Math.floor(Number(stars) || 0))
  return LEVELS[index].need + starCount * AFFINITY_STAR_STEP
}

export function levelInfo(exp) {
  const total = Math.max(0, Math.floor(Number(exp) || 0))
  let index = 0
  for (let i = LEVELS.length - 1; i >= 0; i -= 1) {
    if (total >= LEVELS[i].need) {
      index = i
      break
    }
  }
  const current = LEVELS[index]
  const next = LEVELS[index + 1] || null
  const isMax = !next
  // 满级后的溢出经验换算成亲密度星星
  const overflow = isMax ? Math.max(0, total - current.need) : 0
  const stars = isMax ? Math.floor(overflow / AFFINITY_STAR_STEP) : 0
  const starProgress = isMax ? (overflow % AFFINITY_STAR_STEP) / AFFINITY_STAR_STEP : 0
  return {
    level: current.level,
    name: current.name,
    note: current.note,
    exp: total,
    need: current.need,
    nextNeed: next?.need ?? null,
    nextName: next?.name ?? null,
    progress: next ? Math.min(1, (total - current.need) / (next.need - current.need)) : 1,
    isMax,
    stars,
    starProgress,
    nextStarNeed: isMax ? current.need + (stars + 1) * AFFINITY_STAR_STEP : null,
  }
}

export function unlockedIdleActions(level) {
  return IDLE_ACTIONS.filter((action) => action.level <= level)
}

export function todayKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 读取宠物「今天」已获得的经验；跨天后自动归零。 */
export function readCare(pet) {
  const today = todayKey()
  const sameDay = pet?.care_date === today
  return {
    date: today,
    pet: sameDay ? Math.max(0, Number(pet.care_pet) || 0) : 0,
    feed: sameDay ? Math.max(0, Number(pet.care_feed) || 0) : 0,
  }
}

/**
 * 计算一次互动实际能获得多少经验：受当日上限约束。
 * capped 为 true 表示这一类今天已经喂饱/陪满了。
 */
export function planCare(pet, type, amount) {
  const care = readCare(pet)
  const kind = type === 'feed' ? 'feed' : 'pet'
  const cap = DAILY_CAP[kind]
  const used = care[kind]
  const gained = Math.min(Math.max(0, cap - used), Math.max(0, Math.round(amount)))
  return {
    kind,
    gained,
    capped: gained <= 0,
    used: used + gained,
    cap,
    exp: petExp(pet) + gained,
    care_date: care.date,
    care_pet: care.pet + (kind === 'pet' ? gained : 0),
    care_feed: care.feed + (kind === 'feed' ? gained : 0),
  }
}

/* ---------- 成长统计与成就 ---------- */

/**
 * 成就墙：全部基于 interactions（互动记录）与 pets（宠物状态）聚合出来，不需要额外建表。
 * metric 对应 buildCompanionStats 返回的字段名，target 为达成门槛。
 */
export const ACHIEVEMENTS = [
  { key: 'first-touch', label: '初次相遇', desc: '完成第一次摸摸头或投喂', icon: '🐾', metric: 'total', target: 1 },
  { key: 'pet-30', label: '摸摸头达人', desc: '累计摸摸头 30 次', icon: '✋', metric: 'petTouches', target: 30 },
  { key: 'pet-100', label: '陪伴百次', desc: '累计摸摸头 100 次', icon: '💜', metric: 'petTouches', target: 100 },
  { key: 'feed-20', label: '投喂小能手', desc: '累计投喂零食 20 次', icon: '🍪', metric: 'feedCount', target: 20 },
  { key: 'streak-3', label: '三日之约', desc: '连续 3 天都来陪它', icon: '📅', metric: 'streak', target: 3 },
  { key: 'streak-7', label: '七日相伴', desc: '连续 7 天都来陪它', icon: '🔥', metric: 'streak', target: 7 },
  { key: 'days-30', label: '月度陪伴', desc: '累计 30 天有互动记录', icon: '🗓️', metric: 'activeDays', target: 30 },
  { key: 'level-3', label: '亲密无间', desc: '任意宠物达到 Lv.3「亲密」', icon: '💞', metric: 'maxLevel', target: 3 },
  { key: 'level-5', label: '心有灵犀', desc: '任意宠物达到 Lv.5「心有灵犀」', icon: '✨', metric: 'maxLevel', target: 5 },
  { key: 'level-8', label: '心意相通', desc: '任意宠物达到满级 Lv.8「心意相通」', icon: '👑', metric: 'maxLevel', target: 8 },
  { key: 'star-1', label: '第一颗星', desc: '满级后获得 1 颗亲密度星星', icon: '⭐', metric: 'maxStars', target: 1 },
  { key: 'star-5', label: '摘星达人', desc: '累计获得 5 颗亲密度星星', icon: '🌟', metric: 'maxStars', target: 5 },
  { key: 'photo-1', label: '专属造物', desc: '用照片生成 1 只专属宠物', icon: '📷', metric: 'photoPetCount', target: 1 },
  { key: 'adopt-3', label: '毛孩子之家', desc: '同时拥有 3 只宠物', icon: '🏠', metric: 'petCount', target: 3 },
  { key: 'all-species', label: '猫狗兔全收集', desc: '猫、狗、兔三种宠物各拥有 1 只', icon: '🐰', metric: 'speciesCount', target: 3 },
  { key: 'total-100', label: '百次心动', desc: '累计互动 100 次', icon: '💖', metric: 'total', target: 100 },
]

function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/**
 * 把互动记录与宠物状态聚合成一份成长统计。
 * streak 按本地日期计算：今天有互动就从今天往前数，今天还没互动则从昨天往前数。
 */
export function buildCompanionStats(interactions = [], pets = [], now = new Date()) {
  const rows = Array.isArray(interactions) ? interactions : []
  const petList = Array.isArray(pets) ? pets : []

  const days = {}
  let total = 0
  let petTouches = 0
  let feedCount = 0
  let gainedExp = 0
  let firstAt = null

  for (const row of rows) {
    if (!row) continue
    total += 1
    if (row.type === 'feed') feedCount += 1
    else petTouches += 1
    gainedExp += Math.max(0, Number(row.delta) || 0)
    const when = new Date(row.created_at)
    if (Number.isNaN(when.getTime())) continue
    if (!firstAt || when < firstAt) firstAt = when
    const key = todayKey(when)
    days[key] = (days[key] || 0) + 1
  }

  // 当前连续陪伴天数
  const cursor = startOfLocalDay(now)
  if (!days[todayKey(cursor)]) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (days[todayKey(cursor)]) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  // 历史最长连续天数
  const sortedKeys = Object.keys(days).sort()
  let maxStreak = 0
  let run = 0
  let prevDay = null
  for (const key of sortedKeys) {
    const [y, m, d] = key.split('-').map(Number)
    const day = new Date(y, m - 1, d)
    if (prevDay && Math.round((day - prevDay) / 86400000) === 1) run += 1
    else run = 1
    if (run > maxStreak) maxStreak = run
    prevDay = day
  }

  // 宠物等级 / 星星 / 收集情况
  let maxLevel = 0
  let maxStars = 0
  let totalExp = 0
  for (const pet of petList) {
    const info = levelInfo(petExp(pet))
    maxLevel = Math.max(maxLevel, info.level)
    maxStars = Math.max(maxStars, info.stars)
    totalExp += info.exp
  }

  return {
    total,
    petTouches,
    feedCount,
    gainedExp,
    streak,
    maxStreak,
    activeDays: sortedKeys.length,
    firstAt: firstAt ? firstAt.toISOString() : null,
    days,
    maxLevel,
    maxStars,
    totalExp,
    petCount: petList.length,
    photoPetCount: petList.filter((pet) => pet?.source === 'photo').length,
    speciesCount: new Set(petList.map((pet) => pet?.species).filter(Boolean)).size,
  }
}

/** 逐条评估成就：返回解锁状态与进度（0~1）。 */
export function evaluateAchievements(stats = {}) {
  const safe = stats || {}
  return ACHIEVEMENTS.map((item) => {
    const raw = Math.max(0, Number(safe[item.metric]) || 0)
    const current = Math.min(item.target, raw)
    return {
      ...item,
      raw,
      current,
      unlocked: raw >= item.target,
      progress: item.target > 0 ? Math.min(1, raw / item.target) : 0,
    }
  })
}

/** 最近 N 天（默认 14 天，含今天）的互动次数，供热力条使用。 */
export function buildRecentDays(days = {}, count = 14, now = new Date()) {
  const list = []
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)
    const key = todayKey(d)
    list.push({
      key,
      day: d.getDate(),
      month: d.getMonth() + 1,
      count: Math.max(0, Number(days?.[key]) || 0),
      isToday: offset === 0,
    })
  }
  return list
}

/** 把时间格式化成「刚刚 / x 分钟前 / x 小时前 / 昨天 HH:mm / M月D日 HH:mm」。 */
export function formatRelativeTime(input, now = new Date()) {
  const when = new Date(input)
  if (Number.isNaN(when.getTime())) return ''
  const diff = now.getTime() - when.getTime()
  if (diff < 60000) return '刚刚'
  const dayDiff = Math.round((startOfLocalDay(now) - startOfLocalDay(when)) / 86400000)
  if (dayDiff === 0) {
    if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
    return `${Math.floor(diff / 3600000)} 小时前`
  }
  const pad = (n) => String(n).padStart(2, '0')
  const hm = `${pad(when.getHours())}:${pad(when.getMinutes())}`
  if (dayDiff === 1) return `昨天 ${hm}`
  if (when.getFullYear() === now.getFullYear()) return `${when.getMonth() + 1}月${when.getDate()}日 ${hm}`
  return `${when.getFullYear()}年${when.getMonth() + 1}月${when.getDate()}日`
}

/** 2026年12月24日 这样的中文日期。 */
export function formatDateCN(input) {
  const when = new Date(input)
  if (Number.isNaN(when.getTime())) return '—'
  return `${when.getFullYear()}年${when.getMonth() + 1}月${when.getDate()}日`
}

/* ---------- 照片分析 ---------- */

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读取失败，请换一张试试'))
    }
    img.src = url
  })
}

function drawCover(ctx, img, size) {
  const scale = Math.max(size / img.width, size / img.height)
  const w = img.width * scale
  const h = img.height * scale
  ctx.clearRect(0, 0, size, size)
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
}

/** 从照片中提取主色板与 8x8 明暗图案（优先主体、抑制背景） */
export async function analyzePhoto(file) {
  const img = await loadImage(file)
  const size = 120
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  drawCover(ctx, img, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  const qKey = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
  const distTo = (r, g, b, c) => Math.sqrt((r - c.r) ** 2 + (g - c.g) ** 2 + (b - c.b) ** 2)
  const ramp = (v, a, b) => {
    const t = clamp((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  }
  const hueSat = (r, g, b) => {
    const mx = Math.max(r, g, b)
    const mn = Math.min(r, g, b)
    const d = mx - mn
    if (d < 1) return { h: 0, s: 0 }
    let h
    if (mx === r) h = ((g - b) / d) % 6
    else if (mx === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
    return { h, s: mx ? d / mx : 0 }
  }
  const hueDiff = (a, b) => {
    const d = Math.abs(a - b) % 360
    return Math.min(d, 360 - d)
  }
  // 猫、狗、兔里没有绿色的毛；草地、树叶这类植物绿一律不算主体色
  const isFoliageGreen = (h, s) => s > 0.14 && h >= 58 && h <= 175

  // 1) 取画面四周一圈作为“背景样本”，聚类成若干背景主色
  const border = Math.max(5, Math.round(size * 0.08))
  const bgMap = new Map()
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const isEdge = y < border || x < border || x >= size - border || y >= size - border
      if (!isEdge) continue
      // 底部中间常常是宠物的脚或身体，不采样；底部两侧的草地仍要采
      if (y >= size * 0.78 && x > size * 0.25 && x < size * 0.75) continue
      const i = (y * size + x) * 4
      if (data[i + 3] < 180) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const key = qKey(r, g, b)
      const item = bgMap.get(key) || { r: 0, g: 0, b: 0, n: 0 }
      item.r += r
      item.g += g
      item.b += b
      item.n += 1
      bgMap.set(key, item)
    }
  }
  const bgColors = [...bgMap.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 12)
    .map((c) => ({ r: c.r / c.n, g: c.g / c.n, b: c.b / c.n }))
  const bgHues = bgColors
    .map((c) => hueSat(c.r, c.g, c.b))
    .filter((c) => c.s > 0.2)
    .map((c) => c.h)

  // 2) 逐像素计算“主体权重”：植物绿/接近背景色/同色相高饱和像素直接判为背景，越靠中心权重越高
  const center = (size - 1) / 2
  const weights = new Float32Array(size * size)
  let totalWeight = 0
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = y * size + x
      const i = idx * 4
      if (data[i + 3] < 180) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const lum = luminance(r, g, b)
      if (lum < 0.04 || lum > 0.985) continue
      const { h, s: sat } = hueSat(r, g, b)
      if (isFoliageGreen(h, sat)) continue
      let dbg = 999
      for (const c of bgColors) {
        const d = distTo(r, g, b, c)
        if (d < dbg) dbg = d
      }
      const sameAsBgHue = sat > 0.22 && bgHues.some((bh) => hueDiff(h, bh) < 32) && lum > 0.15 && lum < 0.85
      if (dbg < 32 || sameAsBgHue) continue
      // 椭圆中心权重：只取画面中心区域的宠物，边角背景基本不参与
      const nd = Math.sqrt((x - center) ** 2 + (y - center) ** 2) / (size * 0.5)
      const centerW = clamp(1.2 - 1.35 * nd, 0, 1)
      if (centerW < 0.03) continue
      const w = centerW * ramp(dbg, 26, 60)
      weights[idx] = w
      totalWeight += w
    }
  }

  // 如果几乎整张图都和边框同色（例如白猫白底），改用纯中心权重兜底
  if (totalWeight < size * size * 0.06) {
    totalWeight = 0
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = (y * size + x) * 4
        if (data[i + 3] < 180) continue
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        const lum = luminance(r, g, b)
        if (lum < 0.04 || lum > 0.985) continue
        const { h, s: sat } = hueSat(r, g, b)
        if (isFoliageGreen(h, sat)) continue
        const nd = Math.sqrt((x - center) ** 2 + (y - center) ** 2) / (size * 0.5)
        const w = clamp(1.2 - 1.35 * nd, 0.05, 1)
        weights[y * size + x] = w
        totalWeight += w
      }
    }
  }

  // 3) 色桶：按主体权重累计
  const buckets = new Map()
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const w = weights[y * size + x]
      if (w <= 0.03) continue
      const i = (y * size + x) * 4
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const key = qKey(r, g, b)
      const item = buckets.get(key) || { r: 0, g: 0, b: 0, w: 0 }
      item.r += r * w
      item.g += g * w
      item.b += b * w
      item.w += w
      buckets.set(key, item)
    }
  }
  const items = [...buckets.values()]
    .filter((c) => c.w > 0.3)
    .map((c) => ({ r: c.r / c.w, g: c.g / c.w, b: c.b / c.w, w: c.w }))
  if (!items.length) {
    return {
      palette: ['#c9b6ff', darken('#c9b6ff', 0.22), lighten('#c9b6ff', 0.36), '#ff9db5'],
      pattern: new Array(64).fill(0.5),
    }
  }

  // 3.1) 把相近的色桶并成一个色簇（半径 32），取权重最大的色簇作为毛色，避免被眼睛/嘴巴的深色抢走
  for (const it of items) {
    let cw = 0
    let sr = 0
    let sg = 0
    let sb = 0
    for (const o of items) {
      const d = Math.sqrt((it.r - o.r) ** 2 + (it.g - o.g) ** 2 + (it.b - o.b) ** 2)
      if (d < 32) {
        cw += o.w
        sr += o.r * o.w
        sg += o.g * o.w
        sb += o.b * o.w
      }
    }
    it.cw = cw
    it.cr = sr / cw
    it.cg = sg / cw
    it.cb = sb / cw
    it.lum = luminance(it.cr, it.cg, it.cb)
    const hs = hueSat(it.cr, it.cg, it.cb)
    it.h = hs.h
    it.s = hs.s
  }
  let best = null
  for (const it of items) {
    // 很暗的色簇（眼睛、鼻孔、嘴巴内部）降权，黑猫黑狗仍可靠“整体都暗”胜出
    const score = it.cw * (it.lum < 0.12 ? 0.3 : 1)
    if (!best || score > best.score) best = { score, it }
  }
  let body = { r: best.it.cr, g: best.it.cg, b: best.it.cb }
  let bodyLum = luminance(body.r, body.g, body.b)
  let bodyHS = hueSat(body.r, body.g, body.b)

  // 整体很亮的浅色宠物（白猫、白狗）：把毛色提亮，别被阴影拖成灰猫
  const lumList = []
  for (let idx = 0; idx < weights.length; idx += 1) {
    const w = weights[idx]
    if (w <= 0.03) continue
    const i = idx * 4
    lumList.push({ lum: luminance(data[i], data[i + 1], data[i + 2]), w })
  }
  lumList.sort((a, b) => a.lum - b.lum)
  let accW = 0
  let p90 = 0.5
  for (const item of lumList) {
    accW += item.w
    if (accW >= totalWeight * 0.9) {
      p90 = item.lum
      break
    }
  }
  if (bodyHS.s < 0.2 && p90 > 0.78 && bodyLum < 0.72) {
    const brighten = clamp((0.8 - bodyLum) * 1.6, 0, 0.6)
    body = {
      r: body.r + (255 - body.r) * brighten,
      g: body.g + (255 - body.g) * brighten,
      b: body.b + (255 - body.b) * brighten,
    }
    bodyLum = luminance(body.r, body.g, body.b)
    bodyHS = hueSat(body.r, body.g, body.b)
  }
  const bodyHex = rgbToHex(body.r, body.g, body.b)

  // 3.2) 斑纹色：与毛色同色系、比毛色略深的色；白/灰等低饱和毛色取中性阴影色，偏蓝的反光不要
  const picked = []
  for (const it of [...items].sort((a, b) => b.w - a.w)) {
    if (picked.every((p) => Math.sqrt((p.r - it.r) ** 2 + (p.g - it.g) ** 2 + (p.b - it.b) ** 2) > 20)) picked.push(it)
    if (picked.length >= 14) break
  }
  const targetLum = bodyLum - 0.15
  let pool
  if (bodyHS.s > 0.12) {
    pool = picked.filter((c) => hueDiff(c.h, bodyHS.h) < 24 && c.lum >= bodyLum - 0.32 && c.lum <= bodyLum - 0.05)
  } else {
    pool = picked.filter(
      (c) => c.s <= 0.24 && !(c.h >= 190 && c.h <= 270) && c.lum >= bodyLum - 0.3 && c.lum <= bodyLum - 0.06
    )
  }
  let accentHex = darken(bodyHex, 0.22)
  if (pool.length) {
    pool.sort((a, b) => Math.abs(a.lum - targetLum) - Math.abs(b.lum - targetLum))
    accentHex = rgbToHex(pool[0].r, pool[0].g, pool[0].b)
  }
  // 色板固定 4 格：毛色 / 同色系斑纹 / 腹部亮色 / 鼻子粉色
  const palette = [bodyHex, accentHex, lighten(bodyHex, 0.36), '#ff9db5']

  // 4) 8x8 明暗图案：同样只统计主体像素，纯背景格子由邻近格补齐
  const gridSize = 8
  const cell = size / gridSize
  const raw = []
  for (let gy = 0; gy < gridSize; gy += 1) {
    for (let gx = 0; gx < gridSize; gx += 1) {
      let sumW = 0
      let sumLum = 0
      for (let y = 0; y < cell; y += 1) {
        for (let x = 0; x < cell; x += 1) {
          const px = Math.floor(gx * cell + x)
          const py = Math.floor(gy * cell + y)
          const w = weights[py * size + px]
          if (w <= 0.03) continue
          const i = (py * size + px) * 4
          sumW += w
          sumLum += w * luminance(data[i], data[i + 1], data[i + 2])
        }
      }
      raw.push(sumW > 1.2 ? { lum: sumLum / sumW, w: sumW } : null)
    }
  }
  // 用邻居补齐没有主体的格子（最多迭代两轮）
  for (let pass = 0; pass < 2; pass += 1) {
    const snapshot = raw.map((v) => (v ? { ...v } : null))
    for (let i = 0; i < raw.length; i += 1) {
      if (snapshot[i]) continue
      const gx = i % gridSize
      const gy = Math.floor(i / gridSize)
      let sum = 0
      let n = 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = gx + dx
        const ny = gy + dy
        if (nx < 0 || ny < 0 || nx >= gridSize || ny >= gridSize) continue
        const nb = snapshot[ny * gridSize + nx]
        if (nb) {
          sum += nb.lum
          n += 1
        }
      }
      if (n) raw[i] = { lum: sum / n, w: 0.01 }
    }
  }
  const validLums = raw.filter(Boolean).map((v) => v.lum)
  const lums = raw.map((v) => (v ? v.lum : 0.5))
  const lo = validLums.length ? Math.min(...validLums) : 0.5
  const hi = validLums.length ? Math.max(...validLums) : 0.5
  const contrast = hi - lo
  // 毛色本身对比低（白猫/奶油猫）时柔化斑纹，别把细小阴影放大成满身深色格子
  const strength = contrast < 0.3 ? clamp(contrast / 0.3, 0.35, 1) : 1
  const pattern = lums.map((v) => {
    if (contrast < 0.05) return 0.5
    const norm = clamp((v - lo) / contrast, 0, 1)
    return clamp(0.5 + (norm - 0.5) * strength, 0, 1)
  })

  return { palette, pattern }
}

/** 压缩照片为存储用 Blob（同时用于本地体验模式） */
export async function compressImage(file, max = 640, quality = 0.82) {
  const img = await loadImage(file)
  const scale = Math.min(1, max / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality)
  })
}

export function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsDataURL(file)
  })
}

/* ---------- 3D 贴图 ---------- */

function hexToRgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`
}

/**
 * 取 8x8 斑纹网格：有照片图案就用照片，基础款按物种生成默认花纹。
 */
function buildPetPattern(pet, rng) {
  const photo = Array.isArray(pet.pattern) && pet.pattern.length >= 64 ? pet.pattern : null
  if (photo) return photo.map((v) => clamp(Number(v) || 0, 0, 1))

  const grid = new Array(64).fill(0.22)
  if (pet.species === 'dog') {
    ;[[0, 0], [1, 0], [0, 1], [7, 0], [6, 0], [7, 1]].forEach(([gx, gy]) => {
      grid[gy * 8 + gx] = 0.82
    })
    for (let i = 0; i < 8; i += 1) grid[Math.floor(rng() * 64)] = 0.62 + rng() * 0.2
  } else if (pet.species === 'bunny') {
    ;[[3, 4], [4, 4], [3, 5], [4, 5]].forEach(([gx, gy]) => {
      grid[gy * 8 + gx] = 0.7
    })
  } else {
    for (let gy = 1; gy <= 3; gy += 1) {
      for (let gx = 1; gx <= 6; gx += 2) grid[gy * 8 + gx] = 0.76 + rng() * 0.16
    }
  }
  for (let i = 0; i < 64; i += 1) grid[i] = clamp(grid[i] + (rng() - 0.5) * 0.14, 0, 1)
  return grid
}

/**
 * 生成一张贴到宠物表面的纹理：底色渐变 + 毛发噪点 + 8x8 斑纹 + 边缘压暗。
 * 同一只宠物每次生成结果一致（由 petSeed 决定随机数）。
 */
export function createPetTextureCanvas(pet, size = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const colors = resolveColors(pet)
  const rng = mulberry32(petSeed(pet) ^ 0x9e3779b9)

  // 底色：背部亮、腹部略浅（保持饱和度，避免整体发白）
  const grad = ctx.createLinearGradient(0, 0, size * 0.35, size)
  grad.addColorStop(0, lighten(colors.body, 0.12))
  grad.addColorStop(0.55, colors.body)
  grad.addColorStop(1, mixHex(colors.body, colors.belly, 0.5))
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // 底层绒面：柔和的明暗色斑，让毛色不那么均匀
  for (let i = 0; i < 80; i += 1) {
    const bx = rng() * size
    const by = rng() * size
    const br = size * (0.03 + rng() * 0.07)
    const patch = ctx.createRadialGradient(bx, by, 0, bx, by, br)
    patch.addColorStop(0, rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)')
    patch.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = patch
    ctx.beginPath()
    ctx.arc(bx, by, br, 0, Math.PI * 2)
    ctx.fill()
  }

  // 毛发：细短斜线，明暗各半，制造绒毛质感
  const hairCount = Math.round(size * 5.4)
  ctx.lineCap = 'round'
  for (let i = 0; i < hairCount; i += 1) {
    const x = rng() * size
    const y = rng() * size
    const len = 2 + rng() * 5
    ctx.strokeStyle =
      rng() > 0.5
        ? `rgba(255,255,255,${(0.03 + rng() * 0.07).toFixed(3)})`
        : `rgba(0,0,0,${(0.02 + rng() * 0.06).toFixed(3)})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + len * 0.45, y + len)
    ctx.stroke()
  }

  // 斑纹：把 8x8 网格画成柔和的色斑
  const pattern = buildPetPattern(pet, rng)
  const cell = size / 8
  for (let gy = 0; gy < 8; gy += 1) {
    for (let gx = 0; gx < 8; gx += 1) {
      const v = pattern[gy * 8 + gx]
      if (v <= 0.55) continue
      const strength = clamp((v - 0.55) / 0.45, 0, 1)
      const cx = (gx + 0.5) * cell
      const cy = (gy + 0.5) * cell
      const radius = cell * (0.34 + strength * 0.34)
      const blob = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
      blob.addColorStop(0, hexToRgba(colors.accent, 0.5 + strength * 0.32))
      blob.addColorStop(1, hexToRgba(colors.accent, 0))
      ctx.fillStyle = blob
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // 边缘压暗，贴到模型上更有体积感
  const vignette = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.34,
    size / 2,
    size / 2,
    size * 0.74
  )
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(0,0,0,0.16)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, size, size)

  return canvas
}

/** 从贴图像素里按 uv 取色（返回 0~1 的 rgb） */
export function sampleCanvasColor(data, size, u, v, out = [0, 0, 0]) {
  const x = clamp(Math.round(clamp(u, 0, 1) * (size - 1)), 0, size - 1)
  const y = clamp(Math.round((1 - clamp(v, 0, 1)) * (size - 1)), 0, size - 1)
  const i = (y * size + x) * 4
  out[0] = data[i] / 255
  out[1] = data[i + 1] / 255
  out[2] = data[i + 2] / 255
  return out
}
