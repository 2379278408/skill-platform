/**
 * @swagger
 * tags:
 *   name: Authentication
 *   description: 用户认证相关接口
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const emailService = require('../services/emailService');

class AuthController {
  constructor(db) {
    this.db = db;
    this.router = express.Router();
    this.lockoutTime = parseInt(process.env.LOGIN_LOCKOUT_TIME) || 15 * 60 * 1000;
    this.sessionExpiry = 24 * 60 * 60 * 1000;

    this.setupRoutes();
  }

  getMaxLoginAttempts() {
    try {
      const settings = this.db.prepare('SELECT max_login_attempts FROM system_settings WHERE id = 1').get();
      return settings?.max_login_attempts || parseInt(process.env.MAX_LOGIN_ATTEMPTS) || 5;
    } catch (e) {
      return parseInt(process.env.MAX_LOGIN_ATTEMPTS) || 5;
    }
  }

  setupRoutes() {
    // 公开路由
    this.router.post('/auth/register', this.register.bind(this));
    this.router.post('/auth/login', this.login.bind(this));
    this.router.post('/auth/reset-password', this.requestPasswordReset.bind(this));
    this.router.post('/auth/reset-password/confirm', this.confirmPasswordReset.bind(this));

    // 需要认证的路由
    this.router.post('/auth/logout', this.authenticateMiddleware(), this.logout.bind(this));
    this.router.get('/auth/me', this.authenticateMiddleware(), this.getMe.bind(this));
    this.router.put('/auth/me', this.authenticateMiddleware(), this.updateProfile.bind(this));
    this.router.post('/auth/change-password', this.authenticateMiddleware(), this.changePassword.bind(this));
  }

  // 认证中间件工厂方法
  authenticateMiddleware() {
    return (req, res, next) => {
      const AuthMiddlewareClass = require('../middleware/auth');
      const authMiddleware = new AuthMiddlewareClass(this.db);
      return authMiddleware.authenticate(req, res, next);
    };
  }

  /**
   * @swagger
   * /auth/register:
   *   post:
   *     summary: 用户注册
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - username
   *               - email
   *               - password
   *             properties:
   *               username:
   *                 type: string
   *                 description: 用户名（3-30字符，字母数字下划线）
   *               email:
   *                 type: string
   *                 format: email
   *                 description: 邮箱地址
   *               password:
   *                 type: string
   *                 format: password
   *                 description: 密码（最少6字符）
   *     responses:
   *       201:
   *         description: 注册成功
   *       400:
   *         description: 输入验证失败
   *       403:
   *         description: 注册功能已关闭
   *       409:
   *         description: 用户名或邮箱已存在
   */
  // 用户注册
  async register(req, res) {
    try {
      const { username, email, password } = req.body;

      // 检查是否允许注册
      const registrationCheck = this.checkRegistrationAllowed();
      if (!registrationCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: registrationCheck.error
        });
      }

      // 验证输入
      const validation = this.validateRegistrationInput(username, email, password);
      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          error: validation.error
        });
      }

      // 检查用户是否已存在
      const existenceCheck = this.checkUserExists(username, email);
      if (existenceCheck.exists) {
        return res.status(409).json({
          success: false,
          error: existenceCheck.error
        });
      }

      // 创建用户
      const user = await this.createUser(username, email, password);

      res.status(201).json({
        success: true,
        message: '用户注册成功',
        data: user
      });
    } catch (error) {
      console.error('用户注册错误:', error);
      res.status(500).json({
        success: false,
        error: '注册失败',
        message: error.message
      });
    }
  }

  checkRegistrationAllowed() {
    const settings = this.db.prepare('SELECT allow_registration FROM system_settings WHERE id = 1').get();
    if (!settings || !settings.allow_registration) {
      return { allowed: false, error: '注册功能已关闭' };
    }
    return { allowed: true };
  }

  validateRegistrationInput(username, email, password) {
    if (!username || !email || !password) {
      return { valid: false, error: '用户名、邮箱和密码不能为空' };
    }

    if (username.length < 3 || username.length > 30) {
      return { valid: false, error: '用户名长度必须在3-30个字符之间' };
    }

    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      return { valid: false, error: '用户名只能包含字母、数字和下划线' };
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return { valid: false, error: '邮箱格式不正确' };
    }

    const passwordSettings = this.db.prepare('SELECT password_min_length FROM system_settings WHERE id = 1').get();
    const minPasswordLength = passwordSettings?.password_min_length || 6;
    
    if (password.length < minPasswordLength) {
      return { valid: false, error: `密码长度不能少于${minPasswordLength}个字符` };
    }

    return { valid: true };
  }

  checkUserExists(username, email) {
    const existingUser = this.db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
    if (existingUser) {
      return { exists: true, error: '用户名或邮箱已存在' };
    }
    return { exists: false };
  }

  async createUser(username, email, password) {
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    const stmt = this.db.prepare(`
      INSERT INTO users (username, email, password_hash, created_at, is_admin)
      VALUES (?, ?, ?, datetime('now'), 0)
    `);

    const result = stmt.run(username, email, passwordHash);

    return {
      id: result.lastInsertRowid,
      username,
      email,
      is_admin: false
    };
  }

  /**
   * @swagger
   * /auth/login:
   *   post:
   *     summary: 用户登录
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - username
   *               - password
   *             properties:
   *               username:
   *                 type: string
   *                 description: 用户名或邮箱
   *               password:
   *                 type: string
   *                 format: password
   *                 description: 密码
   *     responses:
   *       200:
   *         description: 登录成功
   *       400:
   *         description: 输入验证失败
   *       401:
   *         description: 认证失败
   *       429:
   *         description: 登录尝试过于频繁
   */
  // 用户登录
  async login(req, res) {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({
          success: false,
          error: '用户名和密码不能为空'
        });
      }

      // 检查 IP 登录尝试次数 (防止暴力破解)
      const ip = req.ip || req.connection.remoteAddress;
      const recentAttempts = this.db.prepare(`
        SELECT COUNT(*) as count FROM login_attempts 
        WHERE ip_address = ? AND attempted_at > datetime('now', '-15 minutes')
      `).get(ip);

      if (recentAttempts.count >= this.getMaxLoginAttempts()) {
        return res.status(429).json({
          success: false,
          error: '登录尝试次数过多，请15分钟后再试'
        });
      }

      // 查找用户
      const user = this.db.prepare('SELECT * FROM users WHERE username = ? OR email = ?').get(username, username);

      if (!user) {
        // 记录失败尝试
        this.db.prepare(`
          INSERT INTO login_attempts (ip_address, username, attempted_at)
          VALUES (?, ?, datetime('now'))
        `).run(ip, username);

        return res.status(401).json({
          success: false,
          error: '用户名或密码错误'
        });
      }

      // 检查账户是否被锁定
      if (user.locked_until) {
        const lockExpiry = new Date(user.locked_until);
        if (new Date() < lockExpiry) {
          return res.status(423).json({
            success: false,
            error: '账户已被锁定，请稍后再试',
            locked_until: user.locked_until
          });
        } else {
          // 锁定已过期，清除锁定状态
          this.db.prepare('UPDATE users SET locked_until = NULL, login_attempts = 0 WHERE id = ?').run(user.id);
        }
      }

      // 验证密码
      const validPassword = await bcrypt.compare(password, user.password_hash);

      if (!validPassword) {
        // 更新登录失败次数
        const newAttempts = user.login_attempts + 1;
        const updates = { login_attempts: newAttempts };

        if (newAttempts >= this.getMaxLoginAttempts()) {
          // 锁定账户
          const lockUntil = new Date(Date.now() + this.lockoutTime).toISOString();
          updates.locked_until = lockUntil;
        }

        this.db.prepare(`
          UPDATE users SET login_attempts = ?, locked_until = ? WHERE id = ?
        `).run(updates.login_attempts, updates.locked_until || null, user.id);

        // 记录失败尝试
        this.db.prepare(`
          INSERT INTO login_attempts (ip_address, username, attempted_at)
          VALUES (?, ?, datetime('now'))
        `).run(ip, username);

        return res.status(401).json({
          success: false,
          error: '用户名或密码错误',
          attempts_remaining: this.getMaxLoginAttempts() - newAttempts
        });
      }

      // 登录成功 - 清除失败记录
      this.db.prepare(`
        UPDATE users SET last_login = datetime('now'), login_attempts = 0, locked_until = NULL WHERE id = ?
      `).run(user.id);

      this.db.prepare(`
        DELETE FROM login_attempts WHERE ip_address = ? AND username = ?
      `).run(ip, username);

      // 创建会话
      const sessionId = uuidv4();
      const expiresAt = new Date(Date.now() + this.sessionExpiry).toISOString();

      this.db.prepare(`
        INSERT INTO sessions (id, user_id, expires_at, created_at)
        VALUES (?, ?, ?, datetime('now'))
      `).run(sessionId, user.id, expiresAt);

      // 设置安全的 Cookie
      res.cookie('session_id', sessionId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        maxAge: this.sessionExpiry,
        path: '/'
      });

      res.json({
        success: true,
        message: '登录成功',
        data: {
          id: user.id,
          username: user.username,
          email: user.email,
          last_login: user.last_login
        }
      });
    } catch (error) {
      console.error('用户登录错误:', error);
      res.status(500).json({
        success: false,
        error: '登录失败',
        message: error.message
      });
    }
  }

  // 用户登出
  async logout(req, res) {
    try {
      const sessionId = req.cookies?.session_id || req.headers['x-session-id'];

      if (sessionId) {
        this.db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
      }

      res.clearCookie('session_id', { path: '/' });

      res.json({
        success: true,
        message: '登出成功'
      });
    } catch (error) {
      console.error('登出错误:', error);
      res.status(500).json({
        success: false,
        error: '登出失败',
        message: error.message
      });
    }
  }

  // 获取当前用户信息
  async getMe(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: '未登录'
        });
      }

      res.json({
        success: true,
        data: {
          id: req.user.id,
          username: req.user.username,
          email: req.user.email,
          last_login: req.user.last_login
        }
      });
    } catch (error) {
      console.error('获取用户信息错误:', error);
      res.status(500).json({
        success: false,
        error: '获取用户信息失败',
        message: error.message
      });
    }
  }

  // 修改密码
  async changePassword(req, res) {
    try {
      const { current_password, new_password } = req.body;

      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: '未登录'
        });
      }

      if (!current_password || !new_password) {
        return res.status(400).json({
          success: false,
          error: '当前密码和新密码不能为空'
        });
      }

      // 获取密码策略设置
      const passwordSettings = this.db.prepare('SELECT password_min_length FROM system_settings WHERE id = 1').get();
      const minPasswordLength = passwordSettings?.password_min_length || 6;

      if (new_password.length < minPasswordLength) {
        return res.status(400).json({
          success: false,
          error: `新密码长度不能少于${minPasswordLength}个字符`
        });
      }

      // 验证当前密码
      const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      const validPassword = await bcrypt.compare(current_password, user.password_hash);

      if (!validPassword) {
        return res.status(401).json({
          success: false,
          error: '当前密码错误'
        });
      }

      // 更新密码
      const saltRounds = 12;
      const newPasswordHash = await bcrypt.hash(new_password, saltRounds);

      this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newPasswordHash, user.id);

      res.json({
        success: true,
        message: '密码修改成功'
      });
    } catch (error) {
      console.error('修改密码错误:', error);
      res.status(500).json({
        success: false,
        error: '修改密码失败',
        message: error.message
      });
    }
  }

  // 更新用户资料
  async updateProfile(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: '未登录'
        });
      }

      const { email } = req.body;

      if (!email) {
        return res.status(400).json({
          success: false,
          error: '邮箱不能为空'
        });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          success: false,
          error: '邮箱格式不正确'
        });
      }

      // 检查邮箱是否已被其他用户使用
      const existingUser = this.db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, req.user.id);
      if (existingUser) {
        return res.status(409).json({
          success: false,
          error: '该邮箱已被其他用户使用'
        });
      }

      this.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, req.user.id);

      res.json({
        success: true,
        message: '资料更新成功',
        data: {
          id: req.user.id,
          username: req.user.username,
          email: email
        }
      });
    } catch (error) {
      console.error('更新资料错误:', error);
      res.status(500).json({
        success: false,
        error: '更新资料失败',
        message: error.message
      });
    }
  }

  // 请求密码重置
  async requestPasswordReset(req, res) {
    try {
      const { email } = req.body;

      if (!email) {
        return res.status(400).json({
          success: false,
          error: '邮箱不能为空'
        });
      }

      const user = this.db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);

      // 无论用户是否存在，都返回成功 (防止邮箱枚举)
      if (user) {
        // 生成重置令牌
        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1小时有效

        this.db.prepare(`
          UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?
        `).run(resetToken, resetExpiry, user.id);

        // 发送密码重置邮件
        const baseUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
        const resetUrl = `${baseUrl}/reset-password.html?token=${resetToken}`;
        
        await emailService.sendPasswordReset(email, resetToken, resetUrl);
      }

      res.json({
        success: true,
        message: '如果该邮箱已注册，重置链接将发送到您的邮箱'
      });
    } catch (error) {
      console.error('密码重置请求错误:', error);
      res.status(500).json({
        success: false,
        error: '密码重置请求失败',
        message: error.message
      });
    }
  }

  // 确认密码重置
  async confirmPasswordReset(req, res) {
    try {
      const { token, new_password } = req.body;

      if (!token || !new_password) {
        return res.status(400).json({
          success: false,
          error: '重置令牌和新密码不能为空'
        });
      }

      // 获取密码策略设置
      const passwordSettings = this.db.prepare('SELECT password_min_length FROM system_settings WHERE id = 1').get();
      const minPasswordLength = passwordSettings?.password_min_length || 6;

      if (new_password.length < minPasswordLength) {
        return res.status(400).json({
          success: false,
          error: `新密码长度不能少于${minPasswordLength}个字符`
        });
      }

      // 查找有效令牌
      const user = this.db.prepare(`
        SELECT id FROM users WHERE reset_token = ? AND reset_token_expires > datetime('now')
      `).get(token);

      if (!user) {
        return res.status(400).json({
          success: false,
          error: '重置令牌无效或已过期'
        });
      }

      // 更新密码
      const saltRounds = 12;
      const newPasswordHash = await bcrypt.hash(new_password, saltRounds);

      this.db.prepare(`
        UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?
      `).run(newPasswordHash, user.id);

      res.json({
        success: true,
        message: '密码重置成功'
      });
    } catch (error) {
      console.error('密码重置确认错误:', error);
      res.status(500).json({
        success: false,
        error: '密码重置失败',
        message: error.message
      });
    }
  }

  getRouter() {
    return this.router;
  }
}

module.exports = AuthController;
