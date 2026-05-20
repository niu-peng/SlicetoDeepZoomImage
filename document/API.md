# 数字病理 TIFF 切片转 DZI 格式软件 — 接口文档

> 版本：v1.0.0
> 更新日期：2026-05-20
> 作者：niupeng

---

## 一、API 总结

该 API 为数字病理切片文件格式转换工具接口，支持将 GB 级超大病理切片文件（SVS、KFB、NDPI、TIFF 等）转换为 DeepZoom（DZI）瓦片结构，涵盖文件管理、格式转换、任务控制、进度查询、产物管理、系统配置等功能，保障转换安全与高效。

数字病理切片格式转换工具是一个专为病理切片图像设计的桌面应用服务，支持超大文件（GB 级别）的单任务线性转换流程。该工具能够处理多种病理切片格式，提供完整的文件管理、实时进度反馈、任务取消和产物验证功能。

---

## 二、API 基础信息

- **服务地址**：`http://localhost:9999`
- **API 前缀**：`/api`
- **请求方式**：支持 GET、POST、PUT、DELETE
- **数据格式**：JSON（除文件上传外）
- **跨域支持**：支持
- **认证方式**：Bearer Token（可选，本地桌面应用场景下可关闭）
- **字符编码**：UTF-8

---

## 三、接口详细说明

---

### 3.1 文件管理模块

---

#### 3.1.1 选择本地文件

打开操作系统原生文件选择对话框，选择待转换的病理切片文件。

**请求 URL**

