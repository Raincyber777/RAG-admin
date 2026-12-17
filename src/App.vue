<script setup lang="ts">
// 管理控制台根组件 + 跨端转场层 + 自定义光标（与用户端同源）
import SpaceWarpLayer from '@/components/SpaceWarpLayer.vue'
import NebulaCursor from '@/components/NebulaCursor.vue'
</script>

<template>
  <router-view />
  <SpaceWarpLayer />
  <NebulaCursor />
</template>
