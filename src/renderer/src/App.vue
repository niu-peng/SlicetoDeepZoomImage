<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Versions from './components/Versions.vue'

const STORAGE_KEY = 'slice-to-deepzoom-ui'
const hardcodedParams = [
  'Tile 512',
  'Overlap 1',
  'Format DZI',
  'Suffix JPG Q75',
  'Single Task',
  'Direct to Disk'
]
const workflowLabels = ['文件输入', '任务锁定', '瓦片写入', '产物校验']

const persistedState = loadPersistedState()
const inputFilePath = ref('')
const outputDirectory = ref(persistedState.outputDirectory || '')
const history = ref(persistedState.history || [])
const status = ref('idle')
const progress = ref(0)
const activityMessage = ref('等待载入病理切片文件')
const noteMessage = ref('选择文件并配置输出目录后，即可启动真实的 vips thumbnail + dzsave 转换。')
const isDragActive = ref(false)
const lastCompletedTask = ref(persistedState.history?.[0] || null)
const conversionResult = ref(null)

let removeConversionListener = null

const statusMeta = computed(() => {
  const statusMap = {
    idle: { label: '待机', tone: 'idle' },
    processing: { label: '处理中', tone: 'processing' },
    completed: { label: '完成', tone: 'completed' },
    error: { label: '异常', tone: 'error' }
  }

  return statusMap[status.value]
})

const selectedFileName = computed(() => getFileName(inputFilePath.value) || '未选择文件')
const selectedBaseName = computed(() => getBaseName(inputFilePath.value))
const selectedSourceDirectory = computed(() => getDirectoryName(inputFilePath.value))
const displayTaskName = computed(() => conversionResult.value?.name || selectedBaseName.value)
const expectedTaskDirectory = computed(() =>
  outputDirectory.value && selectedBaseName.value
    ? joinDisplayPath(outputDirectory.value, selectedBaseName.value)
    : ''
)
const displayTaskDirectory = computed(
  () => conversionResult.value?.taskDirectory || expectedTaskDirectory.value
)
const displayDziPath = computed(
  () =>
    conversionResult.value?.dziPath ||
    (displayTaskDirectory.value
      ? joinDisplayPath(displayTaskDirectory.value, `${displayTaskName.value}.dzi`)
      : '')
)
const displayTileDirectory = computed(
  () =>
    conversionResult.value?.tileDirectory ||
    (displayTaskDirectory.value
      ? joinDisplayPath(displayTaskDirectory.value, `${displayTaskName.value}_files`)
      : '')
)
const displayThumbnailPath = computed(
  () =>
    conversionResult.value?.thumbnailPath ||
    (displayTaskDirectory.value
      ? joinDisplayPath(displayTaskDirectory.value, `${displayTaskName.value}_thumbnail.jpg`)
      : '')
)
const canStart = computed(
  () =>
    Boolean(inputFilePath.value) && Boolean(outputDirectory.value) && status.value !== 'processing'
)
const progressScale = computed(() => progress.value / 100)
const isProgressVisible = computed(() => status.value === 'processing')
const resultTree = computed(() => {
  if (!displayTaskName.value) {
    return [
      'Case_001/',
      '  Case_001.dzi',
      '  Case_001_files/',
      '  Case_001_thumbnail.jpg',
      '  manifest.json'
    ]
  }

  return [
    `${displayTaskName.value}/`,
    `  ${displayTaskName.value}.dzi`,
    `  ${displayTaskName.value}_files/`,
    `  ${displayTaskName.value}_thumbnail.jpg`,
    '  manifest.json'
  ]
})
const workflowSteps = computed(() =>
  workflowLabels.map((label, index) => ({
    label,
    state: resolveWorkflowState(index)
  }))
)

watch(
  [outputDirectory, history],
  () => {
    persistState({
      outputDirectory: outputDirectory.value,
      history: history.value
    })
  },
  { deep: true }
)

