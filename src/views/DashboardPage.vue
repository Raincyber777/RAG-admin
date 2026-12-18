<script setup lang="ts">
/**
 * 数据看板：核心指标 + 近 7 日问答量（ECharts 柱状图）+ 课程分布（ECharts 条形图）
 * 热门知识点：后端聚合全平台问答命中的知识片段（hot_terms），命中越多字号越大
 * 最新动态：轮播展示，最新一条定期从顶部推入、依次覆盖旧动态
 */
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import * as echarts from 'echarts'
import AppIcon from '@/components/AppIcon.vue'
import { chartColors, theme } from '@/utils/theme'
import { accounts, ensureAccountsLoaded } from '@/store/auth'
import {
  notes, qaRecords, quizItems, feedbacks, weeklyQa, recentEvents, hotTerms, dashboardCounts, ensureDashboardLoaded,
  ensureNotesLoaded, ensureQaLoaded, ensureQuizLoaded, ensureFeedbacksLoaded,
} from '@/store/admin'
import { statsApi, type DashboardEvent, type PlatformStats } from '@/api'

const delta7 = (n: number, unit: string) => (n ? `近 7 日 +${n} ${unit}` : '近 7 日无新增')

// 巡检列表加载失败时的平台口径兜底（/stats/summary/），避免四张卡全 0 的假象
const summary = ref<PlatformStats | null>(null)

// 核心指标实时来自巡检数据；近 7 日增量来自 /api/stats/dashboard/
const stats = computed(() => {
  const userCount = accounts.filter((a) => a.role === 'user').length || summary.value?.users || 0
  const noteCount = notes.length || summary.value?.notes || 0
  const qaCount = qaRecords.length || summary.value?.qa_records || 0
  const quizCount = quizItems.length || summary.value?.quiz_items || 0
  const pendingCount = feedbacks.filter((f) => f.status === '待处理').length || summary.value?.pending_feedbacks || 0
  return [
    { label: '用户总数', value: userCount, icon: 'users', tint: 'st-primary', delta: delta7(dashboardCounts.value.users_7d, '人') },
    { label: '课堂纪要', value: noteCount, icon: 'book', tint: 'st-primary', delta: delta7(dashboardCounts.value.notes_7d, '份') },
    { label: '问答记录', value: qaCount, icon: 'chat', tint: 'st-primary', delta: `近 7 日 ${weeklyQa.value.reduce((s, w) => s + w.count, 0)} 次` },
    { label: '练习题库', value: quizCount, icon: 'edit', tint: 'st-primary', delta: `覆盖 ${new Set(notes.map((n) => n.course)).size} 门课程` },
    { label: '待处理反馈', value: pendingCount, icon: 'flag', tint: 'st-rose', delta: pendingCount ? '需要尽快处理' : '暂无待办' },
  ]
})

// ---------- ECharts：近 7 日问答量 ----------
const trendRef = ref<HTMLElement>()
const distRef = ref<HTMLElement>()
let trendChart: echarts.ECharts | null = null
let distChart: echarts.ECharts | null = null

const TOOLTIP_STYLE = {
  get backgroundColor() { return chartColors().card },
  get borderColor() { return chartColors().border },
  borderWidth: 1,
  get textStyle() { return { color: chartColors().label, fontSize: 12 } },
  extraCssText: 'box-shadow: 0 8px 24px rgba(10,21,48,0.12); border-radius: 10px;',
}

