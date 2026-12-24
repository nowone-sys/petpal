import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  IDLE_ACTIONS,
  createPetTextureCanvas,
  mulberry32,
  petSeed,
  resolveColors,
} from '../lib/petModels'

const HEART_TOTAL = 8

/** 0~1 的平滑阶跃（超出范围自动夹紧），待机动画里做缓入缓出用。 */
function smooth01(v) {
  const x = Math.min(1, Math.max(0, v))
  return x * x * (3 - 2 * x)
}

/**
 * 用基础几何体拼出一只坐姿猫：躯干、后腿、前腿、头、耳、口鼻、眼、尾。
 * 全部是光滑曲面 + 真实光照，不依赖任何外部模型文件。
 */
function buildCat(pet, rng) {
  const colors = resolveColors(pet)
  const group = new THREE.Group()
  const disposables = []

  const texture = new THREE.CanvasTexture(createPetTextureCanvas(pet, 512))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 4
  disposables.push(texture)

  const fur = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0.01 })

  // 带虎斑的毛皮：在着色器里按模型局部坐标生成条纹，
  // 条纹随曲面起伏、只在背侧出现，不会有贴片浮在表面
  const furStripe = fur.clone()
  furStripe.onBeforeCompile = (shader) => {
    shader.uniforms.uAccent = { value: new THREE.Color(colors.body).multiplyScalar(0.68) }
    shader.vertexShader = `varying vec3 vLocal;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vLocal = position;'
    )
    shader.fragmentShader = `uniform vec3 uAccent;\nvarying vec3 vLocal;\n${shader.fragmentShader}`.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float wobble = sin(vLocal.x * 3.4 + vLocal.z * 2.2) * 0.5 + sin(vLocal.y * 1.6) * 0.18;
      float band = sin(vLocal.y * 15.0 + wobble * 1.6);
      float stripe = smoothstep(0.74, 0.97, band);
      // 只有背面（局部 z 为负）有花纹，正面保持干净
      float backMask = smoothstep(0.1, -0.35, vLocal.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, stripe * backMask * 0.78);
      `
    )
  }

  const belly = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colors.belly),
    roughness: 0.86,
    metalness: 0,
  })
  const innerEar = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colors.nose),
    roughness: 0.75,
    metalness: 0,
  })
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
  disposables.push(fur, furStripe, belly, innerEar, shineMat)

  const sphereGeo = new THREE.SphereGeometry(1, 30, 22)
  disposables.push(sphereGeo)

  const blob = (mat, pos, scale, parent = group) => {
    const mesh = new THREE.Mesh(sphereGeo, mat)
    mesh.position.set(pos[0], pos[1], pos[2])
    mesh.scale.set(scale[0], scale[1], scale[2])
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // 躯干
  blob(furStripe, [0, 0.74, 0], [0.5, 0.6, 0.46])
  // 后腿（蹲坐的臀部）
  blob(furStripe, [0.31, 0.36, -0.08], [0.27, 0.3, 0.34])
  blob(furStripe, [-0.31, 0.36, -0.08], [0.27, 0.3, 0.34])
  // 前腿：整条腿（腿 + 爪 + 爪趾）挂在肩部枢轴上，待机「舔爪子」时可以直接抬起
  const legGeo = new THREE.CapsuleGeometry(0.105, 0.34, 8, 16)
  disposables.push(legGeo)
  const frontLegs = []
  ;[0.21, -0.21].forEach((x) => {
    const pivot = new THREE.Group()
    pivot.position.set(x, 0.5, 0.26)
    group.add(pivot)

    const leg = new THREE.Mesh(legGeo, fur)
    leg.position.set(0, -0.17, 0)
    leg.rotation.x = 0.05
    leg.castShadow = true
    pivot.add(leg)

    // 前爪
    blob(belly, [0, -0.38, 0.05], [0.13, 0.095, 0.155], pivot)
    // 爪趾：前爪上方的三个小鼓包
    ;[-0.055, 0, 0.055].forEach((dx) => {
      blob(belly, [dx, -0.315, 0.1], [0.036, 0.03, 0.05], pivot)
    })

    frontLegs.push(pivot)
  })
  // 胸口浅色毛
  blob(belly, [0, 0.68, 0.3], [0.26, 0.32, 0.16])

  const species = pet.species || 'cat'

  // 头整体挂在一个枢轴上：点头、歪头、梳理毛发都靠它转，
  // 这样眼睛、耳朵、胡须会跟着一起动，不会出现五官错位
  const headGroup = new THREE.Group()
  headGroup.position.set(0, 1.44, 0.05)
  group.add(headGroup)

  // 头
  const head = blob(furStripe, [0, 0, 0], [0.42, 0.38, 0.4], headGroup)
  // 脸颊
  blob(fur, [0.18, -0.09, 0.19], [0.17, 0.15, 0.16], headGroup)
  blob(fur, [-0.18, -0.09, 0.19], [0.17, 0.15, 0.16], headGroup)
  // 口鼻
  blob(belly, [0, -0.12, 0.27], [0.2, 0.135, 0.16], headGroup)
  // 鼻头
  const nose = blob(innerEar, [0, -0.07, 0.4], [0.052, 0.04, 0.038], headGroup)

  // 耳朵：按物种区分——猫是尖三角，狗是垂耳，兔子是长耳
  if (species === 'bunny') {
    const earGeo = new THREE.CapsuleGeometry(0.088, 0.42, 6, 16)
    const innerGeo = new THREE.CapsuleGeometry(0.05, 0.32, 6, 14)
    disposables.push(earGeo, innerGeo)
    ;[1, -1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, fur)
      ear.position.set(side * 0.15, 0.5, -0.06)
      ear.rotation.z = side * -0.09
      ear.rotation.x = -0.06
      ear.scale.z = 0.55
      ear.castShadow = true
      headGroup.add(ear)

      const inner = new THREE.Mesh(innerGeo, innerEar)
      inner.position.set(side * 0.15, 0.5, -0.005)
      inner.rotation.z = side * -0.09
      inner.rotation.x = -0.06
      inner.scale.z = 0.45
      headGroup.add(inner)
    })
  } else if (species === 'dog') {
    const earGeo = new THREE.SphereGeometry(1, 22, 18)
    disposables.push(earGeo)
    ;[1, -1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, fur)
      ear.position.set(side * 0.36, 0, -0.03)
      ear.scale.set(0.1, 0.2, 0.09)
      ear.rotation.z = side * 0.34
      ear.castShadow = true
      headGroup.add(ear)

      const inner = new THREE.Mesh(earGeo, innerEar)
      inner.position.set(side * 0.365, -0.02, 0.01)
      inner.scale.set(0.075, 0.15, 0.055)
      inner.rotation.z = side * 0.34
      headGroup.add(inner)
    })
  } else {
    const earGeo = new THREE.ConeGeometry(0.215, 0.42, 20)
    const innerEarGeo = new THREE.ConeGeometry(0.15, 0.3, 18)
    disposables.push(earGeo, innerEarGeo)
    ;[1, -1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, fur)
      ear.position.set(side * 0.25, 0.32, -0.05)
      ear.rotation.z = side * -0.2
      ear.rotation.x = -0.06
      ear.scale.z = 0.6
      ear.castShadow = true
      headGroup.add(ear)

      const inner = new THREE.Mesh(innerEarGeo, innerEar)
      inner.position.set(side * 0.25, 0.315, 0.005)
      inner.rotation.z = side * -0.2
      inner.rotation.x = -0.06
      inner.scale.z = 0.45
      headGroup.add(inner)

      // 耳内绒毛
      const fluffGeo = new THREE.ConeGeometry(0.028, 0.11, 8)
      disposables.push(fluffGeo)
      ;[-1, 0, 1].forEach((k) => {
        const fluff = new THREE.Mesh(fluffGeo, belly)
        fluff.position.set(side * 0.25 + k * 0.042, 0.22, 0.012)
        fluff.rotation.z = side * -0.2
        headGroup.add(fluff)
      })
    })
  }

  // 眼睛：虹膜 + 竖直瞳孔 + 高光，整体放在一个组里方便眨眼
  const irisColor = species === 'bunny' ? 0xc9697a : species === 'dog' ? 0x8b6033 : 0xe6a63c
  const irisMat = new THREE.MeshStandardMaterial({
    color: irisColor,
    roughness: 0.34,
    metalness: 0.06,
  })
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0c0a12, roughness: 0.22 })
  disposables.push(irisMat, pupilMat)

  const eyes = []
  ;[1, -1].forEach((side) => {
    const eyeGroup = new THREE.Group()
    eyeGroup.position.set(side * 0.15, 0.03, 0.38)

    const iris = new THREE.Mesh(sphereGeo, irisMat)
    iris.scale.set(0.075, 0.095, 0.05)
    eyeGroup.add(iris)

    const pupil = new THREE.Mesh(sphereGeo, pupilMat)
    pupil.position.set(0, 0, 0.03)
    pupil.scale.set(0.019, 0.066, 0.022)
    eyeGroup.add(pupil)

    const shine = new THREE.Mesh(sphereGeo, shineMat)
    shine.position.set(side * 0.024, 0.032, 0.041)
    shine.scale.set(0.019, 0.022, 0.012)
    eyeGroup.add(shine)

    headGroup.add(eyeGroup)
    eyes.push(eyeGroup)
  })

  // 胡须：口鼻两侧各三根
  const whiskerMat = new THREE.MeshStandardMaterial({
    color: 0xf6f3ff,
    roughness: 0.55,
    transparent: true,
    opacity: 0.82,
  })
  const whiskerGeo = new THREE.CylinderGeometry(0.0038, 0.0016, 0.42, 5)
  disposables.push(whiskerMat, whiskerGeo)
  ;[1, -1].forEach((side) => {
    ;[-1, 0, 1].forEach((k) => {
      const whisker = new THREE.Mesh(whiskerGeo, whiskerMat)
      whisker.position.set(side * 0.23, -0.09 + k * 0.036, 0.39)
      whisker.rotation.z = side * (Math.PI / 2 - 0.16 - k * 0.11)
      whisker.rotation.y = side * -0.3
      headGroup.add(whisker)
    })
  })

  // 尾巴：沿曲线排列的球串，越往尖端越细（比分段圆柱自然）
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.5, -0.42),
    new THREE.Vector3(0.4, 0.32, -0.48),
    new THREE.Vector3(0.64, 0.44, -0.14),
    new THREE.Vector3(0.58, 0.72, 0.18),
    new THREE.Vector3(0.44, 0.84, 0.28),
  ])
  const tailPivot = new THREE.Group()
  // 变半径管道：先生成等半径管子，再把每一圈顶点按锥度缩放，得到平滑渐细的尾巴
  const TUBULAR = 80
  const RADIAL = 10
  const TIP_START = 0.84
  const TIP_BASE = 0.086 * (1 - TIP_START) + 0.052 * TIP_START

  // 前段线性渐细，最后一段按 sqrt 收口 → 自然圆润的尾尖（不是平切的圆盘）
  const tailRadius = (t) => {
    if (t < TIP_START) return 0.086 * (1 - t) + 0.052 * t
    const u = (t - TIP_START) / (1 - TIP_START)
    return TIP_BASE * Math.sqrt(Math.max(0, 1 - u * u))
  }

  const tailGeo = new THREE.TubeGeometry(curve, TUBULAR, 1, RADIAL, false)
  const tailPos = tailGeo.attributes.position
  const vert = new THREE.Vector3()
  const ringCenter = new THREE.Vector3()
  const ringStride = RADIAL + 1
  for (let i = 0; i < tailPos.count; i += 1) {
    const ring = Math.floor(i / ringStride)
    const t = Math.min(1, ring / TUBULAR)
    const radius = tailRadius(t)
    curve.getPointAt(t, ringCenter)
    vert.fromBufferAttribute(tailPos, i).sub(ringCenter).multiplyScalar(radius).add(ringCenter)
    tailPos.setXYZ(i, vert.x, vert.y, vert.z)
  }
  tailGeo.computeVertexNormals()
  const tail = new THREE.Mesh(tailGeo, fur)
  tail.castShadow = true
  tailPivot.add(tail)
  disposables.push(tailGeo)
  group.add(tailPivot)

  // 轻微个体差异：耳朵与头稍微歪一点，避免每只都一样
  headGroup.rotation.z = (rng() - 0.5) * 0.06
  group.rotation.y = (rng() - 0.5) * 0.12

  // 落座：把最低点对齐到 y=0
  const box = new THREE.Box3().setFromObject(group)
  group.position.y = -box.min.y
  const height = box.max.y - box.min.y

  return {
    group,
    eyes,
    tailPivot,
    nose,
    head,
    headGroup,
    frontLegs,
    disposables,
    height,
    // 模型静止时的包围盒（相对脚底原点），「翻个滚」时用来算滚到哪个角度时身体哪一点着地
    bounds: {
      min: [box.min.x, box.min.y, box.min.z],
      max: [box.max.x, box.max.y, box.max.z],
    },
  }
}

