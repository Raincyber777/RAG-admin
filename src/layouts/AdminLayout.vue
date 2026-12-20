<script setup lang="ts">
/**
 * 管理控制台布局（与用户端同壳层）：悬浮玻璃 rail（悬停展开）+ 命令栏 + 卡片堆内容区
 * 「账号管理」统一管理用户与管理员账号（管理员分类仅超管可见）；管理员与用户一样可进入个人设置
 */
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import HexDecor from '@/components/HexDecor.vue'
import GlowDot from '@/components/GlowDot.vue'
import { theme, toggleTheme, getTheme } from '@/utils/theme'
import AdminStarfield from '@/components/AdminStarfield.vue'
import AnnouncementModal from '@/components/AnnouncementModal.vue'
import { session, isSuper, logoutAdmin, ensureAccountsLoaded, ensureMe, USER_ORIGIN } from '@/store/auth'
import { getRefresh, getToken } from '@/api/http'
import { dimJump, WARP_PARAMS } from '@/state/spaceWarp'
import BrandLogo from '@/components/BrandLogo.vue'
import { ensureNotesLoaded, ensureQaLoaded, ensureQuizLoaded, ensureFeedbacksLoaded } from '@/store/admin'
import { ensureFaqsLoaded } from '@/store/faq'
import { ensureTipsLoaded } from '@/store/tips'
import { ensureAnnouncementsLoaded, refreshUnread, unreadCount } from '@/store/announcement'

const router = useRouter()
const route = useRoute()
const sidebarOpen = ref(false)

const navs = [
  { path: '/admin/welcome', icon: 'star', label: '工作台' },
  { path: '/admin/dashboard', icon: 'chart', label: '数据看板' },
  { path: '/admin/accounts', icon: 'users', label: '账号管理' },
  { path: '/admin/notes', icon: 'book', label: '课堂纪要' },
  { path: '/admin/qa', icon: 'chat', label: '问答记录' },
  { path: '/admin/quiz', icon: 'edit', label: '题库管理' },
  { path: '/admin/feedbacks', icon: 'flag', label: '问题反馈' },
  { path: '/admin/announcements', icon: 'horn', label: '公告管理' },
  { path: '/admin/settings', icon: 'sliders', label: '个人设置' },
  { path: '/admin/guide', icon: 'info', label: '使用说明' }, 
]
const visibleNavs = computed(() => navs)

const roleLabel = computed(() => (isSuper.value ? '超级管理员' : '管理员'))
const initial = computed(() => (session.value?.name || '管')[0])
const currentPageLabel = computed(() => navs.find((n) => n.path === route.path)?.label ?? '')

/** 切页洗牌动效：路由变化 → 主卡后移再回前 + 幽灵层重排（reduced-motion 不播） */
const shuffling = ref(false)
let shuffleTimer: ReturnType<typeof setTimeout> | null = null
watch(() => route.path, () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  shuffling.value = false
  requestAnimationFrame(() => {
    shuffling.value = true
    if (shuffleTimer) clearTimeout(shuffleTimer)
    shuffleTimer = setTimeout(() => { shuffling.value = false }, 560)
  })
})

const showLogoutConfirm = ref(false)

/** 左下角用户卡片：点击进入个人设置（与用户端一致）；移动端抽屉里点完顺手收起 */
function goSettings() {
  sidebarOpen.value = false
  router.push('/admin/settings')
}

/** 角标文案：99+ 封顶 */
function badgeText(n: number) {
  return n > 99 ? '99+' : String(n)
}

// 进入控制台即拉取巡检数据（幂等去重；失败静默，页面内操作再提示）
onMounted(() => {
  void ensureMe()
  void ensureAccountsLoaded().catch(() => {})
  void ensureNotesLoaded().catch(() => {})
  void ensureQaLoaded().catch(() => {})
  void ensureQuizLoaded().catch(() => {})
  void ensureFeedbacksLoaded().catch(() => {})
  void ensureFaqsLoaded().catch(() => {})
  void ensureTipsLoaded().catch(() => {})
  void ensureAnnouncementsLoaded().catch(() => {})
  void refreshUnread()
})