onMounted(() => {
  removeConversionListener = window.api.onConversionUpdate((update) => {
    if (typeof update?.progress === 'number') {
      progress.value = update.progress
    }

    if (update?.message) {
      activityMessage.value = update.message
    }

    if (update?.note) {
      noteMessage.value = update.note
    }
  })
})

onBeforeUnmount(() => {
  if (typeof removeConversionListener === 'function') {
    removeConversionListener()
  }
})

async function pickFile() {
  if (status.value === 'processing') {
    return
  }

  const selectedPath = await window.api.selectFile()

  if (!selectedPath) {
    return
  }

  applySelectedFile(selectedPath)
}

async function pickDirectory() {
  const title = '选择输出目录'
  const selectedPath = await window.api.selectDirectory({ title })

  if (!selectedPath) {
    return
  }

  outputDirectory.value = selectedPath
  noteMessage.value = '输出目录已更新。真实转换会直接把 DZI 与瓦片写入这里。'
}

function handleDragEnter() {
  if (status.value === 'processing') {
    return
  }

  isDragActive.value = true
}

function handleDragLeave(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    isDragActive.value = false
  }
}

function handleDrop(event) {
  isDragActive.value = false

  if (status.value === 'processing') {
    return
  }

  const selectedPath = event.dataTransfer?.files?.[0]?.path

  if (!selectedPath) {
    status.value = 'error'
    activityMessage.value = '未从拖拽内容中读取到文件路径'
    noteMessage.value = '请拖入本地单个文件，或改用“选择文件”按钮。'
    return
  }

  applySelectedFile(selectedPath)
}

function applySelectedFile(selectedPath) {
  inputFilePath.value = selectedPath
  conversionResult.value = null
  status.value = 'idle'
  progress.value = 0
  activityMessage.value = `已装载 ${getFileName(selectedPath)}`
  noteMessage.value = '准备就绪。配置好输出目录后，即可执行真实转换。'
}

async function startConversion() {
  if (status.value === 'processing') {
    return
  }

  if (!inputFilePath.value) {
    status.value = 'error'
    activityMessage.value = '请先选择一个病理切片文件'
    noteMessage.value = '支持点击选择或直接拖拽到中心投放区。'
    return
  }

  if (!outputDirectory.value) {
    status.value = 'error'
    activityMessage.value = '请先配置输出目录'
    noteMessage.value = '真实转换会直接写入输出目录，所以这里是必填项。'
    return
  }

  conversionResult.value = null
  status.value = 'processing'
  progress.value = 2
  activityMessage.value = `正在启动真实转换 · ${selectedFileName.value}`
  noteMessage.value = '即将依次执行 vips thumbnail 和 vips dzsave。'

  const response = await window.api.convertToDzi({
    inputPath: inputFilePath.value,
    outputDirectory: outputDirectory.value
  })

  if (!response?.ok) {
    if (response?.canceled) {
      status.value = 'idle'
      progress.value = 0
      activityMessage.value = '当前任务已取消'
      noteMessage.value = '已停止本次转换。你可以重新选择文件或直接再次开始。'
      return
    }

    status.value = 'error'
    activityMessage.value = response?.error || '转换失败'
    noteMessage.value = '请确认 libvips 已安装且命令可执行，同时检查输入文件可读、输出目录可写。'
    return
  }

  const result = response.result
  const completedTask = {
    id: result.id,
    name: result.sourceFileName,
    taskName: result.name,
    finishedAt: formatTimestamp(result.finishedAt),
    outputDirectory: result.outputDirectory,
    taskDirectory: result.taskDirectory,
    dziPath: result.dziPath,
    tileDirectory: result.tileDirectory,
    thumbnailPath: result.thumbnailPath,
    manifestPath: result.manifestPath
  }

  conversionResult.value = result
  lastCompletedTask.value = completedTask
  history.value = [
    completedTask,
    ...history.value.filter((item) => item.dziPath !== completedTask.dziPath)
  ].slice(0, 5)
  status.value = 'completed'
  progress.value = 100
  activityMessage.value = `转换完成 · ${result.name}`
  noteMessage.value = 'thumbnail、DZI、瓦片目录和 manifest.json 都已经生成。'
}

