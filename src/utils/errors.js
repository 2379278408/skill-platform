// 结构化错误处理类
class SkillPlatformError extends Error {
  constructor(message, code, details = {}, statusCode = 500) {
    super(message);
    this.name = 'SkillPlatformError';
    this.code = code;
    this.details = details;
    this.statusCode = statusCode;
    this.timestamp = new Date().toISOString();
    
    // Maintain proper stack trace (available in V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, SkillPlatformError);
    }
  }

  toJSON() {
    return {
      success: false,
      error: this.code,
      message: this.message,
      details: this.details,
      timestamp: this.timestamp
    };
  }
}

// 具体错误类型
class AuthenticationError extends SkillPlatformError {
  constructor(message = '未认证', details = {}) {
    super(message, 'AUTH_INVALID', details, 401);
  }
}

class AuthorizationError extends SkillPlatformError {
  constructor(message = '权限不足', details = {}) {
    super(message, 'AUTH_INSUFFICIENT_PERMISSIONS', details, 403);
  }
}

class ValidationError extends SkillPlatformError {
  constructor(message = '验证失败', details = {}) {
    super(message, 'VALIDATION_FAILED', details, 400);
  }
}

class NotFoundError extends SkillPlatformError {
  constructor(message = '资源不存在', details = {}) {
    super(message, 'RESOURCE_NOT_FOUND', details, 404);
  }
}

class FileUploadError extends SkillPlatformError {
  constructor(message = '文件上传失败', details = {}) {
    super(message, 'FILE_UPLOAD_FAILED', details, 400);
  }
}

class DatabaseError extends SkillPlatformError {
  constructor(message = '数据库操作失败', details = {}) {
    super(message, 'DATABASE_ERROR', details, 500);
  }
}

// 错误处理中间件
const errorHandler = (err, req, res, next) => {
  // 如果是SkillPlatformError，直接使用其JSON格式
  if (err instanceof SkillPlatformError) {
    return res.status(err.statusCode).json(err.toJSON());
  }
  
  // 处理其他类型的错误
  console.error('未处理的错误:', err);
  
  // 生产环境不暴露详细错误信息
  if (process.env.NODE_ENV === 'production') {
    return res.status(500).json({
      success: false,
      error: 'INTERNAL_SERVER_ERROR',
      message: '服务器内部错误',
      timestamp: new Date().toISOString()
    });
  }
  
  // 开发环境返回详细错误信息
  return res.status(500).json({
    success: false,
    error: 'INTERNAL_SERVER_ERROR',
    message: err.message || '服务器内部错误',
    details: {
      stack: err.stack,
      name: err.name
    },
    timestamp: new Date().toISOString()
  });
};

// HTTP错误响应助手
const createErrorResponse = (res, error) => {
  if (error instanceof SkillPlatformError) {
    return res.status(error.statusCode).json(error.toJSON());
  }
  
  return res.status(500).json({
    success: false,
    error: 'INTERNAL_SERVER_ERROR',
    message: '服务器内部错误',
    timestamp: new Date().toISOString()
  });
};

module.exports = {
  SkillPlatformError,
  AuthenticationError,
  AuthorizationError,
  ValidationError,
  NotFoundError,
  FileUploadError,
  DatabaseError,
  errorHandler,
  createErrorResponse
};