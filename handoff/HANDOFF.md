# PetPal 项目交接说明

> 这份文档写给接手的 AI / 开发者。读完它应该能独立在这个工程里继续开发、构建、部署。
> 建议的交接方式：把本文件与 `petpal-source.zip` 一起给接手方，让其先读第 0、1、5 节。

## 怎么交给另一个 AI（可直接复制的开场提示词）

```text
这是一个 React 18 + Vite 5 + three.js + Supabase 的单页项目 PetPal（虚拟宠物陪伴系统）。
附件 petpal-source.zip 是完整源码，HANDOFF.md 是交接说明，请先完整读完 HANDOFF.md，再动手。

当前状态：功能已上线 https://37q7mcf8e79o5tljutt.traesite.cn ，但 Supabase 还缺 002_levels.sql 迁移。
你接手后的第一件事是复述：项目结构、数据表字段、桌宠（浮层 + 画中画）的实现方式、以及你认为最容易出问题的地方。

工作约束：
1. 不要重写整体架构，沿用现有组件与 CSS 变量；改动尽量局部。
2. 不要声称跑过浏览器验证 —— 除非你真的打开过浏览器并操作过。
3. 任何涉及 pets 表字段的改动，必须同步 supabase/schema.sql 与 migrations/。
4. 回答与代码注释一律用中文。
```

---

## 0. 接手先做三件事

1. **补数据库迁移（必修）**：线上 Supabase 的 `pets` 表仍是旧结构，缺少 `exp / care_date / care_pet / care_feed` 四列。
   已在 2026-12-23 实测确认：`GET /rest/v1/pets?select=exp` 返回 `{"code":"42703","message":"column pets.exp does not exist"}`。
   到 Supabase 控制台 → SQL Editor 整段执行 `supabase/migrations/002_levels.sql`（可重复执行）。
   未执行时的表现：点「摸摸头 / 投喂零食」→ 弹 toast「同步失败：数据库缺少等级相关字段…」。
2. **确认本地能跑**：`npm install && npm run build`（需要 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`，见第 3 节）。
3. **确认自己当前的分支状态**：工程没有 Git 历史可依（工作区是唯一事实来源），改动前自行用 `git init` 或备份。

---

## 1. 项目定位

- **课程背景**：一门「低代码开发」课程的学生作品，主题是**虚拟宠物陪伴系统**。
- **产品形态**：React 单页应用（无路由库，用 state 切 tab），登录后进入宠物库；每只宠物有 2D 像素视角与 3D 模型视角；另有网页内「桌宠浮层」和可跟随到其他网站的画中画浮窗。
- **硬性要求**：前端 + 后端 + 数据库都用 **Supabase**；宠物模型支持粒子效果（3D）与像素块（2D）；可旋转互动；用户可上传照片生成专属宠物；同时提供基础款宠物。
- **无外部 AI 依赖**：照片转模型是**浏览器端本地取色 + 斑纹提取**，不调用任何云端模型接口。

---

## 2. 线上环境

| 项 | 值 |
| --- | --- |
| 访问地址 | https://37q7mcf8e79o5tljutt.traesite.cn |
| 可见性 | 所有人可见（public） |
| 部署平台 | Trae 部署插件（静态站 StaticWeb） |
| Site ID | `37q7mcf8e79o5tljutt` |
| 最近一次 Deployment | `dep_6b2b7fafe927270f74ff8783`（画中画内增加 2D/3D 切换） |
| 静态产物 | 6 个文件，约 963 KB（上限 1 GB） |
| Supabase 项目 | `https://jmmslfhtyrygltsfudyd.supabase.co`（region: eu-west-1 / West EU） |

**部署方式**（Trae 环境内）：

