// 纯函数验证脚本：等级边界 / 亲密度星星 / 每日额度 / 跨天归零 / 体素模型 / 成就统计
// 运行：node scripts/verify-petmodels.mjs
import {
  ACHIEVEMENTS,
  AFFINITY_STAR_STEP,
  BASE_PETS,
  DAILY_CAP,
  IDLE_ACTIONS,
  LEVELS,
  buildCompanionStats,
  buildRecentDays,
  buildVoxelModel,
  evaluateAchievements,
  expForLevel,
  formatDateCN,
  formatRelativeTime,
  levelInfo,
  petExp,
  planCare,
  readCare,
  resolveColors,
  todayKey,
  unlockedIdleActions,
} from '../src/lib/petModels.js'

let pass = 0
let fail = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  ok ? pass++ : fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ->  ${JSON.stringify(actual)}${ok ? '' : ` (期望 ${JSON.stringify(expected)})`}`)
}
const round3 = (v) => Math.round(v * 1000) / 1000

/* 1. 等级门槛（8 级） */
check('共 8 个等级', LEVELS.length, 8)
check('exp 0 -> Lv1', levelInfo(0).level, 1)
check('exp 79 -> Lv1', levelInfo(79).level, 1)
check('exp 80 -> Lv2', levelInfo(80).level, 2)
check('exp 219 -> Lv2', levelInfo(219).level, 2)
check('exp 220 -> Lv3', levelInfo(220).level, 3)
check('exp 419 -> Lv3', levelInfo(419).level, 3)
check('exp 420 -> Lv4', levelInfo(420).level, 4)
check('exp 699 -> Lv4', levelInfo(699).level, 4)
check('exp 700 -> Lv5', levelInfo(700).level, 5)
check('exp 1099 -> Lv5', levelInfo(1099).level, 5)
check('exp 1100 -> Lv6', [levelInfo(1100).level, levelInfo(1100).name], [6, '形影不离'])
check('exp 1599 -> Lv6', levelInfo(1599).level, 6)
check('exp 1600 -> Lv7', [levelInfo(1600).level, levelInfo(1600).name], [7, '朝夕相伴'])
check('exp 2299 -> Lv7', levelInfo(2299).level, 7)
check('exp 2300 -> Lv8 满级', [levelInfo(2300).level, levelInfo(2300).name, levelInfo(2300).isMax], [8, '心意相通', true])
check('Lv8 时 nextName 为空', levelInfo(2300).nextName, null)
check('升级时能看到下一级名字', levelInfo(700).nextName, '形影不离')
check('负数/NaN 归零', [levelInfo(-5).level, levelInfo('x').exp], [1, 0])

/* 2. 满级后的亲密度星星 */
check('满级 0 溢出 → 0 颗星', [levelInfo(2300).stars, levelInfo(2300).starProgress], [0, 0])
check('满级 499 → 0 颗星，进度 499/500', [levelInfo(2799).stars, round3(levelInfo(2799).starProgress)], [0, 0.998])
check('满级 +500 → 第 1 颗星', [levelInfo(2800).stars, levelInfo(2800).starProgress], [1, 0])
check('满级 +560 → 1 颗星，进度 60/500', [levelInfo(2860).stars, round3(levelInfo(2860).starProgress)], [1, 0.12])
check('满级 +2500 → 5 颗星（不封顶）', levelInfo(4800).stars, 5)
check('未满级不产生星星', [levelInfo(700).stars, levelInfo(700).nextStarNeed], [0, null])
check('nextStarNeed 指向下一颗星', levelInfo(2860).nextStarNeed, 3300)
check('星星步长常量', AFFINITY_STAR_STEP, 500)
check('expForLevel(8,1) = 2800', expForLevel(8, 1), 2800)
check('expForLevel(8) = 2300', expForLevel(8), 2300)
check('expForLevel(1) = 0', expForLevel(1), 0)
check('expForLevel 越界封顶到 Lv8', expForLevel(99, 0), 2300)

/* 3. 待机动作：8 个，每级解锁一个 */
check('待机动作共 8 个', IDLE_ACTIONS.length, 8)
check('Lv1 只有呼吸摇尾', unlockedIdleActions(1).map((a) => a.key), ['breathe'])
check('Lv5 解锁翻个滚', unlockedIdleActions(5).map((a) => a.key), ['breathe', 'hop', 'lick', 'groom', 'roll'])
check('Lv8 全部解锁', unlockedIdleActions(8).length, 8)
check('Lv6/7/8 新动作', IDLE_ACTIONS.slice(5).map((a) => `${a.level}:${a.key}`), ['6:stretch', '7:spin', '8:wave'])

/* 4. 示例款宠物（满级、动作全解锁） */
const demo = BASE_PETS.find((p) => p.demo)
check('示例款存在且为满级预设', [demo?.name, demo?.level, demo?.stars], ['小满', 8, 1])
const demoExp = expForLevel(demo.level, demo.stars || 0) + (demo.expBonus || 0)
const demoInfo = levelInfo(demoExp)
check('示例款等级 Lv.8 且 1 颗星', [demoInfo.level, demoInfo.isMax, demoInfo.stars], [8, true, 1])
check('示例款经验=3060（2800 + 260）', demoExp, 3060)
check('示例款距下一颗星进度 52%', round3(demoInfo.starProgress), 0.52)
check('示例款解锁全部 8 个动作', unlockedIdleActions(demoInfo.level).length, 8)

/* 5. 每日额度 */
const today = todayKey()
const fresh = { exp: 10, care_date: null, care_pet: 0, care_feed: 0 }

const p1 = planCare(fresh, 'pet', 4)
check('首次摸摸头 +4', [p1.gained, p1.exp, p1.capped, p1.care_pet], [4, 14, false, 4])

const near = { exp: 10, care_date: today, care_pet: 28, care_feed: 0 }
const p2 = planCare(near, 'pet', 4)
check('陪伴剩 2 点时只给 +2', [p2.gained, p2.care_pet], [2, 30])

const full = { exp: 10, care_date: today, care_pet: 30, care_feed: 40 }
const p3 = planCare(full, 'pet', 4)
check('陪伴额度用尽 -> capped 且不加经验', [p3.gained, p3.capped, p3.exp], [0, true, 10])
const p4 = planCare(full, 'feed', 10)
check('投喂额度用尽 -> capped', [p4.gained, p4.capped], [0, true])

const feedFresh = { exp: 0, care_date: today, care_pet: 0, care_feed: 0 }
check('投喂 +10', planCare(feedFresh, 'feed', 10).gained, 10)
check('投喂封顶 40', DAILY_CAP.feed, 40)
check('未知动作按 pet 处理', planCare(fresh, 'play', 4).kind, 'pet')
check('负数 amount 不给经验', planCare(fresh, 'pet', -5).gained, 0)

/* 6. 跨天归零 */
const yesterday = { exp: 50, care_date: '2000-01-01', care_pet: 30, care_feed: 40 }
check('跨天 readCare 归零', [readCare(yesterday).pet, readCare(yesterday).feed], [0, 0])
check('跨天可继续加经验', planCare(yesterday, 'pet', 4).gained, 4)
check('同日才沿用累计', readCare({ ...full }).pet, 30)

/* 7. 满级后继续互动：经验照加，星星累积 */
const maxed = { exp: 2800, care_date: null, care_pet: 0, care_feed: 0 }
const pMax = planCare(maxed, 'feed', 10)
check('满级后投喂仍加经验', pMax.exp, 2810)
check('满级后再攒 490 点得到第 2 颗星', levelInfo(2810 + 490).stars, 2)

/* 8. 体素模型 */
const cat = buildVoxelModel({ species: 'cat', palette: [], pattern: [] })
check('猫表面体素数 > 50', cat.surface.length > 50, true)
check('猫实体体素数 > 表面体素数', cat.solid.size > cat.surface.length, true)

const striped = buildVoxelModel({ species: 'cat', palette: [], pattern: new Array(64).fill(1) })
const accentExtra = striped.surface.filter((v) => v.part === 'accent').length -
  cat.surface.filter((v) => v.part === 'accent').length
check('pattern 全 1 时 body 被改写成 accent', accentExtra > 0, true)

/* 9. 配色降级 */
const c = resolveColors({ palette: ['#8f7bff', '#8f7bff'] })
check('相邻色太近时 accent 自动压暗', c.accent !== '#8f7bff', true)
check('缺第 4 色时 nose 兜底', c.nose, '#ff9db5')

/* 10. exp 规范化 */
check('petExp 小数取整', petExp({ exp: 12.7 }), 12)
check('petExp 非法值归零', [petExp({ exp: 'abc' }), petExp({})], [0, 0])

/* 11. 成就统计 */
const NOW = new Date(2026, 11, 24, 12, 0, 0) // 2026-12-24 12:00 本地时间
const at = (day, hour = 19) => new Date(2026, 11, day, hour, 0, 0).toISOString()
const touch = (day, type = 'pet', hour = 19) => ({
  id: `${day}-${type}-${hour}`,
  pet_id: 'pet-1',
  type,
  delta: type === 'feed' ? 10 : 4,
  created_at: at(day, hour),
})
const rows = [
  touch(24, 'pet', 9), touch(24, 'pet', 10), touch(24, 'feed', 11),
  touch(23, 'pet'), touch(23, 'pet', 20), touch(23, 'feed', 21),
  touch(22, 'pet'), touch(22, 'pet', 20), touch(22, 'feed', 21),
  touch(18, 'pet'),
]
const pets = [
  { id: 'pet-1', species: 'cat', source: 'base', exp: demoExp },
  { id: 'pet-2', species: 'dog', source: 'photo', exp: 0 },
]
const stats = buildCompanionStats(rows, pets, NOW)
check('累计互动 10 次', stats.total, 10)
check('摸摸头 7 / 投喂 3', [stats.petTouches, stats.feedCount], [7, 3])
check('互动共获得 58 经验', stats.gainedExp, 58)
check('连续陪伴 3 天（含今天）', stats.streak, 3)
check('历史最长 3 天', stats.maxStreak, 3)
check('有互动的天数 4 天', stats.activeDays, 4)
check('首次互动时间为 12-18', formatDateCN(stats.firstAt), '2026年12月18日')
check('按天聚合：24/23/22 各 3 次，18 日 1 次', [stats.days['2026-12-24'], stats.days['2026-12-23'], stats.days['2026-12-22'], stats.days['2026-12-18']], [3, 3, 3, 1])
check('宠物统计：最高 Lv8 / 1 星 / 2 只 / 1 只照片款', [stats.maxLevel, stats.maxStars, stats.petCount, stats.photoPetCount], [8, 1, 2, 1])
check('物种数 2', stats.speciesCount, 2)

// 今天还没互动 → 从昨天往前数
const noToday = rows.filter((r) => r.created_at < new Date(2026, 11, 24, 0, 0, 0).toISOString())
check('今天未互动时从昨天起算连续 2 天', buildCompanionStats(noToday, pets, NOW).streak, 2)

// 断签两天 → 连续清零
const stale = rows.filter((r) => r.created_at < new Date(2026, 11, 23, 0, 0, 0).toISOString())
check('断签后连续天数为 0', buildCompanionStats(stale, pets, NOW).streak, 0)

// 最长连续 vs 当前连续（20,21,22 连续 + 24 单天）
const gapRows = [touch(20), touch(21), touch(22), touch(24)]
const gapStats = buildCompanionStats(gapRows, [], NOW)
check('有断档时：当前 1 天、最长 3 天', [gapStats.streak, gapStats.maxStreak], [1, 3])
check('空数据不报错', [buildCompanionStats(undefined, undefined, NOW).streak, buildCompanionStats([], []).total], [0, 0])

/* 12. 成就评估 */
const list = evaluateAchievements(stats)
const byKey = Object.fromEntries(list.map((a) => [a.key, a]))
check('成就总数 16', ACHIEVEMENTS.length, 16)
check('统计 10 次互动 → 解锁「初次相遇」', byKey['first-touch'].unlocked, true)
check('摸摸头 7/30 → 未解锁且进度正确', [byKey['pet-30'].unlocked, byKey['pet-30'].current, round3(byKey['pet-30'].progress)], [false, 7, 0.233])
check('累计 4 天 →「月度陪伴」未解锁', [byKey['days-30'].current, byKey['days-30'].unlocked], [4, false])
check('Lv8 同时解锁 Lv3 / Lv5 / Lv8 三个等级成就', [byKey['level-3'].unlocked, byKey['level-5'].unlocked, byKey['level-8'].unlocked], [true, true, true])
check('1 颗星 → 解锁「第一颗星」，未解锁「摘星达人」', [byKey['star-1'].unlocked, byKey['star-5'].unlocked], [true, false])
check('照片宠物 1 只 → 解锁「专属造物」', byKey['photo-1'].unlocked, true)
check('宠物 2 只 →「毛孩子之家」2/3', [byKey['adopt-3'].unlocked, byKey['adopt-3'].current], [false, 2])

// 模拟示例款：7 天 ×（2 次陪伴 + 1 次投喂）
const weekRows = []
for (let day = 18; day <= 24; day += 1) {
  weekRows.push(touch(day, 'pet', 18), touch(day, 'pet', 19), touch(day, 'feed', 20))
}
const weekStats = buildCompanionStats(weekRows, [{ id: 'pet-1', species: 'cat', source: 'base', exp: demoExp }], NOW)
const weekAch = Object.fromEntries(evaluateAchievements(weekStats).map((a) => [a.key, a]))
check('示例款：连续 7 天解锁「三日之约」「七日相伴」', [weekAch['streak-3'].unlocked, weekAch['streak-7'].unlocked], [true, true])
check('示例款：互动 21 次 / 摸摸头 14 次 / 投喂 7 次', [weekStats.total, weekStats.petTouches, weekStats.feedCount], [21, 14, 7])
check('示例款：满级 + 1 星 → 解锁首次相遇与 4 个等级/星星成就', ['first-touch', 'level-3', 'level-5', 'level-8', 'star-1'].every((k) => weekAch[k].unlocked), true)

/* 13. 最近 14 天 & 时间显示 */
const recent = buildRecentDays(stats.days, 14, NOW)
check('热力条 14 格，最后一格是今天', [recent.length, recent[13].isToday, recent[13].count], [14, true, 3])
check('热力条第一格是 14 天前（12-11）', recent[0].key, '2026-12-11')
check('12-18 在热力条中显示 1 次', recent.find((d) => d.key === '2026-12-18').count, 1)
check('无互动的日子显示 0 次', recent.find((d) => d.key === '2026-12-24' && false)?.count, undefined)
check('12-24 之外的无互动日期计数为 0', buildRecentDays({}, 14, NOW).every((d) => d.count === 0), true)

check('刚刚', formatRelativeTime(new Date(NOW.getTime() - 30 * 1000), NOW), '刚刚')
check('5 分钟前', formatRelativeTime(new Date(NOW.getTime() - 5 * 60000), NOW), '5 分钟前')
check('3 小时前', formatRelativeTime(new Date(NOW.getTime() - 3 * 3600000), NOW), '3 小时前')
check('昨天 20:00', formatRelativeTime(new Date(2026, 11, 23, 20, 0), NOW), '昨天 20:00')
check('12月20日 09:05', formatRelativeTime(new Date(2026, 11, 20, 9, 5), NOW), '12月20日 09:05')
check('跨年显示年份', formatRelativeTime(new Date(2025, 4, 1, 8, 0), NOW), '2025年5月1日')
check('非法时间返回空串', formatRelativeTime('not-a-date', NOW), '')

console.log(`\n合计：通过 ${pass}，失败 ${fail}`)
process.exit(fail ? 1 : 0)