```
POST /api/files/select
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| filters | 否 | array | 文件格式过滤器列表，默认为所有支持的病理格式 |
| defaultPath | 否 | string | 默认打开的目录路径 |

**filters 数组元素结构**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| name | 是 | string | 过滤器显示名称，如 `"病理切片文件"` |
| extensions | 是 | array | 文件扩展名数组，如 `["svs", "kfb", "tif"]` |

**请求示例**

```json
{
  "filters": [
    {
      "name": "病理切片文件",
      "extensions": ["svs", "kfb", "tif", "tiff", "ndpi"]
    },
    {
      "name": "通用图像",
      "extensions": ["png", "jpg", "jpeg"]
    }
  ],
  "defaultPath": "/Users/doctor/slides"
}
```

**返回示例**

成功

```json
{
  "success": true,
  "message": "文件选择成功",
  "data": {
    "filePath": "/Users/doctor/slides/Case_001.svs",
    "fileName": "Case_001.svs",
    "fileSize": 1073741824,
    "extension": ".svs",
    "format": "svs",
    "formatLabel": "Aperio SVS"
  }
}
```

用户取消

```json
{
  "success": false,
  "message": "用户取消了文件选择",
  "data": null
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 4001 | 文件路径不存在 |
| 4002 | 文件格式不支持 |
| 4003 | 文件不可读取（权限不足） |

---

#### 3.1.2 选择输出目录

打开操作系统原生目录选择对话框，设置转换产物的输出位置。

**请求 URL**

```
POST /api/files/select-directory
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| title | 否 | string | 对话框标题，默认为 `"选择输出目录"` |
| defaultPath | 否 | string | 默认打开的目录路径 |
| createDirectory | 否 | boolean | 是否允许创建新目录，默认 `true` |

**请求示例**

```json
{
  "title": "选择病理切片输出目录",
  "defaultPath": "/Users/doctor/output",
  "createDirectory": true
}
```

**返回示例**

成功

```json
{
  "success": true,
  "message": "目录选择成功",
  "data": {
    "directoryPath": "/Users/doctor/output/pathology",
    "directoryName": "pathology",
    "exists": true,
    "writable": true,
    "freeSpace": 53687091200
  }
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 5001 | 目录不存在 |
| 5002 | 目录不可写（权限不足） |
| 5003 | 磁盘空间不足 |

---

#### 3.1.3 拖拽文件上传验证

验证通过拖拽方式导入的文件是否为支持的病理切片格式。

**请求 URL**

```
POST /api/files/validate-drop
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| filePaths | 是 | array | 拖拽文件的路径列表 |

**请求示例**

```json
{
  "filePaths": [
    "/Users/doctor/slides/Case_001.svs",
    "/Users/doctor/slides/Case_002.ndpi"
  ]
}
```

**返回示例**

```json
{
  "success": true,
  "message": "文件验证完成",
  "data": {
    "valid": [
      {
        "filePath": "/Users/doctor/slides/Case_001.svs",
        "fileName": "Case_001.svs",
        "format": "svs",
        "fileSize": 1073741824
      }
    ],
    "invalid": [
      {
        "filePath": "/Users/doctor/slides/report.pdf",
        "reason": "不支持的文件格式：.pdf"
      }
    ],
    "acceptedCount": 1,
    "rejectedCount": 1
  }
}
```

---

#### 3.1.4 打开文件或目录

在操作系统文件管理器中打开指定的文件或目录。

**请求 URL**

```
POST /api/files/open
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| targetPath | 是 | string | 要打开的文件或目录路径 |
| openMode | 否 | string | 打开方式：`"folder"`（打开所在目录）或 `"file"`（直接打开文件），默认 `"folder"` |

**请求示例**

```json
{
  "targetPath": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
  "openMode": "folder"
}
```

**返回示例**

```json
{
  "success": true,
  "message": "已打开文件管理器",
  "data": {
    "targetPath": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
    "openMode": "folder"
  }
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 6001 | 路径不存在 |
| 6002 | 系统无法打开该路径 |

---

#### 3.1.5 获取支持的格式列表

获取当前系统支持的所有病理切片格式及其详细信息。

**请求 URL**

```
GET /api/files/supported-formats
```

**请求参数**

无

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "formats": [
      {
        "extension": ".svs",
        "label": "Aperio SVS",
        "description": "Aperio 病理扫描仪原生格式",
        "category": "pathology",
        "maxSize": "无限制",
        "multiResolution": true
      },
      {
        "extension": ".kfb",
        "label": "江丰生物 KFB",
        "description": "江丰生物病理扫描仪原生格式",
        "category": "pathology",
        "maxSize": "无限制",
        "multiResolution": true
      },
      {
        "extension": ".ndpi",
        "label": "Hamamatsu NDPI",
        "description": "Hamamatsu NanoZoomer 病理扫描仪格式",
        "category": "pathology",
        "maxSize": "无限制",
        "multiResolution": true
      },
      {
        "extension": ".tif",
        "label": "TIFF",
        "description": "Tagged Image File Format，通用医学图像格式",
        "category": "pathology",
        "maxSize": "4GB（普通）/ 无限制（BigTIFF）",
        "multiResolution": false
      },
      {
        "extension": ".tiff",
        "label": "TIFF",
        "description": "Tagged Image File Format，通用医学图像格式",
        "category": "pathology",
        "maxSize": "4GB（普通）/ 无限制（BigTIFF）",
        "multiResolution": false
      },
      {
        "extension": ".png",
        "label": "PNG",
        "description": "Portable Network Graphics，通用图像格式",
        "category": "general",
        "maxSize": "无限制",
        "multiResolution": false
      },
      {
        "extension": ".jpg",
        "label": "JPEG",
        "description": "Joint Photographic Experts Group，通用图像格式",
        "category": "general",
        "maxSize": "无限制",
        "multiResolution": false
      },
      {
        "extension": ".jpeg",
        "label": "JPEG",
        "description": "Joint Photographic Experts Group，通用图像格式",
        "category": "general",
        "maxSize": "无限制",
        "multiResolution": false
      }
    ],
    "totalCount": 8,
    "categories": {
      "pathology": "专业病理切片格式",
      "general": "通用图像格式"
    }
  }
}
```

---

### 3.2 格式转换模块

---

#### 3.2.1 启动 DZI 转换任务

将指定的病理切片文件转换为 DeepZoom（DZI）瓦片结构。系统同一时间仅允许运行一个转换任务。

**请求 URL**

```
POST /api/convert/dzi
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| inputPath | 是 | string | 待转换的病理切片文件完整路径 |
| outputDirectory | 是 | string | 转换产物的输出目录路径 |
| options | 否 | object | 转换参数覆盖（可选） |

**options 对象结构**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| tileSize | 否 | number | 512 | DZI 瓦片大小（像素） |
| overlap | 否 | number | 1 | 瓦片重叠像素数 |
| suffix | 否 | string | `.jpg[Q=75]` | 瓦片图像后缀及质量参数 |
| thumbnailWidth | 否 | number | 400 | 缩略图宽度（像素） |
| format | 否 | string | `dzi` | 输出格式 |

**请求示例**

```json
{
  "inputPath": "/Users/doctor/slides/Case_001.svs",
  "outputDirectory": "/Users/doctor/output/pathology",
  "options": {
    "tileSize": 512,
    "overlap": 1,
    "thumbnailWidth": 400
  }
}
```

**返回示例**

成功

```json
{
  "success": true,
  "message": "转换完成",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Case_001",
    "sourceFileName": "Case_001.svs",
    "sourcePath": "/Users/doctor/slides/Case_001.svs",
    "outputDirectory": "/Users/doctor/output/pathology",
    "taskDirectory": "/Users/doctor/output/pathology/Case_001",
    "dziPath": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
    "tileDirectory": "/Users/doctor/output/pathology/Case_001/Case_001_files",
    "thumbnailPath": "/Users/doctor/output/pathology/Case_001/Case_001_thumbnail.jpg",
    "manifestPath": "/Users/doctor/output/pathology/Case_001/manifest.json",
    "parameters": {
      "tileSize": 512,
      "overlap": 1,
      "suffix": ".jpg[Q=75]",
      "thumbnailWidth": 400,
      "format": "dzi"
    },
    "finishedAt": "2026-05-20T14:30:00.000Z"
  }
}
```

任务冲突

```json
{
  "success": false,
  "message": "当前已有转换任务正在运行，请等待完成或先取消。",
  "data": null,
  "errorCode": 2001
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 2001 | 已有任务正在运行（单任务互斥） |
| 2002 | 输入文件不存在或不可读取 |
| 2003 | 输出目录不可写 |
| 2004 | 系统未安装 libvips |
| 2005 | vips 执行失败 |
| 2006 | 转换产物校验失败 |
| 2007 | 任务已被用户取消 |

---

#### 3.2.2 取消正在运行的转换任务

向当前活跃的 vips 子进程发送终止信号，取消正在进行的转换任务。

**请求 URL**

```
POST /api/convert/cancel
```

**请求参数**

无

**返回示例**

成功

```json
{
  "success": true,
  "message": "取消指令已发送，正在终止 vips 进程。",
  "data": {
    "canceledAt": "2026-05-20T14:25:30.000Z"
  }
}
```

无活跃任务

```json
{
  "success": false,
  "message": "当前没有正在进行的转换任务。",
  "data": null,
  "errorCode": 2010
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 2010 | 当前没有活跃的转换任务 |

---

#### 3.2.3 查询转换进度

查询当前正在进行的转换任务的实时进度信息。支持轮询和 WebSocket 推送两种方式。

**请求 URL（轮询模式）**

```
GET /api/convert/progress
```

**请求参数**

无

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "active": true,
    "phase": "dzsave-progress",
    "progress": 67,
    "progressPercent": "67%",
    "message": "正在写入 DeepZoom 瓦片",
    "note": "vips 正在持续写入瓦片，具体时长会随原始切片大小变化。",
    "startedAt": "2026-05-20T14:20:00.000Z",
    "elapsed": 300000,
    "elapsedLabel": "5分0秒"
  }
}
```

无活跃任务

```json
{
  "success": true,
  "message": "当前无活跃任务",
  "data": {
    "active": false,
    "phase": null,
    "progress": 0,
    "message": null,
    "note": null
  }
}
```

**WebSocket 推送（实时模式）**

```
WS /api/convert/progress/ws
```

连接后自动推送进度更新事件：

```json
{
  "event": "conversion:update",
  "data": {
    "phase": "thumbnail-start",
    "progress": 24,
    "message": "正在生成缩略图 thumbnail",
    "note": "缩略图会用于后续任务列表和预览入口。"
  }
}
```

**进度阶段说明**

| 阶段 | 进度范围 | 说明 |
|------|----------|------|
| `preflight` | 0-4% | 预检：验证输入文件、输出目录与 vips 环境 |
| `prepare-output` | 4-12% | 创建任务目录，生成任务名称 |
| `thumbnail-start` | 12-24% | 开始生成缩略图 |
| `thumbnail-complete` | 24-38% | 缩略图生成完成 |
| `dzsave-progress` | 38-88% | DZI 瓦片写入中（脉冲进度，每 1.2 秒递增 1%） |
| `manifest` | 88-92% | 写入 manifest.json 并校验产物 |
| `complete` | 92-100% | 转换完成 |

---

### 3.3 任务管理模块

---

#### 3.3.1 获取任务列表

获取历史转换任务列表，按时间倒序排列。

**请求 URL**

```
GET /api/tasks
```

**请求参数**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| page | 否 | number | 1 | 页码 |
| pageSize | 否 | number | 20 | 每页数量 |
| status | 否 | string | 全部 | 任务状态过滤：`completed`、`canceled`、`error` |
| keyword | 否 | string | 无 | 按任务名称或源文件名搜索 |

**请求示例**

```
GET /api/tasks?page=1&pageSize=10&status=completed&keyword=Case
```

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "tasks": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "Case_001",
        "sourceFileName": "Case_001.svs",
        "sourcePath": "/Users/doctor/slides/Case_001.svs",
        "taskDirectory": "/Users/doctor/output/pathology/Case_001",
        "dziPath": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
        "thumbnailPath": "/Users/doctor/output/pathology/Case_001/Case_001_thumbnail.jpg",
        "status": "completed",
        "parameters": {
          "tileSize": 512,
          "overlap": 1,
          "suffix": ".jpg[Q=75]",
          "thumbnailWidth": 400,
          "format": "dzi"
        },
        "finishedAt": "2026-05-20T14:30:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 10,
      "total": 1,
      "totalPages": 1
    }
  }
}
```

---

#### 3.3.2 获取任务详情

根据任务 ID 获取单个转换任务的完整信息。

**请求 URL**

```
GET /api/tasks/{taskId}
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Case_001",
    "sourceFileName": "Case_001.svs",
    "sourcePath": "/Users/doctor/slides/Case_001.svs",
    "outputDirectory": "/Users/doctor/output/pathology",
    "taskDirectory": "/Users/doctor/output/pathology/Case_001",
    "dziPath": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
    "tileDirectory": "/Users/doctor/output/pathology/Case_001/Case_001_files",
    "thumbnailPath": "/Users/doctor/output/pathology/Case_001/Case_001_thumbnail.jpg",
    "manifestPath": "/Users/doctor/output/pathology/Case_001/manifest.json",
    "status": "completed",
    "parameters": {
      "tileSize": 512,
      "overlap": 1,
      "suffix": ".jpg[Q=75]",
      "thumbnailWidth": 400,
      "format": "dzi"
    },
    "outputStructure": {
      "dziFile": true,
      "tileDirectory": true,
      "thumbnail": true,
      "manifest": true
    },
    "tileStats": {
      "totalTiles": 1024,
      "totalLevels": 12,
      "totalSize": 524288000,
      "totalSizeLabel": "500MB"
    },
    "finishedAt": "2026-05-20T14:30:00.000Z",
    "duration": 180000,
    "durationLabel": "3分0秒"
  }
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 3001 | 任务不存在 |

