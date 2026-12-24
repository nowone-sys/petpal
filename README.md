# PetPal · 粒子宠物陪伴

一个可以「领养、陪伴、养成」的 3D 粒子宠物小应用：用 React + Vite + three.js 实时渲染由粒子组成的宠物，用 Supabase 做邮箱注册登录与云端存储。支持桌面常驻的悬浮宠物、2D 像素模式，以及一整套成长等级、成就与可点击互动动作。

## 功能特性

- **领养宠物**：6 个基础色系模板（含示例款「小满」）+ 支持上传照片自动生成专属配色；3D 粒子 / 2D 像素双视图。
- **成长体系**：8 个等级（Lv.1 初遇 → Lv.8 心意相通，满级 2300 经验）；满级后每 500 经验升 1 颗「亲密度星星」，不封顶。
- **每日陪伴**：摸摸（pet）、投喂（feed）与每日打卡，带每日经验上限；断签日期用 `care_date / care_pet / care_feed` 记录。
- **成长足迹**：连续陪伴天数、累计互动、心情统计，16 项成就（首次互动、连续 7 天、升到满级等），全部基于 `interactions` 表聚合。
- **3D 互动动作**：8 个待机动作随等级逐个解锁（呼吸摇尾 / 好奇歪头 / 蹭蹭 / 欢呼跳 / 打呼噜 / 伸懒腰 / 转圈圈 / 挥挥手），点击动作名即可立即触发。
- **更真实的「翻个滚」**：2.8 秒三阶段动画（蓄力下蹲 → 绕重心滚满 360°、按轮廓逐帧贴地 → 落地回弹），支持中途不被打断保护。
- **示例宠物「小满」**：领养即 Lv.8 + ★1（3060 经验），7 个动作全解锁，并附带示例互动记录展示成就墙。
- **悬浮宠物 / 画中画**：可把宠物悬浮在页面角落或弹出小窗陪伴。
- **云端 / 本地双模式**：配置了 Supabase 环境变量时走真实邮箱注册登录 + 云端存储；未配置时自动进入本地 localStorage 体验模式。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18、Vite 5、three.js 0.169 |
| 后端 / 存储 | Supabase（Auth 邮箱登录、Postgres + RLS、Storage 头像桶 `pet-photos`） |
| 样式 | 原生 CSS 变量主题（深紫星空粒子风） |
| 验证 | Node 断言脚本（模型逻辑 98 项）+ Puppeteer 无头端到端检查 |

## 本地运行

```bash
npm install
cp .env.example .env   # 填入你的 Supabase URL 与 publishable/anon key
npm run dev            # http://localhost:5173
npm run build          # 生产构建到 dist/
```

`.env` 说明：

```ini
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...   # 或 legacy anon key
```

> 这里只填可公开的 publishable / anon key，会被打包进前端并受 RLS 行级安全策略保护；**不要**填 service_role 密钥，也不要把 `.env` 提交到仓库。

## Supabase 初始化

1. 打开 Supabase 项目 → **SQL Editor** → New query。
2. 粘贴并执行 [`supabase/setup_all.sql`](supabase/setup_all.sql) 全文（建表、RLS、触发器、`pet-photos` 存储桶与策略，并把旧版 `happiness` 字段迁移为 `exp`；整个文件可重复执行）。
3. **Authentication → Providers → Email** 确认开启；若开启 Confirm email 则注册后需点邮件确认链接，或关闭后注册即登录。

执行完即可在页面注册 / 登录 / 领养宠物，数据保存在云端。

## 目录结构

```
.
├── index.html
├── package.json
├── vite.config.js
├── src/
│   ├── main.jsx
│   ├── App.jsx
│   ├── styles.css
│   ├── components/
│   │   ├── AuthScreen.jsx       # 登录 / 注册 / 本地体验入口
│   │   ├── CreatePetModal.jsx   # 领养弹窗（模板 / 照片取色）
│   │   ├── PetStage.jsx         # 宠物舞台 + 可点击动作区
│   │   ├── PetViewer3D.jsx      # three.js 粒子宠物与全部动作动画
│   │   ├── PetViewer2D.jsx      # 2D 像素视图
│   │   ├── PetCard.jsx          # 宠物卡片
│   │   ├── GrowthPanel.jsx      # 成长足迹 / 成就墙
│   │   ├── FloatingPet.jsx      # 页面悬浮宠物
│   │   └── PiPPet.jsx           # 画中画小窗
│   └── lib/
│       ├── petModels.js         # 等级 / 星星 / 成就 / 动作解锁规则
│       ├── store.js             # 数据读写（云端与本地模式统一接口）
│       └── supabase.js          # Supabase 客户端初始化
├── scripts/
│   └── verify-petmodels.mjs     # 成长曲线与成就逻辑断言（98 项）
├── supabase/
│   ├── schema.sql               # 全量建表 / RLS / 存储桶
│   ├── setup_all.sql            # 一键初始化（推荐执行）
│   └── migrations/002_levels.sql
├── handoff/HANDOFF.md           # 早期交接说明（部分数值已过时，以代码为准）
└── standalone/
    └── PetPal-成长与成就.html    # 已构建的单文件版，双击浏览器打开即用（内置云端配置）
```

## 单文件版

`standalone/PetPal-成长与成就.html` 是把 React 应用、three.js、样式全部内联后的单文件产物，约 1 MB，双击或部署到任意静态托管即可直接打开，无需 npm 环境。

> 该文件内联了 Supabase URL 与可公开的 publishable key（可公开，非密钥），因此可直接连接云端；如需换成自己的 Supabase 项目，请改 `.env` 后重新构建并内联。

## 验证

```bash
node scripts/verify-petmodels.mjs   # 98 项逻辑断言
```

浏览器端回归（需要 Chromium 与 puppeteer-core）可在 `npm run build` + `npm run preview` 后运行无头脚本，覆盖登录 / 领养 / 互动 / 成就 / 待机动作点击 / 2D 切换 / 移动端布局等。