async function cancelConversion() {
  if (status.value !== 'processing') {
    return
  }

  noteMessage.value = '正在请求取消当前任务...'
  const response = await window.api.cancelConversion()

  if (!response?.ok) {
    noteMessage.value = response?.error || '取消请求未成功，请稍后重试。'
  }
}

function resolveWorkflowState(index) {
  if (!inputFilePath.value && index === 0) {
    return 'active'
  }

  if (status.value === 'completed') {
    return 'done'
  }

  if (status.value === 'error') {
    if (index === 0 && !inputFilePath.value) {
      return 'active'
    }

    return inputFilePath.value && index === 0 ? 'done' : 'todo'
  }

  if (status.value === 'idle') {
    if (inputFilePath.value) {
      return index === 0 ? 'done' : index === 1 ? 'active' : 'todo'
    }

    return index === 0 ? 'active' : 'todo'
  }

  const thresholds = [10, 22, 44, 90]

  if (progress.value >= thresholds[index]) {
    return index === 3 && progress.value < 100 ? 'active' : 'done'
  }

  return index > 0 && progress.value >= thresholds[index - 1] ? 'active' : 'todo'
}

async function openExistingPath(targetPath, emptyMessage) {
  if (!targetPath) {
    status.value = 'error'
    activityMessage.value = emptyMessage
    noteMessage.value = '先完成相关路径配置，再尝试打开。'
    return
  }

  const result = await window.api.openPath(targetPath)

  if (!result?.ok) {
    status.value = 'error'
    activityMessage.value = result?.error || '打开路径失败'
    noteMessage.value = '如果这是刚生成的产物，请确认转换已经成功完成。'
  }
}

function previewPending() {
  if (displayDziPath.value) {
    noteMessage.value = `DZI 已生成：${displayDziPath.value}。下一步可以把这里接到 OpenSeadragon 预览。`
    return
  }

  noteMessage.value = '简易版暂未接入 OpenSeadragon 预览，这里预留了后续入口。'
}

function loadPersistedState() {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}')
  } catch (error) {
    console.warn('读取本地界面状态失败：', error)
    return {}
  }
}

function persistState(nextState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
}

function getFileName(pathValue) {
  return pathValue.split(/[/\\]/).pop() || ''
}

function getBaseName(pathValue) {
  const name = getFileName(pathValue)
  return name.replace(/\.[^.]+$/, '')
}

function getDirectoryName(pathValue) {
  if (!pathValue) {
    return ''
  }

  const separator = pathValue.includes('\\') ? '\\' : '/'
  return pathValue.split(/[/\\]/).slice(0, -1).join(separator)
}

function joinDisplayPath(basePath, childPath) {
  const separator = basePath.includes('\\') ? '\\' : '/'
  return `${basePath.replace(/[\\/]+$/, '')}${separator}${childPath}`
}

function formatTimestamp(dateValue) {
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue)

  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}
</script>

