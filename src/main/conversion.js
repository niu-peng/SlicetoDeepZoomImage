import { spawn } from 'child_process'
import { randomUUID } from 'crypto'
import { constants, existsSync } from 'fs'
import { access, mkdir, stat, writeFile } from 'fs/promises'
import { basename, extname, join } from 'path'

const VIPS_PARAMS = {
  tileSize: 512,
  overlap: 1,
  suffix: '.jpg[Q=75]',
  thumbnailWidth: 400,
  format: 'dzi'
}

class ConversionCanceledError extends Error {
  constructor(message = '转换已取消') {
    super(message)
    this.name = 'ConversionCanceledError'
  }
}

let activeConversion = null

export async function startConversion(payload, emitUpdate) {
  if (activeConversion) {
    return {
      ok: false,
      error: '当前已有转换任务正在运行，请等待完成或先取消。'
    }
  }

  const controller = {
    canceled: false,
    child: null
  }

  activeConversion = controller

  try {
    const result = await performConversion(payload, controller, emitUpdate)
    return { ok: true, result }
  } catch (error) {
    if (error instanceof ConversionCanceledError || controller.canceled) {
      return {
        ok: false,
        canceled: true,
        error: '当前任务已取消。'
      }
    }

    return {
      ok: false,
      error: error instanceof Error ? error.message : '转换失败，请检查输入文件与 vips 环境。'
    }
  } finally {
    activeConversion = null
  }
}

export function cancelActiveConversion() {
  if (!activeConversion) {
    return {
      ok: false,
      error: '当前没有正在进行的转换任务。'
    }
  }

  activeConversion.canceled = true

  if (activeConversion.child && !activeConversion.child.killed) {
    activeConversion.child.kill('SIGTERM')
  }

  return { ok: true }
}

async function performConversion(payload, controller, emitUpdate) {
  const inputPath = payload?.inputPath?.trim()
  const outputDirectory = payload?.outputDirectory?.trim()

  if (!inputPath) {
    throw new Error('请输入待转换的病理切片文件。')
  }

  if (!outputDirectory) {
    throw new Error('请先选择输出目录。')
  }

  emitUpdate?.({
    phase: 'preflight',
    progress: 4,
    message: '正在检查输入文件、输出目录与 vips 环境',
    note: '真实转换已启动。当前任务完成前，界面会保持单任务锁定。'
  })

  await validateInputFile(inputPath)
  await ensureWritableDirectory(outputDirectory)

  await ensureVipsAvailable(controller)
  ensureNotCanceled(controller)

  const sourceFileName = basename(inputPath)
  const sourceBaseName = sanitizeName(
    sourceFileName.slice(0, Math.max(0, sourceFileName.length - extname(sourceFileName).length))
  )
  const { taskName, taskDirectory } = await createUniqueTaskDirectory(
    outputDirectory,
    sourceBaseName
  )
  const outputBase = join(taskDirectory, taskName)
  const dziPath = `${outputBase}.dzi`
  const tileDirectory = `${outputBase}_files`
  const thumbnailPath = join(taskDirectory, `${taskName}_thumbnail.jpg`)
  const manifestPath = join(taskDirectory, 'manifest.json')

  emitUpdate?.({
    phase: 'prepare-output',
    progress: 12,
    message: `已创建任务目录 ${taskName}`,
    note: '转换产物会直接写入输出目录，不再经过二次拷贝。'
  })

  emitUpdate?.({
    phase: 'thumbnail-start',
    progress: 24,
    message: '正在生成缩略图 thumbnail',
    note: '缩略图会用于后续任务列表和预览入口。'
  })

  await runVipsCommand(
    ['thumbnail', inputPath, thumbnailPath, String(VIPS_PARAMS.thumbnailWidth)],
    controller,
    process.env
  )

  emitUpdate?.({
    phase: 'thumbnail-complete',
    progress: 38,
    message: '缩略图已生成，开始执行 dzsave',
    note: '接下来会写入 DZI 文件与瓦片目录，耗时取决于切片体积。'
  })

  const stopPulse = startPulseProgress(emitUpdate, 44, 88, '正在写入 DeepZoom 瓦片')

  try {
    await runVipsCommand(
      [
        'dzsave',
        inputPath,
        outputBase,
        '--tile-size',
        String(VIPS_PARAMS.tileSize),
        '--overlap',
        String(VIPS_PARAMS.overlap),
        '--suffix',
        VIPS_PARAMS.suffix
      ],
      controller,
      process.env
    )
  } finally {
    stopPulse()
  }

  emitUpdate?.({
    phase: 'manifest',
    progress: 92,
    message: '正在写入 manifest.json 并校验产物',
    note: '完成后会把 DZI、瓦片目录和缩略图路径返回给界面。'
  })

  const manifest = {
    id: randomUUID(),
    name: taskName,
    sourceFileName,
    sourcePath: inputPath,
    outputDirectory,
    taskDirectory,
    dziPath,
    tileDirectory,
    thumbnailPath,
    manifestPath,
    parameters: VIPS_PARAMS,
    finishedAt: new Date().toISOString()
  }

  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  await validateOutputs([dziPath, tileDirectory, thumbnailPath, manifestPath])
  ensureNotCanceled(controller)

  emitUpdate?.({
    phase: 'complete',
    progress: 100,
    message: `转换完成 · ${taskName}`,
    note: '真实转换已完成，产物已经写入输出目录。'
  })

  return manifest
}