---

#### 3.3.3 删除任务

删除指定的转换任务及其产物文件。

**请求 URL**

```
DELETE /api/tasks/{taskId}
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |

**请求参数**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| deleteFiles | 否 | boolean | false | 是否同时删除磁盘上的产物文件 |

**请求示例**

```
DELETE /api/tasks/550e8400-e29b-41d4-a716-446655440000?deleteFiles=true
```

**返回示例**

```json
{
  "success": true,
  "message": "任务已删除",
  "data": {
    "taskId": "550e8400-e29b-41d4-a716-446655440000",
    "deletedFiles": [
      "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
      "/Users/doctor/output/pathology/Case_001/Case_001_files",
      "/Users/doctor/output/pathology/Case_001/Case_001_thumbnail.jpg",
      "/Users/doctor/output/pathology/Case_001/manifest.json"
    ],
    "freedSpace": 524288000,
    "freedSpaceLabel": "500MB"
  }
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 3001 | 任务不存在 |
| 3002 | 无法删除正在进行中的任务 |

---

#### 3.3.4 批量删除任务

批量删除多个转换任务。

**请求 URL**

```
POST /api/tasks/batch-delete
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskIds | 是 | array | 任务 UUID 列表 |
| deleteFiles | 否 | boolean | 是否同时删除磁盘上的产物文件，默认 `false` |

**请求示例**

```json
{
  "taskIds": [
    "550e8400-e29b-41d4-a716-446655440000",
    "660e8400-e29b-41d4-a716-446655440001"
  ],
  "deleteFiles": true
}
```

**返回示例**

```json
{
  "success": true,
  "message": "批量删除完成",
  "data": {
    "deletedCount": 2,
    "failedCount": 0,
    "failedIds": [],
    "totalFreedSpace": 1048576000,
    "totalFreedSpaceLabel": "1GB"
  }
}
```

---

#### 3.3.5 清空任务历史

清空所有已完成的任务历史记录。

**请求 URL**

```
POST /api/tasks/clear-history
```

**请求参数**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| deleteFiles | 否 | boolean | false | 是否同时删除磁盘上的产物文件 |
| keepRecent | 否 | number | 0 | 保留最近 N 条记录 |

**请求示例**

```json
{
  "deleteFiles": false,
  "keepRecent": 5
}
```

**返回示例**

```json
{
  "success": true,
  "message": "历史记录已清空",
  "data": {
    "clearedCount": 15,
    "keptCount": 5,
    "freedSpace": 0
  }
}
```

---

### 3.4 产物管理模块

---

#### 3.4.1 获取任务产物清单

获取指定转换任务的所有产物文件列表及其详细信息。

**请求 URL**

```
GET /api/output/{taskId}/files
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "taskId": "550e8400-e29b-41d4-a716-446655440000",
    "taskName": "Case_001",
    "taskDirectory": "/Users/doctor/output/pathology/Case_001",
    "files": [
      {
        "name": "Case_001.dzi",
        "path": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
        "type": "dzi",
        "size": 4096,
        "sizeLabel": "4KB",
        "exists": true
      },
      {
        "name": "Case_001_files",
        "path": "/Users/doctor/output/pathology/Case_001/Case_001_files",
        "type": "tile-directory",
        "size": 524283904,
        "sizeLabel": "500MB",
        "exists": true,
        "tileCount": 1024,
        "levelCount": 12
      },
      {
        "name": "Case_001_thumbnail.jpg",
        "path": "/Users/doctor/output/pathology/Case_001/Case_001_thumbnail.jpg",
        "type": "thumbnail",
        "size": 51200,
        "sizeLabel": "50KB",
        "exists": true,
        "width": 400,
        "height": 300
      },
      {
        "name": "manifest.json",
        "path": "/Users/doctor/output/pathology/Case_001/manifest.json",
        "type": "manifest",
        "size": 2048,
        "sizeLabel": "2KB",
        "exists": true
      }
    ],
    "totalSize": 524341248,
    "totalSizeLabel": "500.05MB",
    "allFilesExist": true
  }
}
```

---

#### 3.4.2 获取 manifest 元数据

读取并返回指定任务的 manifest.json 完整内容。

**请求 URL**

```
GET /api/output/{taskId}/manifest
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Case_001",
    "sourceFileName": "Case_001.svs",
    "sourcePath": "/Users/doctor/slides/Case_001.svs",
    "outputDirectory": "/Users/doctor/output/pathology",
    "taskDirectory": "/Users/doctor/output/pathology/Case_001",
    "dziPath": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
    "tileDirectory": "/Users/doctor/output/pathology/Case_001/Case_001_files",
    "thumbnailPath": "/Users/doctor/output/pathology/Case_001/Case_001_thumbnail.jpg",
    "manifestPath": "/Users/doctor/output/pathology/Case_001/manifest.json",
    "parameters": {
      "tileSize": 512,
      "overlap": 1,
      "suffix": ".jpg[Q=75]",
      "thumbnailWidth": 400,
      "format": "dzi"
    },
    "finishedAt": "2026-05-20T14:30:00.000Z"
  }
}
```

---

#### 3.4.3 获取 DZI 文件内容

获取指定任务的 DZI XML 描述文件内容，用于 DeepZoom 查看器初始化。

**请求 URL**

```
GET /api/output/{taskId}/dzi
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "taskId": "550e8400-e29b-41d4-a716-446655440000",
    "dziPath": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
    "content": "<?xml version=\"1.0\" encoding=\"UTF-8\"?><Image TileSize=\"512\" Overlap=\"1\" Format=\"jpg\" xmlns=\"http://schemas.microsoft.com/deepzoom/2008\"><Size Width=\"98304\" Height=\"65536\"/></Image>",
    "parsed": {
      "tileSize": 512,
      "overlap": 1,
      "format": "jpg",
      "width": 98304,
      "height": 65536,
      "levelCount": 17
    }
  }
}
```

---

#### 3.4.4 下载缩略图

获取指定任务的缩略图文件。

**请求 URL**

```
GET /api/output/{taskId}/thumbnail
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |

