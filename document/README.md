这份开发设计文档旨在为您正在开发的 **Slice to DeepZoom**（v1.0.0）提供清晰的逻辑架构和界面指引。它结合了您对 **Electron + Vite + Vue3** 的技术选型，以及“写死参数、全局进度、一键预览”的极简业务需求。

---

# Slice to DeepZoom 开发设计文档

## 1. 项目概述
**Slice to DeepZoom** 是一款专为医学病理行业设计的跨平台桌面工具。其核心功能是将超大尺寸的病理切片（SVS、KFB、TIF 等）转换为基于 DeepZoom 协议的瓦片化数据（DZI），并提供即时的 OpenSeadragon 预览能力。

## 2. 核心业务流程
程序遵循**单任务线性执行**逻辑，确保系统资源在高负荷图像处理时保持稳定。

1.  **环境检查**：启动时检测输出路径与临时缓存路径的可用空间。
2.  **文件输入**：通过点击“选择”或“拖拽”获取单个病理文件路径。
3.  **任务锁定**：一旦进入转换状态，界面禁用新文件输入，防止并发冲突。
4.  **执行转换**：调用底层库（如 Libvips）进行切片。
5.  **进度模拟**：利用 `progress.js` 在顶部展示全局流线性进度，提示任务正在运行。
6.  **产物校验**：转换完成后，自动校验 `.dzi` 文件及其生成的图片文件夹。


### 2.1业务逻辑

#### 1. 存储策略：直接写入 (Direct-to-Disk)
取消临时文件夹的概念。用户设定一个 **“库目录”**，转换开始后，程序直接在库目录下创建结果文件夹并实时写入瓦片数据。
> **优势**：减少二次磁盘拷贝开销，转换完成瞬间即可读取。

#### 2. 任务状态机
* **IDLE (待机)**：等待文件拖入或选择。
* **PROCESSING (处理中)**：锁定界面，启动顶部线性进度条，执行实时写入。
* **COMPLETED (完成)**：释放锁定，提供“立即预览”和“打开文件夹”入口。

---

---

## 3. 界面设计布局 (UI/UX)

界面采用**极简主义工作流**设计，不设复杂的二级菜单，所有操作聚焦在主屏。

### 3.1 顶部配置栏 (Header)
* **硬编码参数展示**：左侧展示vips固定参数（如 `TileSize: 512`, `Format: DZI`, `Overlap: 1`），以只读 Tag 形式呈现。
* **全局进度条**：使用 `progress.js` 贴顶显示，转换开始时 `start()`，结束时 `done()`。
* **路径控制**：右侧提供两个快捷按钮：
    * `📁 输出路径`：配置最终产物存放地。
    * `🧹 缓存路径`：配置转换过程中的临时文件存放地。

### 3.2 中央核心区 (Primary View)

* **待机态**：显示明显的“拖拽/选择文件”引导区。
* **运行态**：
    * 显示当前文件名（如：`Processing: Case_001.svs`）。
    * 动态 Loading 动画。
    * 辅助提示文案：“正在切片中，请勿关闭程序”。
* **完成态**：
    * 显示“✅ 转换成功”图标。
---


## 4. 技术实现要点

### 4.1 关键技术栈
* **框架**: Vue 3 (Composition API) + Vite
* **桌面端**: Electron 
* **进度反馈**: Progress.js / NProgress
* **文件处理**: 建议配合 `sharp` 或 `node-vips` (C++ 原生模块)

### 4.2 核心逻辑实现 (伪代码)

#### 进度与状态管理
```javascript
// store/task.js (Pinia)
export const useTaskStore = defineStore('task', {
  state: () => ({
    isProcessing: false,
    currentFile: '',
    status: 'idle' // idle, processing, success, error
  }),
  actions: {
    async startSlice(path) {
      this.isProcessing = true;
      NProgress.start(); // 顶部进度条开始
      
      const result = await window.electron.invoke('convert-svs', path);
      
      if(result.success) {
        this.status = 'success';
      }
      NProgress.done(); // 进度条拉满消失
      this.isProcessing = false;
    }
  }
})
```

