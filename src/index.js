require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const path = require('path');
const rateLimit = require('express-rate-limit');
const prometheus = require('prom-client');

const DatabaseManager = require('./config/database');
const SkillService = require('./services/skillService');
const SkillController = require('./controllers/skillController');
const ApiKeyController = require('./controllers/apiKeyController');
const AuthController = require('./controllers/authController');
const FtpController = require('./controllers/ftpController');
const AiOptimizedController = require('./controllers/aiOptimizedController');
const SystemSettingsController = require('./controllers/systemSettingsController');
const DocCollaborationController = require('./controllers/docCollaborationController');
const HealthController = require('./controllers/healthController');
const DocController = require('./controllers/docController');
const StaticController = require('./controllers/staticController');
const AuthMiddleware = require('./middleware/auth');
const DocPermissionMiddleware = require('./middleware/docPermission');
const auditLog = require('./middleware/auditLog');
const AiUsageLogger = require('./middleware/aiUsageLogger');
const { errorHandler } = require('./utils/errors');
const swagger = require('./config/swagger');

const PROJECT_ROOT = path.join(__dirname, '..');

class App {
  constructor() {
    this.app = express();
    this.port = process.env.PORT || 3000;
    this.docsDir = path.join(PROJECT_ROOT, 'public', 'docs');
    this.ftpDir = path.join(PROJECT_ROOT, 'uploads', 'ftp');
    this.setupDatabase();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupStaticFiles();
    this.setupErrorHandling();
  }

  setupDatabase() {
    try {
      this.dbManager = new DatabaseManager();
      this.db = this.dbManager.getDb();
      console.log('数据库初始化成功');
    } catch (error) {
      console.error('数据库初始化失败:', error);
      process.exit(1);
    }
  }

  setupMiddleware() {
    this.app.set('trust proxy', 1);

    this.app.use(helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false
    }));

    const corsOrigin = process.env.CORS_ORIGIN;
    this.app.use(cors({
      origin: corsOrigin ? corsOrigin.split(',') : (process.env.NODE_ENV === 'production' ? undefined : '*'),
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-CSRF-Token'],
      credentials: true
    }));

    const cookieSecret = process.env.COOKIE_SECRET;
    if (!cookieSecret) {
      console.error('错误: 必须设置 COOKIE_SECRET 环境变量');
      process.exit(1);
    }
    this.app.use(cookieParser(cookieSecret));

    this.app.use(express.json({ limit: '50mb' }));
    this.app.use(express.urlencoded({ extended: true }));
    this.app.use(morgan('combined'));
    this.app.use(auditLog);

    const limiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 1000,
      message: {
        error: '请求过于频繁',
        message: '请稍后再试'
      }
    });
    this.app.use('/api/', limiter);

    const loginLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      message: {
        error: '登录尝试过于频繁',
        message: '请稍后再试'
      }
    });
    this.app.use('/api/v1/auth/login', loginLimiter);
  }

  setupRoutes() {
    const authMiddleware = new AuthMiddleware(this.db);
    const docPermissionMiddleware = new DocPermissionMiddleware(this.db);
    const skillService = new SkillService(this.db, path.join(PROJECT_ROOT, 'uploads'));

    // 认证控制器
    const authController = new AuthController(this.db);
    this.app.use('/api/v1', authController.getRouter());

    // 技能包控制器
    const skillController = new SkillController(this.db, {
      uploadDir: path.join(PROJECT_ROOT, 'uploads')
    });
    this.app.use('/api/v1', skillController.getRouter());

    // API 密钥控制器
    const apiKeyController = new ApiKeyController(this.db);
    this.app.use('/api/v1', apiKeyController.getRouter());

    // FTP 文件服务控制器
    const ftpController = new FtpController(this.db);
    this.app.use('/api/v1', 
      authMiddleware.authenticate,
      ftpController.getRouter()
    );

    // AI优化API控制器
    const aiOptimizedController = new AiOptimizedController(this.db, skillService);
    const aiUsageLogger = new AiUsageLogger(this.db);
    this.app.use('/api/v1/ai', 
      authMiddleware.authenticate,
      aiUsageLogger.middleware(),
      aiOptimizedController.getRouter()
    );

    // 系统设置控制器
    const systemSettingsController = new SystemSettingsController(this.db);
    this.app.use('/api/v1', 
      authMiddleware.authenticate,
      systemSettingsController.getRouter()
    );

    // 文档管理控制器
    const docController = new DocController(this.db, this.docsDir);
    this.app.use('/api/v1', 
      authMiddleware.authenticate,
      docPermissionMiddleware.checkDocPermission('read'),
      docController.getRouter()
    );

    // 文档协作控制器
    const docCollaborationController = new DocCollaborationController(this.db);
    this.app.use('/api/v1', 
      authMiddleware.authenticate,
      docCollaborationController.getRouter()
    );

    // 健康检查控制器
    const healthController = new HealthController(this.db, this.ftpDir);
    this.app.use('/', healthController.getRouter());

    // Prometheus 指标端点
    this.app.get('/metrics', async (req, res) => {
      try {
        const metrics = await prometheus.register.metrics();
        res.set('Content-Type', prometheus.register.contentType);
        res.end(metrics);
      } catch (error) {
        res.status(500).end(error.message);
      }
    });

    // API 文档
    this.app.use('/api-docs', swagger.serve, swagger.setup);
  }

  setupStaticFiles() {
    // 静态文件服务
    this.app.use(express.static(path.join(PROJECT_ROOT, 'public')));
    
    // 特定页面路由
    const staticController = new StaticController(this.db, this.docsDir);
    this.app.use('/', staticController.getRouter());

    // 上传文件目录
    this.app.use('/uploads', express.static(path.join(PROJECT_ROOT, 'uploads')));

    // 404处理
    this.app.use((req, res, next) => {
      res.status(404).json({
        success: false,
        error: 'RESOURCE_NOT_FOUND',
        message: '请求的资源不存在',
        timestamp: new Date().toISOString()
      });
    });
  }

  setupErrorHandling() {
    this.app.use(errorHandler);
  }

  start() {
    this.app.listen(this.port, () => {
      console.log('技能平台服务已启动');
      console.log(`访问地址: http://localhost:${this.port}`);
      console.log(`登录页面: http://localhost:${this.port}/login`);
      console.log(`API文档: http://localhost:${this.port}/api/v1`);
    });
  }

  shutdown() {
    console.log('正在关闭服务...');
    if (this.dbManager) {
      this.dbManager.close();
    }
    process.exit(0);
  }
}

// 启动应用
const app = new App();
app.start();

module.exports = app;