**请求参数**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| width | 否 | number | 400 | 缩略图宽度（像素） |
| format | 否 | string | jpg | 输出格式：`jpg`、`png`、`webp` |

**返回**

返回缩略图二进制文件流，Content-Type 为 `image/jpeg`（或对应格式）。

---

#### 3.4.5 验证产物完整性

校验指定任务的所有预期产物文件是否存在且完整。

**请求 URL**

```
POST /api/output/{taskId}/validate
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |

**返回示例**

```json
{
  "success": true,
  "message": "产物校验完成",
  "data": {
    "taskId": "550e8400-e29b-41d4-a716-446655440000",
    "valid": true,
    "checks": [
      {
        "item": "DZI 文件",
        "path": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
        "exists": true,
        "readable": true
      },
      {
        "item": "瓦片目录",
        "path": "/Users/doctor/output/pathology/Case_001/Case_001_files",
        "exists": true,
        "readable": true
      },
      {
        "item": "缩略图",
        "path": "/Users/doctor/output/pathology/Case_001/Case_001_thumbnail.jpg",
        "exists": true,
        "readable": true
      },
      {
        "item": "manifest",
        "path": "/Users/doctor/output/pathology/Case_001/manifest.json",
        "exists": true,
        "readable": true
      }
    ],
    "passedCount": 4,
    "failedCount": 0
  }
}
```

校验失败

```json
{
  "success": false,
  "message": "产物校验未通过",
  "data": {
    "taskId": "550e8400-e29b-41d4-a716-446655440000",
    "valid": false,
    "checks": [
      {
        "item": "DZI 文件",
        "path": "/Users/doctor/output/pathology/Case_001/Case_001.dzi",
        "exists": false,
        "readable": false
      }
    ],
    "passedCount": 3,
    "failedCount": 1
  }
}
```

---

### 3.5 系统配置模块

---

#### 3.5.1 获取系统状态

获取当前系统环境状态和 vips 可用性信息。

**请求 URL**

```
GET /api/system/status
```

**请求参数**

无

**返回示例**

```json
{
  "success": true,
  "message": "系统状态正常",
  "data": {
    "vips": {
      "available": true,
      "version": "8.15.1",
      "path": "/usr/local/bin/vips"
    },
    "system": {
      "platform": "darwin",
      "arch": "arm64",
      "nodeVersion": "24.14.1",
      "electronVersion": "39.2.6",
      "chromiumVersion": "134.0.6998.178"
    },
    "runtime": {
      "activeTask": false,
      "taskCount": 5,
      "lastTaskAt": "2026-05-20T14:30:00.000Z"
    }
  }
}
```

vips 不可用

```json
{
  "success": true,
  "message": "系统状态异常",
  "data": {
    "vips": {
      "available": false,
      "version": null,
      "path": null,
      "error": "未找到系统 vips，请先安装 libvips 并确保命令行可直接执行 `vips`。"
    },
    "system": {
      "platform": "win32",
      "arch": "x64",
      "nodeVersion": "24.14.1",
      "electronVersion": "39.2.6",
      "chromiumVersion": "134.0.6998.178"
    },
    "runtime": {
      "activeTask": false,
      "taskCount": 0,
      "lastTaskAt": null
    }
  }
}
```

---

#### 3.5.2 获取转换参数默认值

获取当前系统的默认转换参数配置。

**请求 URL**

```
GET /api/system/default-parameters
```

**请求参数**

无

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "tileSize": {
      "value": 512,
      "label": "瓦片大小",
      "unit": "px",
      "description": "DeepZoom 瓦片的边长像素数",
      "options": [256, 512, 1024]
    },
    "overlap": {
      "value": 1,
      "label": "重叠像素",
      "unit": "px",
      "description": "相邻瓦片之间的重叠像素数",
      "options": [0, 1, 2]
    },
    "suffix": {
      "value": ".jpg[Q=75]",
      "label": "瓦片格式",
      "description": "瓦片图像的后缀及质量参数",
      "options": [".jpg[Q=75]", ".jpg[Q=90]", ".png", ".webp"]
    },
    "thumbnailWidth": {
      "value": 400,
      "label": "缩略图宽度",
      "unit": "px",
      "description": "生成的缩略图宽度",
      "options": [200, 400, 600, 800]
    },
    "format": {
      "value": "dzi",
      "label": "输出格式",
      "description": "DeepZoom 输出格式",
      "options": ["dzi", "dz"]
    }
  }
}
```

