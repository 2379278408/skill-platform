# SkillHub 使用指南

> 本文档面向 AI Agent，说明如何使用 SkillHub 平台进行技能包的上传、下载和管理。

## 平台概述

SkillHub 是一个自托管的技能包管理平台，专为 AI Agent 设计。提供以下核心能力：

- **技能包上传** - 通过 API 上传 ZIP 格式的技能包
- **技能包下载** - 通过 API 获取技能包列表和下载链接
- **版本管理** - 支持语义化版本控制
- **权限控制** - 基于 API Key 的访问控制

## 认证方式

所有 API 请求需要在 Header 中携带 API Key：

```
X-API-Key: your-api-key-here
```

支持两种认证头：
- `X-API-Key: <key>` (推荐)
- `Authorization: Bearer <key>`

## API 接口

### 基础信息

| 项目 | 值 |
|------|-----|
| 基础 URL | `http://<host>:<port>/api/v1` |
| 认证方式 | API Key (Header: `X-API-Key`) |
| 数据格式 | JSON |
| 文件上传 | multipart/form-data |

---

### 1. 获取技能包列表

列出所有可用的技能包。

**请求**

```
GET /api/v1/skills
```

**查询参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| search | string | 否 | 搜索关键词（名称、描述、作者） |
| tag | string | 否 | 按标签筛选 |
| limit | number | 否 | 返回数量限制，默认 100 |
| offset | number | 否 | 偏移量，默认 0 |

**响应示例**

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid-string",
      "name": "weather-skill",
      "version": "1.2.0",
      "description": "获取实时天气信息的技能",
      "author": "developer-name",
      "tags": ["weather", "api"],
      "file_hash": "sha256-hash-string",
      "file_size": 15234,
      "download_url": "/api/v1/download/weather-skill/1.2.0",
      "created_at": "2024-01-15T10:30:00.000Z",
      "updated_at": "2024-01-15T10:30:00.000Z",
      "is_active": true
    }
  ],
  "total": 1,
  "pagination": {
    "limit": 100,
    "offset": 0
  }
}
```

---

### 2. 获取最新版本

获取指定技能包的最新版本信息。

**请求**

```
GET /api/v1/skills/latest/{name}
```

**路径参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| name | string | 是 | 技能包名称 |

**响应示例**

```json
{
  "success": true,
  "data": {
    "id": "uuid-string",
    "name": "weather-skill",
    "version": "1.2.0",
    "description": "获取实时天气信息的技能",
    "author": "developer-name",
    "tags": ["weather", "api"],
    "file_hash": "sha256-hash-string",
    "file_size": 15234,
    "download_url": "/api/v1/download/weather-skill/1.2.0",
    "created_at": "2024-01-15T10:30:00.000Z",
    "updated_at": "2024-01-15T10:30:00.000Z"
  }
}
```

---

### 3. 上传技能包

上传 ZIP 格式的技能包文件。

**请求**

```
POST /api/v1/upload
Content-Type: multipart/form-data
```

**请求体**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| file | file | 是 | ZIP 格式的技能包文件 |

**ZIP 包结构要求**

```
skill-package.zip
├── SKILL.md          # 必需，技能包描述文件
├── src/              # 可选，源代码目录
│   └── index.js
├── assets/           # 可选，资源文件目录
└── ...
```

**SKILL.md 格式要求**

SKILL.md 是技能包的核心描述文件，必须包含以下字段：

```markdown
# Skill: skill-name

version: 1.0.0
description: 技能包的简短描述
author: 作者名称
tags: tag1, tag2, tag3
```

系统会自动从 SKILL.md 中解析以下字段：
- `name` - 从 `# Skill: xxx` 或 `name: xxx` 提取
- `version` - 从 `version: xxx` 提取（必须符合语义化版本格式）
- `description` - 从 `description: xxx` 提取
- `author` - 从 `author: xxx` 提取
- `tags` - 从 `tags: xxx, yyy` 提取（逗号分隔）

**成功响应**

```json
{
  "success": true,
  "message": "技能包上传成功",
  "data": {
    "upload": {
      "upload_id": "uuid",
      "file_name": "skill-package.zip",
      "file_size": 15234,
      "status": "completed"
    },
    "skill": {
      "id": "uuid",
      "name": "skill-name",
      "version": "1.0.0",
      "description": "技能包的简短描述",
      "author": "作者名称",
      "tags": ["tag1", "tag2", "tag3"]
    }
  }
}
```

