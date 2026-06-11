# 技能管理平台

自托管的技能包管理平台，专为AI代理设计，支持技能上传、管理、API访问和直接下载。

## 特性

- 📦 **技能包管理** - 上传、查看、搜索、删除技能包
- 🔑 **API密钥管理** - 创建、吊销、权限控制
- ⬆️ **多种上传方式** - ZIP文件上传、URL导入
- ⬇️ **直接下载** - 生成永久性下载URL
- 🎨 **精美UI** - 现代化管理界面
- 🐳 **一键部署** - Docker Compose解压即用

## 快速开始

### Docker部署 (推荐)

```bash
# 1. 解压项目文件
unzip skill-platform.zip
cd skill-platform

# 2. 运行部署脚本
chmod +x deploy.sh
./deploy.sh

# 3. 访问服务
浏览器打开: http://localhost:3000
```

### 手动部署

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp .env.example .env

# 3. 启动服务
npm start
```

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| PORT | 服务端口 | 3000 |
| NODE_ENV | 运行环境 | production |
| CORS_ORIGIN | 允许的CORS来源 | * |
| DB_PATH | 数据库路径 | data/skills.db |

## API使用

### 获取技能列表

```bash
curl -H "X-API-Key: your-api-key" http://localhost:3000/api/v1/skills
```

### 上传技能包

```bash
curl -X POST \
  -H "X-API-Key: your-api-key" \
  -F "file=@skill.zip" \
  http://localhost:3000/api/v1/upload
```

### 从URL导入

```bash
curl -X POST \
  -H "X-API-Key: your-api-key" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com/skill.zip"}' \
  http://localhost:3000/api/v1/upload-url
```

## 默认管理员密钥

```
sk_admin_default_key_change_me
```

**重要**: 首次登录后请立即修改此密钥!

## 项目结构

```
skill-platform/
├── src/                    # 后端源代码
│   ├── config/             # 配置文件
│   ├── controllers/        # 控制器
│   ├── middleware/         # 中间件
│   ├── models/             # 数据模型
│   └── services/           # 服务层
├── public/                 # 前端静态文件
│   ├── css/                # 样式文件
│   ├── js/                 # JavaScript
│   └── index.html          # 管理界面
├── data/                   # 数据库文件
├── uploads/                # 上传文件
├── logs/                   # 日志文件
├── Dockerfile              # Docker配置
├── docker-compose.yml      # Docker Compose配置
├── deploy.sh               # 部署脚本
└── package.json            # 项目配置
```

## 安全建议

1. **强制设置COOKIE_SECRET**: 首次部署必须在`.env`中设置强随机的`COOKIE_SECRET`
2. **修改默认管理员API密钥**: 首次登录后立即创建新的API密钥并删除默认密钥
3. **配置CORS来源**: 生产环境应明确设置`CORS_ORIGIN`，避免使用通配符
4. **生产环境配置HTTPS**: 使用反向代理（如Nginx）配置SSL/TLS
5. **限制文件上传类型**: 系统已内置安全的文件类型白名单
6. **定期备份数据库**: 使用`npm run backup`命令定期备份
7. **监控API使用日志**: 启用审计日志监控异常访问模式
8. **保持依赖更新**: 定期运行`npm audit`检查安全漏洞

## 许可证

MIT License