---

#### 3.5.3 更新转换参数默认值

更新系统的默认转换参数配置，持久化保存。

**请求 URL**

```
PUT /api/system/default-parameters
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| tileSize | 否 | number | 瓦片大小（256/512/1024） |
| overlap | 否 | number | 重叠像素数（0/1/2） |
| suffix | 否 | string | 瓦片格式后缀 |
| thumbnailWidth | 否 | number | 缩略图宽度 |
| format | 否 | string | 输出格式 |

**请求示例**

```json
{
  "tileSize": 1024,
  "thumbnailWidth": 600
}
```

**返回示例**

```json
{
  "success": true,
  "message": "参数已更新",
  "data": {
    "tileSize": 1024,
    "overlap": 1,
    "suffix": ".jpg[Q=75]",
    "thumbnailWidth": 600,
    "format": "dzi",
    "updatedAt": "2026-05-20T15:00:00.000Z"
  }
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 7001 | 参数值不在允许范围内 |
| 7002 | 参数格式错误 |

---

#### 3.5.4 获取输出目录配置

获取当前配置的输出目录和缓存目录信息。

**请求 URL**

```
GET /api/system/directories
```

**请求参数**

无

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "outputDirectory": "/Users/doctor/output/pathology",
    "cacheDirectory": "/Users/doctor/.cache/slice-to-deepzoom",
    "outputDirectoryExists": true,
    "outputDirectoryWritable": true,
    "cacheDirectoryExists": true,
    "cacheDirectoryWritable": true,
    "diskUsage": {
      "output": {
        "used": 5368709120,
        "usedLabel": "5GB",
        "free": 53687091200,
        "freeLabel": "50GB"
      }
    }
  }
}
```

---

#### 3.5.5 更新输出目录配置

更新输出目录路径，持久化保存。

**请求 URL**

```
PUT /api/system/directories
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| outputDirectory | 否 | string | 输出目录路径 |
| cacheDirectory | 否 | string | 缓存目录路径 |

