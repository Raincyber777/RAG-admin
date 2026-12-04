import { reactive } from 'vue'

/** 跨端转场状态：ramp=跳转前的全屏色彩渐入，flash=满屏，fade=淡出 */
export const spaceWarp = reactive({
  phase: 'idle' as 'idle' | 'dive' | 'ramp' | 'flash' | 'fade',
  color: '#5645d4',
})

export const WARP_USER = '#ff6b35'
export const WARP_ADMIN = '#5645d4'

let watchdog: ReturnType<typeof setTimeout> | null = null

function armWatchdog() {
  if (watchdog) clearTimeout(watchdog)
  watchdog = setTimeout(() => { spaceWarp.phase = 'idle' }, 5000)
}

export function rampWarp(color: string) {
  spaceWarp.color = color
  spaceWarp.phase = 'ramp'
  armWatchdog()
}

export function fadeWarp() {
  spaceWarp.phase = 'fade'
  armWatchdog()
}
