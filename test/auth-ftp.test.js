const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const DatabaseManager = require('../src/config/database');
const AuthController = require('../src/controllers/authController');
const FtpController = require('../src/controllers/ftpController');
const AuthMiddleware = require('../src/middleware/auth');

// 测试用的临时数据库路径
const TEST_DB_PATH = path.join(__dirname, 'test-auth-ftp.db');
const TEST_FTP_DIR = path.join(__dirname, 'test-ftp-files');

let app;
let dbManager;
let db;
let agent;

describe('用户认证和FTP服务测试', () => {
  beforeAll((done) => {
    // 清理测试环境
    if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
    if (fs.existsSync(TEST_FTP_DIR)) fs.rmSync(TEST_FTP_DIR, { recursive: true, force: true });
    fs.mkdirSync(TEST_FTP_DIR, { recursive: true });

    // 初始化数据库
    dbManager = new DatabaseManager(TEST_DB_PATH);
    db = dbManager.getDb();

    // 创建测试应用
    app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(cookieParser('test-cookie-secret'));

    // 设置路由
    const authController = new AuthController(db);
    const ftpController = new FtpController(db);
    const authMiddleware = new AuthMiddleware(db);

    app.use('/api/v1', authController.getRouter());
    app.use('/api/v1', authMiddleware.authenticate, ftpController.getRouter());

    // 健康检查
    app.get('/health', (req, res) => {
      res.json({ status: 'ok' });
    });

    // 创建 agent 用于保持 cookie 会话
    agent = request.agent(app);

    done();
  });

  afterAll((done) => {
    if (dbManager) dbManager.close();
    if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
    if (fs.existsSync(TEST_FTP_DIR)) fs.rmSync(TEST_FTP_DIR, { recursive: true, force: true });
    done();
  });

  describe('1. 用户注册', () => {
    it('应该成功注册新用户', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          username: 'testuser',
          email: 'test@example.com',
          password: 'password123'
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.username).toBe('testuser');
      expect(res.body.data.email).toBe('test@example.com');
    });

    it('应该拒绝重复的用户名', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          username: 'testuser',
          email: 'another@example.com',
          password: 'password123'
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('应该拒绝重复的邮箱', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          username: 'anotheruser',
          email: 'test@example.com',
          password: 'password123'
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('应该拒绝无效的用户名', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          username: 'ab',
          email: 'valid@example.com',
          password: 'password123'
        });

      expect(res.statusCode).toBe(400);
    });

    it('应该拒绝弱密码', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          username: 'validuser',
          email: 'valid2@example.com',
          password: '123'
        });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('2. 用户登录', () => {
    it('应该成功登录', async () => {
      const res = await agent
        .post('/api/v1/auth/login')
        .send({
          username: 'testuser',
          password: 'password123'
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.username).toBe('testuser');
    });

    it('应该拒绝错误的密码', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'testuser',
          password: 'wrongpassword'
        });

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('应该拒绝不存在的用户', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'nonexistent',
          password: 'password123'
        });

      expect(res.statusCode).toBe(401);
    });
  });

  describe('3. 会话管理', () => {
    it('应该能够获取当前用户信息', async () => {
      const res = await agent.get('/api/v1/auth/me');

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.username).toBe('testuser');
    });

    it('应该能够登出', async () => {
      const res = await agent.post('/api/v1/auth/logout');

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('登出后会话应该失效', async () => {
      const res = await agent.get('/api/v1/auth/me');

      expect(res.statusCode).toBe(401);
    });
  });

  describe('4. 修改密码', () => {
    it('应该能够登录并修改密码', async () => {
      // 先登录
      const loginRes = await agent
        .post('/api/v1/auth/login')
        .send({
          username: 'testuser',
          password: 'password123'
        });

      expect(loginRes.statusCode).toBe(200);

      // 修改密码
      const res = await agent
        .post('/api/v1/auth/change-password')
        .send({
          current_password: 'password123',
          new_password: 'newpassword456'
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('应该能够用新密码登录', async () => {
      const res = await agent
        .post('/api/v1/auth/login')
        .send({
          username: 'testuser',
          password: 'newpassword456'
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('5. FTP 文件服务 - 文件上传', () => {
    it('应该能够上传文件', async () => {
      const testFilePath = path.join(TEST_FTP_DIR, 'test-upload.txt');
      fs.writeFileSync(testFilePath, 'Hello, this is a test file!');

      const res = await agent
        .post('/api/v1/ftp/upload')
        .attach('file', testFilePath);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.filename).toBeDefined();

      fs.unlinkSync(testFilePath);
    });

    it('应该能够列出文件', async () => {
      const res = await agent.get('/api/v1/ftp/list');

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.files)).toBe(true);
    });
  });

  describe('6. FTP 文件服务 - 文件下载和删除', () => {
    let uploadedFilename;

    beforeAll(async () => {
      // 上传一个测试文件
      const testFilePath = path.join(TEST_FTP_DIR, 'download-test.txt');
      fs.writeFileSync(testFilePath, 'Download test content');

      const uploadRes = await agent
        .post('/api/v1/ftp/upload')
        .attach('file', testFilePath);

      uploadedFilename = uploadRes.body.data.filename;
      fs.unlinkSync(testFilePath);
    });

    it('应该能够下载文件', async () => {
      const res = await agent.get(`/api/v1/ftp/download/${uploadedFilename}`);

      expect(res.statusCode).toBe(200);
      expect(res.text).toBe('Download test content');
    });

    it('应该能够删除文件', async () => {
      const res = await agent.delete(`/api/v1/ftp/delete/${uploadedFilename}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('删除后文件应该不存在', async () => {
      const res = await agent.get(`/api/v1/ftp/download/${uploadedFilename}`);

      expect(res.statusCode).toBe(404);
    });
  });

  describe('7. FTP 文件服务 - 未授权访问', () => {
    it('应该拒绝未授权的 FTP 请求', async () => {
      const res = await request(app).get('/api/v1/ftp/list');

      expect(res.statusCode).toBe(401);
    });
  });

  describe('8. 健康检查', () => {
    it('应该返回健康状态', async () => {
      const res = await request(app).get('/health');
      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('ok');
    });
  });
});
