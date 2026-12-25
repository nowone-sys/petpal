import { Suspense, lazy, useState } from 'react'
import { PetPortrait } from './PetViewer2D'
import { SPECIES_LABEL, levelInfo, petExp } from '../lib/petModels'

// 卡片直接展示粒子宠物：延迟加载 Three.js，加载期间先用像素画像占位
const PetViewer3D = lazy(() => import('./PetViewer3D'))

export default function PetCard({ pet, onClick, isDesktop = false, onSetDesktop }) {
  const palette = pet.palette?.length ? pet.palette : ['#c9b6ff', '#8f7bff', '#efe9ff']
  const level = levelInfo(petExp(pet))
  // 浏览器不支持 WebGL 时退回像素画像，避免卡片空白
  const [fallback2d, setFallback2d] = useState(false)

  return (
    <div
      className={`pet-card ${isDesktop ? 'is-desktop' : ''}`}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick?.()
        }
      }}
      style={{
        '--tint-a': `${palette[0]}2e`,
        '--tint-b': `${palette[1] || palette[0]}14`,
      }}
    >
      {isDesktop ? (
        <span className="pet-card-pin is-on">当前桌宠</span>
      ) : (
        <button
          type="button"
          className="pet-card-pin"
          onClick={(e) => {
            e.stopPropagation()
            onSetDesktop?.()
          }}
        >
          设为桌宠
        </button>
      )}
      <div className="pet-card-visual">
        {fallback2d ? (
          <PetPortrait pet={pet} size={200} />
        ) : (
          <div className="pet-card-particle" aria-hidden="true">
            <Suspense fallback={<PetPortrait pet={pet} size={200} />}>
              <PetViewer3D
                pet={pet}
                level={level.level}
                interactive={false}
                showHint={false}
                autoRotate={false}
                onUnsupported={() => setFallback2d(true)}
              />
            </Suspense>
          </div>
        )}
      </div>
      <div className="pet-card-body">
        <div className="pet-card-title">
          <strong>{pet.name}</strong>
          <span>{SPECIES_LABEL[pet.species] || '宠物'}</span>
        </div>
        <div className="pet-card-level">
          <span className="level-badge small">Lv.{level.level}</span>
          <span className="pet-card-level-name">
            {level.name}
            {level.isMax && level.stars > 0 ? ` ★×${level.stars}` : ''}
          </span>
        </div>
        <div
          className={`level-bar small ${level.isMax ? 'is-star' : ''}`}
          aria-label={`等级 ${level.level}，经验 ${level.exp}${level.isMax ? `，亲密度星星 ${level.stars} 颗` : ''}`}
        >
          <span style={{ width: `${(level.isMax ? level.starProgress : level.progress) * 100}%` }} />
        </div>
        <div className="pet-card-meta">
          <span>{pet.source === 'photo' ? '照片生成' : '基础款'}</span>
          <span>
            {level.isMax
              ? level.stars > 0
                ? `满级 · ★×${level.stars}`
                : '已满级'
              : `${level.exp} / ${level.nextNeed} 点`}
          </span>
        </div>
      </div>
    </div>
  )
}
