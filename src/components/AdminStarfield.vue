<script setup lang="ts">
/**
 * 管理端弱星域背景（Canvas 2D，独立于用户端 Three.js 实例）：
 * props 控制 opacity / density（粒子数比例）/ showLines / lineColor；30fps 上限 + 页面隐藏暂停。
 */
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { theme } from '@/utils/theme'

const props = withDefaults(
  defineProps<{
    opacity?: number
    density?: number
    showLines?: boolean
    lineColor?: string
  }>(),
  { opacity: 0.05, density: 0.5, showLines: true, lineColor: 'rgba(255, 255, 255, 0.06)' },
)

const host = ref<HTMLCanvasElement | null>(null)
const wrap = ref<HTMLDivElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let raf = 0
let lastRender = 0
let W = 0
let H = 0
let stars: { x: number; y: number; z: number; r: number; tw: number; warm: boolean }[] = []
const pointer = { x: 0.5, y: 0.5 }
const FRAME_MS = 1000 / 30

function resize() {
  if (!host.value || !ctx) return
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  W = window.innerWidth
  H = window.innerHeight
  host.value.width = Math.round(W * dpr)
  host.value.height = Math.round(H * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const base = Math.min(Math.round((W * H) / 16000), 110)
  const n = Math.max(30, Math.round(base * props.density))
  stars = Array.from({ length: n }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    z: 0.3 + Math.random() * 0.7,
    r: 0.5 + Math.random() * 1.2,
    tw: Math.random() * Math.PI * 2,
    warm: Math.random() < 0.2,
  }))
}

function step(t: number) {
  raf = requestAnimationFrame(step)
  const now = performance.now()
  if (now - lastRender < FRAME_MS - 1) return
  lastRender = now
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  for (const s of stars) {
    if (!reduced) {
      s.x += Math.sin(t * 0.00016 + s.tw) * 0.06 * s.z
      s.y += Math.cos(t * 0.00013 + s.tw) * 0.05 * s.z
      if (s.x < -10) s.x = W + 10
      if (s.x > W + 10) s.x = -10
      if (s.y < -10) s.y = H + 10
      if (s.y > H + 10) s.y = -10
    }
    const px = (pointer.x - 0.5) * 10 * s.z
    const py = (pointer.y - 0.5) * 8 * s.z
    const light = theme.value === 'light'
    ctx.globalAlpha = Math.max(0.04, (light ? 0.3 : 0.4) + 0.3 * Math.sin(t * 0.0011 + s.tw))
    ctx.fillStyle = light ? (s.warm ? '#8fb3ea' : '#a8bce0') : (s.warm ? '#829bff' : '#9db2dd')
    ctx.beginPath()
    ctx.arc(s.x + px, s.y + py, s.r, 0, Math.PI * 2)
    ctx.fill()
  }
  if (props.showLines) {
    ctx.strokeStyle = theme.value === 'light' ? 'rgba(141, 168, 213, 0.16)' : props.lineColor
    ctx.lineWidth = 1
    const R = 110
    for (let i = 0; i < stars.length; i++) {
      const a = stars[i]!
      for (let j = i + 1; j < stars.length; j++) {
        const b2 = stars[j]!
        const dx = a.x - b2.x
        const dy = a.y - b2.y
        if (Math.abs(dx) > R || Math.abs(dy) > R) continue
        if (dx * dx + dy * dy < R * R) {
          ctx.globalAlpha = 0.5
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(b2.x, b2.y)
          ctx.stroke()
        }
      }
    }
  }
  ctx.globalAlpha = 1
}

function onMove(e: PointerEvent) {
  pointer.x = e.clientX / window.innerWidth
  pointer.y = e.clientY / window.innerHeight
}

const onVisibility = () => {
  if (!document.hidden) lastRender = 0
}

onMounted(() => {
  ctx = host.value?.getContext('2d') ?? null
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', onMove, { passive: true })
  document.addEventListener('visibilitychange', onVisibility)
  raf = requestAnimationFrame(step)
  if (wrap.value) wrap.value.style.opacity = String(props.opacity)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', onMove)
  document.removeEventListener('visibilitychange', onVisibility)
})
</script>

<template>
  <div ref="wrap" class="admin-starfield" aria-hidden="true">
    <canvas ref="host" class="admin-starfield-canvas"></canvas>
  </div>
</template>

<style>
.admin-starfield { position: fixed; inset: 0; z-index: 0; pointer-events: none; opacity: 0.05; transition: opacity 0.4s ease; }
.admin-starfield-canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
</style>