<template>
  <div class="app-shell">
    <div
      class="progress-rail"
      :class="{ 'progress-rail--visible': isProgressVisible }"
      aria-hidden="true"
    >
      <div class="progress-fill" :style="{ transform: `scaleX(${progressScale})` }"></div>
    </div>

    <header class="topbar">
      <div class="brand-block">
        <p class="eyebrow">PATHOLOGY WORKFLOW</p>
        <div class="brand-line">
          <h1>Slice to DeepZoom</h1>
          <span class="status-pill" :class="`status-pill--${statusMeta.tone}`">{{
            statusMeta.label
          }}</span>
        </div>
        <p class="brand-copy">
          为单任务数字病理切片准备的 DeepZoom 转换台，围绕固定参数、直接写盘与即时预览入口设计。
        </p>
      </div>

      <div class="topbar-actions">
        <button class="ghost-button" :disabled="status === 'processing'" @click="pickDirectory">
          输出目录
        </button>
      </div>
    </header>

    <section class="parameter-strip">
      <span v-for="item in hardcodedParams" :key="item" class="parameter-pill">{{ item }}</span>
    </section>

    <main class="workspace">
      <section class="hero-panel">
        <div class="hero-card">
          <div class="hero-copy-block">
            <p class="section-label">Transform Dashboard</p>
            <h2>把病理切片送入一条清晰的流水线。</h2>
            <p class="section-copy">
              文件输入、路径配置、转换状态、结果构建、启用vips dzsave 能力。
            </p>
          </div>

          <div
            class="dropzone"
            :class="{
              'dropzone--active': isDragActive,
              'dropzone--locked': status === 'processing'
            }"
            @dragenter.prevent="handleDragEnter"
            @dragover.prevent="handleDragEnter"
            @dragleave.prevent="handleDragLeave"
            @drop.prevent="handleDrop"
          >
            <div class="dropzone-copy">
              <p class="dropzone-title">拖拽病理切片文件到这里</p>
              <p class="dropzone-subtitle">
                支持 SVS、KFB、TIF、NDPI 等单文件输入。<br />
                处理期间会锁定新的文件输入，避免并发冲突。
              </p>
            </div>
            <button class="primary-button" :disabled="status === 'processing'" @click="pickFile">
              选择文件
            </button>
          </div>

          <div class="path-grid">
            <article class="path-card">
              <p class="path-label">输入文件</p>
              <p class="path-value">{{ inputFilePath || '尚未选择切片文件' }}</p>
              <button class="text-button" :disabled="status === 'processing'" @click="pickFile">
                更换文件
              </button>
            </article>

            <article class="path-card">
              <p class="path-label">输出目录</p>
              <p class="path-value">{{ outputDirectory || '尚未配置输出目录' }}</p>
              <button
                class="text-button"
                :disabled="status === 'processing'"
                @click="pickDirectory"
              >
                设置目录
              </button>
            </article>
          </div>

          <div class="cta-row">
            <button class="primary-button" :disabled="!canStart" @click="startConversion">
              开始转换
            </button>
            <button
              class="secondary-button"
              :disabled="status !== 'processing'"
              @click="cancelConversion"
            >
              取消任务
            </button>
            <button
              class="ghost-button"
              :disabled="!selectedSourceDirectory"
              @click="openExistingPath(selectedSourceDirectory, '原文件目录尚不可用')"
            >
              打开原文件目录
            </button>
          </div>
        </div>
      </section>

      <aside class="sidebar">
        <section class="panel">
          <div class="panel-heading">
            <p class="section-label">Live Status</p>
            <p class="panel-title">{{ selectedFileName }}</p>
          </div>

          <p class="panel-copy">{{ activityMessage }}</p>
          <p class="support-copy">{{ noteMessage }}</p>

          <ul class="workflow-list">
            <li v-for="step in workflowSteps" :key="step.label" class="workflow-item">
              <span class="workflow-dot" :class="`workflow-dot--${step.state}`"></span>
              <span>{{ step.label }}</span>
            </li>
          </ul>
        </section>

        <section class="panel">
          <div class="panel-heading">
            <p class="section-label">Expected Output</p>
            <p class="panel-title">结果结构与路径</p>
          </div>

          <div class="code-card">
            <code v-for="line in resultTree" :key="line">{{ line }}</code>
          </div>

          <div class="result-meta">
            <div>
              <p class="path-label">DZI 路径</p>
              <p class="micro-copy">{{ displayDziPath || '请先选择文件并配置输出目录' }}</p>
            </div>
            <div>
              <p class="path-label">瓦片目录</p>
              <p class="micro-copy">{{ displayTileDirectory || '请先选择文件并配置输出目录' }}</p>
            </div>
          </div>

          <div class="action-row">
            <button
              class="secondary-button"
              :disabled="!displayTaskDirectory && !outputDirectory"
              @click="openExistingPath(displayTaskDirectory || outputDirectory, '输出目录尚未配置')"
            >
              打开任务目录
            </button>
            <button
              class="ghost-button"
              :disabled="!displayDziPath"
              @click="openExistingPath(displayDziPath, 'DZI 尚未生成')"
            >
              定位 DZI
            </button>
            <button class="ghost-button" @click="previewPending">立即预览</button>
          </div>
        </section>
      </aside>
    </main>

    <section class="bottom-grid">
      <article class="panel">
        <div class="panel-heading">
          <p class="section-label">Recent Tasks</p>
          <p class="panel-title">最近任务记录</p>
        </div>

        <div v-if="history.length" class="history-list">
          <article v-for="item in history" :key="item.id" class="history-item">
            <div class="history-meta">
              <div>
                <p class="history-name">{{ item.name }}</p>
                <p class="history-time">{{ item.finishedAt }}</p>
              </div>
              <span class="history-badge">DONE</span>
            </div>
            <p class="micro-copy">{{ item.dziPath }}</p>
          </article>
        </div>

        <div v-else class="empty-state">
          首次完成转换后，这里会保留最近任务摘要，方便回看输出路径与产物结构。
        </div>
      </article>

      <article class="panel">
        <div class="panel-heading">
          <p class="section-label">Task Summary</p>
          <p class="panel-title">当前工作流摘要</p>
        </div>

        <div class="summary-grid">
          <div class="summary-card">
            <p class="path-label">当前状态</p>
            <p class="summary-value">{{ statusMeta.label }}</p>
          </div>
          <div class="summary-card">
            <p class="path-label">当前文件</p>
            <p class="summary-value">{{ selectedFileName }}</p>
          </div>
          <div class="summary-card">
            <p class="path-label">缩略图路径</p>
            <p class="summary-value">{{ displayThumbnailPath || '待输出目录配置' }}</p>
          </div>
          <div class="summary-card">
            <p class="path-label">最近完成</p>
            <p class="summary-value">{{ lastCompletedTask?.finishedAt || '尚无完成记录' }}</p>
          </div>
        </div>
      </article>
    </section>

    <footer class="footer">
      <Versions />
    </footer>
  </div>