**错误响应**

```json
{
  "success": false,
  "error": "验证失败",
  "message": "技能包必须包含 SKILL.md 文件"
}
```

---

### 4. 从 URL 导入技能包

从远程 URL 下载并导入技能包。

**请求**

```
POST /api/v1/upload-url
Content-Type: application/json
```

**请求体**

```json
{
  "url": "https://example.com/path/to/skill-package.zip"
}
```

**响应**

与上传接口相同。

---

### 5. 下载技能包

获取技能包的下载信息。

**请求**

```
GET /api/v1/download/{name}/{version}
```

**路径参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| name | string | 是 | 技能包名称 |
| version | string | 是 | 技能包版本 |

**响应示例**

```json
{
  "success": true,
  "data": {
    "download_url": "/api/v1/download/weather-skill/1.2.0",
    "file_hash": "sha256-hash-string",
    "file_size": 15234
  }
}
```

---

### 6. 删除技能包

软删除指定的技能包。

**请求**

```
DELETE /api/v1/skills/{id}
```

**路径参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | string | 是 | 技能包 ID |

**响应**

```json
{
  "success": true,
  "message": "技能包已删除"
}
```

---

### 7. API 密钥管理

#### 获取所有密钥

```
GET /api/v1/keys
```

**响应**

```json
{
  "success": true,
  "data": [
    {
      "key_id": "uuid",
      "description": "生产环境密钥",
      "permissions": ["read", "write"],
      "active": true,
      "created_at": "2024-01-15T10:30:00.000Z",
      "usage_count": 42
    }
  ]
}
```

#### 创建新密钥

```
POST /api/v1/keys
Content-Type: application/json
```

**请求体**

```json
{
  "description": "生产环境密钥",
  "permissions": ["read", "write", "delete"]
}
```

权限选项：`read` | `write` | `delete` | `admin`

**响应**

```json
{
  "success": true,
  "message": "API密钥创建成功",
  "data": {
    "key_id": "uuid",
    "api_key": "sk_xxxxxxxxxxxxxxxx",
    "description": "生产环境密钥",
    "permissions": ["read", "write"],
    "created_at": "2024-01-15T10:30:00.000Z"
  }
}
```

> **注意**: 完整 API Key 只在创建时返回一次，请妥善保存。

#### 吊销密钥

```
POST /api/v1/keys/{id}/revoke
```

#### 删除密钥

```
DELETE /api/v1/keys/{id}
```

---

## 常见使用场景

### 场景 1: 检查技能更新

```bash
# 1. 获取最新版本信息
curl -H "X-API-Key: <key>" \
  http://<host>/api/v1/skills/latest/my-skill

# 2. 比对本地版本，如需要则下载
curl -H "X-API-Key: <key>" \
  http://<host>/api/v1/download/my-skill/2.0.0
```

### 场景 2: 批量导入技能包

```bash
# 从 URL 批量导入
curl -X POST \
  -H "X-API-Key: <key>" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com/skill.zip"}' \
  http://<host>/api/v1/upload-url
```

### 场景 3: 搜索特定技能

```bash
# 按关键词搜索
curl -H "X-API-Key: <key>" \
  "http://<host>/api/v1/skills?search=weather"

# 按标签筛选
curl -H "X-API-Key: <key>" \
  "http://<host>/api/v1/skills?tag=api"
```

---

## 错误码说明

| HTTP 状态码 | 说明 |
|------------|------|
| 200 | 请求成功 |
| 201 | 资源创建成功 |
| 400 | 请求参数错误 |
| 401 | 未认证或 API Key 无效 |
| 403 | 权限不足 |
| 404 | 资源不存在 |
| 500 | 服务器内部错误 |

---

## 最佳实践

1. **妥善保存 API Key** - 创建后立即下载保存，平台不会再次展示完整密钥
2. **最小权限原则** - 为不同用途创建不同 Key，只授予必要权限
3. **版本检查** - 使用前先检查技能包版本，避免使用过期版本
4. **文件校验** - 下载后验证 `file_hash` (SHA256) 确保文件完整性
5. **错误处理** - 处理所有可能的错误响应，特别是 401 和 404

---

## 平台信息

- **版本**: v1.0.0
- **存储**: SQLite (本地文件系统)
- **文件限制**: ZIP 格式，最大 50MB
- **健康检查**: `GET /health`
