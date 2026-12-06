import { reactive } from 'vue'

/** 跨端转场可调参数（安静版：无闪光，暗纱交叉淡化） */
export const WARP_PARAMS = {
  switchDuration: 520,
  jumpDelayMs: 380,
  starConvergence: 0.32,
  pageEnterOffset: 12,
}

/** 转场状态：veil=暗纱渐入（跳转前），settle=淡出 */
export const spaceWarp = reactive({
  phase: 'idle' as 'idle' | 'veil' | 'settle',
})

let watchdog: ReturnType<typeof setTimeout> | null = null

function armWatchdog() {
  if (watchdog) clearTimeout(watchdog)
  watchdog = setTimeout(() => { spaceWarp.phase = 'idle' }, 5000)
}

/** 跳转用户端前：暗纱渐入，jumpDelayMs 后由调用方跳转 */
export function dimJump() {
  spaceWarp.phase = 'veil'
  armWatchdog()
}

export function settleWarp() {
  spaceWarp.phase = 'settle'
  armWatchdog()
}
