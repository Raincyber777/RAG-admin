<script setup lang="ts">
// 管理控制台根组件 + 跨端转场层
import SpaceWarpLayer from '@/components/SpaceWarpLayer.vue'
import BrandTopline from '@/components/BrandTopline.vue'
</script>

<template>
  <router-view />
  <SpaceWarpLayer />
  <BrandTopline />
</template>