function trendOption() {
  const cc = chartColors()
  return {
    grid: { left: 6, right: 6, top: 30, bottom: 2, containLabel: true },
    tooltip: {
      trigger: 'axis',
      ...TOOLTIP_STYLE,
      formatter: (p: unknown) => {
        const arr = p as Array<{ name: string; value: number }>
        const d = arr[0]
        return d ? `${d.name}<br/><strong>${d.value}</strong> 次问答` : ''
      },
    },
    xAxis: {
      type: 'category', data: weeklyQa.value.map((w) => w.day), boundaryGap: true,
      axisLine: { lineStyle: { color: cc.grid } }, axisTick: { show: false },
      axisLabel: { color: cc.axis, fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: cc.grid } },
      axisLabel: { color: cc.axis, fontSize: 11 },
    },
    series: [{
      type: 'bar',
      data: weeklyQa.value.map((w) => w.count),
      barWidth: '44%',
      itemStyle: {
        borderRadius: [8, 8, 0, 0],
        color: cc.accent,
      },
      showBackground: true,
      backgroundStyle: { color: cc.track, borderRadius: [8, 8, 0, 0] },
      label: { show: true, position: 'top', color: cc.label, fontSize: 11, fontWeight: 600 },
    }],
  }
}

function initTrend() {
  if (!trendRef.value) return
  trendChart = echarts.init(trendRef.value)
  trendChart.setOption(trendOption())
}

// 看板数据异步到达后刷新趋势图
watch(weeklyQa, () => trendChart?.setOption(trendOption()))

// 昼夜切换：图表配色跟随主题重灌
watch(theme, () => {
  trendChart?.setOption(trendOption())
  distChart?.setOption(distOption())
})

// ---------- ECharts：课程分布（按纪要数） ----------
const courseDist = computed(() => {
  const map = new Map<string, number>()
  for (const n of notes) map.set(n.course, (map.get(n.course) || 0) + 1)
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([course, count]) => ({ course, count }))
})

// 课程较多时分页浏览：搜索过滤 + «/» 翻页（ECharts 数据变化自带平滑过渡动画）
const distSearch = ref('')
const distPage = ref(1)
const DIST_PAGE_SIZE = 8

const distFiltered = computed(() => {
  const q = distSearch.value.trim().toLowerCase()
  if (!q) return courseDist.value
  return courseDist.value.filter((r) => r.course.toLowerCase().includes(q))
})

const distPageCount = computed(() => Math.max(1, Math.ceil(distFiltered.value.length / DIST_PAGE_SIZE)))

const distPageRows = computed(() => {
  const page = Math.min(distPage.value, distPageCount.value)
  return distFiltered.value.slice((page - 1) * DIST_PAGE_SIZE, page * DIST_PAGE_SIZE)
})

watch([distSearch, distPageCount], () => {
  if (distPage.value > distPageCount.value) distPage.value = distPageCount.value
})

function distOption() {
  return {
    grid: { left: 6, right: 40, top: 10, bottom: 10, containLabel: true },
    tooltip: {
      trigger: 'item',
      ...TOOLTIP_STYLE,
      formatter: (p: unknown) => {
        const d = p as { name: string; value: number }
        return `${d.name}<br/><strong>${d.value}</strong> 份纪要`
      },
    },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category',
      data: distPageRows.value.map((r) => r.course).reverse(),
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: chartColors().label, fontSize: 12, fontWeight: 600, interval: 0 },
    },
    series: [{
      type: 'bar',
      data: distPageRows.value.map((r) => r.count).reverse(),
      barWidth: 12,
      itemStyle: { borderRadius: 6, color: chartColors().accent },
      label: { show: true, position: 'right', formatter: '{c} 份', color: chartColors().label, fontSize: 11 },
    }],
  }
}

function initDist() {
  if (!distRef.value) return
  distChart = echarts.init(distRef.value)
  distChart.setOption(distOption())
}

// 纪要数据后到时刷新课程分布（巡检数据异步加载）；行数变化带动容器高度变化，需 resize
watch(courseDist, () => {
  distChart?.setOption(distOption())
  void nextTick(() => distChart?.resize())
})
// 搜索 / 翻页：过滤后重渲染（ECharts 数据变化自带平滑过渡）
watch([distFiltered, () => distPageRows.value.map((r) => r.course).join('|')], () => {
  distChart?.setOption(distOption())
  void nextTick(() => distChart?.resize())
})