```bash
# 1) 构建（Supabase 配置在构建时注入，工程里没有 .env）
VITE_SUPABASE_URL=https://jmmslfhtyrygltsfudyd.supabase.co \
VITE_SUPABASE_ANON_KEY=<publishable key> \
npm run build

# 2) 把 dist 拷到一个临时目录的 public/ 下（CLI 要求 temp 目录、public/index.html 非空）
temp_root="${TMPDIR:-/tmp}"; source_dir="$(mktemp -d "${temp_root%/}/trae-deploy.XXXXXX")"
mkdir -p "$source_dir/public" && cp -R dist/. "$source_dir/public/" && echo "{}" > "$source_dir/execution_config.json"

# 3) 创建部署并等待终态
sh "/data/user/plugins/trae-remote-official/deployment/0.0.58/skills/deployment/scripts/trae-deploy" \
  deployments create --site-id 37q7mcf8e79o5tljutt \
  --title "<本次改动标题>" --description "<本次改动说明>" \
  --type static-web --source-dir "$source_dir" \
  --execution-config "$source_dir/execution_config.json" --app-tags 167,189,289

sh ".../trae-deploy" deployments wait --deployment-id dep_xxxx
```

> publishable key 存在工作区 `.env.bak`（已被 `.gitignore` 忽略），也可在 Supabase → Project Settings → API 里取。
> 部署后浏览器可能需要 Ctrl+Shift+R 强刷；已打开的画中画窗口必须关掉重开，否则里面还是旧页面。

---

## 3. 技术栈与本地开发

- **前端**：React 18 + Vite 5（`@vitejs/plugin-react`），无 TypeScript、无测试框架、无路由库、无状态管理库。
- **3D**：`three@0.169`（含 `three/addons` 的 OrbitControls），全部程序化建模，无外部模型文件。
- **后端 / 数据库**：Supabase（Auth + Postgres + Storage），只用了 `@supabase/supabase-js`。
- **构建分包**（`vite.config.js` 的 `manualChunks`）：`three` / `supabase` 各自成 chunk；`PetViewer3D` 另外用 `React.lazy` 按需加载，2D 用户不会下载 three。

```bash
npm install
cp .env.example .env          # 填入 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
npm run dev                   # vite --host 0.0.0.0 :5173
npm run build && npm run preview
```

**不填 env 的行为**：应用自动进入「本地体验模式」（`store.js` 的 `isLocalMode = true`），数据写入 localStorage，无需后端即可演示。顶栏会显示「本地体验」标记。

---

## 4. 目录与文件职责

```
index.html                     入口，挂载 #root
vite.config.js                 分包配置（three / supabase）
src/main.jsx                   ReactDOM.createRoot + StrictMode
src/App.jsx                    全局状态中枢：用户、宠物列表、tab、弹窗、桌宠浮层/画中画、交互与升级逻辑
src/styles.css                 全站样式（深色玻璃拟态，CSS 变量集中在 :root）
src/lib/supabase.js            createClient；未配置时 supabase = null
src/lib/store.js               数据访问层：认证、宠物 CRUD、照片上传、互动记录；含本地体验模式
src/lib/petModels.js           纯函数域：基础款数据、配色/斑纹提取、体素模板、等级与每日额度
src/components/AuthScreen.jsx  登录/注册/本地体验入口（3D 预览懒加载）
src/components/CreatePetModal.jsx 上传照片 → 浏览器端取色与斑纹 → 创建宠物
src/components/PetCard.jsx     宠物卡片（等级徽标、经验条、「设为桌宠」按钮）
src/components/PetStage.jsx    宠物详情弹层：3D/2D 切换、互动按钮、等级卡、每日额度、待机动作解锁表
src/components/PetViewer3D.jsx 3D 查看器（核心，~750 行）：程序化猫模型、动画、爱心、待机动作
src/components/PetViewer2D.jsx 2D 像素查看器 + 三个导出：PetViewer2D / PetPortrait / PetSprite
src/components/FloatingPet.jsx 网页内桌宠浮层（拖动、点击、收起、2D/3D 切换、跨标签页同步）
src/components/PiPPet.jsx      画中画浮窗（Document Picture-in-Picture，可跟随到其他网站）
supabase/schema.sql            完整建表脚本（profiles / pets / interactions / storage bucket + RLS）
supabase/migrations/002_levels.sql  pets 表加 exp/care_date/care_pet/care_feed，删旧 happiness
```

---

## 5. 数据层

### 5.1 表结构（`supabase/schema.sql`）

