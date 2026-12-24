import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { buildVoxels, resolveColors } from '../lib/petModels'

function buildFrontView(pet) {
  const voxels = buildVoxels(pet)
  const grid = new Map()
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const v of voxels) {
    minX = Math.min(minX, v.x)
    maxX = Math.max(maxX, v.x)
    minY = Math.min(minY, v.y)
    maxY = Math.max(maxY, v.y)
    minZ = Math.min(minZ, v.z)
    maxZ = Math.max(maxZ, v.z)
    const key = `${v.x},${v.y}`
    const current = grid.get(key)
    if (!current || v.z > current.z) grid.set(key, { part: v.part, z: v.z })
  }
  return { grid, minX, maxX, minY, maxY, minZ, maxZ, colors: resolveColors(pet) }
}

function drawPet(ctx, width, height, view, offsetY = 0, blink = false) {
  const { grid, minX, maxX, minY, maxY, minZ, maxZ, colors } = view
  const cols = maxX - minX + 1
  const rows = maxY - minY + 1
  const pad = 2.2
  const cell = Math.min(width / (cols + pad * 2), height / (rows + pad * 2))
  const originX = (width - cols * cell) / 2
  const originY = (height - rows * cell) / 2 + offsetY

  // 像素轮廓
  ctx.fillStyle = 'rgba(12,8,28,0.92)'
  for (const key of grid.keys()) {
    const [x, y] = key.split(',').map(Number)
    ctx.fillRect(
      originX + (x - minX) * cell - cell * 0.14,
      originY + (maxY - y) * cell - cell * 0.14,
      cell * 1.28,
      cell * 1.28
    )
  }

  // 像素块（按深度提亮，保持立体感）
  for (const [key, cellInfo] of grid.entries()) {
    const [x, y] = key.split(',').map(Number)
    const px = originX + (x - minX) * cell
    const py = originY + (maxY - y) * cell
    const depth = (cellInfo.z - minZ) / Math.max(1, maxZ - minZ)

    if (cellInfo.part === 'eye' && blink) {
      ctx.fillStyle = colors.eye
      ctx.fillRect(px + cell * 0.1, py + cell * 0.36, cell * 0.8, cell * 0.26)
      continue
    }

    ctx.fillStyle = colors[cellInfo.part] || colors.body
    ctx.fillRect(px, py, cell + 0.5, cell + 0.5)
    ctx.fillStyle = `rgba(255,255,255,${0.05 + depth * 0.1})`
    ctx.fillRect(px, py, cell + 0.5, cell * 0.18)
  }
}

export function PetPortrait({ pet, size = 220, className = '' }) {
  const canvasRef = useRef(null)
  const view = useMemo(
    () => (pet ? buildFrontView(pet) : null),
    [pet?.id, pet?.species, pet?.palette, pet?.pattern]
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !view) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = size * dpr
    canvas.height = size * dpr
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)
    drawPet(ctx, size, size, view, 0, false)
  }, [view, size])

  return (
    <canvas
      ref={canvasRef}
      className={`pet-portrait ${className}`}
      style={{ width: '100%', maxWidth: size, aspectRatio: '1 / 1' }}
    />
  )
}

/**
 * 只有呼吸与眨眼的小尺寸像素宠物，用于桌宠浮窗。
 * frameWindow 可指定驱动动画的窗口：画中画里传入 PiP 窗口，
 * 这样主页面切到后台被节流时，动画仍由可见的浮窗继续推进。
 */
