<script setup>
import { reactive } from 'vue'

const versions = reactive({ ...window.electron.process.versions })
</script>

<template>
  <ul class="versions selectable">
    <li class="electron-version">Electron v{{ versions.electron }}</li>
    <li class="chrome-version">Chromium v{{ versions.chrome }}</li>
    <li class="node-version">Node v{{ versions.node }}</li>
  </ul>
</template>

<style>
.selectable {
  /* 允许选中并显示文本光标 */
  /* -webkit-user-select: text;
  user-select: text;
  cursor: text; */
}
</style>