- `public.profiles`：`id`（= auth.users.id）、`nickname`、`avatar_url`、`created_at`；注册触发器 `handle_new_user` 自动建行。
- `public.pets`：`id`、`owner_id`、`name`(1–24)、`species`(`cat|dog|bunny`)、`source`(`base|photo`)、`palette`(jsonb 颜色数组)、`pattern`(jsonb 64 个 0~1 斑纹值)、`photo_url`、`exp`、`care_date`、`care_pet`、`care_feed`、`last_interaction_at`、`created_at`。
- `public.interactions`：`id`、`owner_id`、`pet_id`(级联删除)、`type`(`pet|feed`…)、`delta`、`created_at`。已建表，但**前端还没有任何页面展示它**，属于为「陪伴记录 / 互动日历」预留的数据层。
- `storage.buckets`：`pet-photos`（public 读，仅本人可写，路径首段必须是 `auth.uid()`）。

所有表启用 RLS，策略统一按 `auth.uid() = owner_id`。`anon` 角色没有任何授权（`42501` 是预期现象），登录用户走 `authenticated`。

### 5.2 本地体验模式

`store.js` 在未配置 env 时把数据写入 localStorage，键为：

- `petpal:user`（本地假用户）、`petpal:pets`、`petpal:interactions`

写入带配额保护，超限时降级提示而不是崩溃。

### 5.3 前端本地偏好（与数据无关，按用户隔离）

| 键 | 含义 |
| --- | --- |
| `petpal:float-pos:<userId>` | 桌宠浮层坐标 `{x,y}` |
| `petpal:float-hidden:<userId>` | 桌宠是否收起（`'1'` 收起 / `'0'` 显示） |
| `petpal:desk-pet:<userId>` | 当前桌宠是哪只宠物的 id |
| `petpal:desk-form:<userId>` | 桌宠形态：`'2d'` / `'3d'` |

---

## 6. 功能与实现要点

### 6.1 等级系统（`src/lib/petModels.js`）

```js
LEVELS      = 1 初见(0) → 2 熟悉(80) → 3 亲密(220) → 4 默契(420) → 5 心有灵犀(700)
DAILY_CAP   = { pet: 30, feed: 40 }   // 每天可得经验上限
IDLE_ACTIONS= 呼吸摇尾(Lv1) / 跳一下(Lv2) / 舔爪子(Lv3) / 梳理毛发(Lv4) / 翻个滚(Lv5)
```

- `petExp(pet)` → 规范化经验；`levelInfo(exp)` → `{level,name,note,exp,need,nextNeed,progress,isMax}`。
- `readCare(pet)`：只有 `care_date === todayKey()` 才沿用当天累计，否则归零。
- `planCare(pet, type, amount)` → `{kind,gained,capped,used,cap,exp,care_date,care_pet,care_feed}`，是**唯一**的加经验入口；`capped` 为真时前端只弹提示不写库。
- `PetStage` 里 `PET_GAIN = 4`、`FEED_GAIN = 10`；按钮上直接显示 `摸摸头 +4` / `投喂零食 +10`，额度用尽显示「今天陪满了 / 今天喂饱了」并禁用。
- 跨级时 `App.handleInteract` 弹 success toast：`升到 Lv.x「名称」，解锁了「动作」`。

### 6.2 3D 模型（`PetViewer3D.jsx`）

- 纯程序化拼装：球体 / 胶囊 / 圆锥 / `TubeGeometry` 组成坐姿猫；头（含耳、竖瞳、胡须、耳内绒毛）挂在 `headGroup` 枢轴，前腿挂在 `frontLegs` 肩部枢轴，方便做动画。
- 虎斑不是贴片，而是 `MeshStandardMaterial.onBeforeCompile` 注入的着色器条纹，随曲面起伏且只出现在背侧。
- 尾巴是变半径管道，末段用 `sqrt` 剖面收口，避免平切面与串珠感。
- 渲染：ACESFilmic 色调映射、PCFSoft 阴影、`ShadowMaterial` 接地阴影、220 点微尘。
- 爱心：贝塞尔曲线 `THREE.Shape` + `ShapeGeometry` 的真实心形网格（**不要改回点精灵**，小尺寸会被量化成五边形），面向相机、错峰弹出。
- 待机动作：每 6–10 秒从 `IDLE_ACTIONS.filter(a => a.level <= level)` 随机挑一个，`IDLE_DURATION = { hop: .9, lick: 2.2, groom: 2.4, roll: 1.8 }`，全部用 `sin(πp)` 缓入缓出。
- **组件签名**（`forwardRef`，默认导出）：

