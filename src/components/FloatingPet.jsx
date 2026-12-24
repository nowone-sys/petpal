import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { PetSprite } from './PetViewer2D'
import { levelInfo, petExp } from '../lib/petModels'

const PetViewer3D = lazy(() => import('./PetViewer3D'))

const SIZE = 112
const MARGIN = 8
const DRAG_THRESHOLD = 5

function positionKey(userId) {
  return `petpal:float-pos:${userId || 'guest'}`
}

function readPosition(userId) {
  try {
    const raw = JSON.parse(localStorage.getItem(positionKey(userId)) || 'null')
    if (raw && Number.isFinite(raw.x) && Number.isFinite(raw.y)) return raw
  } catch {
    // 存的是坏的也不影响：退回默认位置
  }
  return {
    x: Math.max(MARGIN, window.innerWidth - SIZE - 28),
    y: Math.max(MARGIN, window.innerHeight - SIZE - 46),
  }
}

export default function FloatingPet({
  pet,
  userId,
  form = '2d',
  onFormChange,
  onOpen,
  onHide,
}) {
  const [pos, setPos] = useState(() => readPosition(userId))
  const [dragging, setDragging] = useState(false)
  const posRef = useRef(pos)
  const dragRef = useRef({ active: false, moved: false, dx: 0, dy: 0, pointerId: -1, startX: 0, startY: 0 })
  const level = levelInfo(petExp(pet))

  const clamp = useCallback((x, y) => ({
    x: Math.max(MARGIN, Math.min(window.innerWidth - SIZE - MARGIN, x)),
    y: Math.max(MARGIN, Math.min(window.innerHeight - SIZE - MARGIN, y)),
  }), [])

  const apply = useCallback((next) => {
    posRef.current = next
    setPos(next)
  }, [])

  // 窗口变小或转屏后，把宠物拉回可视区
  useEffect(() => {
    const onResize = () => apply(clamp(posRef.current.x, posRef.current.y))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [apply, clamp])

  // 其他标签页拖动过后，这里跟着同步；本页正在拖时不打断当前手势
  useEffect(() => {
    const key = positionKey(userId)
    const onStorage = (e) => {
      if (e.key !== key || dragRef.current.active) return
      let next = null
      try {
        next = JSON.parse(e.newValue || 'null')
      } catch {
        return
      }
      if (!next || !Number.isFinite(next.x) || !Number.isFinite(next.y)) return
      apply(clamp(next.x, next.y))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [apply, clamp, userId])

  const handlePointerDown = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    dragRef.current = {
      active: true,
      moved: false,
      dx: e.clientX - rect.left,
      dy: e.clientY - rect.top,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e) => {
    const drag = dragRef.current
    if (!drag.active) return
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_THRESHOLD) {
      drag.moved = true
      setDragging(true)
    }
    if (drag.moved) apply(clamp(e.clientX - drag.dx, e.clientY - drag.dy))
  }

  const handlePointerUp = (e) => {
    const drag = dragRef.current
    if (!drag.active) return
    drag.active = false
    setDragging(false)
    if (e.currentTarget.hasPointerCapture?.(drag.pointerId)) {
      e.currentTarget.releasePointerCapture(drag.pointerId)
    }
    if (drag.moved) {
      // 拖动结束才落盘，避免移动过程中频繁写 localStorage
      try {
        localStorage.setItem(positionKey(userId), JSON.stringify(posRef.current))
      } catch {
        // 存储不可用就只在本次会话里记住位置
      }
      return
    }
    onOpen?.(pet.id)
  }

  return (
    <div
      className={`floating-pet ${dragging ? 'is-dragging' : ''} ${form === '3d' ? 'is-3d' : ''}`}
      style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${SIZE}px` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="button"
      tabIndex={0}
      aria-label={`拖动 ${pet.name} 到任意位置，点击打开它的主页`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen?.(pet.id)
        }
      }}
    >
      {form === '3d' ? (
        <div className="floating-pet-3d">
          <Suspense fallback={null}>
            <PetViewer3D
              pet={pet}
              level={level.level}
              interactive={false}
              autoRotate={false}
              showHint={false}
            />
          </Suspense>
        </div>
      ) : (
        <PetSprite pet={pet} size={SIZE - 16} />
      )}
      <div className="floating-pet-form" onPointerDown={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={form === '2d' ? 'is-on' : ''}
          onClick={(e) => {
            e.stopPropagation()
            onFormChange?.('2d')
          }}
        >
          2D
        </button>
        <button
          type="button"
          className={form === '3d' ? 'is-on' : ''}
          onClick={(e) => {
            e.stopPropagation()
            onFormChange?.('3d')
          }}
        >
          3D
        </button>
      </div>
      <span className="floating-pet-name">{pet.name}</span>
      <button
        type="button"
        className="floating-pet-close"
        aria-label="收起桌宠"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onHide?.()
        }}
      >
        ×
      </button>
    </div>
  )
}
