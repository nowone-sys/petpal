import { PetPortrait } from './PetViewer2D'
import {
  BASE_PETS,
  CARE_LABEL,
  buildRecentDays,
  formatDateCN,
  formatRelativeTime,
} from '../lib/petModels'

/** 单日互动次数 → 热力等级（0 = 没互动，4 = 互动很多） */
function heatLevel(count) {
  if (count <= 0) return 0
  if (count <= 2) return 1
  if (count <= 4) return 2
  if (count <= 7) return 3
  return 4
}

/**
 * 成长足迹：成长统计 + 最近 14 天热力条 + 最近互动 + 成就墙。
 * 所有数据都来自 interactions 表与 pets 状态（见 petModels.buildCompanionStats）。
 */
export default function GrowthPanel({ stats, achievements, interactions, pets, onGoMine }) {
  const unlocked = achievements.filter((item) => item.unlocked).length
  const unlockedPct = achievements.length
    ? Math.round((unlocked / achievements.length) * 100)
    : 0
  const recentDays = buildRecentDays(stats.days, 14)
  const todayCount = recentDays.length ? recentDays[recentDays.length - 1].count : 0
  const total14 = recentDays.reduce((sum, day) => sum + day.count, 0)
  const days14 = recentDays.filter((day) => day.count > 0).length
  const recentRows = interactions.slice(0, 6)
  const petNameOf = (id) => pets.find((pet) => pet.id === id)?.name || '已离开的伙伴'

  // 宠物库为空且从未互动过：给一个去领养的引导
  if (!pets.length && !stats.total) {
    return (
      <section className="empty-state">
        <div className="empty-visual">
          <PetPortrait pet={{ ...BASE_PETS[0], id: 'growth-empty-cat' }} size={180} />
        </div>
        <h2>还没有成长记录</h2>
        <p>先领养一只宠物，或者上传照片生成专属宠物。每一次摸摸头和投喂，都会记在这里。</p>
        <div className="empty-actions">
          <button type="button" className="btn btn-primary" onClick={onGoMine}>
            去宠物库看看
          </button>
        </div>
      </section>
    )
  }

  return (
    <div className="growth-panel">
      <div className="growth-stats">
        <div className="growth-stat">
          <span className="growth-stat-label">累计互动</span>
          <b>
            {stats.total}
            <em>次</em>
          </b>
          <small>
            摸摸头 {stats.petTouches} · 投喂 {stats.feedCount}
          </small>
        </div>
        <div className="growth-stat">
          <span className="growth-stat-label">连续陪伴</span>
          <b>
            {stats.streak}
            <em>天</em>
          </b>
          <small>历史最长 {stats.maxStreak} 天</small>
        </div>
        <div className="growth-stat">
          <span className="growth-stat-label">陪伴天数</span>
          <b>
            {stats.activeDays}
            <em>天</em>
          </b>
          <small>{stats.firstAt ? `首次相遇 ${formatDateCN(stats.firstAt)}` : '还没有互动记录'}</small>
        </div>
        <div className="growth-stat is-accent">
          <span className="growth-stat-label">成就解锁</span>
          <b>
            {unlocked}
            <em>/{achievements.length}</em>
          </b>
          <small>已解锁 {unlockedPct}%</small>
        </div>
      </div>

      <div className="growth-columns">
        <div className="growth-card is-heat">
          <div className="growth-card-head">
            <strong>最近 14 天</strong>
            <small>今天已互动 {todayCount} 次</small>
          </div>
          <div className="heat-strip" role="img" aria-label="最近 14 天每天的互动次数">
            {recentDays.map((day) => (
              <div
                key={day.key}
                className={`heat-cell is-level-${heatLevel(day.count)} ${day.isToday ? 'is-today' : ''}`}
                title={`${day.month}月${day.day}日 · ${day.count} 次互动`}
              >
                <span>{day.day}</span>
              </div>
            ))}
          </div>
          <div className="heat-legend">
            <span>少</span>
            {[0, 1, 2, 3, 4].map((lv) => (
              <i key={lv} className={`heat-dot is-level-${lv}`} />
            ))}
            <span>多</span>
            <small>颜色越亮，当天陪它的次数越多</small>
          </div>
          <div className="heat-foot">
            <span>
              近 14 天共互动 <b>{total14}</b> 次
            </span>
            <span>
              其中有 <b>{days14}</b> 天在陪它
            </span>
          </div>
        </div>

        <div className="growth-card">
          <div className="growth-card-head">
            <strong>最近的陪伴</strong>
            <small>{stats.total ? `共 ${stats.total} 条记录` : '还没有记录'}</small>
          </div>
          {recentRows.length ? (
            <ul className="recent-list">
              {recentRows.map((row) => (
                <li key={row.id || `${row.pet_id}-${row.created_at}`}>
                  <span
                    className={`recent-dot ${row.type === 'feed' ? 'is-feed' : ''}`}
                    aria-hidden="true"
                  >
                    {row.type === 'feed' ? '🍪' : '🐾'}
                  </span>
                  <span className="recent-main">
                    <strong>{petNameOf(row.pet_id)}</strong>
                    <em>
                      {CARE_LABEL[row.type] || '互动'} +{Math.max(0, Number(row.delta) || 0)}
                    </em>
                  </span>
                  <time dateTime={row.created_at}>{formatRelativeTime(row.created_at)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="recent-empty">还没有互动记录。打开一只宠物，摸摸头或投喂零食，这里就会出现第一条记录。</p>
          )}
        </div>
      </div>

      <section className="achievement-wall">
        <div className="achievement-head">
          <div>
            <h2>成就墙</h2>
            <p>每一次摸摸头、投喂、连续陪伴和升级都会在这里留下徽章。</p>
          </div>
          <span className="achievement-count">
            已解锁 <b>{unlocked}</b> / {achievements.length}
          </span>
        </div>

        <div className="achievement-grid">
          {achievements.map((item) => (
            <article
              key={item.key}
              className={`achievement-card ${item.unlocked ? 'is-unlocked' : 'is-locked'}`}
              title={item.desc}
            >
              <div className="achievement-icon" aria-hidden="true">
                {item.icon}
              </div>
              <div className="achievement-info">
                <div className="achievement-title">
                  <strong>{item.label}</strong>
                  <span className="achievement-state">{item.unlocked ? '已达成' : '未解锁'}</span>
                </div>
                <p>{item.desc}</p>
                <div className="achievement-bar">
                  <span style={{ width: `${item.progress * 100}%` }} />
                </div>
                <small>{item.unlocked ? '✓ 已解锁' : `${item.current} / ${item.target}`}</small>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}