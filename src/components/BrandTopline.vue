<script setup lang="ts">
/** 全局品牌渐变细线（两端统一标识） */
</script>

<template>
  <div class="brand-topline" aria-hidden="true"></div>
</template>

<style>
.brand-topline {
  position: fixed; top: 0; left: 0; right: 0; height: 2px; z-index: 2100;
  pointer-events: none;
  background: linear-gradient(100deg, #9d8cf1 0%, #b3a5f4 20%, #e6ddfd 45%, #ff6b35 70%, #ff6b35 100%);
}
</style>