function onResize() {
  trendChart?.resize()
  distChart?.resize()
}
onMounted(() => {
  initTrend()
  initDist()
  window.addEventListener('resize', onResize)
  // 近 7 日问答量与最新动态：进页面拉取（失败静默，显示空态）
  void ensureDashboardLoaded().catch(() => {})
  // 巡检列表兜底：布局预载偶发失败时在这里补拉（幂等）；仍为空再取平台口径，
  // 避免登录即进看板时四张卡全 0、只有图表有数据的假象
  void Promise.allSettled([
    ensureAccountsLoaded(), ensureNotesLoaded(), ensureQaLoaded(), ensureQuizLoaded(), ensureFeedbacksLoaded(),
  ]).then(() => {
    if (!accounts.length || !notes.length || !qaRecords.length || !quizItems.length) {
      statsApi.summary().then((s) => { summary.value = s }).catch(() => {})
    }
  })
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  trendChart?.dispose()
  distChart?.dispose()
})

// ---------- 热门知识点：后端聚合全平台问答命中的知识片段（/api/stats/dashboard/ hot_terms） ----------
const maxHot = computed(() => Math.max(...hotTerms.value.map((w) => w.count), 1))
// 重要程度（命中占比）决定三件事：字号、颜色深浅（四档热力色阶）、字重——与用户端词云同款
const hotWords = computed(() => hotTerms.value.map((w) => ({ ...w, heat: w.count / maxHot.value })))
const hotTier = (heat: number) => (heat > 0.6 ? 0 : heat > 0.35 ? 1 : heat > 0.15 ? 2 : 3)
const hotColor = (c: number) => chartColors().cloud[hotTier(c / maxHot.value)]!
// 标签多时整体字号收缩，配合 fitCloud 缩放保证全部标签完整呈现不裁切
const hotSize = (c: number) => {
  const n = hotWords.value.length
  const factor = n > 24 ? 0.72 : n > 14 ? 0.85 : 1
  return Math.round((12 + Math.round((c / maxHot.value) * 6)) * factor)
}

// 词云溢出自适应：外层固定高度居中裁切，内层（测量目标，顶端对齐）scrollHeight 即真实内容高度——
// 此前直接量居中容器，顶部溢出不计入 scrollHeight，导致首尾行永远裁半个词。
// 双 rAF 二次测量防首帧布局竞态
const cloudRef = ref<HTMLDivElement>()
const cloudScale = ref(1)
function fitCloud() {
  const inner = cloudRef.value
  const outer = inner?.parentElement
  if (!inner || !outer) return
  const avail = outer.clientHeight
  const need = inner.scrollHeight
  cloudScale.value = need > avail && need > 0 ? Math.max(0.35, (avail / need) * 0.98) : 1
}
function fitCloudSoon() {
  void nextTick(() => {
    fitCloud()
    requestAnimationFrame(() => requestAnimationFrame(fitCloud))
  })
}
watch(hotWords, fitCloudSoon)

// ---------- 空态判定：新账号 / 无数据时图表区显示提示而非空坐标轴 ----------
const trendEmpty = computed(() => !weeklyQa.value.length || weeklyQa.value.every((w) => !w.count))
const distEmpty = computed(() => !courseDist.value.length)

