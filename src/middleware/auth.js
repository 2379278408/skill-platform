const bcrypt = require('bcryptjs');
const { AuthenticationError, AuthorizationError, DatabaseError } = require('../utils/errors');

class AuthMiddleware {
  constructor(db) {
    this.db = db;
    // 绑定方法确保this上下文正确
    this.authenticate = this.authenticate.bind(this);
    this.requirePermission = this.requirePermission.bind(this);
    this.sessionAuth = this.sessionAuth.bind(this);
    this.optionalAuth = this.optionalAuth.bind(this);
  }

  // API密钥认证中间件
  authenticate(req, res, next) {
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'];
    const sessionId = req.cookies?.session_id || req.headers['x-session-id'];

    // 优先使用会话认证
    if (sessionId) {
      return this._authenticateBySession(req, res, next, sessionId);
    }

    if (!authHeader && !apiKey) {
      return next(new AuthenticationError('缺少认证凭据', {
        requiredHeaders: ['X-API-Key', 'Authorization']
      }));
    }
    
    const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : apiKey;
    
    return this._authenticateByApiKey(req, res, next, token);
  }

  async _authenticateByApiKey(req, res, next, apiKey) {
    try {
      // 验证API密钥
      const stmt = this.db.prepare('SELECT * FROM api_keys WHERE key_value = ? AND active = 1');
      const keyRecord = stmt.get(apiKey);
      
      if (!keyRecord) {
        return next(new AuthenticationError('无效的API密钥'));
      }
      
      // 检查是否需要强制修改
      if (keyRecord.must_change === 1) {
        return next(new AuthenticationError('API密钥需要修改', {
          mustChange: true,
          keyId: keyRecord.id
        }));
      }
      
      // 附加用户信息到请求对象
      let permissions;
      try {
        permissions = JSON.parse(keyRecord.permissions);
      } catch (e) {
        // 如果权限是简单字符串（如 'admin'），转换为数组
        permissions = keyRecord.permissions ? [keyRecord.permissions] : ['read'];
      }
      
      req.apiKey = {
        key_id: keyRecord.id,
        permissions: permissions,
        description: keyRecord.description,
        must_change: keyRecord.must_change === 1
      };
      
      next();
    } catch (error) {
      console.error('认证中间件错误:', error);
      return next(new DatabaseError('认证服务错误', {
        originalError: error.message
      }));
    }
  }

  // 权限检查中间件（用于API路由）
  requirePermission(requiredPermission = 'read') {
    return (req, res, next) => {
      // 会话认证的用户（登录用户）默认拥有所有权限
      if (req.user) {
        return next();
      }

      // API密钥认证的用户需要检查权限
      if (!req.apiKey) {
        return next(new AuthenticationError('未认证'));
      }

      // 管理员可以访问所有功能
      if (req.apiKey.permissions.includes('admin')) {
        return next();
      }

      // 检查是否有足够的权限
      if (req.apiKey.permissions.includes(requiredPermission)) {
        return next();
      }

      return next(new AuthorizationError(`访问需要 ${requiredPermission} 权限`, {
        requiredPermission,
        userPermissions: req.apiKey.permissions
      }));
    };
  }

  // 会话认证中间件 (用于Web页面)
  sessionAuth(req, res, next) {
    const sessionId = req.cookies?.session_id;

    if (!sessionId) {
      if (req.accepts('html')) {
        return res.redirect('/login');
      } else {
        return next(new AuthenticationError('未登录'));
      }
    }

    return this._authenticateBySession(req, res, next, sessionId);
  }

  // 可选认证中间件 (认证失败不阻断请求)
  optionalAuth(req, res, next) {
    const sessionId = req.cookies?.session_id;
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'];

    if (sessionId) {
      this._authenticateBySession(req, res, () => next(), sessionId);
    } else if (authHeader || apiKey) {
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : apiKey;
      this._authenticateByApiKey(req, res, () => next(), token);
    } else {
      next();
    }
  }

  // 会话认证实现
  async _authenticateBySession(req, res, next, sessionId) {
    try {
      const stmt = this.db.prepare('SELECT * FROM sessions WHERE id = ? AND expires_at > ?');
      const session = stmt.get(sessionId, new Date().toISOString());
      
      if (!session) {
        if (req.accepts('html')) {
          return res.redirect('/login');
        } else {
          return next(new AuthenticationError('会话已过期'));
        }
      }
      
      const userStmt = this.db.prepare('SELECT id, username, email, is_admin FROM users WHERE id = ?');
      const user = userStmt.get(session.user_id);
      
      if (!user) {
        if (req.accepts('html')) {
          return res.redirect('/login');
        } else {
          return next(new AuthenticationError('用户不存在'));
        }
      }
      
      req.user = user;
      next();
    } catch (error) {
      console.error('会话认证错误:', error);
      return next(new DatabaseError('会话认证失败', {
        originalError: error.message
      }));
    }
  }
}

module.exports = AuthMiddleware;
