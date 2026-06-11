const { SkillPackage, ApiKey, UploadMetadata } = require('../src/models');

describe('SkillPackage Model', () => {
  describe('constructor', () => {
    test('应该使用提供的数据创建技能包', () => {
      const data = {
        name: 'test-skill',
        version: '1.0.0',
        description: 'A test skill',
        author: 'Test Author',
        tags: ['test', 'skill'],
        file_hash: 'abc123',
        file_size: 1024
      };
      
      const skill = new SkillPackage(data);
      
      expect(skill.name).toBe('test-skill');
      expect(skill.version).toBe('1.0.0');
      expect(skill.description).toBe('A test skill');
      expect(skill.author).toBe('Test Author');
      expect(skill.tags).toEqual(['test', 'skill']);
      expect(skill.file_hash).toBe('abc123');
      expect(skill.file_size).toBe(1024);
      expect(skill.is_active).toBe(true);
      expect(skill.id).toBeDefined();
      expect(skill.created_at).toBeDefined();
      expect(skill.updated_at).toBeDefined();
    });

    test('应该为缺失字段提供默认值', () => {
      const data = {
        name: 'test-skill',
        version: '1.0.0',
        file_hash: 'abc123'
      };
      
      const skill = new SkillPackage(data);
      
      expect(skill.description).toBe('');
      expect(skill.author).toBe('');
      expect(skill.tags).toEqual([]);
      expect(skill.download_url).toBe('');
      expect(skill.is_active).toBe(true);
    });

    test('应该生成唯一的 ID', () => {
      const skill1 = new SkillPackage({ name: 'skill1', version: '1.0.0', file_hash: 'hash1' });
      const skill2 = new SkillPackage({ name: 'skill2', version: '1.0.0', file_hash: 'hash2' });
      
      expect(skill1.id).toBeDefined();
      expect(skill2.id).toBeDefined();
      expect(skill1.id).not.toBe(skill2.id);
    });

    test('应该接受自定义 ID', () => {
      const customId = 'custom-id-123';
      const skill = new SkillPackage({
        id: customId,
        name: 'test-skill',
        version: '1.0.0',
        file_hash: 'abc123'
      });
      
      expect(skill.id).toBe(customId);
    });
  });

  describe('validate', () => {
    test('应该验证有效的技能包数据', () => {
      const skill = new SkillPackage({
        name: 'valid-skill',
        version: '1.0.0',
        file_hash: 'abc123'
      });
      
      const result = skill.validate();
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    test('应该在名称为空时返回错误', () => {
      const skill = new SkillPackage({
        name: '',
        version: '1.0.0',
        file_hash: 'abc123'
      });
      
      const result = skill.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('技能包名称不能为空');
    });

    test('应该在名称为 undefined 时返回错误', () => {
      const skill = new SkillPackage({
        version: '1.0.0',
        file_hash: 'abc123'
      });
      
      const result = skill.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('技能包名称不能为空');
    });

    test('应该在版本号不符合语义化版本格式时返回错误', () => {
      const skill = new SkillPackage({
        name: 'test-skill',
        version: 'invalid-version',
        file_hash: 'abc123'
      });
      
      const result = skill.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('版本号必须符合语义化版本格式 (如: 1.0.0)');
    });

    test('应该在文件哈希为空时返回错误', () => {
      const skill = new SkillPackage({
        name: 'test-skill',
        version: '1.0.0',
        file_hash: ''
      });
      
      const result = skill.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('文件哈希值不能为空');
    });

    test('应该收集所有验证错误', () => {
      const skill = new SkillPackage({
        name: '',
        version: 'invalid',
        file_hash: ''
      });
      
      const result = skill.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(3);
      expect(result.errors).toContain('技能包名称不能为空');
      expect(result.errors).toContain('版本号必须符合语义化版本格式 (如: 1.0.0)');
      expect(result.errors).toContain('文件哈希值不能为空');
    });
  });

  describe('isValidSemver', () => {
    test('应该接受有效的语义化版本号', () => {
      const skill = new SkillPackage({ name: 'test', version: '1.0.0', file_hash: 'hash' });
      
      expect(skill.isValidSemver('1.0.0')).toBe(true);
      expect(skill.isValidSemver('0.0.1')).toBe(true);
      expect(skill.isValidSemver('10.20.30')).toBe(true);
      expect(skill.isValidSemver('1.0.0-alpha')).toBe(true);
      expect(skill.isValidSemver('1.0.0-alpha.1')).toBe(true);
      expect(skill.isValidSemver('1.0.0+build.123')).toBe(true);
      expect(skill.isValidSemver('1.0.0-beta+build.456')).toBe(true);
    });

    test('应该拒绝无效的语义化版本号', () => {
      const skill = new SkillPackage({ name: 'test', version: '1.0.0', file_hash: 'hash' });
      
      expect(skill.isValidSemver('1.0')).toBe(false);
      expect(skill.isValidSemver('1')).toBe(false);
      expect(skill.isValidSemver('invalid')).toBe(false);
      expect(skill.isValidSemver('')).toBe(false);
      expect(skill.isValidSemver('1.0.0.0')).toBe(false);
      expect(skill.isValidSemver('01.0.0')).toBe(false);
      expect(skill.isValidSemver('1.01.0')).toBe(false);
    });
  });
});

describe('ApiKey Model', () => {
  describe('constructor', () => {
    test('应该使用提供的数据创建 API 密钥', () => {
      const data = {
        description: 'Test API Key',
        permissions: ['read', 'write']
      };
      
      const apiKey = new ApiKey(data);
      
      expect(apiKey.description).toBe('Test API Key');
      expect(apiKey.permissions).toEqual(['read', 'write']);
      expect(apiKey.active).toBe(true);
      expect(apiKey.key_id).toBeDefined();
      expect(apiKey.api_key).toBeDefined();
      expect(apiKey.api_key).toMatch(/^sk_[a-f0-9]{32}$/);
      expect(apiKey.usage_count).toBe(0);
      expect(apiKey.last_used_at).toBeNull();
    });

    test('应该生成密钥字符串', () => {
      const apiKey = new ApiKey({ description: 'Test Key', permissions: ['read'] });
      
      expect(apiKey.api_key).toBeDefined();
      expect(apiKey.api_key.startsWith('sk_')).toBe(true);
      expect(apiKey.api_key.length).toBe(35); // sk_ + 32 hex chars
    });

    test('应该为缺失字段提供默认值', () => {
      const data = {
        description: 'Test Key'
      };
      
      const apiKey = new ApiKey(data);
      
      expect(apiKey.permissions).toEqual(['read']);
      expect(apiKey.active).toBe(true);
    });

    test('应该接受自定义 key_id', () => {
      const customKeyId = 'custom-key-id-123';
      const apiKey = new ApiKey({
        key_id: customKeyId,
        description: 'Test Key',
        permissions: ['read']
      });
      
      expect(apiKey.key_id).toBe(customKeyId);
    });

    test('应该接受自定义 api_key', () => {
      const customApiKey = 'sk_customkey123';
      const apiKey = new ApiKey({
        api_key: customApiKey,
        description: 'Test Key',
        permissions: ['read']
      });
      
      expect(apiKey.api_key).toBe(customApiKey);
    });
  });

  describe('generateKey', () => {
    test('应该生成以 sk_ 开头的密钥', () => {
      const apiKey = new ApiKey({ description: 'Test', permissions: ['read'] });
      
      expect(apiKey.generateKey()).toMatch(/^sk_[a-f0-9]{32}$/);
    });

    test('应该每次生成不同的密钥', () => {
      const apiKey = new ApiKey({ description: 'Test', permissions: ['read'] });
      
      const key1 = apiKey.generateKey();
      const key2 = apiKey.generateKey();
      
      expect(key1).not.toBe(key2);
    });
  });

  describe('validate', () => {
    test('应该验证有效的 API 密钥数据', () => {
      const apiKey = new ApiKey({
        description: 'Valid API Key',
        permissions: ['read']
      });
      
      const result = apiKey.validate();
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    test('应该在描述为空时返回错误', () => {
      const apiKey = new ApiKey({
        description: '',
        permissions: ['read']
      });
      
      const result = apiKey.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('密钥描述不能为空');
    });

    test('应该在权限列表为空时返回错误', () => {
      const apiKey = new ApiKey({
        description: 'Test Key',
        permissions: []
      });
      
      const result = apiKey.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('权限列表不能为空');
    });

    test('应该在权限包含无效值时返回错误', () => {
      const apiKey = new ApiKey({
        description: 'Test Key',
        permissions: ['read', 'invalid_perm']
      });
      
      const result = apiKey.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('无效权限: invalid_perm');
    });

    test('应该接受所有有效权限', () => {
      const apiKey = new ApiKey({
        description: 'Test Key',
        permissions: ['read', 'write', 'delete', 'admin']
      });
      
      const result = apiKey.validate();
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    test('应该收集所有验证错误', () => {
      const apiKey = new ApiKey({
        description: '',
        permissions: ['invalid1', 'invalid2']
      });
      
      const result = apiKey.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('密钥描述不能为空');
      expect(result.errors).toContain('无效权限: invalid1');
      expect(result.errors).toContain('无效权限: invalid2');
    });
  });
});

describe('UploadMetadata Model', () => {
  describe('constructor', () => {
    test('应该使用提供的数据创建上传元数据', () => {
      const data = {
        file_name: 'test-skill.zip',
        file_size: 1024,
        content_type: 'application/zip',
        source: 'upload',
        status: 'completed'
      };
      
      const metadata = new UploadMetadata(data);
      
      expect(metadata.file_name).toBe('test-skill.zip');
      expect(metadata.file_size).toBe(1024);
      expect(metadata.content_type).toBe('application/zip');
      expect(metadata.source).toBe('upload');
      expect(metadata.status).toBe('completed');
      expect(metadata.upload_id).toBeDefined();
      expect(metadata.error_message).toBe('');
      expect(metadata.skill_id).toBeNull();
    });

    test('应该为缺失字段提供默认值', () => {
      const data = {
        file_name: 'test.zip',
        file_size: 512
      };
      
      const metadata = new UploadMetadata(data);
      
      expect(metadata.content_type).toBe('application/zip');
      expect(metadata.source).toBe('upload');
      expect(metadata.status).toBe('pending');
      expect(metadata.error_message).toBe('');
      expect(metadata.skill_id).toBeNull();
    });

    test('应该接受 URL 来源', () => {
      const metadata = new UploadMetadata({
        file_name: 'remote-skill.zip',
        file_size: 2048,
        source: 'url'
      });
      
      expect(metadata.source).toBe('url');
    });
  });

  describe('validate', () => {
    test('应该验证有效的上传元数据', () => {
      const metadata = new UploadMetadata({
        file_name: 'valid-skill.zip',
        file_size: 1024,
        source: 'upload',
        status: 'pending'
      });
      
      const result = metadata.validate();
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    test('应该在文件名为空时返回错误', () => {
      const metadata = new UploadMetadata({
        file_name: '',
        file_size: 1024,
        source: 'upload',
        status: 'pending'
      });
      
      const result = metadata.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('文件名不能为空');
    });

    test('应该在文件名不是字符串时返回错误', () => {
      const metadata = new UploadMetadata({
        file_name: 123,
        file_size: 1024,
        source: 'upload',
        status: 'pending'
      });
      
      const result = metadata.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('文件名不能为空');
    });

    test('应该在文件大小小于等于0时返回错误', () => {
      const metadata1 = new UploadMetadata({
        file_name: 'test.zip',
        file_size: 0,
        source: 'upload',
        status: 'pending'
      });
      
      const result1 = metadata1.validate();
      expect(result1.valid).toBe(false);
      expect(result1.errors).toContain('文件大小必须大于0');

      const metadata2 = new UploadMetadata({
        file_name: 'test.zip',
        file_size: -100,
        source: 'upload',
        status: 'pending'
      });
      
      const result2 = metadata2.validate();
      expect(result2.valid).toBe(false);
      expect(result2.errors).toContain('文件大小必须大于0');
    });

    test('应该在来源无效时返回错误', () => {
      const metadata = new UploadMetadata({
        file_name: 'test.zip',
        file_size: 1024,
        source: 'invalid',
        status: 'pending'
      });
      
      const result = metadata.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('来源必须是 upload 或 url');
    });

    test('应该在状态无效时返回错误', () => {
      const metadata = new UploadMetadata({
        file_name: 'test.zip',
        file_size: 1024,
        source: 'upload',
        status: 'invalid_status'
      });
      
      const result = metadata.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('状态无效');
    });

    test('应该接受所有有效状态', () => {
      const validStatuses = ['pending', 'processing', 'completed', 'failed'];
      
      for (const status of validStatuses) {
        const metadata = new UploadMetadata({
          file_name: 'test.zip',
          file_size: 1024,
          source: 'upload',
          status
        });
        
        const result = metadata.validate();
        expect(result.valid).toBe(true);
      }
    });

    test('应该收集所有验证错误', () => {
      const metadata = new UploadMetadata({
        file_name: '',
        file_size: 0,
        source: 'invalid',
        status: 'invalid'
      });
      
      const result = metadata.validate();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('文件名不能为空');
      expect(result.errors).toContain('文件大小必须大于0');
      expect(result.errors).toContain('来源必须是 upload 或 url');
      expect(result.errors).toContain('状态无效');
    });
  });
});
