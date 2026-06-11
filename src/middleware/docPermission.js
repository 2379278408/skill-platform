// 文档权限控制中间件
class DocPermissionMiddleware {
  constructor(db) {
    this.db = db;
    this.checkDocPermission = this.checkDocPermission.bind(this);
  }

  // 检查文档访问权限
  // read 权限可以查看文档
  // write 权限可以编辑文档
  // admin 权限可以管理所有文档
  checkDocPermission(requiredPermission = 'read') {
    return (req, res, next) => {
      // 会话认证的用户（登录用户）默认拥有所有权限
      if (req.user) {
        return next();
      }

      // API密钥认证的用户需要检查权限
      if (!req.apiKey) {
        return res.status(401).json({ 
          success: false,
          error: '未认证' 
        });
      }

      // 管理员可以访问所有文档
      if (req.apiKey.permissions.includes('admin')) {
        return next();
      }

      // 检查是否有足够的权限
      if (req.apiKey.permissions.includes(requiredPermission)) {
        return next();
      }

      return res.status(403).json({
        success: false,
        error: '权限不足',
        message: `访问文档需要 ${requiredPermission} 权限`
      });
    };
  }
}

module.exports = DocPermissionMiddleware;
