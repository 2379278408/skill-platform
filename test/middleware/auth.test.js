const AuthMiddleware = require('../../src/middleware/auth');
const { AuthenticationError, AuthorizationError } = require('../../src/utils/errors');
const { createMockRequest, createMockResponse, validateErrorResponse } = require('../utils/test-helpers');

// Mock database
const mockDb = {
  prepare: jest.fn()
};

describe('AuthMiddleware', () => {
  let authMiddleware;
  let mockStmt;

  beforeEach(() => {
    mockStmt = {
      get: jest.fn(),
      all: jest.fn(),
      run: jest.fn()
    };
    
    mockDb.prepare.mockReturnValue(mockStmt);
    authMiddleware = new AuthMiddleware(mockDb);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('authenticate', () => {
    test('should call next with AuthenticationError when no auth headers provided', (done) => {
      const req = createMockRequest();
      const res = createMockResponse();
      const next = (error) => {
        expect(error).toBeInstanceOf(AuthenticationError);
        expect(error.code).toBe('AUTH_INVALID');
        done();
      };

      authMiddleware.authenticate(req, res, next);
    });

    test('should authenticate with X-API-Key header', async () => {
      const apiKeyValue = 'test-api-key';
      const apiKeyRecord = {
        id: 'key-123',
        key_value: apiKeyValue,
        permissions: JSON.stringify(['read', 'write']),
        description: 'Test key',
        must_change: 0
      };

      mockStmt.get.mockReturnValue(apiKeyRecord);

      const req = createMockRequest();
      req.headers['x-api-key'] = apiKeyValue;
      
      const res = createMockResponse();
      const next = jest.fn();

      await authMiddleware.authenticate(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.apiKey).toEqual({
        key_id: 'key-123',
        permissions: ['read', 'write'],
        description: 'Test key',
        must_change: false
      });
    });

    test('should handle invalid API key', (done) => {
      mockStmt.get.mockReturnValue(null);

      const req = createMockRequest();
      req.headers['x-api-key'] = 'invalid-key';
      
      const res = createMockResponse();
      const next = (error) => {
        expect(error).toBeInstanceOf(AuthenticationError);
        expect(error.code).toBe('AUTH_INVALID');
        done();
      };

      authMiddleware.authenticate(req, res, next);
    });

    test('should handle must_change flag', (done) => {
      const apiKeyRecord = {
        id: 'key-123',
        key_value: 'test-key',
        permissions: JSON.stringify(['read']),
        description: 'Test key',
        must_change: 1
      };

      mockStmt.get.mockReturnValue(apiKeyRecord);

      const req = createMockRequest();
      req.headers['x-api-key'] = 'test-key';
      
      const res = createMockResponse();
      const next = (error) => {
        expect(error).toBeInstanceOf(AuthenticationError);
        expect(error.code).toBe('AUTH_INVALID');
        expect(error.details.mustChange).toBe(true);
        done();
      };

      authMiddleware.authenticate(req, res, next);
    });
  });

  describe('requirePermission', () => {
    test('should allow access for session-authenticated users', () => {
      const req = createMockRequest(null, { id: 'user-123' });
      const res = createMockResponse();
      const next = jest.fn();

      const permissionMiddleware = authMiddleware.requirePermission('delete');
      permissionMiddleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    test('should allow admin users to bypass permission checks', () => {
      const req = createMockRequest({ permissions: ['admin'] });
      const res = createMockResponse();
      const next = jest.fn();

      const permissionMiddleware = authMiddleware.requirePermission('delete');
      permissionMiddleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    test('should allow access with sufficient permissions', () => {
      const req = createMockRequest({ permissions: ['read', 'write'] });
      const res = createMockResponse();
      const next = jest.fn();

      const permissionMiddleware = authMiddleware.requirePermission('write');
      permissionMiddleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    test('should deny access with insufficient permissions', (done) => {
      const req = createMockRequest({ permissions: ['read'] });
      const res = createMockResponse();
      const next = (error) => {
        expect(error).toBeInstanceOf(AuthorizationError);
        expect(error.code).toBe('AUTH_INSUFFICIENT_PERMISSIONS');
        done();
      };

      const permissionMiddleware = authMiddleware.requirePermission('write');
      permissionMiddleware(req, res, next);
    });

    test('should deny access for unauthenticated requests', (done) => {
      const req = createMockRequest();
      const res = createMockResponse();
      const next = (error) => {
        expect(error).toBeInstanceOf(AuthenticationError);
        expect(error.code).toBe('AUTH_INVALID');
        done();
      };

      const permissionMiddleware = authMiddleware.requirePermission('read');
      permissionMiddleware(req, res, next);
    });
  });
});