// ---------- 最新动态：轮播覆盖（数据来自 /api/stats/dashboard/） ----------
// 可见条数按卡片实际高度自适应：粗估起底 → 逐条试加（每加一条等入场动画落定后实测，
// 溢出即回退）→ 最终最后一条贴近容器底边不留大空白；轮播照旧循环（旧的淡出新的推入）
const FEED_ROW = 31 // 单条动态的估高（文字行 + 行距）
const eventsEl = ref<HTMLElement>()
const feedCount = ref(8)
function measureFeed() {
  const el = eventsEl.value
  if (!el || !el.clientHeight) return
  feedCount.value = Math.max(5, Math.min(14, Math.floor(el.clientHeight / FEED_ROW)))
  void nextTick(fitFeedRows)
}
// 粗调防溢出：估算超高的行数回退（实际换行/长文导致比估高更高时逐条减）
function fitFeedRows() {
  const el = eventsEl.value
  if (!el) return
  const items = el.querySelectorAll('.event:not(.text-caption)')
  const last = items[items.length - 1]
  if (!items.length || !last) return
  const overflow = last.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom
  if (overflow > 2 && feedCount.value > 5) {
    feedCount.value -= 1
    void nextTick(fitFeedRows)
  }
}
// 细调填满：谨慎试加一条，等入场动画落定后实测溢出，超出即回退停止
function tryAddOne() {
  if (feedCount.value >= 14) return
  const before = feedCount.value
  feedCount.value = before + 1
  window.setTimeout(() => {
    const el = eventsEl.value
    if (!el || feedCount.value !== before + 1) return
    const items = el.querySelectorAll('.event:not(.text-caption)')
    const last = items[items.length - 1]
    if (!items.length || !last) return
    if (last.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom > 2) {
      feedCount.value = before
      return
    }
    void tryAddOne()
  }, 520)
}
const feedOffset = ref(0)
let feedTimer: number | null = null
onMounted(() => {
  feedTimer = window.setInterval(() => {
    const n = recentEvents.value.length
    if (!n) return
    feedOffset.value = (feedOffset.value + 1) % n
  }, 3500)
  // 布局稳定后量一次（字体/图表挂载会改变列高），窗口缩放时再量
  window.setTimeout(measureFeed, 300)
  window.addEventListener('resize', measureFeed)
})
onBeforeUnmount(() => {
  if (feedTimer) window.clearInterval(feedTimer)
  window.removeEventListener('resize', measureFeed)
})
// 数据到达 / 变化后重新精调（等入场动画结束再量，避免瞬态位置误判）
watch(recentEvents, () => window.setTimeout(() => { fitFeedRows(); tryAddOne() }, 500))
const visibleEvents = computed<DashboardEvent[]>(() => {
  const list = recentEvents.value
  const out: DashboardEvent[] = []
  const n = Math.min(feedCount.value, list.length)
  for (let i = 0; i < n; i++) {
    const e = list[(feedOffset.value + i) % list.length]
    if (e) out.push(e)
  }
  return out
})
</script>

