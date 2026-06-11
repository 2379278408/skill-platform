const { audit } = require('../config/logger');

/**
 * 审计日志中间件
 * 记录用户的关键操作行为
 */
const auditLog = (req, res, next) => {
  const originalSend = res.send;
  
  res.send = function(body) {
    // 记录关键操作的审计日志
    const userId = req.user?.id || 'anonymous';
    const action = getActionFromRequest(req);
    
    if (action) {
      audit.info({
        userId,
        action,
        method: req.method,
        url: req.originalUrl,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        timestamp: new Date().toISOString()
      });
    }
    
    return originalSend.call(this, body);
  };
  
  next();
};

/**
 * 获取请求对应的操作类型
 */
function getActionFromRequest(req) {
  const path = req.originalUrl;
  const method = req.method;
  
  // 用户相关操作
  if (path === '/api/v1/auth/login' && method === 'POST') {
    return 'user_login';
  }
  if (path === '/api/v1/auth/logout' && method === 'POST') {
    return 'user_logout';
  }
  if (path === '/api/v1/auth/register' && method === 'POST') {
    return 'user_register';
  }
  
  // 文档相关操作
  if (path.startsWith('/api/v1/docs/') && method === 'POST') {
    return 'document_create';
  }
  if (path.startsWith('/api/v1/docs/') && method === 'PUT') {
    return 'document_update';
  }
  if (path.startsWith('/api/v1/docs/') && method === 'DELETE') {
    return 'document_delete';
  }
  
  // 技能包相关操作
  if (path.startsWith('/api/v1/upload') && method === 'POST') {
    return 'skill_upload';
  }
  if (path.startsWith('/api/v1/skills/') && method === 'DELETE') {
    return 'skill_delete';
  }
  
  // API密钥相关操作
  if (path === '/api/v1/keys' && method === 'POST') {
    return 'api_key_create';
  }
  if (path.startsWith('/api/v1/keys/') && method === 'DELETE') {
    return 'api_key_delete';
  }
  
  // FTP相关操作
  if (path.startsWith('/api/v1/ftp/') && method === 'POST') {
    return 'ftp_upload';
  }
  if (path.startsWith('/api/v1/ftp/') && method === 'DELETE') {
    return 'ftp_delete';
  }
  
  return null;
}

module.exports = auditLog;