</template>

<style scoped>
.app-shell {
  max-width: 1280px;
  margin: 0 auto;
  padding: 28px 24px 32px;
}

.progress-rail {
  position: sticky;
  top: 0;
  z-index: 10;
  height: 0;
  margin: -28px -24px 0;
  background: rgba(13, 13, 13, 0.05);
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
  transition:
    opacity 180ms ease,
    height 180ms ease,
    margin 180ms ease;
}

.progress-rail--visible {
  height: 4px;
  margin: -28px -24px 24px;
  opacity: 1;
}

.progress-fill {
  width: 100%;
  height: 100%;
  transform-origin: left center;
  background: linear-gradient(90deg, #18e299 0%, #0d0d0d 100%);
  transition: transform 180ms ease-out;
}

.topbar,
.parameter-strip,
.workspace,
.bottom-grid,
.footer {
  position: relative;
}
.footer {
  display: flex;
  justify-content: center;
  align-items: center;
}

.topbar {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  align-items: flex-start;
  margin-bottom: 18px;
}

.brand-block {
  max-width: 760px;
}

.eyebrow,
.section-label {
  font-size: 12px;
  line-height: 1.5;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--app-accent-deep);
  font-family: var(--app-font-mono);
}

.brand-line {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin: 10px 0 8px;
}

.brand-line h1 {
  font-size: clamp(2.4rem, 4vw, 4.4rem);
  line-height: 1;
  letter-spacing: -0.05em;
  font-weight: 600;
  color: var(--app-ink);
}