export function PetSprite({ pet, size = 96, className = '', frameWindow }) {
  const canvasRef = useRef(null)
  const view = useMemo(
    () => (pet ? buildFrontView(pet) : null),
    [pet?.id, pet?.species, pet?.palette, pet?.pattern]
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !view) return undefined
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = size * dpr
    canvas.height = size * dpr
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const host = frameWindow || window
    const raf = (host.requestAnimationFrame || window.requestAnimationFrame).bind(host)
    const caf = (host.cancelAnimationFrame || window.cancelAnimationFrame).bind(host)

    let frameId = 0
    let last = performance.now()
    let elapsed = 0
    const loop = (now) => {
      const delta = Math.min((now - last) / 1000, 0.05)
      last = now
      elapsed += delta
      ctx.clearRect(0, 0, size, size)
      const cycle = elapsed % 4.2
      const blink = cycle > 3.94 && cycle < 4.12
      const bob = Math.sin(elapsed * 1.9) * size * 0.014
      drawPet(ctx, size, size, view, bob, blink)
      frameId = raf(loop)
    }
    frameId = raf(loop)
    return () => caf(frameId)
  }, [view, size, frameWindow])

  return (
    <canvas
      ref={canvasRef}
      className={`pet-sprite ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

const PetViewer2D = forwardRef(function PetViewer2D(
  { pet, onInteract, showHint = true },
  ref
) {
  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const onInteractRef = useRef(onInteract)
  onInteractRef.current = onInteract
  const bounceVelocityRef = useRef(0)
  const bounceYRef = useRef(0)
  const [hearts, setHearts] = useState([])
  const [reacting, setReacting] = useState(false)
  const heartId = useRef(0)

  const view = useMemo(
    () => (pet ? buildFrontView(pet) : null),
    [pet?.id, pet?.species, pet?.palette, pet?.pattern]
  )

  const spawnVisuals = () => {
    setReacting(false)
    requestAnimationFrame(() => setReacting(true))
    window.setTimeout(() => setReacting(false), 620)

    const born = Date.now()
    const batch = Array.from({ length: 6 }, () => ({
      id: heartId.current++,
      left: 28 + Math.random() * 44,
      drift: (Math.random() - 0.5) * 70,
      delay: Math.random() * 0.18,
      born,
    }))
    setHearts((prev) => [...prev, ...batch].slice(-36))
    window.setTimeout(() => {
      setHearts((prev) => prev.filter((h) => Date.now() - h.born < 1500))
    }, 1600)
  }

  useImperativeHandle(ref, () => ({
    burst: () => {
      bounceVelocityRef.current = 340
      spawnVisuals()
    },
  }))

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap || !view) return undefined

    let frameId = 0
    let width = 0
    let height = 0
    let last = performance.now()
    let elapsed = 0

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = wrap.clientWidth
      height = wrap.clientHeight
      if (!width || !height) return
      canvas.width = width * dpr
      canvas.height = height * dpr
      const ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const loop = (now) => {
      const delta = Math.min((now - last) / 1000, 0.05)
      last = now
      elapsed += delta
      const ctx = canvas.getContext('2d')
      ctx.clearRect(0, 0, width, height)

      bounceYRef.current += bounceVelocityRef.current * delta
      bounceVelocityRef.current -= 1700 * delta
      if (bounceYRef.current <= 0) {
        bounceYRef.current = 0
        bounceVelocityRef.current = 0
      }

      const blinkCycle = elapsed % 4.2
      const blink = blinkCycle > 3.94 && blinkCycle < 4.12
      const bob = Math.sin(elapsed * 2.1) * height * 0.008
      drawPet(ctx, width, height, view, bob - bounceYRef.current, blink)
      frameId = requestAnimationFrame(loop)
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(wrap)
    frameId = requestAnimationFrame(loop)

    const handleClick = () => {
      bounceVelocityRef.current = 340
      spawnVisuals()
      onInteractRef.current?.()
    }
    canvas.addEventListener('pointerdown', handleClick)

    return () => {
      cancelAnimationFrame(frameId)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', handleClick)
    }
  }, [view])

  return (
    <div className={`viewer2d ${reacting ? 'is-reacting' : ''}`} ref={wrapRef}>
      <div className="pixel-bg" />
      <canvas ref={canvasRef} className="viewer-canvas" />
      <div className="heart-layer">
        {hearts.map((h) => (
          <span
            key={h.id}
            className="pixel-heart"
            style={{
              left: `${h.left}%`,
              '--drift': `${h.drift}px`,
              animationDelay: `${h.delay}s`,
            }}
          >
            ♥
          </span>
        ))}
      </div>
      {showHint && <div className="viewer-hint">点击宠物互动 · 2D 像素视角</div>}
    </div>
  )
})

export default PetViewer2D