const PetViewer3D = forwardRef(function PetViewer3D(
  {
    pet,
    level = 1,
    onInteract,
    // 动作开始/结束时通知外层（参数为动作 key，结束或中断时为 null），用来高亮正在做的动作按钮
    onAction,
    // 外层点击动作按钮时传入 { key, seq }，每次点击都是新对象，连点同一个动作也会重新触发
    playRequest,
    onUnsupported,
    autoRotate = true,
    showHint = true,
    // 小尺寸形态（桌宠浮层、画中画）关掉拖拽旋转与点击互动，只做自转展示
    interactive = true,
    // 可指定驱动动画的窗口：画中画里传 PiP 窗口，主页面切后台被节流时动画仍继续
    frameWindow,
  },
  ref
) {
  const mountRef = useRef(null)
  const burstRef = useRef(null)
  const actionRef = useRef(null)
  const controlsRef = useRef(null)
  const onInteractRef = useRef(onInteract)
  onInteractRef.current = onInteract
  const onActionRef = useRef(onAction)
  onActionRef.current = onAction
  // 等级变化只影响待机动作的候选池，不需要重建整个场景
  const levelRef = useRef(level)
  levelRef.current = level

  useImperativeHandle(ref, () => ({
    burst: () => burstRef.current?.(),
    // 主动播放某个待机动作；动作未解锁或正在滚/转圈途中会返回 false
    play: (key) => actionRef.current?.(key) ?? false,
  }))

  useEffect(() => {
    if (controlsRef.current && interactive) controlsRef.current.autoRotate = autoRotate
  }, [autoRotate, interactive])

  const modelKey = pet
    ? JSON.stringify([pet.id, pet.species, pet.name, pet.palette, pet.pattern])
    : 'empty'

  useEffect(() => {
    const mount = mountRef.current
    if (!mount || !pet) return undefined

    let renderer
    try {
      // 用挂载容器所属的 document 创建画布，画中画里也能正常拿到 WebGL 上下文
      const canvas = mount.ownerDocument.createElement('canvas')
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    } catch {
      mount.innerHTML =
        '<div class="viewer-fallback">当前浏览器不支持 WebGL，请切换到 2D 像素视角</div>'
      onUnsupported?.()
      return undefined
    }

    renderer.setPixelRatio(Math.min((frameWindow || window).devicePixelRatio || 1, 2))
    renderer.setClearColor(0x000000, 0)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.enablePan = false
    controls.autoRotate = interactive && autoRotate
    controls.autoRotateSpeed = 0.75
    controls.minDistance = 2.6
    controls.maxDistance = 8.5
    controls.minPolarAngle = 0.55
    controls.maxPolarAngle = Math.PI * 0.52
    controls.target.set(0, 1.02, 0)
    if (!interactive) controls.enabled = false
    controlsRef.current = controls

    const rng = mulberry32(petSeed(pet))

    /* ---------- 灯光 ---------- */
    const hemi = new THREE.HemisphereLight(0xcfd9ff, 0x2a2240, 1.15)
    scene.add(hemi)

    const key = new THREE.DirectionalLight(0xfff3e4, 2.1)
    key.position.set(-3.4, 6.2, 4.4)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.near = 1
    key.shadow.camera.far = 22
    key.shadow.camera.left = -4
    key.shadow.camera.right = 4
    key.shadow.camera.top = 4
    key.shadow.camera.bottom = -4
    key.shadow.radius = 4
    key.shadow.bias = -0.0012
    scene.add(key)

    const rim = new THREE.DirectionalLight(0x8fb9ff, 1.15)
    rim.position.set(3.6, 2.6, -3.8)
    scene.add(rim)

    const fill = new THREE.DirectionalLight(0xffd9ee, 0.4)
    fill.position.set(2.4, 1.2, 4.2)
    scene.add(fill)

    /* ---------- 地面（只接收阴影） ---------- */
    const groundGeo = new THREE.PlaneGeometry(16, 16)
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.34 })
    const ground = new THREE.Mesh(groundGeo, groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.position.y = 0.002
    ground.receiveShadow = true
    scene.add(ground)

    /* ---------- 猫咪模型 ---------- */
    const cat = buildCat(pet, rng)
    const { group: catGroup, eyes, tailPivot, headGroup, frontLegs } = cat
    scene.add(catGroup)
    const baseY = catGroup.position.y
    // 模型自带的随机朝向，待机「转圈圈」与桌宠慢速自转都叠在它上面
    const baseCatYaw = catGroup.rotation.y
    const baseHeadRoll = headGroup.rotation.z
    const baseHeadY = headGroup.position.y

    // 「翻个滚」用的近似身体轮廓（局部坐标下的一组椭圆/圆）：
    // 躯干、左右后腿、头、两只前爪。滚到任意角度时，取这些轮廓里最低的那个点，
    // 让模型原点（脚底）抬到刚好让最低点贴地的位置，这样翻滚全程都像贴着地面滚，
    // 而不是绕着脚底原地歪倒、悬在半空。
    const ROLL_PIVOT_Y = 0.8 // 绕身体重心（离脚底原点的高度）滚动
    const ROLL_SHAPES = [
      { cx: 0, cy: 0.74, ax: 0.52, ay: 0.62 },
      { cx: 0.3, cy: 0.38, ax: 0.29, ay: 0.3 },
      { cx: -0.3, cy: 0.38, ax: 0.29, ay: 0.3 },
      { cx: 0, cy: 1.42, ax: 0.44, ay: 0.42 },
      { cx: 0.21, cy: 0.135, ax: 0.105, ay: 0.105 },
      { cx: -0.21, cy: 0.135, ax: 0.105, ay: 0.105 },
    ]
    const rollSupport = (theta, sx, sy) => {
      const s = Math.sin(theta)
      const c = Math.cos(theta)
      let lowest = Infinity
      for (const sh of ROLL_SHAPES) {
        const y = sh.cx * sx * s + sh.cy * sy * c - Math.hypot(sh.ax * sx * s, sh.ay * sy * c)
        if (y < lowest) lowest = y
      }
      return lowest
    }
    // 返回翻滚到 theta、缩放为 (sx, sy) 时，catGroup 原点应有的位置
    const rollRoot = (theta, sx, sy) => ({
      x: ROLL_PIVOT_Y * sy * Math.sin(theta),
      y: -rollSupport(theta, sx, sy),
    })

    /* ---------- 背景微尘 ---------- */
    const DUST_TOTAL = 220
    const dustPositions = new Float32Array(DUST_TOTAL * 3)
    const dustRng = mulberry32(petSeed(pet) ^ 0x51ed270b)
    for (let i = 0; i < DUST_TOTAL; i += 1) {
      const r = 5 + dustRng() * 9
      const theta = dustRng() * Math.PI * 2
      const phi = Math.acos(2 * dustRng() - 1)
      dustPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      dustPositions[i * 3 + 1] = r * Math.cos(phi) * 0.6 + 2
      dustPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3))
    const dustMat = new THREE.PointsMaterial({
      color: 0xa9b4ff,
      size: 0.055,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      sizeAttenuation: true,
    })
    const dust = new THREE.Points(dustGeo, dustMat)
    scene.add(dust)

    /* ---------- 爱心 ---------- */
    // 用真实的心形网格（贝塞尔曲线轮廓）而不是方形的点精灵，
    // 这样无论多大都保持心形，不会被点尺寸量化成多边形色块。
    const heartShape = new THREE.Shape()
    heartShape.moveTo(0, 0.3)
    heartShape.bezierCurveTo(0, 0.63, 0.4, 0.73, 0.53, 0.44)
    heartShape.bezierCurveTo(0.67, 0.13, 0.24, -0.3, 0, -0.55)
    heartShape.bezierCurveTo(-0.24, -0.3, -0.67, 0.13, -0.53, 0.44)
    heartShape.bezierCurveTo(-0.4, 0.73, 0, 0.63, 0, 0.3)
    const heartGeometry = new THREE.ShapeGeometry(heartShape, 28)
    heartGeometry.center()

    const heartMeshes = Array.from({ length: HEART_TOTAL }, () => {
      const material = new THREE.MeshBasicMaterial({
        color: 0xff7aa8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(heartGeometry, material)
      mesh.visible = false
      mesh.frustumCulled = false
      scene.add(mesh)
      return mesh
    })

    const heartState = Array.from({ length: HEART_TOTAL }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 1,
    }))
    let heartCursor = 0

    let jumpY = 0
    let jumpVelocity = 0
    const triggerJump = () => {
      jumpVelocity = 3.6
    }

    const spawnHearts = () => {
      // 一次只飘 6 颗，并错开出现时间，避免堆在一起糊成一片
      for (let i = 0; i < 6; i += 1) {
        const h = heartState[heartCursor]
        heartCursor = (heartCursor + 1) % HEART_TOTAL
        h.active = true
        h.x = (rng() - 0.5) * 0.7
        h.y = 1.15 + rng() * 0.6
        // 出生在身体前方，避免生成在猫体内被遮挡
        h.z = 0.42 + rng() * 0.35
        h.vx = (rng() - 0.5) * 1.0
        h.vy = 0.85 + rng() * 0.75
        h.vz = (rng() - 0.5) * 0.4
        h.life = -(i * 0.085 + rng() * 0.05)
        h.maxLife = 0.95 + rng() * 0.45
        h.size = 0.13 + rng() * 0.055
      }
      triggerJump()
    }
    burstRef.current = spawnHearts

    /* ---------- 交互 ---------- */
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let downX = 0
    let downY = 0

    const pickables = []
    catGroup.traverse((o) => {
      if (o.isMesh) pickables.push(o)
    })

    const handlePointerDown = (e) => {
      downX = e.clientX
      downY = e.clientY
    }
    const handlePointerUp = (e) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      if (raycaster.intersectObjects(pickables, false).length) {
        spawnHearts()
        onInteractRef.current?.()
      }
    }
    if (interactive) {
      renderer.domElement.addEventListener('pointerdown', handlePointerDown)
      renderer.domElement.addEventListener('pointerup', handlePointerUp)
    }

    /* ---------- 构图：按模型实际高度自动取景 ---------- */
    const focusY = cat.height * 0.5
    const dist = Math.max(3.0, cat.height * 1.8)
    controls.target.set(0, focusY, 0)
    camera.position.set(dist * 0.42, focusY + cat.height * 0.3, dist * 0.86)
    camera.lookAt(controls.target)
    controls.update()

    const resize = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(mount)
    resize()

    /* ---------- 动画 ---------- */
    const clock = new THREE.Clock()
    const frameHost = frameWindow || window
    const raf = (frameHost.requestAnimationFrame || window.requestAnimationFrame).bind(frameHost)
    const caf = (frameHost.cancelAnimationFrame || window.cancelAnimationFrame).bind(frameHost)
    let elapsed = 0
    let frameId = 0
    let blinkTimer = 2.4
    let blinkPhase = -1

    // 待机动作状态（Lv.1~5 是原有动作，Lv.6~8 为满级曲线新增）
    const IDLE_DURATION = {
      breathe: 1.8,
      hop: 0.9,
      lick: 2.2,
      groom: 2.4,
      roll: 2.8,
      stretch: 2.6,
      spin: 1.8,
      wave: 2.2,
    }
    let idleKey = ''
    let idleTime = 0
    let idleCooldown = 3 + rng() * 2
    let legLift = 0
    let legLift2 = 0
    let legSwing = 0
    let legFold = 0 // 翻滚时两只前爪往怀里收拢的角度
    let spinAngle = 0
    let selfYaw = 0
    let headX = 0
    let headY = 0
    let headRoll = 0
    let headDrop = 0
    let rollAngle = 0
    let rollShiftX = 0
    let rollLift = 0
    let squashX = 1
    let squashY = 1
    let rollEyeClose = 0
    let tailAmp = 1 // 尾巴摆动幅度倍率（「呼吸摇尾」时加大）
    let notifiedAction = null // 已经通知给外层的动作，避免每帧重复回调

    const notifyAction = (key) => {
      if (notifiedAction === key) return
      notifiedAction = key
      onActionRef.current?.(key)
    }

    // 开始播放一个待机动作：自动随机和手动点击都走这里
    const startIdle = (key) => {
      const meta = IDLE_ACTIONS.find((action) => action.key === key)
      if (!meta || meta.level > (levelRef.current || 1)) return false
      // 翻滚、转圈是贴地/原地转一整圈的动作，中途打断会瞬移回站姿；快结束前先不接管
      if (idleKey && (idleKey === 'roll' || idleKey === 'spin')) {
        const cur = IDLE_DURATION[idleKey] || 1.2
        if (idleTime < cur * 0.88) return false
      }
      idleKey = key
      idleTime = 0
      if (key === 'hop') jumpVelocity = 2.7
      idleCooldown = 6 + rng() * 4
      notifyAction(key)
      return true
    }
    actionRef.current = startIdle

    const animate = () => {
      const delta = Math.min(clock.getDelta(), 0.05)
      elapsed += delta

      // 呼吸
      const breath = 1 + Math.sin(elapsed * 1.5) * 0.012
      const breathY = 1 + Math.sin(elapsed * 1.5 + 0.6) * 0.01

      // 跳跃
      jumpVelocity -= 15 * delta
      jumpY += jumpVelocity * delta
      if (jumpY <= 0) {
        jumpY = 0
        jumpVelocity = 0
      }

      // 待机小动作：等级越高，会的动作越多
      idleCooldown -= delta
      if (!idleKey && idleCooldown <= 0) {
        const pool = IDLE_ACTIONS.filter(
          (action) => action.key !== 'breathe' && action.level <= (levelRef.current || 1)
        )
        if (pool.length) startIdle(pool[Math.floor(rng() * pool.length)].key)
        else idleCooldown = 6 + rng() * 4
      }

      legLift = 0
      legLift2 = 0
      legSwing = 0
      legFold = 0
      spinAngle = 0
      headX = 0
      headY = 0
      headRoll = 0
      headDrop = 0
      rollAngle = 0
      rollShiftX = 0
      rollLift = 0
      squashX = 1
      squashY = 1
      rollEyeClose = 0
      tailAmp = 1
      if (idleKey) {
        idleTime += delta
        const progress = Math.min(1, idleTime / (IDLE_DURATION[idleKey] || 1.2))
        const env = Math.sin(progress * Math.PI)
        if (idleKey === 'breathe') {
          // 呼吸摇尾：深吸一口气再缓缓呼出，胸口鼓起、头微微扬起，尾巴开心地多摇几下
          const air = Math.sin(progress * Math.PI * 2) * 0.5 + 0.5 // 吸满 → 呼尽
          squashX = 1 + 0.045 * env
          squashY = 1 + 0.025 * air * env
          headX = -0.07 * air * env
          headRoll = 0.05 * Math.sin(progress * Math.PI * 2) * env
          tailAmp = 1 + 2.2 * env
        } else if (idleKey === 'lick') {
          // 抬起一侧前爪，头低下去凑近爪垫
          legLift = 1.75 * env
          headX = 0.34 * env + Math.sin(progress * Math.PI * 6) * 0.045
          headRoll = -0.14 * env
          headDrop = 0.05 * env
        } else if (idleKey === 'groom') {
          // 头左右来回蹭，像在梳理肩上的毛
          headX = 0.26 * env
          headY = Math.sin(progress * Math.PI * 5) * 0.3 * env
          headRoll = Math.sin(progress * Math.PI * 5) * 0.1 * env
        } else if (idleKey === 'roll') {
          // 翻个滚：蓄力下蹲 → 身体绕重心贴地滚一整圈 → 落地压扁回弹。
          // 每帧按身体轮廓算出滚到该角度时最低点的位置，让它始终贴着地面滚；
          // 同时缩成一团、前爪收在胸前、眯起眼睛，铲屎官看了会想再摸一把。
          const tPush = 0.16
          const tRoll = 0.8
          let theta = 0
          if (progress < tPush) {
            // 蓄力：先朝反方向微微侧身、下蹲，前爪撑地
            const k = smooth01(progress / tPush)
            theta = -0.085 * k
            squashX = 1 + 0.04 * k
            squashY = 1 - 0.09 * k
            legLift = 0.28 * k
            legLift2 = 0.28 * k
            headX = 0.14 * k
            headDrop = 0.03 * k
          } else if (progress < tRoll) {
            const k = (progress - tPush) / (tRoll - tPush)
            // 起步慢、中段快、收尾稳（easeInOutCubic），滚起来有重量感
            const eased = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
            const tuck = Math.sin(k * Math.PI)
            // 从蓄力姿势过渡到缩成一团（团起来滚更紧凑，也更像真猫）
            const m = smooth01(k / 0.16)
            const compact = 1 - 0.11 * tuck
            theta = -0.085 * (1 - smooth01(k / 0.14)) + Math.PI * 2 * eased
            squashX = 1.04 + (compact - 1.04) * m
            squashY = 0.91 + (compact - 0.91) * m
            const liftA = 0.5 + 0.08 * Math.sin(k * Math.PI * 3)
            const liftB = 0.5 - 0.08 * Math.sin(k * Math.PI * 3)
            legLift = 0.28 * (1 - m) + liftA * tuck
            legLift2 = 0.28 * (1 - m) + liftB * tuck
            legFold = 0.62 * tuck
            headX = 0.14 * (1 - m) + 0.4 * tuck
            headDrop = 0.03 * (1 - m) + 0.1 * tuck
            headRoll = 0.09 * tuck
            // 滚到一半时舒服地眯起眼睛
            rollEyeClose = Math.sin(Math.min(1, k) * Math.PI) ** 2
          } else {
            // 落地：先略微冲过头一点点再回正，身体压扁 → 回弹 → 站稳
            const u = (progress - tRoll) / (1 - tRoll)
            const ramp = Math.min(1, u / 0.16)
            const hit = Math.sin(ramp * Math.PI * 0.5)
            const tailU = Math.max(0, u - 0.16)
            const damp = hit * Math.exp(-3.4 * tailU) * Math.cos(tailU * Math.PI * 3)
            theta = Math.PI * 2 + 0.085 * Math.sin(u * Math.PI * 1.5) * Math.exp(-2 * u)
            squashX = 1 + 0.07 * damp
            squashY = 1 - 0.1 * damp
            legLift = 0.16 * Math.max(0, damp)
            legLift2 = 0.16 * Math.max(0, damp)
            headRoll = 0.06 * damp
          }
          rollAngle = theta
        } else if (idleKey === 'stretch') {
          // 伸懒腰：两只前爪一起向前伸出去，头跟着低下去
          legLift = 1.3 * env
          legLift2 = 1.3 * env
          headX = 0.42 * env
          headDrop = 0.1 * env
        } else if (idleKey === 'spin') {
          // 转圈圈：缓入缓出转满一整圈（easeInOutQuad）
          const eased =
            progress < 0.5
              ? 2 * progress * progress
              : 1 - Math.pow(-2 * progress + 2, 2) / 2
          spinAngle = Math.PI * 2 * eased
        } else if (idleKey === 'wave') {
          // 挥挥手：抬起一只前爪，左右轻轻摆动，头稍微歪一下
          legLift = 2.0 * env
          legSwing = Math.sin(progress * Math.PI * 6) * 0.34 * env
          headRoll = 0.1 * env
        }
        if (progress >= 1) {
          idleKey = ''
          idleTime = 0
          notifyAction(null)
        }
      }

      // 缩放：呼吸 × 翻滚时的下蹲/缩团/落地压扁
      const sxNow = breath * squashX
      const syNow = breathY * squashY
      catGroup.scale.set(sxNow, syNow, sxNow)
      if (rollAngle) {
        // 翻滚中：绕身体重心滚，脚底原点跟着重心的位置移动，保证身体最低点贴着地面
        const root = rollRoot(rollAngle, sxNow, syNow)
        rollShiftX = root.x
        rollLift = root.y - baseY
      }
      catGroup.position.x = rollShiftX
      catGroup.position.y = baseY + jumpY + rollLift
      catGroup.rotation.z = rollAngle
      // rotation.y = 模型初始朝向 + 桌宠慢速自转 + 待机转圈（转满一圈时回到原位，不会跳变）
      catGroup.rotation.y = baseCatYaw + selfYaw + spinAngle
      frontLegs[0].rotation.x = -legLift
      frontLegs[1].rotation.x = -legLift2
      // rotation.z：挥手时单爪摆动 + 翻滚时双爪向胸前收拢（左爪 +、右爪 −）
      frontLegs[0].rotation.z = legSwing - legFold
      frontLegs[1].rotation.z = legFold
      headGroup.rotation.x = headX
      headGroup.rotation.y = headY
      headGroup.rotation.z = baseHeadRoll + headRoll
      headGroup.position.y = baseHeadY - headDrop

      // 尾巴摆动
      tailPivot.rotation.y = Math.sin(elapsed * 1.05) * 0.16 * tailAmp
      tailPivot.rotation.x = Math.sin(elapsed * 0.7 + 1.2) * 0.05 * tailAmp

      // 眨眼
      blinkTimer -= delta
      if (blinkTimer <= 0 && blinkPhase < 0) {
        blinkPhase = 0
        blinkTimer = 2.6 + rng() * 2.4
      }
      let blinkClose = 0
      if (blinkPhase >= 0) {
        blinkPhase += delta / 0.14
        const t = Math.min(1, blinkPhase)
        blinkClose = Math.sin(t * Math.PI)
        if (t >= 1) blinkPhase = -1
      }
      // 眨眼与「翻个滚」时舒服地眯眼叠加，取闭合程度更大的那个
      const eyeShut = Math.max(blinkClose, rollEyeClose)
      eyes.forEach((eye) => {
        eye.scale.y = 1 - 0.9 * eyeShut
      })

      // 爱心
      for (let i = 0; i < HEART_TOTAL; i += 1) {
        const h = heartState[i]
        const mesh = heartMeshes[i]
        if (!h.active) {
          if (mesh.visible) mesh.visible = false
          continue
        }
        h.life += delta
        if (h.life < 0) {
          // 还没到出场时间
          mesh.visible = false
          continue
        }
        if (h.life >= h.maxLife) {
          h.active = false
          mesh.visible = false
          continue
        }
        h.x += h.vx * delta
        h.y += h.vy * delta
        h.vy -= 0.1 * delta
        h.z += h.vz * delta
        const progress = h.life / h.maxLife
        // 前 15% 有一个轻微弹出现象，末尾随透明度一起收小
        const pop = 0.72 + 0.36 * Math.min(1, progress / 0.15)
        mesh.visible = true
        mesh.position.set(h.x, h.y, h.z)
        mesh.scale.setScalar(h.size * pop)
        mesh.material.opacity = Math.pow(Math.sin(progress * Math.PI), 0.75) * 0.95
        mesh.quaternion.copy(camera.quaternion)
      }

      dust.rotation.y = elapsed * 0.02

      // 不可交互的小尺寸形态用缓慢自转代替手动旋转（叠在 baseCatYaw 之上，不影响待机转圈）
      if (!interactive) selfYaw += delta * 0.35

      controls.update()
      renderer.render(scene, camera)
      frameId = raf(animate)
    }
    frameId = raf(animate)

    return () => {
      caf(frameId)
      observer.disconnect()
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
      renderer.domElement.removeEventListener('pointerup', handlePointerUp)
      controls.dispose()
      controlsRef.current = null
      cat.disposables.forEach((d) => d.dispose())
      groundGeo.dispose()
      groundMat.dispose()
      dustGeo.dispose()
      dustMat.dispose()
      heartGeometry.dispose()
      heartMeshes.forEach((m) => m.material.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
      burstRef.current = null
      actionRef.current = null
      // 场景销毁（关掉详情、换宠物、切回 2D）时，正在播放的动作也就停了，通知外层取消高亮
      onActionRef.current?.(null)
    }
  }, [modelKey])

  // 动作按钮的播放请求：放在场景 effect 之后，保证首次挂载（或从 2D 切回 3D 懒加载完成）时 actionRef 已就绪
  useEffect(() => {
    if (playRequest?.key) actionRef.current?.(playRequest.key)
  }, [playRequest])

  return (
    <div className="viewer3d">
      <div ref={mountRef} className="viewer-canvas" />
      {showHint && <div className="viewer-hint">拖动旋转 · 滚轮缩放 · 点击猫咪互动</div>}
    </div>
  )
})

export default PetViewer3D
