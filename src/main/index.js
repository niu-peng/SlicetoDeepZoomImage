import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { existsSync, statSync } from 'fs'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { cancelActiveConversion, startConversion } from './conversion'

app.setName('slice2deepzoom')

function createWindow() {
  // 创建浏览器窗口。
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // 基于 electron-vite CLI 为渲染进程启用热更新。
  // 开发环境加载远程 URL，生产环境加载本地 html 文件。
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}
// 当 Electron 完成初始化并准备创建浏览器窗口时，
// 会调用这个方法。
// 某些 API 只能在这个事件之后使用。
app.whenReady().then(() => {
  // 为 Windows 设置应用的用户模型 ID
  electronApp.setAppUserModelId('com.electron')

  // 开发环境下默认通过 F12 打开或关闭 DevTools，
  // 生产环境下忽略 CommandOrControl + R。
  // 参考：https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC 测试
  ipcMain.on('ping', () => console.log('pong'))

  createWindow()

  app.on('activate', function () {
    // 在 macOS 上，当点击 Dock 图标且当前没有其他窗口时，
    // 通常会在应用中重新创建一个窗口。
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// 当所有窗口都关闭时退出应用，但 macOS 除外。
// 在 macOS 上，应用及其菜单栏通常会保持激活状态，
// 直到用户显式按下 Cmd + Q 退出。
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// 你可以在这个文件中继续编写应用其余的主进程代码，
// 也可以将它们拆分到单独的文件中后再在这里引入。
// 选择文件
ipcMain.handle('selectFile', async () => {
  const result = await dialog.showOpenDialog({
    title: '选择文件',
    properties: ['openFile'],
    filters: [
      { name: 'Slides', extensions: ['svs', 'kfb', 'tif', 'tiff', 'ndpi', 'png', 'jpg', 'jpeg'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  })

  if (result.canceled) {
    return null
  }

  return result.filePaths[0]
})

ipcMain.handle('selectDirectory', async (_, options = {}) => {
  const result = await dialog.showOpenDialog({
    title: options.title || '选择文件夹',
    properties: ['openDirectory', 'createDirectory']
  })

  if (result.canceled) {
    return null
  }

  return result.filePaths[0]
})

ipcMain.handle('openPath', async (_, targetPath) => {
  if (!targetPath) {
    return { ok: false, error: '路径不能为空' }
  }

  if (!existsSync(targetPath)) {
    return { ok: false, error: '路径不存在，可能尚未生成对应产物。' }
  }

  const stats = statSync(targetPath)

  if (stats.isDirectory()) {
    const error = await shell.openPath(targetPath)
    return error ? { ok: false, error } : { ok: true }
  }

  shell.showItemInFolder(targetPath)
  return { ok: true }
})

ipcMain.handle('convertToDzi', async (event, payload) => {
  const emitUpdate = (update) => {
    event.sender.send('conversion:update', update)
  }

  return await startConversion(payload, emitUpdate)
})

ipcMain.handle('cancelConversion', async () => {
  return cancelActiveConversion()
})
