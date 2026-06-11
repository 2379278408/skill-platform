# SkillHub 技能管理平台开发文档（更新版）

## 1. 项目概述

SkillHub 是一个自托管的 AI 技能包管理平台，提供技能包的上传、存储、版本管理和 API 访问控制功能。平台包含完整的 Web 管理界面和 RESTful API，支持通过 ZIP 文件或 URL 导入技能包，并提供文档管理功能。

### 1.1 核心功能
- **用户认证系统**：登录/注册、会话管理、密码重置
- **技能包管理**：CRUD 操作、版本控制、ZIP/URL 上传
- **API 密钥管理**：权限分级（read/write/delete/admin）、密钥生命周期管理
- **文档管理**：Markdown 文档创建、编辑、预览、版本历史和存储
- **FTP 类文件服务**：AI 客户端专用的文件上传/下载/拉取接口
- **企业级 UI**：专业管理后台界面，无 AI 风格设计

### 1.2 技术栈
- **后端**：Node.js + Express
- **数据库**：SQLite (better-sqlite3)
- **前端**：原生 HTML/CSS/JavaScript
- **部署**：Docker Compose

## 2. 系统架构

### 2.1 目录结构
```
skill-platform/
├── src/
│   ├── config/          # 配置文件
│   │   └── database.js  # 数据库管理
│   ├── controllers/     # 控制器
│   │   ├── authController.js     # 认证控制器
│   │   ├── skillController.js    # 技能包控制器
│   │   ├── apiKeyController.js   # API 密钥控制器
│   │   └── ftpController.js      # FTP 类文件服务控制器
│   ├── middleware/      # 中间件
│   │   ├── auth.js              # 认证中间件
│   │   ├── docPermission.js     # 文档权限中间件
│   │   └── session.js           # 会话中间件
│   ├── models/          # 数据模型
│   │   └── index.js             # 用户/会话模型
│   ├── services/        # 业务服务
│   │   └── skillService.js
│   ├── migrations/      # 数据库迁移
│   │   └── 001_add_key_security_fields.js
│   └── index.js         # 应用入口
├── public/              # 静态资源
│   ├── css/             # 样式文件
│   ├── js/              # JavaScript 文件
│   ├── docs/            # 文档存储目录
│   └── index.html       # 主页面
├── uploads/             # 上传文件存储
├── data/                # 数据库文件
├── logs/                # 日志文件
├── docker-compose.yml   # Docker 部署配置
└── package.json         # 依赖管理
```

### 2.2 数据流
```
客户端请求 → Express 路由 → 中间件验证 → 控制器 → 服务层 → SQLite/文件系统 → 响应
```

## 3. API 规范

### 3.1 认证机制
所有需要认证的 API 请求必须包含有效的会话 Cookie 或 `X-API-Key` Header。

### 3.2 用户认证 API (`/api/v1/auth`)
- **POST /api/v1/auth/register** - 用户注册
- **POST /api/v1/auth/login** - 用户登录
- **POST /api/v1/auth/logout** - 用户登出
- **GET /api/v1/auth/me** - 获取当前用户信息
- **POST /api/v1/auth/change-password** - 修改密码
- **POST /api/v1/auth/reset-password** - 重置密码（邮箱验证）

### 3.3 技能包 API (`/api/v1/skills`)
- **GET /api/v1/skills** - 获取技能包列表
- **POST /api/v1/skills/upload** - 上传 ZIP 文件
- **POST /api/v1/skills/from-url** - 从 URL 导入
- **GET /api/v1/skills/{name}/{version}/download** - 下载技能包
- **DELETE /api/v1/skills/{id}** - 删除技能包

### 3.4 API 密钥 API (`/api/v1/api-keys`)
- **GET /api/v1/api-keys** - 获取密钥列表
- **POST /api/v1/api-keys** - 创建新密钥
- **DELETE /api/v1/api-keys/{id}** - 撤销密钥
- **GET /api/v1/api-keys/me** - 获取当前密钥信息

### 3.5 文档 API (`/api/v1/docs`)
- **GET /api/v1/docs** - 获取文档列表
- **GET /api/v1/docs/{id}** - 获取单个文档
- **PUT /api/v1/docs/{id}** - 创建/更新文档
- **DELETE /api/v1/docs/{id}** - 删除文档
- **GET /api/v1/docs/{id}/versions** - 获取文档版本历史
- **POST /api/v1/docs/{id}/versions/{versionId}/rollback** - 回滚到指定版本