<template>
  <div class="page">
    <header class="mb-md">
      <h1 class="h2">数据看板</h1>
      <p class="text-sm">平台运行与使用情况总览</p>
    </header>

    <!-- 核心指标 -->
    <section class="stat-grid">
      <div v-for="s in stats" :key="s.label" class="card stat-card">
        <span class="stat-ico" :class="s.tint"><AppIcon :name="s.icon" :size="18" /></span>
        <div>
          <div class="stat-value">{{ s.value }}</div>
          <div class="stat-label">{{ s.label }}</div>
          <div class="stat-delta">{{ s.delta }}</div>
        </div>
      </div>
    </section>

    <div class="grid">
      <div class="col">
        <!-- 近 7 日问答量（ECharts） -->
        <section class="card card-lg">
          <div class="h4 mb-sm">近 7 日问答量</div>
          <div class="chart-wrap">
            <div ref="trendRef" class="chart chart-trend" role="img" aria-label="近 7 日问答量柱状图"></div>
            <div v-if="trendEmpty" class="chart-empty">
              <AppIcon name="chart" :size="22" class="empty-ico" />
              <span>暂无问答数据，用户开始提问后自动统计</span>
            </div>
          </div>
        </section>

        <!-- 课程分布（ECharts）：搜索 + 分页浏览 -->
        <section class="card card-lg">
          <div class="h4 mb-sm">课程分布（按纪要数）</div>
          <div class="dist-toolbar">
            <div class="dist-search">
              <AppIcon name="search" :size="14" />
              <input v-model="distSearch" class="dist-search-input" placeholder="搜索课程" />
            </div>
            <div class="dist-pager">
              <button class="dist-pager-btn" type="button" :disabled="distPage <= 1" aria-label="上一页" @click="distPage--">‹</button>
              <span class="dist-pager-info">{{ distPage }} / {{ distPageCount }}</span>
              <button class="dist-pager-btn" type="button" :disabled="distPage >= distPageCount" aria-label="下一页" @click="distPage++">›</button>
            </div>
          </div>
          <div class="chart-wrap">
            <div ref="distRef" class="chart chart-dist" role="img" aria-label="课程分布条形图"></div>
            <div v-if="distEmpty" class="chart-empty">
              <AppIcon name="layers" :size="22" class="empty-ico" />
              <span>暂无纪要数据，用户上传课堂材料后自动统计</span>
            </div>
          </div>
        </section>
      </div>

      <div class="col">
        <!-- 热门知识点（问答命中片段实时聚合） -->
        <section class="card card-lg">
          <div class="h4 mb-sm">热门知识点</div>
          <div class="word-cloud">
            <div ref="cloudRef" class="word-cloud-in" :style="{ transform: `scale(${cloudScale})` }">
              <span
                v-for="w in hotWords" :key="w.text"
                class="word" :class="{ 'word-hot': w.heat > 0.6, 'word-mid': w.heat > 0.35 }"
                :style="{ fontSize: hotSize(w.count) + 'px', color: hotColor(w.count) }"
                :title="`问答命中 ${w.count} 次`"
              >{{ w.text }}</span>
              <div v-if="!hotWords.length" class="chart-empty chart-empty-static">
                <AppIcon name="database" :size="22" class="empty-ico" />
                <span>暂无热门知识点，用户提问后自动统计</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 最新动态（轮播覆盖） -->
        <section class="card card-lg">
          <div class="feed-head">
            <div class="h4">最新动态</div>
            <span class="live-dot" aria-hidden="true"></span>
          </div>
          <div ref="eventsEl" class="events-wrap">
            <TransitionGroup tag="ul" name="feed" class="events">
              <li v-for="e in visibleEvents" :key="e.time + e.text" class="event">
                <span class="dot dot-purple"></span>
                <span class="event-text">{{ e.text }}</span>
                <span class="event-time">{{ e.time }}</span>
              </li>
              <li v-if="!recentEvents.length" class="event text-caption">暂无动态</li>
            </TransitionGroup>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page { padding: 28px 32px 40px; max-width: 1080px; width: 100%; margin: 0 auto; }