```js
<PetViewer3D
  pet={pet} level={level}            // level 只影响待机动作候选池，不重建场景（levelRef）
  onInteract={fn} onUnsupported={fn}
  autoRotate showHint
  interactive={false}                // 小尺寸形态：禁用 OrbitControls、禁用点击射线、改为缓慢自转
  frameWindow={pipWindow}            // 用指定窗口的 rAF 驱动；画中画里传 PiP 窗口以免主页面被节流
/>
// ref: { burst() } 触发爱心
```

- **注意**：`useEffect` 依赖是 `modelKey = JSON.stringify([id, species, name, palette, pattern])`，宠物不变就不重建场景。新增影响几何的字段要同步进 `modelKey`。

### 6.3 2D 像素（`PetViewer2D.jsx`）

三个导出，职责不同：

- `PetViewer2D`：完整交互版（点击冒爱心、跳动），用在卡片以外的 2D 视角。
- `PetPortrait`：静态绘制一次，用于卡片与空状态插图。
- `PetSprite`：小尺寸动画 canvas（呼吸 bob + 每 4.2s 眨眼），**无交互**，用于桌宠浮层与画中画；支持 `frameWindow` 指定驱动窗口。

### 6.4 桌宠浮层（`FloatingPet.jsx`）

- `position: fixed` + Pointer Events（`setPointerCapture`），5px 位移阈值区分「点击打开详情」与「拖拽移动」；拖动结束才写 localStorage。
- 左上角常显 2D/3D 切换（透明度 0.6，悬停变实），右上角 `×` 收起。
- 监听 `storage` 事件实现**跨标签页实时同步**位置；本页正在拖动时忽略外部变更。窗口 resize 时把宠物拉回可视区。
- 位置记忆与收起状态按 `userId` 隔离；`key={user.id}` 换账号时重置。

### 6.5 画中画浮窗（`PiPPet.jsx`）

- `window.documentPictureInPicture.requestWindow({ width: 220, height: 280 })`，**必须在用户手势里触发**，所以 `App` 只切状态、由组件在 effect 里申请窗口（同一手势链内仍有效）。
- 开窗后把主文档的 `<link rel="stylesheet"> / <style>` 复制进浮窗文档，再用 `createPortal` 渲染到那个 document，样式与站内一致。
- 左上角常显 `2D` / `3D` 切换；舞台是 `role="button"` 的 `div`（HTML 不允许按钮嵌套按钮）。
- **跨 document 的坑**：React 合成事件监听挂在主文档根节点，画中画里的点击有时收不到，所以浮窗内的 click 一律用原生 `addEventListener` 绑定（舞台、2D/3D 切换都是）。
- 用户从窗口系统关掉浮窗 → `pagehide` → 同步 React 状态，按钮文案不会卡在「收回浮窗」。
- 只开一次窗（effect 依赖 `[]`），换宠物只更新内容不重新申请窗口。
- 浏览器支持：Chrome / Edge 116+；Safari / Firefox 不支持，`isPiPSupported()` 返回 false 时按钮点击会给中文提示。

### 6.6 照片生成宠物（`CreatePetModal.jsx`）

完全在浏览器端：读图 → 缩放到小画布 → 量化取主色（排除过亮/过暗/低饱和）→ 生成 `palette`（4 色）与 8×8 `pattern` → 存成宠物记录，原图上传到 `pet-photos`。不做任何网络模型推理。

---

## 7. 已知限制与坑（省下重新踩一遍）