---
部分代码实现 vips
```javascript
const { execFile } = require('child_process');
const fs = require('fs/promises');
const path = require('path');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const inputPath = '/Users/zhencaiwei/Desktop/openseadragon学习笔记/切片文件/T.tif';
const outputDir = path.join(__dirname, 'storage');

// 从输入文件路径中提取不带扩展名的文件名，例如 T.tif -> T
const outputFileName = path.parse(inputPath).name;

// dzsave 需要的是“基础输出路径”，它会自动生成 .dzi 和 _files 目录
const outputBase = path.join(outputDir, outputFileName);
const thumbnailPath = path.join(outputDir, `${outputFileName}_thumbnail.jpg`);

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

async function validateInput(filePath) {
  const stat = await fs.stat(filePath).catch(() => null);

  if (!stat || !stat.isFile()) {
    throw new Error(`输入文件不存在或不可读取: ${filePath}`);
  }
}

async function generateThumbnail() {
  // 生成一个宽度为 1024 的缩略图，高度按比例自动计算
  const args = [
    'thumbnail',
    inputPath,
    thumbnailPath,
    '400'
  ];

  console.log('开始生成 thumbnail 缩略图...');

  const { stdout, stderr } = await execFileAsync('vips', args);

  if (stdout.trim()) {
    console.log(stdout.trim());
  }

  if (stderr.trim()) {
    console.log(stderr.trim());
  }

  console.log(`✅ thumbnail 生成成功: ${thumbnailPath}`);
}

async function convertToDzi() {
  await validateInput(inputPath);
  await ensureDir(outputDir);
  await generateThumbnail();

  // 用参数数组而不是拼接 shell 命令，避免路径里的空格、括号、中文导致转义问题
  const args = [
    'dzsave',
    inputPath,
    outputBase,
    '--tile-size',
    '512',
    '--overlap',
    '1',
    '--suffix',
    '.jpg[Q=75]'
  ];

  console.log('开始通过系统 vips 转换为 DZI...');
  console.log(`输入文件: ${inputPath}`);
  console.log(`输出基础路径: ${outputBase}`);
  console.log('🔥 开始转换，请耐心等待... 🔥');

  const { stdout, stderr } = await execFileAsync('vips', args);

  if (stdout.trim()) {
    console.log(stdout.trim());
  }

  // vips 有时会把提示信息写到 stderr，不一定代表失败，这里只打印出来供排查
  if (stderr.trim()) {
    console.log(stderr.trim());
  }

  console.log('✅ 转换成功，请检查 storage 目录。');
  console.log(`DZI 文件: ${outputBase}.dzi`);
  console.log(`瓦片目录: ${outputBase}_files`);
}

convertToDzi().catch((error) => {
  console.error('❌ 转换失败:');
  console.error(error.message);
  process.exit(1);
});

```
---

---

## 四、 界面布局设计 (二合一视图)

### 1. 转换视图 (Transform Dashboard)
* **状态反馈**：使用 `NProgress.js` 在顶部呈现。
* **参数锁定**：顶部展示 `Tile: 512 | Overlap: 1` 等硬编码信息。
* **写入监控**：中心区显示“正在写入：[文件名]”，实时反馈 IO 状态。

---

## 五、 开发说明总结

| 功能模块 | 实现手段 | 解决痛点 |
| :--- | :--- | :--- |
| **瓦片生成** | Node-Vips 实时写入 | 无需临时文件，节省空间与时间。 |
| **进度反馈** | NProgress.js | 解决转换过程无具体百分比的感官焦虑。 |

---

## 六、 开发者自检清单
* [ ] **路径处理**：确保在 Windows 下处理路径时，将反斜杠 `\` 转换为符合协议规范的斜杠 `/`。
* [ ] **权限检查**：在转换开始前，检查库目录是否具有写入权限。
