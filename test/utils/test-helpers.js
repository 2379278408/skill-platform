// 测试工具函数
const { SkillPlatformError, ValidationError, NotFoundError } = require('../../src/utils/errors');

// 创建测试API密钥
const createTestApiKey = (permissions = ['read']) => {
  return {
    key_id: 'test-key-id',
    permissions,
    description: 'Test API Key',
    must_change: false
  };
};

// 创建模拟请求对象
const createMockRequest = (apiKey = null, user = null) => {
  return {
    apiKey,
    user,
    headers: {},
    cookies: {}
  };
};

// 创建模拟响应对象
const createMockResponse = () => {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis()
  };
  return res;
};

// 验证错误响应格式
const validateErrorResponse = (response) => {
  expect(response).toHaveProperty('success', false);
  expect(response).toHaveProperty('error');
  expect(response).toHaveProperty('message');
  expect(response).toHaveProperty('timestamp');
};

// 验证成功响应格式  
const validateSuccessResponse = (response) => {
  expect(response).toHaveProperty('success', true);
  expect(response).toHaveProperty('data');
};

module.exports = {
  createTestApiKey,
  createMockRequest,
  createMockResponse,
  validateErrorResponse,
  validateSuccessResponse,
  SkillPlatformError,
  ValidationError,
  NotFoundError
};