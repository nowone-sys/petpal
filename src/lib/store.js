import { supabase, isSupabaseConfigured } from './supabase'
import { compressImage, readFileAsDataURL } from './petModels'

/**
 * 数据层：配置了 Supabase 时走真实认证 / 数据库 / 存储；
 * 未配置时自动降级为「本地体验模式」，数据保存在 localStorage，方便课堂演示。
 */

const USER_KEY = 'petpal:user'
const PETS_KEY = 'petpal:pets'
const INTERACTIONS_KEY = 'petpal:interactions'
const LOCAL_INTERACTION_CAP = 500 // 本地模式下最多保留的互动条数，防止 localStorage 膨胀

export const isLocalMode = !isSupabaseConfigured

/** localStorage 写入保护：配额超限时抛出友好错误，且不会破坏已有数据。 */
function safeSetItem(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch (err) {
    const isQuota =
      err?.name === 'QuotaExceededError' ||
      err?.code === 22 ||
      /quota|exceeded/i.test(err?.message || '')
    if (isQuota) {
      throw new Error('本地存储空间已满，无法再保存宠物。请删除旧宠物，或配置 Supabase 改用云端存储。')
    }
    throw err
  }
}

function readLocalUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
  } catch {
    return null
  }
}

function writeLocalUser(user) {
  if (user) safeSetItem(USER_KEY, JSON.stringify(user))
  else localStorage.removeItem(USER_KEY)
}

function readLocalPets() {
  try {
    return JSON.parse(localStorage.getItem(PETS_KEY) || '[]')
  } catch {
    return []
  }
}

function writeLocalPets(pets) {
  safeSetItem(PETS_KEY, JSON.stringify(pets))
}

function readLocalInteractions() {
  try {
    return JSON.parse(localStorage.getItem(INTERACTIONS_KEY) || '[]')
  } catch {
    return []
  }
}

function writeLocalInteractions(rows) {
  safeSetItem(INTERACTIONS_KEY, JSON.stringify(rows))
}

