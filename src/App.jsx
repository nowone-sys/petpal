import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AuthScreen from './components/AuthScreen'
import CreatePetModal from './components/CreatePetModal'
import FloatingPet from './components/FloatingPet'
import GrowthPanel from './components/GrowthPanel'
import PetCard from './components/PetCard'
import PetStage from './components/PetStage'
import PiPPet, { isPiPSupported } from './components/PiPPet'
import { PetPortrait } from './components/PetViewer2D'
import {
  BASE_PETS,
  IDLE_ACTIONS,
  buildCompanionStats,
  evaluateAchievements,
  expForLevel,
  levelInfo,
  petExp,
  planCare,
} from './lib/petModels'
import {
  createPet,
  deletePet,
  getCurrentUser,
  isLocalMode,
  listInteractions,
  listPets,
  logInteraction,
  onAuthStateChange,
  seedDemoInteractions,
  signOut,
  updatePet,
  uploadPetPhoto,
} from './lib/store'

export default function App() {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(true)
  const [pets, setPets] = useState([])
  const [interactions, setInteractions] = useState([])
  const [loadingPets, setLoadingPets] = useState(false)
  const [tab, setTab] = useState('mine')
  const [activeId, setActiveId] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [adoptingKey, setAdoptingKey] = useState('')
  const [toast, setToast] = useState(null)
  const [floatHidden, setFloatHidden] = useState(true)
  const [deskPetId, setDeskPetId] = useState(null)
  const [deskForm, setDeskForm] = useState('2d')
  const [pipOpen, setPipOpen] = useState(false)
  const toastTimer = useRef(0)

  // 桌宠是否收起的偏好按用户记住；换账号后各自独立
  useEffect(() => {
    if (!user?.id) {
      setFloatHidden(true)
      setDeskPetId(null)
      setDeskForm('2d')
      return
    }
    try {
      setFloatHidden(localStorage.getItem(`petpal:float-hidden:${user.id}`) === '1')
    } catch {
      setFloatHidden(false)
    }
    try {
      setDeskPetId(localStorage.getItem(`petpal:desk-pet:${user.id}`))
      setDeskForm(localStorage.getItem(`petpal:desk-form:${user.id}`) === '3d' ? '3d' : '2d')
    } catch {
      setDeskPetId(null)
      setDeskForm('2d')
    }
  }, [user?.id])

  const setFloatVisible = (visible) => {
    setFloatHidden(!visible)
    if (!user?.id) return
    try {
      localStorage.setItem(`petpal:float-hidden:${user.id}`, visible ? '0' : '1')
    } catch {
      // 存储不可用时只影响记忆，不影响本次显示
    }
  }

  // 画中画浮窗：开窗必须在用户手势里触发，因此只切状态、由组件去请求窗口
  const togglePip = () => {
    if (pipOpen) {
      setPipOpen(false)
      return
    }
    if (!isPiPSupported()) {
      showToast('当前浏览器不支持画中画浮窗，用 Chrome / Edge 116 以上版本再试', 'error')
      return
    }
    setPipOpen(true)
  }

  const showToast = useCallback((text, tone = 'info') => {
    window.clearTimeout(toastTimer.current)
    setToast({ text, tone, id: Date.now() })
    toastTimer.current = window.setTimeout(() => setToast(null), 2800)
  }, [])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  // 指定哪只宠物上桌面：按用户记住，宠物被删掉时自动退回列表第一只
  const setDesktopPet = (id) => {
    const target = pets.find((pet) => pet.id === id)
    if (!target) return
    setDeskPetId(id)
    if (user?.id) {
      try {
        localStorage.setItem(`petpal:desk-pet:${user.id}`, id)
      } catch {
        // 存储不可用时只在本次会话生效
      }
    }
    setFloatVisible(true)
    showToast(`${target.name} 现在是你的桌宠了`)
  }

  // 桌宠形态：2D 像素 / 3D 模型，同样按用户记住
  const setDeskPetForm = (form) => {
    setDeskForm(form)
    if (!user?.id) return
    try {
      localStorage.setItem(`petpal:desk-form:${user.id}`, form)
    } catch {
      // 存储不可用时只在本次会话生效
    }
  }

  useEffect(() => {
    let mounted = true
    getCurrentUser().then((current) => {
      if (!mounted) return
      setUser(current)
      setBooting(false)
    })
    const unsubscribe = onAuthStateChange((current) => {
      if (!mounted) return
      setUser(current)
      setBooting(false)
    })
    return () => {
      mounted = false
      unsubscribe?.()
    }
  }, [])

  const refreshPets = useCallback(
    async (userId) => {
      if (!userId) {
        setPets([])
        return
      }
      setLoadingPets(true)
      try {
        const rows = await listPets(userId)
        setPets(rows)
      } catch (err) {
        showToast(`宠物列表加载失败：${err.message}`, 'error')
      } finally {
        setLoadingPets(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    refreshPets(user?.id)
  }, [user?.id, refreshPets])

  // 陪伴记录：成就墙与成长统计都基于它（取最近 1000 条足够课堂演示；本地模式上限 500 条）
  const refreshInteractions = useCallback(async (userId) => {
    if (!userId) {
      setInteractions([])
      return
    }
    try {
      const rows = await listInteractions(userId, 1000)
      setInteractions(rows)
    } catch (err) {
      console.warn('[PetPal] 读取陪伴记录失败：', err?.message || err)
      setInteractions([])
    }
  }, [])

  useEffect(() => {
    refreshInteractions(user?.id)
  }, [user?.id, refreshInteractions])

  const activePet = pets.find((pet) => pet.id === activeId) || null
  const deskPet = pets.find((pet) => pet.id === deskPetId) || pets[0] || null

  // 成长统计与成就（纯函数，由互动记录 + 宠物状态聚合）
  const stats = useMemo(() => buildCompanionStats(interactions, pets), [interactions, pets])
  const achievements = useMemo(() => evaluateAchievements(stats), [stats])
  const unlockedCount = achievements.filter((item) => item.unlocked).length

  const handleInteract = (amount, type = 'pet') => {
    const current = pets.find((pet) => pet.id === activeId)
    if (!current) return
    const plan = planCare(current, type, amount)
    if (plan.capped) {
      showToast(
        plan.kind === 'feed'
          ? '今天的投喂已经喂饱啦，明天再来吧'
          : '今天的陪伴值已经满了，明天再来陪它玩吧'
      )
      return
    }
    const lastInteraction = new Date().toISOString()
    const patch = {
      exp: plan.exp,
      care_date: plan.care_date,
      care_pet: plan.care_pet,
      care_feed: plan.care_feed,
      last_interaction_at: lastInteraction,
    }
    setPets((prev) => prev.map((pet) => (pet.id === current.id ? { ...pet, ...patch } : pet)))
    updatePet(current.id, patch).catch((err) => {
      showToast(`同步失败：${err.message}`, 'error')
    })
    // 追加陪伴记录（失败不影响主流程），成功后把这一条补进本地列表，成就墙即时刷新
    logInteraction(user.id, current.id, plan.kind, plan.gained).then((row) => {
      if (row) setInteractions((prev) => [row, ...prev])
    })

    const before = levelInfo(petExp(current))
    const after = levelInfo(plan.exp)
    if (after.level > before.level) {
      const unlocked = IDLE_ACTIONS.find((a) => a.level === after.level)
      showToast(
        unlocked
          ? `${current.name} 升到 Lv.${after.level}「${after.name}」，解锁了「${unlocked.label}」`
          : `${current.name} 升到 Lv.${after.level}「${after.name}」`,
        'success'
      )
    } else if (after.isMax && after.stars > before.stars) {
      // 满级后每攒满 500 点经验点亮一颗亲密度星星
      showToast(`${current.name} 点亮了一颗亲密度星星，现在是 ★ × ${after.stars}`, 'success')
    }
  }

  const handleCreate = async (payload) => {
    if (!user) return
    try {
      let photoUrl = null
      if (payload.file) {
        photoUrl = await uploadPetPhoto(user.id, payload.file)
      }
      const created = await createPet(user.id, {
        name: payload.name,
        species: payload.species,
        palette: payload.palette,
        pattern: payload.pattern,
        source: 'photo',
        photo_url: photoUrl,
      })
      setPets((prev) => [created, ...prev])
      setCreateOpen(false)
      setTab('mine')
      setActiveId(created.id)
      showToast(`${created.name} 已经来到你身边`)
    } catch (err) {
      showToast(`生成失败：${err.message}`, 'error')
    }
  }

  const adopt = async (base) => {
    if (!user || adoptingKey) return
    setAdoptingKey(base.key)
    try {
      // 示例款按预设等级换算经验（Lv.8 满级 + 1 颗亲密度星星），普通基础款从 0 开始
      const presetExp = base.demo ? expForLevel(base.level, base.stars || 0) + (base.expBonus || 0) : 0
      const created = await createPet(user.id, {
        name: base.name,
        species: base.species,
        palette: base.palette,
        pattern: [],
        source: 'base',
        exp: presetExp,
      })
      setPets((prev) => [created, ...prev])
      if (base.demo) {
        // 示例款附带 7 天示例陪伴记录，方便直接演示成就墙与连续陪伴天数
        const seeded = await seedDemoInteractions(user.id, created.id)
        if (seeded.length) setInteractions((prev) => [...seeded, ...prev])
      }
      setTab('mine')
      setAdoptingKey('')
      setActiveId(created.id)
      showToast(
        base.demo
          ? `已领养 ${base.name}：Lv.${base.level} 满级示例，全部动作已解锁`
          : `已领养 ${base.name}`
      )
    } catch (err) {
      setAdoptingKey('')
      showToast(`领养失败：${err.message}`, 'error')
    }
  }

  const handleDelete = async (pet) => {
    if (!window.confirm(`确定要删除「${pet.name}」吗？这个操作无法撤销。`)) return
    try {
      await deletePet(pet.id)
      setPets((prev) => prev.filter((item) => item.id !== pet.id))
      // 云端 interactions 会随宠物级联删除；本地模式这里同步清掉，成就统计才不会残留
      setInteractions((prev) => prev.filter((row) => row.pet_id !== pet.id))
      setActiveId(null)
      showToast('已删除')
    } catch (err) {
      showToast(`删除失败：${err.message}`, 'error')
    }
  }

  const handleSignOut = async () => {
    await signOut()
    setUser(null)
    setPets([])
    setInteractions([])
    setActiveId(null)
    setCreateOpen(false)
    setPipOpen(false)
    setTab('mine')
  }

  if (booting) {
    return (
      <div className="boot-screen">
        <span className="brand-mark large">P</span>
        <p>正在唤醒宠物…</p>
      </div>
    )
  }

  if (!user) {
    return <AuthScreen onAuthed={setUser} />
  }

  const displayName = (user.email || '体验用户').split('@')[0]

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            P
          </span>
          <div>
            <strong>PetPal</strong>
            <small>粒子宠物陪伴</small>
          </div>
        </div>

        <div className="app-tabs">
          <button
            type="button"
            className={tab === 'mine' ? 'active' : ''}
            onClick={() => setTab('mine')}
          >
            我的宠物
            <em>{pets.length}</em>
          </button>
          <button
            type="button"
            className={tab === 'adopt' ? 'active' : ''}
            onClick={() => setTab('adopt')}
          >
            领养基础款
          </button>
          <button
            type="button"
            className={tab === 'growth' ? 'active' : ''}
            onClick={() => setTab('growth')}
          >
            成长足迹
            <em>
              {unlockedCount}/{achievements.length}
            </em>
          </button>
        </div>

        <div className="user-area">
          {isLocalMode && <span className="mode-pill is-local">本地体验</span>}
          <span className="avatar">{displayName.slice(0, 1).toUpperCase()}</span>
          <span className="user-email">{user.email}</span>
          {pets.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={togglePip}>
              {pipOpen ? '收回浮窗' : '带它去别的网页'}
            </button>
          )}
          {floatHidden && pets.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setFloatVisible(true)}
            >
              唤出桌宠
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleSignOut}>
            退出
          </button>
        </div>
      </header>

      <main className="app-main">
        <section className="page-head">
          <div>
            <span className="eyebrow">
              {tab === 'mine' ? 'MY COMPANIONS' : tab === 'adopt' ? 'BASE COLLECTION' : 'GROWTH & ACHIEVEMENTS'}
            </span>
            <h1>{tab === 'mine' ? '我的宠物' : tab === 'adopt' ? '领养基础款' : '成长足迹'}</h1>
            <p>
              {tab === 'mine'
                ? '每一只都由配色与粒子组成。点开它，旋转、互动，让它知道你在。'
                : tab === 'adopt'
                  ? '没有照片也没关系。挑一只基础款，把它带回你的宠物库；「小满」是满级示例款，领养后可直接体验全部动作。'
                  : '每一次摸摸头、投喂和升级都会被记下来。看看你们的连续陪伴天数，以及已经点亮了哪些成就。'}
            </p>
          </div>
          {tab !== 'growth' && (
            <div className="page-actions">
              <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
                照片生成宠物
              </button>
            </div>
          )}
        </section>

        {tab === 'mine' ? (
          loadingPets && !pets.length ? (
            <div className="loading-grid">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton-card" />
              ))}
            </div>
          ) : pets.length ? (
            <div className="pet-grid">
              {pets.map((pet) => (
                <PetCard
                  key={pet.id}
                  pet={pet}
                  onClick={() => setActiveId(pet.id)}
                  isDesktop={deskPet?.id === pet.id}
                  onSetDesktop={() => setDesktopPet(pet.id)}
                />
              ))}
            </div>
          ) : (
            <section className="empty-state">
              <div className="empty-visual">
                <PetPortrait pet={{ ...BASE_PETS[0], id: 'empty-cat' }} size={180} />
              </div>
              <h2>宠物库还是空的</h2>
              <p>上传一张照片生成专属宠物，或者先从基础款里领养一只。</p>
              <div className="empty-actions">
                <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
                  上传照片生成
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setTab('adopt')}>
                  看看基础款
                </button>
              </div>
            </section>
          )
        ) : tab === 'adopt' ? (
          <div className="base-grid">
            {BASE_PETS.map((base) => (
              <article key={base.key} className={`base-card ${base.demo ? 'is-demo' : ''}`}>
                {base.demo && <span className="base-card-badge">满级示例 · 动作全解锁</span>}
                <div className="base-visual">
                  <PetPortrait pet={{ ...base, id: `base-${base.key}` }} size={210} />
                </div>
                <div className="base-body">
                  <div className="base-title">
                    <h3>{base.name}</h3>
                    <span>{base.title}</span>
                  </div>
                  <p>{base.intro}</p>
                  <div className="swatches small">
                    {base.palette.map((color) => (
                      <span key={color} style={{ background: color }} />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-block"
                    onClick={() => adopt(base)}
                    disabled={Boolean(adoptingKey)}
                  >
                    {adoptingKey === base.key ? '领养中…' : base.demo ? '一键领养示例款' : '领养回家'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <GrowthPanel
            stats={stats}
            achievements={achievements}
            interactions={interactions}
            pets={pets}
            onGoMine={() => setTab('mine')}
          />
        )}
      </main>

      {createOpen && (
        <CreatePetModal onClose={() => setCreateOpen(false)} onCreate={handleCreate} />
      )}

      {activePet && (
        <PetStage
          pet={activePet}
          onClose={() => setActiveId(null)}
          onInteract={handleInteract}
          onDelete={handleDelete}
        />
      )}

      {user && deskPet && !floatHidden && (
        <FloatingPet
          key={user.id}
          pet={deskPet}
          userId={user.id}
          form={deskForm}
          onFormChange={setDeskPetForm}
          onOpen={(id) => setActiveId(id)}
          onHide={() => setFloatVisible(false)}
        />
      )}

      {pipOpen && deskPet && (
        <PiPPet
          pet={deskPet}
          form={deskForm}
          onFormChange={setDeskPetForm}
          onClose={() => setPipOpen(false)}
        />
      )}

      {toast && <div className={`toast tone-${toast.tone}`}>{toast.text}</div>}
    </div>
  )
}
