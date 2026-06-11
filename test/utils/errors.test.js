const { 
  SkillPlatformError, 
  AuthenticationError, 
  AuthorizationError, 
  ValidationError, 
  NotFoundError, 
  FileUploadError, 
  DatabaseError,
  errorHandler,
  createErrorResponse
} = require('../../src/utils/errors');

describe('Error Handling Module', () => {
  describe('SkillPlatformError', () => {
    test('should create error with correct properties', () => {
      const error = new SkillPlatformError('Test message', 'TEST_ERROR', { extra: 'data' }, 400);
      
      expect(error.message).toBe('Test message');
      expect(error.code).toBe('TEST_ERROR');
      expect(error.details).toEqual({ extra: 'data' });
      expect(error.statusCode).toBe(400);
      expect(error.timestamp).toBeDefined();
    });

    test('should convert to JSON correctly', () => {
      const error = new SkillPlatformError('Test message', 'TEST_ERROR', { extra: 'data' }, 400);
      const json = error.toJSON();
      
      expect(json).toEqual({
        success: false,
        error: 'TEST_ERROR',
        message: 'Test message',
        details: { extra: 'data' },
        timestamp: error.timestamp
      });
    });
  });

  describe('Specific Error Types', () => {
    test('AuthenticationError should have 401 status', () => {
      const error = new AuthenticationError('Auth failed');
      expect(error.statusCode).toBe(401);
      expect(error.code).toBe('AUTH_INVALID');
    });

    test('AuthorizationError should have 403 status', () => {
      const error = new AuthorizationError('Insufficient permissions');
      expect(error.statusCode).toBe(403);
      expect(error.code).toBe('AUTH_INSUFFICIENT_PERMISSIONS');
    });

    test('ValidationError should have 400 status', () => {
      const error = new ValidationError('Validation failed');
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('VALIDATION_FAILED');
    });

    test('NotFoundError should have 404 status', () => {
      const error = new NotFoundError('Resource not found');
      expect(error.statusCode).toBe(404);
      expect(error.code).toBe('RESOURCE_NOT_FOUND');
    });

    test('FileUploadError should have 400 status', () => {
      const error = new FileUploadError('Upload failed');
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('FILE_UPLOAD_FAILED');
    });

    test('DatabaseError should have 500 status', () => {
      const error = new DatabaseError('DB error');
      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('DATABASE_ERROR');
    });
  });

  describe('Error Handler Middleware', () => {
    test('should handle SkillPlatformError correctly', () => {
      const error = new ValidationError('Test validation error');
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
      };
      
      errorHandler(error, null, res, null);
      
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(error.toJSON());
    });

    test('should handle generic errors in production', () => {
      process.env.NODE_ENV = 'production';
      const error = new Error('Generic error');
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
      };
      
      errorHandler(error, null, res, null);
      
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        error: 'INTERNAL_SERVER_ERROR',
        message: '服务器内部错误',
        timestamp: expect.any(String)
      });
      
      delete process.env.NODE_ENV;
    });

    test('should handle generic errors in development', () => {
      process.env.NODE_ENV = 'development';
      const error = new Error('Generic error');
      error.stack = 'Stack trace here';
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
      };
      
      errorHandler(error, null, res, null);
      
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        error: 'INTERNAL_SERVER_ERROR',
        message: 'Generic error',
        details: {
          stack: 'Stack trace here',
          name: 'Error'
        },
        timestamp: expect.any(String)
      });
      
      delete process.env.NODE_ENV;
    });
  });

  describe('Create Error Response Helper', () => {
    test('should handle SkillPlatformError', () => {
      const error = new NotFoundError('Not found');
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
      };
      
      createErrorResponse(res, error);
      
      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith(error.toJSON());
    });

    test('should handle generic errors', () => {
      const error = new Error('Generic error');
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
      };
      
      createErrorResponse(res, error);
      
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        error: 'INTERNAL_SERVER_ERROR',
        message: '服务器内部错误',
        timestamp: expect.any(String)
      });
    });
  });
});