1. **数据库列缺失**：见第 0 节，迁移没执行。UI 已针对该错误给出可执行提示（`store.js` 的 `toSchemaError`）。
2. **没有浏览器可用于自测**：当前工作区没有 Playwright/Chromium，历史验证只做到「构建通过 + 产物字符串检查 + Node 跑纯函数逻辑 + REST 探测」。涉及视觉/交互的改动，需要接手方自己开浏览器验收，不要声称已验证。
3. **WebGL 上下文数量**：桌宠 3D、详情页 3D、画中画 3D 各占一个上下文。不要在更多位置再挂 3D，浏览器上限约 16 个，超了会丢上下文。
4. **后台节流**：主页面被切到后台时 rAF/定时器会被节流。所以画中画里的动画强制用 PiP 窗口的 `requestAnimationFrame`（`frameWindow` 参数），心的时长清理用 `setTimeout` 兜底。
5. **不要用点精灵画爱心**：小尺寸下会被量化成五边形（历史 bug），保持心形网格。
6. **StrictMode**：`main.jsx` 开着 StrictMode，开发环境 effect 会双触发，画中画开窗在 dev 下可能有一瞬间的重复申请（生产构建不受影响）。
7. **`node_modules` 曾在工作区被清理过**：`vite: not found` 时直接 `npm install`，不是代码问题。
8. **部署必须走 `trae-deploy` CLI**（路径见第 2 节），不要手工拼 HTTP 请求；部署源目录必须在系统临时目录下的 `public/`，且 `public/index.html` 非空。
9. **样式集中在 `styles.css` 单文件**，没有 CSS Modules / Tailwind，也没有设计 token 体系之外的抽象；改样式请沿用现有 CSS 变量。
10. **无测试**：`petModels.js` 是纯函数，适合第一个补单测的模块（等级边界、额度封顶、跨天归零）。

---

## 8. 近期改动时间线（便于理解为什么长这样）

1. 3D 从「体素粒子团」→「metaball 融合」→ 最终**程序化曲面拼装**（圆润、贴合现实、可卡通）。
2. 细节补齐：竖瞳/虹膜、胡须、耳内绒毛、虎斑（改为着色器贴合曲面）、爪趾；尾巴改变半径管道 + sqrt 收口。
3. 体态先改纤细、后按用户要求回退为圆润（当前是圆润版）。
4. 爱心：点精灵过大 → 缩小 → 变五边形 → 改真实心形网格。
5. 陪伴值（happiness 0–100）升级为**经验 + 五级 + 每日额度**，并新增按等级解锁的待机动作。
6. 桌宠：站内浮层（拖动/记忆位置）→ 跨标签页同步 → 按宠物切换 → 画中画跟随到其他网站 → 2D/3D 形态切换（含画中画内切换）。

---

## 9. 待办与建议路线

**已确认的待办**

- 执行 `002_levels.sql`（最高优先级，否则线上功能不可用）。
- 「陪伴记录」页面：数据层（`interactions` 表 + `store.listInteractions`）已就绪，只差 UI，可做列表 / 日历热力图 / 每日统计。

**建议方向（未与用户确认，可商量的路线）**

- 每日额度重置的提示（现在仅靠本地日期判断，用户看不出「明天恢复」）。
- 升级动画与成就系统（把 `interactions` 用足）。
- 3D 性能：合并几何、按可见性暂停渲染（画中画窗口不可见时停帧）。
- 移动端：桌宠浮层的拖动与画中画在小屏上的替代方案。
- 把经验写入改为云端校验（现在是前端算好再 `updatePet`，可被改包绕过）。

**（此处待补：用户下一步的具体目标 —— 由用户补充后写入本节）**

---

## 10. 接手验收清单

- [ ] `npm install && npm run build` 通过，`dist/index.html` 存在且引用 `assets/index-*.js`
- [ ] `002_levels.sql` 已执行，`GET /rest/v1/pets?select=exp` 不再返回 42703
- [ ] 登录后能看到宠物库；点卡片能打开详情；3D 可旋转、可互动
- [ ] 「摸摸头 / 投喂零食」能加经验，额度用尽时按钮禁用
- [ ] 桌宠浮层可拖动、位置刷新后保留；两个标签页之间位置同步
- [ ] 浮层左上角 2D / 3D 可切换；Chrome 下「带它去别的网页」能开画中画，浮窗内也能切 2D / 3D
- [ ] 卡片「设为桌宠」能换桌宠，刷新后保留
- [ ] 控制台无报错（尤其 WebGL context lost / cross-document 相关）