.brand-copy,
.section-copy,
.panel-copy,
.support-copy,
.dropzone-subtitle,
.micro-copy,
.footer-copy p {
  color: var(--app-muted);
  font-size: 0.98rem;
  line-height: 1.6;
}

.topbar-actions,
.cta-row,
.action-row {
  margin-top: 20px;
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.parameter-strip {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 26px;
}

.parameter-pill,
.status-pill,
.history-badge {
  border-radius: 999px;
  font-size: 0.78rem;
  padding: 8px 12px;
  border: 1px solid var(--app-border);
}

.parameter-pill {
  background: rgba(24, 226, 153, 0.1);
  color: var(--app-accent-deep);
}

.status-pill {
  font-weight: 600;
}

.status-pill--idle {
  color: var(--app-ink-soft);
  background: rgba(13, 13, 13, 0.04);
}

.status-pill--processing {
  color: var(--app-accent-deep);
  background: rgba(24, 226, 153, 0.12);
}

.status-pill--completed {
  color: #0f8f5f;
  background: rgba(24, 226, 153, 0.16);
}

.status-pill--error {
  color: #bf3f55;
  background: rgba(212, 86, 86, 0.12);
}

.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(340px, 0.95fr);
  gap: 18px;
  align-items: start;
}

.hero-card,
.panel {
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: 24px;
  box-shadow: var(--app-shadow);
}

.hero-card {
  padding: 28px;
  background:
    radial-gradient(circle at top left, rgba(24, 226, 153, 0.18), rgba(24, 226, 153, 0) 38%),
    linear-gradient(180deg, rgba(255, 255, 255, 1), rgba(255, 255, 255, 0.98));
}

.hero-copy-block h2 {
  /* max-width: 12ch; */
  margin-top: 10px;
  font-size: clamp(2rem, 3vw, 3.6rem);
  line-height: 1.02;
  letter-spacing: -0.055em;
  font-weight: 600;
  color: var(--app-ink);
}

.section-copy {
  /* max-width: 62ch; */
  margin-top: 14px;
}

.dropzone {
  margin-top: 26px;
  padding: 26px;
  border-radius: 24px;
  border: 1px dashed rgba(13, 13, 13, 0.14);
  background: rgba(255, 255, 255, 0.82);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  transition:
    border-color 180ms ease,
    transform 180ms ease,
    box-shadow 180ms ease;
}

.dropzone--active {
  border-color: rgba(24, 226, 153, 0.85);
  box-shadow: 0 16px 40px rgba(24, 226, 153, 0.16);
  transform: translateY(-2px);
}

.dropzone--locked {
  opacity: 0.72;
}

.dropzone-title,
.panel-title,
.history-name,
.summary-value {
  color: var(--app-ink);
}

.dropzone-title {
  font-size: 1.1rem;
  font-weight: 600;
  margin-bottom: 6px;
}

.path-grid,
.summary-grid,
.bottom-grid {
  display: grid;
  gap: 16px;
}