**请求示例**

```json
{
  "outputDirectory": "/Users/doctor/output/new-pathology"
}
```

**返回示例**

```json
{
  "success": true,
  "message": "目录配置已更新",
  "data": {
    "outputDirectory": "/Users/doctor/output/new-pathology",
    "cacheDirectory": "/Users/doctor/.cache/slice-to-deepzoom",
    "outputDirectoryCreated": true,
    "updatedAt": "2026-05-20T15:00:00.000Z"
  }
}
```

**错误码**

| 错误码 | 说明 |
|--------|------|
| 5001 | 目录创建失败 |
| 5002 | 目录不可写 |

---

### 3.6 预览模块

---

#### 3.6.1 获取 DZI 瓦片

获取指定任务指定层级和坐标的 DZI 瓦片图像，用于 OpenSeadragon 等查看器按需加载。

**请求 URL**

```
GET /api/preview/{taskId}/tiles/{level}/{col}_{row}
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |
| level | 是 | number | 缩放层级（0 = 最小，levelCount-1 = 最大） |
| col | 是 | number | 瓦片列坐标 |
| row | 是 | number | 瓦片行坐标 |

**返回**

返回瓦片图像二进制文件流，Content-Type 为 `image/jpeg`。若瓦片不存在返回 404。

**错误码**

| 错误码 | 说明 |
|--------|------|
| 8001 | 任务不存在 |
| 8002 | 瓦片层级或坐标越界 |
| 8003 | 瓦片文件不存在 |

---

#### 3.6.2 获取 DZI 描述文件（OpenSeadragon 兼容）

获取 OpenSeadragon 格式的 DZI XML 描述文件。

**请求 URL**

```
GET /api/preview/{taskId}.dzi
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |

**返回**

返回 DZI XML 文件，Content-Type 为 `application/xml`。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<Image
  TileSize="512"
  Overlap="1"
  Format="jpg"
  xmlns="http://schemas.microsoft.com/deepzoom/2008">
  <Size Width="98304" Height="65536"/>
</Image>
```

---

#### 3.6.3 获取瓦片描述文件（OpenSeadragon 兼容）

获取指定层级的瓦片描述文件。

**请求 URL**

```
GET /api/preview/{taskId}_files/{level}.dzi
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| taskId | 是 | string | 任务 UUID |
| level | 是 | number | 缩放层级 |

**返回**

返回瓦片层级描述 XML，Content-Type 为 `application/xml`。

---

### 3.7 批量转换模块

---

#### 3.7.1 创建批量转换任务

一次性提交多个文件的转换请求，系统按队列顺序依次执行。

**请求 URL**

```
POST /api/convert/batch
```

**请求参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| items | 是 | array | 转换任务列表 |
| outputDirectory | 是 | string | 所有任务共享的输出目录 |
| options | 否 | object | 共享转换参数 |

**items 数组元素结构**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| inputPath | 是 | string | 待转换文件路径 |
| taskName | 否 | string | 自定义任务名称（默认从文件名生成） |

**请求示例**

```json
{
  "items": [
    { "inputPath": "/Users/doctor/slides/Case_001.svs" },
    { "inputPath": "/Users/doctor/slides/Case_002.ndpi", "taskName": "NDPI_Case_002" },
    { "inputPath": "/Users/doctor/slides/Case_003.kfb" }
  ],
  "outputDirectory": "/Users/doctor/output/batch",
  "options": {
    "tileSize": 512,
    "thumbnailWidth": 400
  }
}
```

**返回示例**

```json
{
  "success": true,
  "message": "批量任务已创建",
  "data": {
    "batchId": "batch-20260520-001",
    "totalItems": 3,
    "queue": [
      {
        "index": 0,
        "inputPath": "/Users/doctor/slides/Case_001.svs",
        "expectedTaskName": "Case_001",
        "status": "pending"
      },
      {
        "index": 1,
        "inputPath": "/Users/doctor/slides/Case_002.ndpi",
        "expectedTaskName": "NDPI_Case_002",
        "status": "pending"
      },
      {
        "index": 2,
        "inputPath": "/Users/doctor/slides/Case_003.kfb",
        "expectedTaskName": "Case_003",
        "status": "pending"
      }
    ]
  }
}
```

---

#### 3.7.2 查询批量任务状态

查询批量转换任务的整体进度和各子任务状态。

**请求 URL**

```
GET /api/convert/batch/{batchId}
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| batchId | 是 | string | 批量任务 ID |

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "batchId": "batch-20260520-001",
    "totalItems": 3,
    "completedItems": 2,
    "failedItems": 0,
    "currentItem": 2,
    "overallProgress": 67,
    "status": "processing",
    "startedAt": "2026-05-20T14:00:00.000Z",
    "items": [
      {
        "index": 0,
        "inputPath": "/Users/doctor/slides/Case_001.svs",
        "taskName": "Case_001",
        "status": "completed",
        "progress": 100,
        "taskId": "550e8400-e29b-41d4-a716-446655440000",
        "finishedAt": "2026-05-20T14:15:00.000Z"
      },
      {
        "index": 1,
        "inputPath": "/Users/doctor/slides/Case_002.ndpi",
        "taskName": "NDPI_Case_002",
        "status": "completed",
        "progress": 100,
        "taskId": "660e8400-e29b-41d4-a716-446655440001",
        "finishedAt": "2026-05-20T14:25:00.000Z"
      },
      {
        "index": 2,
        "inputPath": "/Users/doctor/slides/Case_003.kfb",
        "taskName": "Case_003",
        "status": "processing",
        "progress": 45,
        "taskId": null,
        "finishedAt": null
      }
    ]
  }
}
```

