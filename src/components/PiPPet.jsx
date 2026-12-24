import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PetSprite } from './PetViewer2D'
import { levelInfo, petExp } from '../lib/petModels'

const PetViewer3D = lazy(() => import('./PetViewer3D'))

const HEART_D =
  'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z'

// 把主文档的样式表复制进画中画窗口，否则那边是空白无样式的文档
function cloneStyles(target) {
  document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    target.head.append(node.cloneNode(true))
  })
}

export function isPiPSupported() {
  return Boolean(window.documentPictureInPicture?.requestWindow)
}

export default function PiPPet({ pet, form = '2d', onFormChange, onClose }) {
  const [host, setHost] = useState(null)
  const [frameWindow, setFrameWindow] = useState(null)
  const [hearts, setHearts] = useState([])
  const [hopping, setHopping] = useState(false)
  const stageRef = useRef(null)
  const formRef = useRef(null)
  const form2dRef = useRef(null)
  const form3dRef = useRef(null)
  const heartSeq = useRef(0)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onFormChangeRef = useRef(onFormChange)
  onFormChangeRef.current = onFormChange
  const pipWinRef = useRef(null)
  const petName = pet.name
  const level = useMemo(() => levelInfo(petExp(pet)), [pet])

  // 只开一次窗：之后换桌宠只更新窗口里的内容，不重新申请窗口
  useEffect(() => {
    let disposed = false

    const open = async () => {
      let win = null
      try {
        win = await window.documentPictureInPicture.requestWindow({ width: 220, height: 280 })
      } catch {
        onCloseRef.current?.()
        return
      }
      if (disposed) {
        win.close()
        return
      }
      pipWinRef.current = win
      cloneStyles(win.document)
      win.document.body.style.margin = '0'
      win.document.body.style.overflow = 'hidden'
      const mount = win.document.createElement('div')
      win.document.body.append(mount)
      // 用户从窗口系统关掉浮窗时，同步回 React 状态
      win.addEventListener('pagehide', () => onCloseRef.current?.())
      setHost(mount)
      setFrameWindow(win)
    }

    open()
    return () => {
      disposed = true
      const win = pipWinRef.current
      if (win && !win.closed) win.close()
    }
  }, [])

  useEffect(() => {
    const win = pipWinRef.current
    if (win && !win.closed) win.document.title = petName
  }, [petName, host])

  const poke = useCallback(() => {
    const id = (heartSeq.current += 1)
    setHearts((prev) => [...prev, { id, dx: Math.round((Math.random() * 2 - 1) * 26) }])
    setHopping(true)
    // 爱心与跳跃只做视觉反馈，到点就从状态里清掉，避免节点堆积
    window.setTimeout(() => {
      setHearts((prev) => prev.filter((item) => item.id !== id))
    }, 1100)
    window.setTimeout(() => setHopping(false), 460)
  }, [])

  // 画中画属于另一个 document，React 的合成事件不一定能收到，这里直接绑原生事件
  useEffect(() => {
    const node = stageRef.current
    if (!node) return undefined
    node.addEventListener('click', poke)
    return () => node.removeEventListener('click', poke)
  }, [poke, host])

  // 浮窗里的 2D / 3D 切换同样用原生事件，避免跨 document 收不到点击
  useEffect(() => {
    const to2d = form2dRef.current
    const to3d = form3dRef.current
    if (!to2d || !to3d) return undefined
    const pick2d = (e) => {
      e.stopPropagation()
      onFormChangeRef.current?.('2d')
    }
    const pick3d = (e) => {
      e.stopPropagation()
      onFormChangeRef.current?.('3d')
    }
    to2d.addEventListener('click', pick2d)
    to3d.addEventListener('click', pick3d)
    return () => {
      to2d.removeEventListener('click', pick2d)
      to3d.removeEventListener('click', pick3d)
    }
  }, [host])

  if (!host) return null

  return createPortal(
    <div className="pip-pet">
      <div
        ref={stageRef}
        className={`pip-pet-stage ${hopping ? 'is-hopping' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={`摸摸 ${pet.name}`}
      >
        {form === '3d' ? (
          <div className="pip-pet-3d">
            <Suspense fallback={null}>
              <PetViewer3D
                pet={pet}
                level={level.level}
                interactive={false}
                autoRotate={false}
                showHint={false}
                frameWindow={frameWindow}
              />
            </Suspense>
          </div>
        ) : (
          <PetSprite pet={pet} size={96} frameWindow={frameWindow} />
        )}
        {hearts.map((heart) => (
          <svg
            key={heart.id}
            className="pip-heart"
            viewBox="0 0 24 24"
            aria-hidden="true"
            style={{ '--dx': `${heart.dx}px` }}
          >
            <path d={HEART_D} />
          </svg>
        ))}
      </div>
      <div className="pip-pet-form" ref={formRef}>
        <button
          type="button"
          ref={form2dRef}
          className={form === '2d' ? 'is-on' : ''}
          aria-pressed={form === '2d'}
        >
          2D
        </button>
        <button
          type="button"
          ref={form3dRef}
          className={form === '3d' ? 'is-on' : ''}
          aria-pressed={form === '3d'}
        >
          3D
        </button>
      </div>
      <div className="pip-pet-meta">
        <strong>{pet.name}</strong>
        <span>
          Lv.{level.level} · {level.name}
        </span>
      </div>
    </div>,
    host
  )
}