.stat-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 16px; }
.stat-card { display: flex; align-items: flex-start; gap: 12px; padding: 16px; }
.stat-ico { width: 38px; height: 38px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.st-primary { background: var(--tint-lavender); color: var(--primary); }
.st-rose { background: var(--tint-rose); color: var(--error); }
.stat-value { font-size: 22px; font-weight: 800; letter-spacing: -0.3px; line-height: 1.2; }
.stat-label { font-size: 14px; color: var(--slate); }
.stat-delta { font-size: 12.5px; color: var(--stone); margin-top: 3px; }

.grid { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 16px; }
.col { display: flex; flex-direction: column; gap: 16px; min-height: 0; }
/* 最新动态卡片：拉伸补满右列，底边与左列「课程分布」对齐。
   不出滚动条：轮播只渲染量出的条数（旧的循环淡出）。
   events-wrap 必须带 max-height：否则列表内容的 max-content 贡献会把网格行撑高，
   左列下方重新出现空白（flex:1 不约束容器的固有高度贡献） */
.col > .card:last-child { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.events-wrap { flex: 1; min-height: 0; max-height: 380px; overflow: hidden; }
.events { max-height: none; }

/* ECharts 容器 */
.chart { width: 100%; }
.chart-trend { height: 250px; }
.chart-dist { height: 320px; }
/* 空态：盖在图表区上层的图标 + 提示（新账号 / 无数据时不显示空坐标轴） */
.chart-wrap { position: relative; }
.chart-empty {
  position: absolute; inset: 0; display: flex; flex-direction: column; gap: 8px;
  align-items: center; justify-content: center;
  padding: 0 16px; text-align: center; line-height: 1.6;
  font-size: 13px; color: var(--stone);
}
.chart-empty .empty-ico { opacity: 0.75; }
/* 非绝对定位的静态空态（热门知识点固定高度内居中） */
.chart-empty-static { position: static; inset: auto; flex: 1; }
.dist-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; flex-wrap: wrap; }
.dist-search { display: flex; align-items: center; gap: 7px; border: 1px solid var(--line, #e5e7eb); border-radius: 10px; padding: 7px 12px; background: var(--surface); min-width: 200px; }
.dist-search-input { border: none; outline: none; font-size: 13px; width: 100%; background: transparent; color: var(--ink, #262b35); }
.dist-pager { display: flex; align-items: center; gap: 8px; }
.dist-pager-btn { width: 30px; height: 30px; border: 1px solid var(--line, #e5e7eb); background: var(--surface); border-radius: 9px; font-size: 16px; line-height: 1; cursor: pointer; color: var(--ink, #262b35); display: flex; align-items: center; justify-content: center; transition: all 0.15s ease; }
.dist-pager-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
.dist-pager-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.dist-pager-info { font-size: 12px; color: var(--ink-2, #5b6472); font-variant-numeric: tabular-nums; min-width: 44px; text-align: center; }

/* 词云：外层固定高度居中裁切；内层承载内容（顶端对齐，scrollHeight 即真实内容高度），
   超出时整体等比缩小（fitCloud），首尾行不再被裁半个词，右列也不会撑高顶出左列下方空白 */
.word-cloud {
  display: flex; align-items: center; justify-content: center;
  height: 240px; overflow: hidden;
}
.word-cloud-in {
  width: 100%; display: flex; flex-wrap: wrap; gap: 8px;
  align-items: center; justify-content: center;
  transform-origin: center center; transition: transform 0.25s ease;
}
/* 热门知识点：与用户端词云同款——字号/颜色深浅/字重由重要程度（命中占比）决定 */
.word { cursor: default; font-weight: 500; line-height: 1.4; }
.word-hot { font-weight: 800; }
.word-mid { font-weight: 650; }

/* 最新动态 */
.feed-head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.live-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--brand-green); animation: live-pulse 1.6s ease-in-out infinite; }
@keyframes live-pulse {
  0%, 100% { opacity: 1; box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 35%, transparent); }
  50% { opacity: 0.6; box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 0%, transparent); }
}
.events { list-style: none; display: flex; flex-direction: column; gap: 12px; position: relative; }
.event { display: flex; align-items: flex-start; gap: 10px; font-size: 13px; line-height: 1.55; }
.event .dot { margin-top: 6px; flex-shrink: 0; }
.event-text { flex: 1; color: var(--ink); }
.event-time { font-size: 11.5px; color: var(--stone); flex-shrink: 0; margin-top: 2px; }

/* 轮播覆盖动画：新动态从顶部滑入覆盖，旧动态沉底淡出，其余平滑下移 */
.feed-move { transition: transform 0.45s ease; }
.feed-enter-active { transition: opacity 0.45s ease, transform 0.45s ease; }
.feed-leave-active { transition: opacity 0.3s ease, transform 0.3s ease; position: absolute; left: 0; right: 0; }
.feed-enter-from { opacity: 0; transform: translateY(-16px); }
.feed-leave-to { opacity: 0; transform: translateY(12px); }

@media (max-width: 1020px) {
  .stat-grid { grid-template-columns: repeat(2, 1fr); }
  .grid { grid-template-columns: 1fr; }
}
</style>
