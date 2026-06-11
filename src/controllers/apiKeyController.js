const express = require('express');
const { ApiKey } = require('../models');
const AuthMiddleware = require('../middleware/auth');

const router = express.Router();

class ApiKeyController {
  constructor(db) {
    this.db = db;
    this.auth = new AuthMiddleware(db);
    
    // 绑定方法确保this上下文正确
    this.getApiKeys = this.getApiKeys.bind(this);
    this.createApiKey = this.createApiKey.bind(this);
    this.updateApiKey = this.updateApiKey.bind(this);
    this.deleteApiKey = this.deleteApiKey.bind(this);
    this.revokeApiKey = this.revokeApiKey.bind(this);
    
    this.setupRoutes();
  }

  setupRoutes() {
    // 所有API密钥管理都需要管理员权限
    router.get('/keys',
      this.auth.authenticate,
      this.auth.requirePermission('admin'),
      this.getApiKeys.bind(this)
    );

    router.post('/keys',
      this.auth.authenticate,
      this.auth.requirePermission('admin'),
      this.createApiKey.bind(this)
    );

    router.put('/keys/:id',
      this.auth.authenticate,
      this.auth.requirePermission('admin'),
      this.updateApiKey.bind(this)
    );

    router.delete('/keys/:id',
      this.auth.authenticate,
      this.auth.requirePermission('admin'),
      this.deleteApiKey.bind(this)
    );

    router.post('/keys/:id/revoke',
      this.auth.authenticate,
      this.auth.requirePermission('admin'),
      this.revokeApiKey.bind(this)
    );
  }

  // 获取所有API密钥
  getApiKeys(req, res) {
    try {
      const stmt = this.db.prepare(`
        SELECT id, key_value, description, permissions, active, created_at, revoked_at
        FROM api_keys
        ORDER BY created_at DESC
      `);
      const keys = stmt.all().map(key => {
        let permissions;
        try {
          permissions = JSON.parse(key.permissions);
        } catch (e) {
          // 如果权限是简单字符串，转换为数组
          permissions = key.permissions ? [key.permissions] : ['read'];
        }
        return {
          ...key,
          key_id: key.id,
          api_key: key.key_value,
          permissions: permissions
        };
      });

      res.json({
        success: true,
        data: keys
      });
    } catch (error) {
      console.error('获取API密钥错误:', error);
      res.status(500).json({
        success: false,
        error: '获取API密钥失败',
        message: error.message
      });
    }
  }

  // 创建新API密钥
  createApiKey(req, res) {
    try {
      const { description, permissions } = req.body;

      const key = new ApiKey({
        description: description || '新API密钥',
        permissions: permissions || ['read']
      });

      const validation = key.validate();
      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          error: '验证失败',
          message: validation.errors.join(', ')
        });
      }

      const stmt = this.db.prepare(`
        INSERT INTO api_keys (key_id, key_value, description, permissions, active, created_at, must_change)
        VALUES (?, ?, ?, ?, ?, datetime('now'), ?)
      `);

      const result = stmt.run(
        key.key_id,
        key.api_key,
        key.description,
        JSON.stringify(key.permissions),
        key.active ? 1 : 0,
        key.must_change ? 1 : 0
      );

      res.status(201).json({
        success: true,
        message: 'API密钥创建成功',
        data: {
          key_id: result.lastInsertRowid,
          api_key: key.api_key, // 只在创建时返回完整密钥
          description: key.description,
          permissions: key.permissions,
          created_at: new Date().toISOString()
        }
      });
    } catch (error) {
      console.error('创建API密钥错误:', error);
      res.status(500).json({
        success: false,
        error: '创建API密钥失败',
        message: error.message
      });
    }
  }

  // 更新API密钥
  updateApiKey(req, res) {
    try {
      const { id } = req.params;
      const { description, permissions, active } = req.body;

      // 检查密钥是否存在
      const checkStmt = this.db.prepare('SELECT * FROM api_keys WHERE id = ?');
      const existingKey = checkStmt.get(id);

      if (!existingKey) {
        return res.status(404).json({
          success: false,
          error: 'API密钥不存在'
        });
      }

      // 更新字段
      const updates = [];
      const params = [];

      if (description !== undefined) {
        updates.push('description = ?');
        params.push(description);
      }

      if (permissions !== undefined) {
        updates.push('permissions = ?');
        params.push(JSON.stringify(permissions));
      }

      if (active !== undefined) {
        updates.push('active = ?');
        params.push(active ? 1 : 0);
      }

      params.push(id);

      const updateStmt = this.db.prepare(`
        UPDATE api_keys SET ${updates.join(', ')} WHERE id = ?
      `);

      updateStmt.run(...params);

      res.json({
        success: true,
        message: 'API密钥更新成功'
      });
    } catch (error) {
      console.error('更新API密钥错误:', error);
      res.status(500).json({
        success: false,
        error: '更新API密钥失败',
        message: error.message
      });
    }
  }

  // 删除API密钥
  deleteApiKey(req, res) {
    try {
      const { id } = req.params;

      const stmt = this.db.prepare('DELETE FROM api_keys WHERE id = ?');
      const result = stmt.run(id);

      if (result.changes === 0) {
        return res.status(404).json({
          success: false,
          error: 'API密钥不存在'
        });
      }

      res.json({
        success: true,
        message: 'API密钥已删除'
      });
    } catch (error) {
      console.error('删除API密钥错误:', error);
      res.status(500).json({
        success: false,
        error: '删除API密钥失败',
        message: error.message
      });
    }
  }

  // 吊销API密钥 (软删除)
  revokeApiKey(req, res) {
    try {
      const { id } = req.params;

      const stmt = this.db.prepare(`
        UPDATE api_keys SET active = 0, revoked_at = datetime('now') WHERE id = ?
      `);

      const result = stmt.run(id);

      if (result.changes === 0) {
        return res.status(404).json({
          success: false,
          error: 'API密钥不存在'
        });
      }

      res.json({
        success: true,
        message: 'API密钥已吊销'
      });
    } catch (error) {
      console.error('吊销API密钥错误:', error);
      res.status(500).json({
        success: false,
        error: '吊销API密钥失败',
        message: error.message
      });
    }
  }

  getRouter() {
    return router;
  }
}

module.exports = ApiKeyController;
