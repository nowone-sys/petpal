import { Suspense, lazy, useState } from 'react'
import { PetPortrait } from './PetViewer2D'
import { BASE_PETS } from '../lib/petModels'
import { enterLocalDemo, isLocalMode, signIn, signUp } from '../lib/store'

// 延迟加载 Three.js：落地页先用像素画像占位，3D chunk 就绪后再增强为粒子宠物。
const PetViewer3D = lazy(() => import('./PetViewer3D'))

const HERO_PET = { ...BASE_PETS[3], id: 'hero-nebula' }
const heroPortrait = (
  <div className="hero-portrait">
    <PetPortrait pet={HERO_PET} size={340} />
  </div>
)

export default function AuthScreen({ onAuthed }) {
  const [mode, setMode] = useState('signin')
  const [hero2d, setHero2d] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setError('')
    setNotice('')
    if (!email.includes('@')) {
      setError('请输入有效的邮箱地址')
      return
    }
    if (password.length < 6) {
      setError('密码至少 6 位')
      return
    }
    setBusy(true)
    try {
      if (mode === 'signin') {
        const { user } = await signIn(email.trim(), password)
        onAuthed(user)
      } else {
        const { user, needsConfirm } = await signUp(email.trim(), password)
        if (needsConfirm) {
          setNotice('注册成功，请前往邮箱完成确认后再登录。')
          setMode('signin')
        } else if (user) {
          onAuthed(user)
        }
      }
    } catch (err) {
      setError(err?.message || '操作失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  const enterDemo = async () => {
    const user = await enterLocalDemo()
    onAuthed(user)
  }

  return (
    <div className="auth-page">
      <header className="auth-nav">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            P
          </span>
          <div>
            <strong>PetPal</strong>
            <small>粒子宠物陪伴</small>
          </div>
        </div>
        <span className={`mode-pill ${isLocalMode ? 'is-local' : ''}`}>
          {isLocalMode ? '本地体验模式' : 'Supabase 已连接'}
        </span>
      </header>

      <main className="auth-hero">
        <section className="hero-copy">
          <span className="eyebrow">VIRTUAL PET · PARTICLE EDITION</span>
          <h1>
            把记忆里的它，
            <br />
            <span className="grad-text">变成会发光的粒子宠物</span>
          </h1>
          <p className="hero-desc">
            上传一张宠物照片，系统会提取它的毛色与斑纹，生成专属的 3D 粒子分身和 2D
            像素分身。拖动旋转、点击互动，让陪伴一直在线。
          </p>
          <ul className="hero-points">
            <li>
              <b>01</b>
              <span>照片提取主色与斑纹</span>
            </li>
            <li>
              <b>02</b>
              <span>3D 粒子 / 2D 像素双视角</span>
            </li>
            <li>
              <b>03</b>
              <span>Supabase 账号与云端宠物库</span>
            </li>
          </ul>

          <div className="auth-card">
            {isLocalMode ? (
              <>
                <h2>先本地体验一下</h2>
                <p className="auth-note">
                  还没有配置 Supabase 环境变量，数据会保存在当前浏览器的 localStorage 中。
                  配置 <code>VITE_SUPABASE_URL</code> 与 <code>VITE_SUPABASE_ANON_KEY</code>
                  后即可启用真实的注册登录与云端存储。
                </p>
                <button className="btn btn-primary btn-block" onClick={enterDemo} type="button">
                  进入本地体验
                </button>
              </>
            ) : (
              <>
                <div className="auth-tabs">
                  <button
                    className={mode === 'signin' ? 'active' : ''}
                    onClick={() => {
                      setMode('signin')
                      setError('')
                      setNotice('')
                    }}
                    type="button"
                  >
                    登录
                  </button>
                  <button
                    className={mode === 'signup' ? 'active' : ''}
                    onClick={() => {
                      setMode('signup')
                      setError('')
                      setNotice('')
                    }}
                    type="button"
                  >
                    注册
                  </button>
                </div>
                <form onSubmit={submit} className="auth-form">
                  <label>
                    <span>邮箱</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                    />
                  </label>
                  <label>
                    <span>密码</span>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="至少 6 位"
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    />
                  </label>
                  {error && <p className="form-error">{error}</p>}
                  {notice && <p className="form-notice">{notice}</p>}
                  <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                    {busy ? '请稍候…' : mode === 'signin' ? '登录' : '创建账号'}
                  </button>
                </form>
              </>
            )}
          </div>
        </section>

        <section className="hero-visual">
          <div className="hero-orb">
            {hero2d ? (
              heroPortrait
            ) : (
              <Suspense fallback={heroPortrait}>
                <PetViewer3D pet={HERO_PET} showHint={false} onUnsupported={() => setHero2d(true)} />
              </Suspense>
            )}
          </div>
          <span className="hero-badge badge-a">3D 粒子</span>
          <span className="hero-badge badge-b">拖动旋转</span>
          <span className="hero-badge badge-c">点击互动</span>
        </section>
      </main>

      <footer className="auth-footer">
        <span>PetPal · 低代码课程项目地基</span>
        <span>React + Three.js + Supabase</span>
      </footer>
    </div>
  )
}