.path-grid {
  margin-top: 18px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.path-card,
.summary-card,
.history-item,
.code-card {
  border-radius: 18px;
  border: 1px solid var(--app-border);
  background: rgba(255, 255, 255, 0.9);
}

.path-card {
  padding: 18px;
}

.path-label,
.history-time {
  color: var(--app-muted-soft);
  font-size: 0.8rem;
  line-height: 1.5;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.path-value {
  min-height: 68px;
  margin: 10px 0 16px;
  color: var(--app-ink);
  font-size: 0.96rem;
  line-height: 1.55;
  word-break: break-all;
}

.sidebar {
  display: grid;
  gap: 18px;
}

.panel {
  padding: 22px;
}

.panel-heading {
  margin-bottom: 12px;
}

.panel-title {
  margin-top: 8px;
  font-size: 1.25rem;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.support-copy {
  margin-top: 8px;
}

.workflow-list {
  display: grid;
  gap: 12px;
  margin-top: 18px;
}

.workflow-item {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--app-ink-soft);
}

.workflow-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: rgba(13, 13, 13, 0.14);
  box-shadow: 0 0 0 6px rgba(13, 13, 13, 0.04);
}

.workflow-dot--done {
  background: #18e299;
  box-shadow: 0 0 0 6px rgba(24, 226, 153, 0.14);
}

.workflow-dot--active {
  background: #0d0d0d;
  box-shadow: 0 0 0 6px rgba(13, 13, 13, 0.08);
}

.workflow-dot--todo {
  background: rgba(13, 13, 13, 0.12);
}

.code-card {
  padding: 16px;
  display: grid;
  gap: 6px;
  background: #fcfcfc;
}

.code-card code {
  font-family: var(--app-font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.04em;
  color: var(--app-ink-soft);
  white-space: pre-wrap;
}

.result-meta {
  display: grid;
  gap: 16px;
  margin: 18px 0;
}

.bottom-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 18px;
}

.history-list {
  display: grid;
  gap: 12px;
}

.history-item {
  padding: 16px;
}

.history-meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.history-name {
  font-size: 1rem;
  font-weight: 600;
  margin-bottom: 4px;
}

.history-badge {
  align-self: start;
  background: rgba(24, 226, 153, 0.12);
  color: #0f8f5f;
}

.empty-state {
  padding: 20px;
  border-radius: 18px;
  border: 1px dashed rgba(13, 13, 13, 0.12);
  color: var(--app-muted);
  line-height: 1.6;
}

.summary-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.summary-card {
  padding: 16px;
}

.summary-value {
  margin-top: 12px;
  font-size: 0.96rem;
  line-height: 1.55;
  word-break: break-word;
}

.footer {
  margin-top: 18px;
  padding: 18px 20px;
  display: flex;
  align-items: center;
  /* justify-content: space-between; */
  gap: 16px;
  border: 1px solid var(--app-border);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.85);
}

.footer-copy {
  max-width: 58ch;
}

.primary-button,
.secondary-button,
.ghost-button,
.text-button {
  border: 1px solid transparent;
  border-radius: 999px;
  cursor: pointer;
  transition:
    opacity 180ms ease,
    border-color 180ms ease,
    background-color 180ms ease,
    color 180ms ease,
    transform 180ms ease;
}

.primary-button,
.secondary-button,
.ghost-button {
  padding: 10px 18px;
  font-size: 0.95rem;
}

.primary-button {
  background: var(--app-ink);
  color: #fff;
  box-shadow: 0 10px 24px rgba(13, 13, 13, 0.08);
}

.secondary-button {
  background: rgba(24, 226, 153, 0.12);
  color: var(--app-accent-deep);
  border-color: rgba(24, 226, 153, 0.2);
}

.ghost-button {
  background: rgba(255, 255, 255, 0.92);
  color: var(--app-ink);
  border-color: rgba(13, 13, 13, 0.08);
}

.text-button {
  padding: 0;
  background: transparent;
  color: var(--app-accent-deep);
  font-size: 0.92rem;
}

.primary-button:hover:not(:disabled),
.secondary-button:hover:not(:disabled),
.ghost-button:hover:not(:disabled),
.text-button:hover:not(:disabled) {
  transform: translateY(-1px);
}

.primary-button:disabled,
.secondary-button:disabled,
.ghost-button:disabled,
.text-button:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

@media (max-width: 1120px) {
  .workspace,
  .bottom-grid,
  .path-grid {
    grid-template-columns: 1fr;
  }

  .dropzone,
  .footer,
  .topbar {
    flex-direction: column;
    align-items: stretch;
  }
}

@media (max-width: 720px) {
  .app-shell {
    padding: 20px 16px 24px;
  }

  .progress-rail {
    margin: -20px -16px 0;
  }

  .progress-rail--visible {
    margin: -20px -16px 18px;
  }

  .hero-card,
  .panel,
  .footer {
    border-radius: 20px;
  }

  .summary-grid {
    grid-template-columns: 1fr;
  }
}
</style>