---

#### 3.7.3 取消批量任务

取消正在执行的批量转换任务（取消当前正在运行的子任务，后续排队任务不再执行）。

**请求 URL**

```
POST /api/convert/batch/{batchId}/cancel
```

**路径参数**

| 参数名 | 必选 | 类型 | 说明 |
|--------|------|------|------|
| batchId | 是 | string | 批量任务 ID |

**请求参数**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| cancelAll | 否 | boolean | true | 是否取消所有任务，`false` 则仅取消当前任务并跳过后续 |

**返回示例**

```json
{
  "success": true,
  "message": "批量任务已取消",
  "data": {
    "batchId": "batch-20260520-001",
    "canceledAt": "2026-05-20T14:20:00.000Z",
    "completedBeforeCancel": 2,
    "canceledCount": 1
  }
}
```

---

### 3.8 统计与日志模块

---

#### 3.8.1 获取转换统计

获取历史转换任务的统计数据。

**请求 URL**

```
GET /api/stats/overview
```

**请求参数**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| period | 否 | string | `all` | 统计周期：`today`、`week`、`month`、`all` |

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "period": "all",
    "totalConversions": 50,
    "completedConversions": 48,
    "canceledConversions": 1,
    "failedConversions": 1,
    "successRate": "96%",
    "totalInputSize": 53687091200,
    "totalInputSizeLabel": "50GB",
    "totalOutputSize": 26843545600,
    "totalOutputSizeLabel": "25GB",
    "totalTiles": 51200,
    "averageDuration": 240000,
    "averageDurationLabel": "4分0秒",
    "formatBreakdown": {
      "svs": 30,
      "ndpi": 10,
      "kfb": 5,
      "tif": 3,
      "tiff": 2
    },
    "dailyStats": [
      {
        "date": "2026-05-20",
        "count": 5,
        "totalSize": 5368709120
      },
      {
        "date": "2026-05-19",
        "count": 3,
        "totalSize": 3221225472
      }
    ]
  }
}
```

---

#### 3.8.2 获取操作日志

获取系统操作日志，记录所有转换任务的详细执行信息。

**请求 URL**

```
GET /api/logs
```

**请求参数**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| page | 否 | number | 1 | 页码 |
| pageSize | 否 | number | 50 | 每页数量 |
| level | 否 | string | 全部 | 日志级别：`info`、`warn`、`error` |
| taskId | 否 | string | 无 | 按任务 ID 过滤 |

**返回示例**

```json
{
  "success": true,
  "message": "查询成功",
  "data": {
    "logs": [
      {
        "timestamp": "2026-05-20T14:30:00.000Z",
        "level": "info",
        "message": "转换完成：Case_001",
        "taskId": "550e8400-e29b-41d4-a716-446655440000",
        "details": {
          "inputFile": "Case_001.svs",
          "inputSize": 1073741824,
          "outputSize": 524288000,
          "duration": 180000,
          "tileCount": 1024
        }
      },
      {
        "timestamp": "2026-05-20T14:15:00.000Z",
        "level": "warn",
        "message": "vips 进程响应缓慢，已耗时 300 秒",
        "taskId": "660e8400-e29b-41d4-a716-446655440001",
        "details": {
          "phase": "dzsave-progress",
          "elapsed": 300000
        }
      },
      {
        "timestamp": "2026-05-20T14:00:00.000Z",
        "level": "error",
        "message": "转换失败：输入文件不存在",
        "taskId": "770e8400-e29b-41d4-a716-446655440002",
        "details": {
          "inputFile": "missing_file.svs",
          "error": "输入文件不存在或不可读取：/path/to/missing_file.svs"
        }
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 50,
      "total": 3,
      "totalPages": 1
    }
  }
}
```

---

#### 3.8.3 清空日志

清空系统操作日志。

**请求 URL**

```
DELETE /api/logs
```

**请求参数**

| 参数名 | 必选 | 类型 | 默认值 | 说明 |
|--------|------|------|--------|------|
| before | 否 | string | 无 | 清空指定日期之前的日志（ISO 8601 格式） |
| level | 否 | string | 全部 | 仅清空指定级别的日志 |

**请求示例**

```json
{
  "before": "2026-05-01T00:00:00.000Z",
  "level": "info"
}
```

**返回示例**

```json
{
  "success": true,
  "message": "日志已清空",
  "data": {
    "deletedCount": 120,
    "remainingCount": 15
  }
}
```

---

## 四、IPC 通信接口（Electron 内部）

除 HTTP API 外，本应用在 Electron 内部通过 IPC 通道进行进程间通信。以下为 IPC 接口说明，供 Electron 插件或扩展开发参考。

### 4.1 请求-响应通道（Renderer → Main）

| 通道名称 | 请求参数 | 返回类型 | 说明 |
|----------|----------|----------|------|
| `selectFile` | 无 | `string \| null` | 打开文件选择对话框，返回选中路径或 null |
| `selectDirectory` | `{ title?: string }` | `string \| null` | 打开目录选择对话框 |
| `openPath` | `targetPath: string` | `{ ok: boolean, error?: string }` | 在系统文件管理器中打开路径 |
| `convertToDzi` | `{ inputPath: string, outputDirectory: string }` | `{ ok: boolean, result?: object, canceled?: boolean, error?: string }` | 启动 DZI 转换 |
| `cancelConversion` | 无 | `{ ok: boolean, error?: string }` | 取消当前转换 |

### 4.2 事件推送通道（Main → Renderer）

| 通道名称 | 数据结构 | 说明 |
|----------|----------|------|
| `conversion:update` | `{ phase: string, progress: number, message: string, note: string }` | 转换进度实时推送 |

### 4.3 转换进度阶段枚举

| 阶段 | 进度 | 说明 |
|------|------|------|
| `preflight` | 4% | 预检：验证文件与环境 |
| `prepare-output` | 12% | 创建任务目录 |
| `thumbnail-start` | 24% | 开始生成缩略图 |
| `thumbnail-complete` | 38% | 缩略图完成 |
| `dzsave-progress` | 44-88% | 瓦片写入中（脉冲进度） |
| `manifest` | 92% | 写入元数据并校验 |
| `complete` | 100% | 转换完成 |

---

## 五、错误码汇总

| 错误码 | 模块 | 说明 |
|--------|------|------|
| 2001 | 转换 | 已有任务正在运行（单任务互斥） |
| 2002 | 转换 | 输入文件不存在或不可读取 |
| 2003 | 转换 | 输出目录不可写 |
| 2004 | 转换 | 系统未安装 libvips |
| 2005 | 转换 | vips 执行失败 |
| 2006 | 转换 | 转换产物校验失败 |
| 2007 | 转换 | 任务已被用户取消 |
| 2010 | 转换 | 当前没有活跃的转换任务 |
| 3001 | 任务 | 任务不存在 |
| 3002 | 任务 | 无法删除正在进行中的任务 |
| 4001 | 文件 | 文件路径不存在 |
| 4002 | 文件 | 文件格式不支持 |
| 4003 | 文件 | 文件不可读取（权限不足） |
| 5001 | 目录 | 目录不存在或创建失败 |
| 5002 | 目录 | 目录不可写（权限不足） |
| 5003 | 目录 | 磁盘空间不足 |
| 6001 | 系统 | 路径不存在 |
| 6002 | 系统 | 系统无法打开该路径 |
| 7001 | 配置 | 参数值不在允许范围内 |
| 7002 | 配置 | 参数格式错误 |
| 8001 | 预览 | 任务不存在 |
| 8002 | 预览 | 瓦片层级或坐标越界 |
| 8003 | 预览 | 瓦片文件不存在 |

---

## 六、数据模型

### 6.1 任务对象（Task）

```json
{
  "id": "string (UUID)",
  "name": "string",
  "sourceFileName": "string",
  "sourcePath": "string",
  "outputDirectory": "string",
  "taskDirectory": "string",
  "dziPath": "string",
  "tileDirectory": "string",
  "thumbnailPath": "string",
  "manifestPath": "string",
  "status": "completed | processing | canceled | error",
  "parameters": {
    "tileSize": 512,
    "overlap": 1,
    "suffix": ".jpg[Q=75]",
    "thumbnailWidth": 400,
    "format": "dzi"
  },
  "finishedAt": "string (ISO 8601)"
}
```

### 6.2 进度更新对象（ProgressUpdate）

```json
{
  "phase": "string",
  "progress": "number (0-100)",
  "message": "string",
  "note": "string"
}
```

### 6.3 产物结构（Output Structure）

```text
<taskName>/
  <taskName>.dzi              # DeepZoom XML 描述文件
  <taskName>_files/           # 瓦片目录（按层级组织）
    0/                        # 最小层级
      0_0.jpg
    1/
      0_0.jpg
      1_0.jpg
    ...
    <maxLevel>/               # 最大层级
      <col>_<row>.jpg
  <taskName>_thumbnail.jpg    # 400px 宽缩略图
  manifest.json               # 任务元数据
```

### 6.4 VIPS 默认参数

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `tileSize` | 512 | 瓦片边长（像素） |
| `overlap` | 1 | 相邻瓦片重叠（像素） |
| `suffix` | `.jpg[Q=75]` | 瓦片格式与 JPEG 质量 |
| `thumbnailWidth` | 400 | 缩略图宽度（像素） |
| `format` | `dzi` | DeepZoom 输出格式 |

---

## 七、附录

### 7.1 安装 libvips

本工具依赖系统级 libvips，请确保 `vips` 命令可在终端直接执行。

**macOS (Homebrew)**

```bash
brew install vips
```

**Ubuntu/Debian**

```bash
sudo apt install libvips-tools
```

**Windows**

从 [libvips 官方发布页](https://github.com/libvips/libvips/releases) 下载预编译包，解压后将 `bin` 目录添加到系统 PATH。

**验证安装**

```bash
vips --version
# 应输出类似：vips-8.15.1
```

### 7.2 典型转换耗时参考

| 输入文件格式 | 文件大小 | 预估耗时（SSD） | 预估耗时（HDD） |
|-------------|----------|----------------|----------------|
| SVS | 500MB | 1-2 分钟 | 3-5 分钟 |
| SVS | 2GB | 3-5 分钟 | 8-12 分钟 |
| NDPI | 1GB | 2-4 分钟 | 5-8 分钟 |
| KFB | 3GB | 5-8 分钟 | 12-18 分钟 |
| TIFF | 100MB | 30-60 秒 | 1-2 分钟 |

> 注：实际耗时取决于文件分辨率、压缩格式、CPU 性能和磁盘 I/O 速度。