function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `p-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/* ---------- 认证 ---------- */

export async function getCurrentUser() {
  if (isLocalMode) return readLocalUser()
  const { data } = await supabase.auth.getUser()
  return data.user ?? null
}

export function onAuthStateChange(callback) {
  if (isLocalMode) {
    callback(readLocalUser())
    return () => {}
  }
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ?? null)
  })
  return () => data.subscription.unsubscribe()
}

/** 把底层网络错误翻译成用户能看懂的提示。 */
function toFriendlyError(err) {
  const text = String(err?.message || '')
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(text)) {
    return new Error('连接不上 Supabase 服务，请检查网络，或确认项目地址是否正确')
  }
  if (/invalid api key|nosuitablekeyfound/i.test(text)) {
    return new Error('API Key 无效，请检查 .env 中的 VITE_SUPABASE_ANON_KEY')
  }
  if (/email not confirmed/i.test(text)) {
    return new Error('账号已注册，但邮箱还未确认：请点开邮件里的确认链接后再登录')
  }
  if (/invalid login credentials/i.test(text)) {
    return new Error('邮箱或密码不正确')
  }
  if (/user already registered/i.test(text)) {
    return new Error('该邮箱已经注册过了，请直接登录')
  }
  return err
}

export async function signIn(email, password) {
  if (isLocalMode) {
    const user = { id: `local-${email}`, email }
    writeLocalUser(user)
    return { user }
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw toFriendlyError(error)
  return { user: data.user }
}

export async function signUp(email, password) {
  if (isLocalMode) {
    const user = { id: `local-${email}`, email }
    writeLocalUser(user)
    return { user, needsConfirm: false }
  }
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) throw toFriendlyError(error)
  return { user: data.user, needsConfirm: !data.session }
}

export async function signOut() {
  if (isLocalMode) {
    writeLocalUser(null)
    return
  }
  await supabase.auth.signOut()
}

/** 本地体验模式下一键进入 */
export async function enterLocalDemo() {
  const user = { id: 'local-guest', email: 'guest@petpal.local', isGuest: true }
  writeLocalUser(user)
  return user
}

/* ---------- 宠物 ---------- */

/**
 * 数据库还没执行 migrations/002_levels.sql 时，PostgREST 会报找不到列。
 * 这里翻译成一句能直接照做的提示。
 */
function toSchemaError(err) {
  const text = String(err?.message || '')
  if (/column .* does not exist|schema cache|unknown column/i.test(text)) {
    return new Error(
      '数据库缺少等级相关字段，请先在 Supabase SQL Editor 执行 supabase/migrations/002_levels.sql'
    )
  }
  return err
}

export async function listPets(userId) {
  if (isLocalMode) {
    return readLocalPets().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  }
  const { data, error } = await supabase
    .from('pets')
    .select('*')
    .eq('owner_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createPet(userId, pet) {
  const row = {
    name: pet.name || '小可爱',
    species: pet.species || 'cat',
    source: pet.source || 'base',
    palette: pet.palette || [],
    pattern: pet.pattern || [],
    photo_url: pet.photo_url || null,
    exp: pet.exp ?? 0,
    care_date: null,
    care_pet: 0,
    care_feed: 0,
  }

  if (isLocalMode) {
    const petRow = {
      ...row,
      id: uid(),
      owner_id: userId,
      last_interaction_at: null,
      created_at: new Date().toISOString(),
    }
    const pets = readLocalPets()
    pets.push(petRow)
    writeLocalPets(pets)
    return petRow
  }

  const { data, error } = await supabase
    .from('pets')
    .insert({ ...row, owner_id: userId })
    .select()
    .single()
  if (error) throw toSchemaError(error)
  return data
}

export async function updatePet(id, patch) {
  if (isLocalMode) {
    const pets = readLocalPets()
    const index = pets.findIndex((p) => p.id === id)
    if (index === -1) throw new Error('宠物不存在')
    pets[index] = { ...pets[index], ...patch }
    writeLocalPets(pets)
    return pets[index]
  }
  const { data, error } = await supabase.from('pets').update(patch).eq('id', id).select().single()
  if (error) throw toSchemaError(error)
  return data
}

export async function deletePet(id) {
  if (isLocalMode) {
    writeLocalPets(readLocalPets().filter((p) => p.id !== id))
    writeLocalInteractions(readLocalInteractions().filter((r) => r.pet_id !== id))
    return
  }
  const { error } = await supabase.from('pets').delete().eq('id', id)
  if (error) throw error
}

/* ---------- 照片存储 ---------- */

export async function uploadPetPhoto(userId, file) {
  const blob = await compressImage(file)
  if (!blob) throw new Error('图片处理失败')

  if (isLocalMode) {
    return readFileAsDataURL(blob)
  }

  const path = `${userId}/${uid()}.jpg`
  const { error } = await supabase.storage.from('pet-photos').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  })
  if (error) throw error
  const { data } = supabase.storage.from('pet-photos').getPublicUrl(path)
  return data.publicUrl
}

/* ---------- 陪伴记录（为后续功能预留，当前仅追加写入） ---------- */

/**
 * 记录一次互动。失败只告警，不影响主流程（经验已先更新）。
 * 成功时返回写入的那一行（含 id / created_at），供成就统计直接追加；失败返回 null。
 */
export async function logInteraction(userId, petId, type = 'pet', delta = 0) {
  try {
    const row = { pet_id: petId, type, delta: Number(delta) || 0, created_at: new Date().toISOString() }
    if (isLocalMode) {
      const stored = { ...row, id: uid(), owner_id: userId }
      const rows = readLocalInteractions()
      rows.push(stored)
      const trimmed = rows.length > LOCAL_INTERACTION_CAP ? rows.slice(rows.length - LOCAL_INTERACTION_CAP) : rows
      writeLocalInteractions(trimmed)
      return stored
    }
    const { data, error } = await supabase
      .from('interactions')
      .insert({ ...row, owner_id: userId })
      .select()
      .single()
    if (error) {
      console.warn('[PetPal] 记录互动失败：', error.message || error)
      return null
    }
    return data
  } catch (err) {
    // 互动记录是非关键数据，写失败时静默告警，避免打断用户互动体验
    console.warn('[PetPal] 记录互动失败：', err?.message || err)
    return null
  }
}

/* ---------- 示例宠物的陪伴记录（仅示例款领养时调用） ---------- */

/**
 * 给示例宠物补一段最近 7 天（含今天）的互动记录：每天 2 次陪伴 + 1 次投喂。
 * 这样成就墙里的「连续 3/7 天」「累计次数」等成就能直接演示，新用户也能看懂记录长什么样。
 */
export async function seedDemoInteractions(userId, petId, days = 7) {
  const now = new Date()
  const plan = [
    ['pet', 4],
    ['pet', 4],
    ['feed', 10],
  ]
  const rows = []
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    plan.forEach(([type, delta], index) => {
      // 历史日期统一落在晚上 19:30 前后；今天还没到点的话就退回「几分钟前」
      let when = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 19, 30 - index * 9, 0)
      if (when.getTime() > now.getTime()) {
        when = new Date(now.getTime() - (index + 1) * 60000)
      }
      rows.push({
        owner_id: userId,
        pet_id: petId,
        type,
        delta,
        created_at: when.toISOString(),
      })
    })
  }
  rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))

  if (isLocalMode) {
    const stored = rows.map((row) => ({ ...row, id: uid() }))
    const all = [...readLocalInteractions(), ...stored]
    const trimmed = all.length > LOCAL_INTERACTION_CAP ? all.slice(all.length - LOCAL_INTERACTION_CAP) : all
    writeLocalInteractions(trimmed)
    return stored.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  }

  try {
    const { data, error } = await supabase.from('interactions').insert(rows).select()
    if (error) {
      console.warn('[PetPal] 写入示例陪伴记录失败：', error.message || error)
      return []
    }
    return (data || []).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  } catch (err) {
    console.warn('[PetPal] 写入示例陪伴记录失败：', err?.message || err)
    return []
  }
}

/** 读取最近的互动记录（后续「陪伴记录」页面可直接使用）。 */
export async function listInteractions(userId, limit = 50) {
  if (isLocalMode) {
    return readLocalInteractions()
      .filter((r) => r.owner_id === userId)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, limit)
  }
  const { data, error } = await supabase
    .from('interactions')
    .select('*')
    .eq('owner_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}