async function ensureVipsAvailable(controller) {
  await runVipsCommand(['--version'], controller, process.env)
}

async function validateInputFile(filePath) {
  const fileStat = await stat(filePath).catch(() => null)

  if (!fileStat || !fileStat.isFile()) {
    throw new Error(`输入文件不存在或不可读取：${filePath}`)
  }
}

async function ensureWritableDirectory(directoryPath) {
  await mkdir(directoryPath, { recursive: true })
  await access(directoryPath, constants.W_OK)
}

async function createUniqueTaskDirectory(outputDirectory, baseName) {
  let counter = 0

  while (true) {
    const taskName = counter === 0 ? baseName : `${baseName}-${counter + 1}`
    const taskDirectory = join(outputDirectory, taskName)

    if (!existsSync(taskDirectory)) {
      await mkdir(taskDirectory, { recursive: true })
      return { taskName, taskDirectory }
    }

    counter += 1
  }
}

function sanitizeName(name) {
  const normalized = name.normalize('NFKC').trim()
  const sanitized = [...normalized]
    .map((character) => {
      const code = character.charCodeAt(0)

      if (code < 32 || '<>:"/\\|?*'.includes(character)) {
        return '-'
      }

      return character
    })
    .join('')
    .replace(/\s+/g, '_')
    .replace(/[._-]+$/g, '')

  return sanitized || 'slice_task'
}

function startPulseProgress(emitUpdate, start, cap, message) {
  let currentProgress = start
  const timer = setInterval(() => {
    currentProgress = Math.min(cap, currentProgress + 1)
    emitUpdate?.({
      phase: 'dzsave-progress',
      progress: currentProgress,
      message,
      note: 'vips 正在持续写入瓦片，具体时长会随原始切片大小变化。'
    })
  }, 1200)

  return () => clearInterval(timer)
}

async function runVipsCommand(args, controller, env) {
  ensureNotCanceled(controller)

  await new Promise((resolve, reject) => {
    const child = spawn('vips', args, {
      env,
      windowsHide: true
    })

    controller.child = child

    let stdout = ''
    let stderr = ''

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString()
    })

    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString()
    })

    child.on('error', (error) => {
      controller.child = null

      if (error.code === 'ENOENT') {
        reject(new Error('未找到系统 vips，请先安装 libvips 并确保命令行可直接执行 `vips`。'))
        return
      }

      reject(error)
    })

    child.on('close', (code, signal) => {
      controller.child = null

      if (controller.canceled || signal === 'SIGTERM' || signal === 'SIGINT') {
        reject(new ConversionCanceledError())
        return
      }

      if (code === 0) {
        resolve({ stdout, stderr })
        return
      }

      const trimmedStderr = stderr.trim()
      const trimmedStdout = stdout.trim()
      const detail = trimmedStderr || trimmedStdout || `退出码 ${code}`
      reject(new Error(`vips ${args[0]} 执行失败：${detail}`))
    })
  })

  ensureNotCanceled(controller)
}

async function validateOutputs(paths) {
  for (const targetPath of paths) {
    const targetStat = await stat(targetPath).catch(() => null)

    if (!targetStat) {
      throw new Error(`转换产物缺失：${targetPath}`)
    }
  }
}

function ensureNotCanceled(controller) {
  if (controller.canceled) {
    throw new ConversionCanceledError()
  }
}
