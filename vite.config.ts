import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // 固定端口：用户端 5173 / 管理端 5274（跨端跳转 URL 与用户端 .env.development 保持一致）
    // 不用 5174：其他项目的 Vite 应用默认从 5173 起自动顺延占位，5174 常被抢占（曾撞上膳食控糖管家的前端）
    port: 5274,
    // 端口被占时直接报错退出，绝不静默漂移到其他端口（漂移会让用户端「返回管理端」跳错应用）
    strictPort: true,
    // /api 与 /media 代理到 Django(8080)，前端全部同源请求（与用户端 vite 配置保持一致）
    proxy: {
      '/api': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/media': { target: 'http://127.0.0.1:8080', changeOrigin: true },
    },
    allowedHosts: ['.ngrok-free.dev'],
  },
})
