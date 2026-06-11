// 技能包模型
const crypto = require('crypto');

class SkillPackage {
  constructor(data) {
    this.id = data.id; // Integer ID from database, set after insert
    this.name = data.name;
    this.version = data.version;
    this.description = data.description || '';
    this.author = data.author || '';
    this.tags = data.tags || [];
    this.dependencies = data.dependencies || [];        // 新增
    this.compatibility = data.compatibility || [];      // 新增  
    this.entry_points = data.entry_points || [];        // 新增
    this.notes = data.notes || '';                     // 新增
    this.file_hash = data.file_hash;
    this.file_size = data.file_size;
    this.file_path = data.file_path || '';
    this.download_url = data.download_url || '';
    this.created_at = data.created_at || new Date().toISOString();
    this.updated_at = data.updated_at || new Date().toISOString();
    this.is_active = data.is_active !== undefined ? data.is_active : true;
  }

  validate() {
    const errors = [];
    
    if (!this.name || typeof this.name !== 'string' || this.name.trim().length === 0) {
      errors.push('技能包名称不能为空');
    }
    
    if (!this.version || !this.isValidSemver(this.version)) {
      errors.push('版本号必须符合语义化版本格式 (如: 1.0.0)');
    }
    
    if (!this.file_hash) {
      errors.push('文件哈希值不能为空');
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }

  isValidSemver(version) {
    const semverRegex = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
    return semverRegex.test(version);
  }
}

// API密钥模型
class ApiKey {
  constructor(data) {
    this.key_id = data.key_id || crypto.randomUUID();
    this.api_key = data.api_key || this.generateKey();
    this.description = data.description || '';
    this.permissions = data.permissions || ['read'];
    this.created_at = data.created_at || new Date().toISOString();
    this.updated_at = data.updated_at || new Date().toISOString();
    this.active = data.active !== undefined ? data.active : true;
    this.last_used_at = data.last_used_at || null;
    this.usage_count = data.usage_count || 0;
  }

  generateKey() {
    return `sk_${crypto.randomUUID().replace(/-/g, '')}`;
  }

  validate() {
    const errors = [];
    
    if (!this.description || this.description.trim().length === 0) {
      errors.push('密钥描述不能为空');
    }
    
    if (!Array.isArray(this.permissions) || this.permissions.length === 0) {
      errors.push('权限列表不能为空');
    }
    
    const validPermissions = ['read', 'write', 'delete', 'admin'];
    for (const perm of this.permissions) {
      if (!validPermissions.includes(perm)) {
        errors.push(`无效权限: ${perm}`);
      }
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
}

// 上传元数据模型
class UploadMetadata {
  constructor(data) {
    this.upload_id = data.upload_id || crypto.randomUUID();
    this.file_name = data.file_name;
    this.file_size = data.file_size;
    this.content_type = data.content_type || 'application/zip';
    this.source = data.source || 'upload'; // 'upload' or 'url'
    this.status = data.status || 'pending'; // 'pending', 'processing', 'completed', 'failed'
    this.error_message = data.error_message || '';
    this.created_at = data.created_at || new Date().toISOString();
    this.updated_at = data.updated_at || new Date().toISOString();
    this.skill_id = data.skill_id || null;
  }

  validate() {
    const errors = [];
    
    if (!this.file_name || typeof this.file_name !== 'string') {
      errors.push('文件名不能为空');
    }
    
    if (!this.file_size || this.file_size <= 0) {
      errors.push('文件大小必须大于0');
    }
    
    if (!['upload', 'url'].includes(this.source)) {
      errors.push('来源必须是 upload 或 url');
    }
    
    if (!['pending', 'processing', 'completed', 'failed'].includes(this.status)) {
      errors.push('状态无效');
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
}

module.exports = { SkillPackage, ApiKey, UploadMetadata };