### 3.6 FTP 类文件服务 API (`/api/v1/ftp`)
- **GET /api/v1/ftp/list** - 列出文件
- **POST /api/v1/ftp/upload** - 上传文件
- **GET /api/v1/ftp/download/{filename}** - 下载文件
- **DELETE /api/v1/ftp/delete/{filename}** - 删除文件
- **POST /api/v1/ftp/sync** - 同步远程文件

### 3.7 健康检查
- **GET /health** - 服务健康状态

## 4. 数据库设计

### 4.1 users 表
```sql
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP
);
```

### 4.2 sessions 表
```sql
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);
```

### 4.3 skills 表
```sql
CREATE TABLE IF NOT EXISTS skills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    version TEXT NOT NULL,
    author TEXT,
    description TEXT,
    tags TEXT,
    file_path TEXT NOT NULL,
    file_hash TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 4.4 api_keys 表
```sql
CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key_value TEXT UNIQUE NOT NULL,
    permissions TEXT NOT NULL DEFAULT 'read',
    description TEXT,
    must_change BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    revoked_at TIMESTAMP
);
```

### 4.5 doc_versions 表
```sql
CREATE TABLE IF NOT EXISTS doc_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    FOREIGN KEY (created_by) REFERENCES users(id)
);
```

## 5. 安全考虑

### 5.1 认证安全
- 密码使用 bcrypt 加密存储
- 会话使用安全 Cookie（HttpOnly + Secure）
- 登录失败次数限制（防止暴力破解）
- CSRF 保护

### 5.2 API 安全
- API 密钥权限分级
- 速率限制（1000 请求/15分钟）
- 输入验证和清理
- 文件上传类型和大小限制

### 5.3 数据安全
- 敏感数据不记录在日志中
- 数据库定期备份
- 文件系统权限控制

## 6. 部署指南

### 6.1 环境变量
| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| PORT | 3000 | 服务端口 |
| NODE_ENV | production | 环境模式 |
| SESSION_SECRET | auto-generated | 会话密钥 |
| CORS_ORIGIN | * | CORS 允许的源 |
| UPLOAD_MAX_SIZE | 50mb | 上传文件大小限制 |
| MAX_LOGIN_ATTEMPTS | 5 | 最大登录尝试次数 |
| LOGIN_LOCKOUT_TIME | 900000 | 登录锁定时间（毫秒）|

### 6.2 Docker 部署
```bash
# 构建镜像
docker build -t skill-platform .

# 启动服务
docker-compose up -d
```

### 6.3 目录映射
- `/app/data` → 本地 `data/` 目录
- `/app/uploads` → 本地 `uploads/` 目录  
- `/app/logs` → 本地 `logs/` 目录

## 7. 扩展点

### 7.1 存储后端扩展
当前使用本地文件系统存储，可通过实现以下接口支持云存储：
- `uploadFile(buffer, filename)`
- `downloadFile(filename)`  
- `deleteFile(filename)`

### 7.2 通知系统
可扩展 webhook 通知，在以下事件触发：
- 新用户注册
- 新技能包上传
- 技能包删除
- API 密钥创建/撤销

### 7.3 AI 集成
- 自动技能包分类
- 文档内容智能摘要
- 代码质量分析

## 8. 测试策略

### 8.1 端到端测试
包含以下测试用例：
1. 用户注册和登录
2. 服务健康检查
3. 前端页面加载
4. ZIP 上传和解析
5. 技能包列表获取
6. 技能包下载
7. API 密钥创建
8. 未授权访问拒绝
9. FTP 文件操作
10. 文档版本管理

### 8.2 运行测试
```bash
npm test
```

## 9. 维护指南

### 9.1 日志管理
- 访问日志：`logs/access.log`
- 错误日志：控制台输出
- 轮转策略：建议使用 logrotate

### 9.2 备份策略
定期备份以下目录：
- `data/skills.db` - 数据库文件
- `uploads/` - 上传的技能包
- `public/docs/` - 文档文件

### 9.3 升级流程
1. 停止当前服务
2. 备份数据目录
3. 更新代码
4. 运行数据库迁移
5. 启动新版本服务

## 10. 故障排除

### 10.1 常见问题
**Q: 无法注册新用户**
- 检查用户名/邮箱是否已存在
- 验证密码复杂度要求

**Q: 登录后立即登出**
- 检查 Cookie 设置（Secure/HttpOnly）
- 验证会话存储是否正常

**Q: FTP 文件上传失败**
- 检查 uploads 目录写权限
- 验证文件大小限制

### 10.2 调试命令
```bash
# 查看服务日志
docker-compose logs skill-platform

# 进入容器调试
docker-compose exec skill-platform sh

# 数据库查询
sqlite3 data/skills.db "SELECT * FROM users;"
```