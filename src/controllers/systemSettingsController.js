const express = require('express');

class SystemSettingsController {
  constructor(db) {
    this.db = db;
    this.router = express.Router();
    this.setupRoutes();
  }

  setupRoutes() {
    // 获取系统设置（需要管理员权限）
    this.router.get('/settings', this.authenticateAdmin, this.getSettings.bind(this));
    
    // 更新系统设置（需要管理员权限）
    this.router.put('/settings', this.authenticateAdmin, this.updateSettings.bind(this));
    
    // 检查注册状态（公开访问）
    this.router.get('/settings/registration-status', this.getRegistrationStatus.bind(this));
  }

  // 管理员认证中间件
  authenticateAdmin(req, res, next) {
    // 会话认证用户
    if (req.user && req.user.is_admin) {
      return next();
    }
    // API Key 认证用户
    if (req.apiKey && req.apiKey.permissions.includes('admin')) {
      return next();
    }
    return res.status(403).json({
      success: false,
      error: '需要管理员权限'
    });
  }

  // 获取系统设置
  async getSettings(req, res) {
    try {
      const settings = this.db.prepare('SELECT * FROM system_settings WHERE id = 1').get();
      
      if (!settings) {
        return res.status(404).json({
          success: false,
          error: '系统设置未找到'
        });
      }

      res.json({
        success: true,
        data: settings
      });
    } catch (error) {
      console.error('获取系统设置错误:', error);
      res.status(500).json({
        success: false,
        error: '获取系统设置失败',
        message: error.message
      });
    }
  }

  // 更新系统设置
  async updateSettings(req, res) {
    try {
      const { 
        allow_registration,
        password_min_length,
        password_require_uppercase,
        password_require_numbers,
        password_require_special
      } = req.body;

      // 验证输入
      if (allow_registration !== undefined && typeof allow_registration !== 'boolean') {
        return res.status(400).json({
          success: false,
          error: 'allow_registration 必须是布尔值'
        });
      }

      if (password_min_length !== undefined && (typeof password_min_length !== 'number' || password_min_length < 6)) {
        return res.status(400).json({
          success: false,
          error: 'password_min_length 必须是不小于6的数字'
        });
      }

      // 构建更新语句
      const updates = [];
      const values = [];
      
      if (allow_registration !== undefined) {
        updates.push('allow_registration = ?');
        values.push(allow_registration ? 1 : 0);
      }
      
      if (password_min_length !== undefined) {
        updates.push('password_min_length = ?');
        values.push(password_min_length);
      }
      
      if (password_require_uppercase !== undefined) {
        updates.push('password_require_uppercase = ?');
        values.push(password_require_uppercase ? 1 : 0);
      }
      
      if (password_require_numbers !== undefined) {
        updates.push('password_require_numbers = ?');
        values.push(password_require_numbers ? 1 : 0);
      }
      
      if (password_require_special !== undefined) {
        updates.push('password_require_special = ?');
        values.push(password_require_special ? 1 : 0);
      }
      
      if (updates.length === 0) {
        return res.status(400).json({
          success: false,
          error: '没有提供要更新的字段'
        });
      }

      // 添加 updated_at
      updates.push('updated_at = datetime("now")');
      
      const stmt = this.db.prepare(`
        UPDATE system_settings 
        SET ${updates.join(', ')}
        WHERE id = 1
      `);

      stmt.run(...values);

      res.json({
        success: true,
        message: '系统设置更新成功'
      });
    } catch (error) {
      console.error('更新系统设置错误:', error);
      res.status(500).json({
        success: false,
        error: '更新系统设置失败',
        message: error.message
      });
    }
  }

  // 获取注册状态
  async getRegistrationStatus(req, res) {
    try {
      const settings = this.db.prepare('SELECT allow_registration FROM system_settings WHERE id = 1').get();
      
      res.json({
        success: true,
        data: {
          allow_registration: settings ? !!settings.allow_registration : true
        }
      });
    } catch (error) {
      console.error('获取注册状态错误:', error);
      res.status(500).json({
        success: false,
        error: '获取注册状态失败',
        message: error.message
      });
    }
  }

  getRouter() {
    return this.router;
  }
}

module.exports = SystemSettingsController;