function handleLogout() {
  showLogoutConfirm.value = false
  logoutAdmin()
  // 退出登录统一回到首页；?logout=1 让用户端先清空本端残留会话，避免被守卫重定向进应用
  window.location.href = `${USER_ORIGIN}/login?logout=1`
}

/** 返回用户端（携带登录态 SSO 免登，与工作台页的「返回用户端」同一链路） */
function enterUserSide() {
  const s = session.value
  if (!s) return
  const q = new URLSearchParams({
    sso: '1',
    n: s.name,
    e: s.email,
    r: s.role,
    t: getToken() || '',
    rt: getRefresh() || '',
    thm: theme.value,
  })
  dimJump()
  window.setTimeout(() => {
    window.location.href = `${USER_ORIGIN}/studio?${q.toString()}`
  }, WARP_PARAMS.jumpDelayMs)
}
</script>

<template>
  <div class="shell">
    <AdminStarfield :opacity="0.3" :density="0.5" show-lines line-color="rgba(143, 166, 214, 0.14)" />

    <!-- 悬浮玻璃 rail（悬停展开；移动端抽屉） -->
    <aside class="rail" :class="{ open: sidebarOpen }">
      <div class="rail-brand" @click="router.push('/admin/welcome')">
        <BrandLogo :size="32" variant="simple" />
        <span class="rail-brand-name">管理控制台</span>
      </div>

      <nav class="rail-nav">
        <router-link
          v-for="n in visibleNavs"
          :key="n.path"
          :to="n.path"
          class="rail-item"
          :class="{ active: route.path === n.path }"
          :title="n.label"
          @click="sidebarOpen = false"
        >
          <span class="rail-ico">
            <GlowDot v-if="route.path === n.path" :size="5" color="var(--accent)" pulse class="rail-glow" />
            <AppIcon :name="n.icon" :size="19" />
          </span>
          <span class="rail-label">{{ n.label }}</span>
          <span v-if="n.path === '/admin/announcements' && unreadCount > 0" class="rail-badge">{{ badgeText(unreadCount) }}</span>
        </router-link>
      </nav>

      <div class="rail-foot">
        <button class="rail-user-card" type="button" title="个人设置" aria-label="打开个人设置" @click="goSettings">
          <img v-if="session?.avatar" :src="session.avatar" class="avatar avatar-photo" :alt="session.name + ' 的头像'" />
          <div v-else class="avatar" :class="isSuper ? 'avatar-super' : 'avatar-admin'">{{ initial }}</div>
          <div class="rail-user">
            <div class="user-name-row">
              <span class="user-name ellipsis">{{ session?.name || '管理员' }}</span>
              <span class="tag" :class="isSuper ? 'tag-purple' : 'tag-blue'">{{ roleLabel }}</span>
            </div>
          </div>
        </button>
        <button class="rail-item" title="退出登录" @click="showLogoutConfirm = true">
          <span class="rail-ico"><AppIcon name="logout" :size="17" /></span>
          <span class="rail-label">退出登录</span>
        </button>
      </div>
    </aside>

    <!-- 遮罩（移动端抽屉） -->
    <div v-if="sidebarOpen" class="mask" @click="sidebarOpen = false"></div>

    <!-- 工作区：命令栏 + 卡片堆内容区（页面=浮层卡片，切页洗牌动效） -->
    <div class="workspace">
      <header class="cmd-bar">
        <button class="cmd-menu" @click="sidebarOpen = !sidebarOpen"><AppIcon name="menu" :size="18" /></button>
        <div class="cmd-title">
          <GlowDot :size="7" color="var(--accent)" pulse />
          <span class="cmd-page">{{ currentPageLabel }}</span>
        </div>
        <div class="cmd-right">
          <button class="cmd-theme" :title="getTheme() === 'light' ? '切换夜间模式' : '切换白天模式'" :aria-label="getTheme() === 'light' ? '切换夜间模式' : '切换白天模式'" @click="toggleTheme()">
            <AppIcon :name="getTheme() === 'light' ? 'moon' : 'sun'" :size="16" />
          </button>
          <button class="cmd-user" @click="enterUserSide">
            返回用户端 <AppIcon name="send" :size="14" />
          </button>
        </div>
      </header>

      <div class="content-stack" :class="{ 'is-shuffling': shuffling }">
        <div class="stack-ghost g2" aria-hidden="true"></div>
        <div class="stack-ghost g1" aria-hidden="true"></div>
        <main class="content">
          <HexDecor pos="tl" :flip="route.path.length % 2 === 1" />
          <HexDecor :flip="route.path.length % 2 === 0" />
          <router-view v-slot="{ Component }">
            <Transition name="page-shuffle" mode="out-in">
              <component :is="Component" />
            </Transition>
          </router-view>
        </main>
      </div>
    </div>

    <!-- 退出登录确认弹窗 -->
    <div v-if="showLogoutConfirm" class="modal-mask" @click.self="showLogoutConfirm = false">
      <div class="modal modal-sm">
        <div class="modal-title">退出登录</div>
        <p class="modal-sub">确定要退出管理控制台吗？退出后需重新登录。</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" @click="showLogoutConfirm = false">取消</button>
          <button class="btn btn-danger" @click="handleLogout">退出登录</button>
        </div>
      </div>
    </div>

    <!-- 登录后新公告弹窗：只提醒一次，点「我知道了」后不再弹（发新公告除外） -->
    <AnnouncementModal />
  </div>
