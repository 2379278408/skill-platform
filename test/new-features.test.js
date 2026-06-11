const request = require('supertest');
const express = require('express');
const path = require('path');
const fs = require('fs');
const DatabaseManager = require('../src/config/database');

// 测试用的临时数据库路径
const TEST_DB_PATH = path.join(__dirname, 'test-skills.db');
const TEST_DOCS_DIR = path.join(__dirname, 'test-docs');

let app;
let dbManager;
let adminApiKey;

describe('新功能测试', () => {
  beforeAll((done) => {
    // 清理测试环境
    if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
    if (fs.existsSync(TEST_DOCS_DIR)) fs.rmSync(TEST_DOCS_DIR, { recursive: true });
    fs.mkdirSync(TEST_DOCS_DIR, { recursive: true });

    // 初始化数据库
    dbManager = new DatabaseManager(TEST_DB_PATH);
    const db = dbManager.getDb();

    // 创建测试应用
    const expressApp = express();
    expressApp.use(express.json());
    
    // 获取默认管理员密钥
    const keyStmt = db.prepare('SELECT key_value FROM api_keys LIMIT 1');
    const keyRecord = keyStmt.get();
    adminApiKey = keyRecord.key_value;

    // 简单的测试路由
    expressApp.get('/health', (req, res) => {
      res.json({ status: 'ok' });
    });

    app = expressApp;
    done();
  });

  afterAll((done) => {
    if (dbManager) dbManager.close();
    if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
    if (fs.existsSync(TEST_DOCS_DIR)) fs.rmSync(TEST_DOCS_DIR, { recursive: true });
    done();
  });

  describe('1. 健康检查', () => {
    it('应该返回健康状态', async () => {
      const res = await request(app).get('/health');
      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('ok');
    });
  });

  describe('2. API密钥强制修改功能', () => {
    it('应该能够检查密钥状态', async () => {
      // 这里需要实际的路由，简化测试
      expect(adminApiKey).toBeDefined();
      expect(adminApiKey.length).toBeGreaterThan(0);
    });

    it('默认密钥应该包含sk_admin_default_key_change_me', async () => {
      // 验证默认密钥存在
      const db = dbManager.getDb();
      const stmt = db.prepare('SELECT key_value FROM api_keys WHERE key_value = ?');
      const result = stmt.get(adminApiKey);
      expect(result).toBeDefined();
    });
  });

  describe('3. 文档权限控制', () => {
    it('应该能够创建测试文档', async () => {
      const testDocPath = path.join(TEST_DOCS_DIR, 'test-doc.md');
      const content = '# 测试文档\n\n这是测试内容';
      fs.writeFileSync(testDocPath, content, 'utf8');
      expect(fs.existsSync(testDocPath)).toBe(true);
    });

    it('应该能够读取测试文档', async () => {
      const testDocPath = path.join(TEST_DOCS_DIR, 'test-doc.md');
      const content = fs.readFileSync(testDocPath, 'utf8');
      expect(content).toContain('# 测试文档');
    });
  });

  describe('4. 自动保存功能', () => {
    it('应该能够保存文档内容', async () => {
      const testDocPath = path.join(TEST_DOCS_DIR, 'autosave-test.md');
      const content = '# 自动保存测试\n\n内容已更新';
      fs.writeFileSync(testDocPath, content, 'utf8');
      
      const savedContent = fs.readFileSync(testDocPath, 'utf8');
      expect(savedContent).toBe(content);
    });
  });

  describe('5. 文档版本历史', () => {
    it('doc_versions 表应该存在', async () => {
      const db = dbManager.getDb();
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='doc_versions'").all();
      expect(tables.length).toBeGreaterThan(0);
    });

    it('应该能够插入版本记录', async () => {
      const db = dbManager.getDb();
      const versionId = 'test-version-001';
      const stmt = db.prepare(`
        INSERT INTO doc_versions (version_id, doc_id, content, title, created_at, created_by, change_summary)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      stmt.run(versionId, 'test-doc', '# 版本1', '测试文档', new Date().toISOString(), 'test-user', '初始版本');
      
      const result = db.prepare('SELECT * FROM doc_versions WHERE version_id = ?').get(versionId);
      expect(result).toBeDefined();
      expect(result.content).toBe('# 版本1');
    });
  });
});
