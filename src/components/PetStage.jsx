import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import PetViewer2D from './PetViewer2D'
import {
  DAILY_CAP,
  IDLE_ACTIONS,
  SPECIES_LABEL,
  levelInfo,
  petExp,
  readCare,
} from '../lib/petModels'

// 延迟加载 Three.js：只有真正打开 3D 视角时才下载 three 相关 chunk，
// 首屏（宠物库 / 2D 像素）无需加载 ~117KB 的 three 代码。
const PetViewer3D = lazy(() => import('./PetViewer3D'))

const PET_GAIN = 4
const FEED_GAIN = 10

const INTROS = {
  cat: '会趴在你的屏幕角落打盹，也会在你点击时开心地跳起来。',
  dog: '尾巴摇个不停，最喜欢和你玩「摸摸头」的小游戏。',
  bunny: '安静又好奇，喜欢用鼻子碰碰你的指尖。',
}

export default function PetStage({ pet, onClose, onInteract, onDelete }) {
  const viewerRef = useRef(null)
  const [mode, setMode] = useState('3d')
  const [autoRotate, setAutoRotate] = useState(true)
  // 正在播放的动作（由 3D 视图回报，用来高亮对应的动作按钮）
  const [playing, setPlaying] = useState(null)
  // 点击动作按钮时发给 3D 视图的播放请求：每次都是新对象，连点同一个动作也会重新触发
  const [playRequest, setPlayRequest] = useState(null)
  const playSeq = useRef(0)

  const exp = petExp(pet)
  const level = levelInfo(exp)
  const care = readCare(pet)
  const petRoom = Math.max(0, DAILY_CAP.pet - care.pet)
  const feedRoom = Math.max(0, DAILY_CAP.feed - care.feed)
  const days = Math.max(
    1,
    Math.ceil((Date.now() - new Date(pet.created_at || Date.now()).getTime()) / 86400000)
  )

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // 2D 像素模式没有动作动画：点动作按钮时自动切回 3D，加载好后立刻播放
  useEffect(() => {
    if (mode !== '3d') setPlaying(null)
  }, [mode])

  const triggerAction = (key) => {
    if (mode !== '3d') setMode('3d')
    playSeq.current += 1
    setPlayRequest({ key, seq: playSeq.current })
  }

  const handleBurst = (amount, type = 'pet', room = 0) => {
    if (room <= 0) return
    onInteract(amount, type)
    viewerRef.current?.burst?.()
  }

  return (
    <div className="modal-overlay stage-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="stage-panel">
        <div className="stage-viewer">
          <div className="viewport-topbar">
            <div className="segmented">
              <button
                type="button"
                className={mode === '3d' ? 'active' : ''}
                onClick={() => setMode('3d')}
              >
                3D 粒子
              </button>
              <button
                type="button"
                className={mode === '2d' ? 'active' : ''}
                onClick={() => setMode('2d')}
              >
                2D 像素
              </button>
            </div>
            {mode === '3d' && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setAutoRotate((v) => !v)}
              >
                {autoRotate ? '暂停旋转' : '自动旋转'}
              </button>
            )}
          </div>
          {mode === '3d' ? (
            <Suspense
              fallback={
                <div className="viewer3d">
                  <div className="viewer-fallback">正在加载 3D 粒子…</div>
                </div>
              }
            >
              <PetViewer3D
                ref={viewerRef}
                pet={pet}
                level={level.level}
                autoRotate={autoRotate}
                playRequest={playRequest}
                onAction={setPlaying}
                onInteract={() => onInteract(PET_GAIN, 'pet')}
                onUnsupported={() => setMode('2d')}
              />
            </Suspense>
          ) : (
            <PetViewer2D
              ref={viewerRef}
              pet={pet}
              onInteract={() => onInteract(PET_GAIN, 'pet')}
            />
          )}
        </div>

        <aside className="stage-info">
          <div className="stage-head">
            <div>
              <span className="stage-kicker">
                {SPECIES_LABEL[pet.species] || '宠物'} ·{' '}
                {pet.source === 'photo' ? '照片生成' : '基础款'}
              </span>
              <h2>{pet.name}</h2>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
              ×
            </button>
          </div>

          <p className="stage-intro">{INTROS[pet.species] || INTROS.cat}</p>

          {pet.source === 'photo' && pet.photo_url && (
            <div className="source-photo">
              <img src={pet.photo_url} alt="原始照片" />
              <div>
                <strong>原始照片</strong>
                <span>已提取主色与斑纹</span>
              </div>
            </div>
          )}

          <div className="level-card">
            <div className="level-top">
              <span className="level-badge">Lv.{level.level}</span>
              <div className="level-name">
                <strong>
                  {level.name}
                  {level.isMax && (
                    <span className="level-stars" aria-label={`亲密度星星 ${level.stars} 颗`}>
                      ★ × {level.stars}
                    </span>
                  )}
                </strong>
                <p>{level.note}</p>
              </div>
            </div>
            <div
              className={`level-bar ${level.isMax ? 'is-star' : ''}`}
              aria-label={
                level.isMax
                  ? `已满级，亲密度星星 ${level.stars} 颗`
                  : `等级 ${level.level}，经验 ${level.exp}`
              }
            >
              <span style={{ width: `${(level.isMax ? level.starProgress : level.progress) * 100}%` }} />
            </div>
            <div className="level-foot">
              <span>
                {level.isMax
                  ? `已满级 · 距下一颗亲密度星星还需 ${level.nextStarNeed - exp} 点`
                  : `距 Lv.${level.level + 1}「${level.nextName}」还需 ${level.nextNeed - exp} 点`}
              </span>
              <b>
                {level.isMax
                  ? `${level.stars > 0 ? `★ × ${level.stars} · ` : ''}${exp} 点`
                  : `${exp} / ${level.nextNeed}`}
              </b>
            </div>
          </div>

          <div className="cap-block">
            <div className="cap-head">
              <span>今日额度</span>
              <small>每天 0 点刷新</small>
            </div>
            <div className="cap-row">
              <span>陪伴</span>
              <div className="cap-bar">
                <span style={{ width: `${(care.pet / DAILY_CAP.pet) * 100}%` }} />
              </div>
              <b>
                {care.pet} / {DAILY_CAP.pet}
              </b>
            </div>
            <div className="cap-row">
              <span>投喂</span>
              <div className="cap-bar is-feed">
                <span style={{ width: `${(care.feed / DAILY_CAP.feed) * 100}%` }} />
              </div>
              <b>
                {care.feed} / {DAILY_CAP.feed}
              </b>
            </div>
          </div>

          <div className="idle-block">
            <div className="idle-head">
              <span>待机动作</span>
              <small>每升一级解锁一个 · 点击即触发</small>
            </div>
            <div className="idle-list" role="group" aria-label="待机动作，点击播放">
              {IDLE_ACTIONS.map((action) => {
                const unlocked = action.level <= level.level
                const active = unlocked && playing === action.key
                return (
                  <button
                    key={action.key}
                    type="button"
                    className={`idle-chip ${unlocked ? 'is-on' : 'is-locked'} ${active ? 'is-playing' : ''}`}
                    disabled={!unlocked}
                    aria-pressed={active}
                    title={
                      unlocked
                        ? `点一下，让${pet.name}做「${action.label}」`
                        : `升到 Lv.${action.level} 解锁「${action.label}」`
                    }
                    onClick={() => unlocked && triggerAction(action.key)}
                  >
                    {action.label}
                    {!unlocked && <em>Lv.{action.level}</em>}
                  </button>
                )
              })}
            </div>
            <p className="idle-tip">
              {mode === '3d'
                ? `点一下动作名，${pet.name}就会立刻做给你看；不点也会自己随机做。`
                : '点动作名会自动切到 3D 粒子视角并播放（2D 像素模式没有动作动画）。'}
            </p>
          </div>

          <div className="stage-stats">
            <div>
              <b>{days}</b>
              <span>陪伴天数</span>
            </div>
            <div>
              <b>Lv.{level.level}</b>
              <span>当前等级</span>
            </div>
            <div>
              <b>{pet.source === 'photo' ? '专属' : '预设'}</b>
              <span>外观来源</span>
            </div>
          </div>

          <div className="stage-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={petRoom <= 0}
              onClick={() => handleBurst(PET_GAIN, 'pet', petRoom)}
            >
              {petRoom > 0 ? `摸摸头 +${Math.min(PET_GAIN, petRoom)}` : '今天陪满了'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={feedRoom <= 0}
              onClick={() => handleBurst(FEED_GAIN, 'feed', feedRoom)}
            >
              {feedRoom > 0 ? `投喂零食 +${Math.min(FEED_GAIN, feedRoom)}` : '今天喂饱了'}
            </button>
          </div>

          <button type="button" className="btn btn-danger-ghost" onClick={() => onDelete(pet)}>
            删除这只宠物
          </button>

          <p className="stage-tip">提示：拖动旋转视角，点击宠物本体也能增加经验；额度用完会等到明天刷新。</p>
        </aside>
      </div>
    </div>
  )
}