</template>

<style scoped>
.shell { position: relative; z-index: 1; display: flex; height: 100%; background: transparent; }

/* ---- 悬浮玻璃 rail（悬停展开；与用户端同款） ---- */
.rail {
  position: fixed; left: 14px; top: 14px; bottom: 14px; width: 68px; z-index: 40;
  display: flex; flex-direction: column; overflow: hidden;
  border-radius: 20px;
  background: color-mix(in srgb, var(--bg-card) 88%, transparent);
  border: 1px solid var(--hairline-soft);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  box-shadow: var(--shadow-rail);
  transition: width 0.25s cubic-bezier(0.4, 0, 0.2, 1), transform 0.25s ease;
}
.rail:hover, .rail.open { width: 212px; }
.rail-brand {
  display: flex; align-items: center; gap: 10px; height: 60px; flex-shrink: 0;
  padding: 0 22px; cursor: pointer;
}
/* 收起态品牌 Logo 与下方导航图标列对齐（同用户端口径）；展开后复位与文字对齐 */
.rail-brand :deep(.brand-logo) { margin-left: -5px; transition: margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1); }
.rail:hover .rail-brand :deep(.brand-logo),
.rail.open .rail-brand :deep(.brand-logo) { margin-left: 0; }
.rail-brand-name { font-size: 14.5px; font-weight: 600; color: var(--text-primary); white-space: nowrap; opacity: 0; transition: opacity 0.2s ease 0.08s; }
.rail:hover .rail-brand-name, .rail.open .rail-brand-name { opacity: 1; }
.rail-nav { flex: 1; padding: 6px 0; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; overflow-x: hidden; }
.rail-item {
  position: relative;
  display: flex; align-items: center; gap: 12px; height: 44px; flex-shrink: 0;
  margin: 1px 10px; padding: 0 13px; border-radius: 13px;
  border: none; background: transparent; font-family: inherit; text-align: left;
  color: var(--text-secondary); font-size: 14px; font-weight: 500; cursor: pointer;
  text-decoration: none; white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;
}
.rail-item:hover { background: var(--bg-hover); color: var(--text-primary); }
.rail-item.active { background: var(--accent-soft); color: var(--primary); }
.rail-ico { position: relative; width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.rail-glow { position: absolute; left: -5px; top: -5px; }
.rail-label { opacity: 0; transition: opacity 0.2s ease 0.08s; }
.rail:hover .rail-label, .rail.open .rail-label { opacity: 1; }
.rail-user { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.rail-badge {
  position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
  min-width: 17px; height: 17px; padding: 0 5px;
  border-radius: 999px; background: var(--error); color: #fff;
  font-size: 10.5px; font-weight: 700; line-height: 17px; text-align: center;
}
.rail:hover .rail-badge { position: static; transform: none; margin-left: auto; }
.rail-foot { padding: 8px 0; border-top: 1px solid var(--hairline-soft); }
/* 用户卡片即个人设置入口：button 复位 UA 样式，悬停反馈与 rail-item 一致 */
.rail-user-card {
  display: flex; align-items: center; gap: 10px; margin: 1px 10px; padding: 4px 13px; min-height: 44px;
  width: calc(100% - 20px); border: none; background: transparent; font-family: inherit; text-align: left;
  border-radius: 13px; cursor: pointer; transition: background 0.15s ease;
}
.rail-user-card:hover { background: var(--bg-hover); }
.rail-user-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.user-name-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.user-name { font-size: 13px; font-weight: 600; color: var(--text-primary); }

/* 头像（栏内迷你版，与用户端同规格 22px） */
.avatar { width: 22px; height: 22px; border-radius: 50%; font-size: 11px; font-weight: 600; color: #fff; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; overflow: hidden; }
.avatar-photo { object-fit: cover; width: 22px; height: 22px; }
.avatar-super { background: var(--brand-purple); color: #fff; }
.avatar-admin { background: var(--brand-teal); color: #fff; }
/* 角色头衔：收起时隐藏（避免挤压名字行），展开后滑出显示 */
.rail-user-card .user-name-row .tag {
  flex-shrink: 0;
  max-width: 0; opacity: 0; overflow: hidden; white-space: nowrap;
  padding-left: 0; padding-right: 0;
  transition: max-width 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease 0.08s, padding 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}
.rail:hover .rail-user-card .user-name-row .tag,
.rail.open .rail-user-card .user-name-row .tag {
  max-width: 110px; opacity: 1; padding-left: 8px; padding-right: 8px;
}

/* ---- 工作区：命令栏 + 内容 ---- */
.workspace {
  position: relative; z-index: 1; flex: 1; min-width: 0; display: flex; flex-direction: column; margin-left: 96px;
  transition: margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}
/* 侧栏 hover 伸长时把工作区（顶栏+内容卡）一起往右挤；移动端抽屉保持覆盖式 */
@media (min-width: 901px) {
  .rail:hover ~ .workspace { margin-left: 240px; }
}
.cmd-bar {
  position: sticky; top: 12px; z-index: 30;
  margin: 12px 18px 0; height: 52px; flex-shrink: 0;
  display: flex; align-items: center; gap: 14px; padding: 0 18px;
  border-radius: 15px;
  background: color-mix(in srgb, var(--bg-card) 88%, transparent);
  border: 1px solid var(--border);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  box-shadow: var(--shadow-cmd);
}
.cmd-menu { display: none; border: none; background: transparent; color: var(--slate); cursor: pointer; padding: 4px; }
.cmd-title { display: flex; align-items: center; gap: 10px; min-width: 0; }
.cmd-page { font-size: 15px; font-weight: 600; color: var(--text-primary); letter-spacing: 0.04em; }
.cmd-right { margin-left: auto; display: flex; align-items: center; gap: 12px; }
.cmd-user {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 7px 16px; border-radius: 8px; font-size: 13px; font-weight: 600; font-family: inherit;
  border: 1px solid color-mix(in srgb, var(--accent) 55%, transparent);
  background: var(--accent-soft); color: var(--accent);
  cursor: pointer; transition: background 0.15s ease, box-shadow 0.15s ease;
  box-shadow: 0 4px 14px color-mix(in srgb, var(--accent) 18%, transparent);
  white-space: nowrap;
}
.cmd-user:hover { background: color-mix(in srgb, var(--accent) 22%, transparent); box-shadow: 0 4px 18px color-mix(in srgb, var(--accent) 30%, transparent); }
.cmd-theme {
  width: 32px; height: 32px; border-radius: 50%; flex-shrink: 0;
  border: 1px solid var(--border); background: color-mix(in srgb, var(--bg-card) 85%, transparent);
  color: var(--text-secondary); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.15s ease;
}
.cmd-theme:hover { color: var(--accent); border-color: var(--accent); }

/* ---- 卡片堆内容区：页面=浮层卡片，后方两层幽灵卡边（仅顶缘露出） ---- */
.content-stack {
  position: relative; flex: 1; min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  margin: 34px 24px 24px;
}
.stack-ghost {
  position: absolute; left: 0; right: 0; z-index: 0;
  border-radius: 18px; pointer-events: none;
  background: color-mix(in srgb, var(--bg-card) 74%, transparent);
  border: 1px solid var(--hairline);
  box-shadow: 0 -10px 30px rgba(23, 43, 77, 0.07);
}
.stack-ghost.g1 { top: -14px; height: 52px; left: 10px; right: 10px; }
.stack-ghost.g2 { top: -28px; height: 44px; left: 20px; right: 20px; opacity: 0.55; }

.content {
  position: relative; z-index: 1;
  flex: 1; min-width: 0; min-height: 0; overflow-y: auto; display: flex; flex-direction: column;
  border-radius: 18px;
  background: color-mix(in srgb, var(--bg-page) 80%, var(--bg-card));
  border: 1px solid var(--hairline-soft);
  box-shadow: var(--shadow-mockup);
}

/* ---- 切页洗牌：主卡向后压再弹回最前 + 幽灵层重排 ---- */
.content-stack.is-shuffling .content { animation: card-shuffle 0.52s cubic-bezier(0.4, 0, 0.2, 1); }
@keyframes card-shuffle {
  0% { transform: none; box-shadow: var(--shadow-mockup); }
  38% { transform: translateY(13px) scale(0.973); box-shadow: 0 8px 24px rgba(23, 43, 77, 0.10); }
  100% { transform: none; box-shadow: var(--shadow-mockup); }
}
.content-stack.is-shuffling .stack-ghost.g1 { animation: ghost-restack-1 0.52s cubic-bezier(0.4, 0, 0.2, 1); }
.content-stack.is-shuffling .stack-ghost.g2 { animation: ghost-restack-2 0.52s cubic-bezier(0.4, 0, 0.2, 1); }
@keyframes ghost-restack-1 {
  0%, 100% { transform: none; opacity: 1; }
  38% { transform: translateY(-10px); opacity: 0.7; }
}
@keyframes ghost-restack-2 {
  0%, 100% { transform: none; opacity: 0.55; }
  38% { transform: translateY(-12px); opacity: 0.85; }
}

/* 页面组件进出（out-in）：旧页向后沉，新页向前浮起 */
.page-shuffle-enter-active { transition: opacity 0.28s ease, transform 0.28s cubic-bezier(0.4, 0, 0.2, 1); }
.page-shuffle-leave-active { transition: opacity 0.16s ease, transform 0.16s ease; }
.page-shuffle-enter-from { opacity: 0; transform: translateY(14px) scale(0.988); }
.page-shuffle-leave-to { opacity: 0; transform: translateY(-10px) scale(0.992); }

.mask { display: none; }

@media (max-width: 900px) {
  .rail {
    transform: translateX(-130%); width: 212px;
    box-shadow: var(--shadow-modal);
  }
  .rail.open { transform: none; }
  .rail-label, .rail-brand-name { opacity: 1; }
  .cmd-menu { display: flex; }
  .mask { display: block; position: fixed; inset: 0; background: rgba(0, 0, 0, 0.45); z-index: 35; }
  .content-stack { margin: 10px 12px 14px; }
  .stack-ghost.g2 { display: none; }
  .stack-ghost.g1 { top: -9px; left: 6px; right: 6px; }
  .workspace { margin-left: 0 !important; }
}

@media (prefers-reduced-motion: reduce) {
  .content-stack.is-shuffling .content,
  .content-stack.is-shuffling .stack-ghost.g1,
  .content-stack.is-shuffling .stack-ghost.g2 { animation: none; }
  .page-shuffle-enter-active, .page-shuffle-leave-active { transition-duration: 0.15s; }
  .rail, .workspace { transition: none; }
}
</style>
