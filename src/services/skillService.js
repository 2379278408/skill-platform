const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { SkillPackage, UploadMetadata } = require('../models');

class SkillService {
  constructor(db, uploadDir = 'uploads') {
    this.db = db;
    this.uploadDir = path.resolve(uploadDir);
    
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  static safeJsonParse(value, defaultValue = []) {
    try {
      return JSON.parse(value || JSON.stringify(defaultValue));
    } catch (e) {
      console.error('JSON 解析失败:', e.message, '原始值:', value);
      return defaultValue;
    }
  }

  // 获取所有技能包
  getAllSkills(filters = {}) {
    let query = 'SELECT * FROM skills';
    const params = [];
    const conditions = [];

    // 状态过滤
    if (filters.status === 'active') {
      conditions.push('is_active = 1');
    } else if (filters.status === 'inactive') {
      conditions.push('is_active = 0');
    } else {
      conditions.push('is_active = 1');
    }

    if (filters.search) {
      conditions.push('(name LIKE ? OR description LIKE ? OR author LIKE ?)');
      const search = `%${filters.search}%`;
      params.push(search, search, search);
    }

    if (filters.tag) {
      conditions.push('tags LIKE ?');
      params.push(`%${filters.tag}%`);
    }

    if (filters.author) {
      conditions.push('author LIKE ?');
      params.push(`%${filters.author}%`);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    // 排序
    const allowedSortFields = ['name', 'version', 'created_at', 'updated_at', 'file_size', 'author'];
    const sortBy = allowedSortFields.includes(filters.sortBy) ? filters.sortBy : 'created_at';
    const sortOrderRaw = filters.sortOrder || 'DESC';
    const sortOrder = (typeof sortOrderRaw === 'string' && ['ASC', 'DESC'].includes(sortOrderRaw.toUpperCase())) ? sortOrderRaw.toUpperCase() : 'DESC';
    query += ` ORDER BY ${sortBy} ${sortOrder}`;

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    if (filters.offset) {
      query += ' OFFSET ?';
      params.push(filters.offset);
    }

    const stmt = this.db.prepare(query);
    const skills = stmt.all(...params);

    // 解析JSON字段
    return skills.map(skill => ({
      ...skill,
      tags: SkillService.safeJsonParse(skill.tags, []),
      dependencies: SkillService.safeJsonParse(skill.dependencies, []),
      compatibility: SkillService.safeJsonParse(skill.compatibility, []),
      entry_points: SkillService.safeJsonParse(skill.entry_points, [])
    }));
  }

  // 获取技能包总数
  getSkillsCount(filters = {}) {
    let query = 'SELECT COUNT(*) as count FROM skills';
    const params = [];
    const conditions = [];

    if (filters.status === 'active') {
      conditions.push('is_active = 1');
    } else if (filters.status === 'inactive') {
      conditions.push('is_active = 0');
    } else {
      conditions.push('is_active = 1');
    }

    if (filters.search) {
      conditions.push('(name LIKE ? OR description LIKE ? OR author LIKE ?)');
      const search = `%${filters.search}%`;
      params.push(search, search, search);
    }

    if (filters.tag) {
      conditions.push('tags LIKE ?');
      params.push(`%${filters.tag}%`);
    }

    if (filters.author) {
      conditions.push('author LIKE ?');
      params.push(`%${filters.author}%`);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    const stmt = this.db.prepare(query);
    const result = stmt.get(...params);
    return result.count;
  }

  // 获取单个技能包
  getSkillById(id) {
    const stmt = this.db.prepare('SELECT * FROM skills WHERE id = ?');
    const skill = stmt.get(id);

    if (skill) {
      skill.tags = SkillService.safeJsonParse(skill.tags, []);
      skill.dependencies = SkillService.safeJsonParse(skill.dependencies, []);
      skill.compatibility = SkillService.safeJsonParse(skill.compatibility, []);
      skill.entry_points = SkillService.safeJsonParse(skill.entry_points, []);
    }

    return skill;
  }

  // 按名称和版本获取技能包
  getSkillByNameVersion(name, version) {
    const stmt = this.db.prepare('SELECT * FROM skills WHERE name = ? AND version = ? AND is_active = 1');
    const skill = stmt.get(name, version);

    if (skill) {
      skill.tags = SkillService.safeJsonParse(skill.tags, []);
      skill.dependencies = SkillService.safeJsonParse(skill.dependencies, []);
      skill.compatibility = SkillService.safeJsonParse(skill.compatibility, []);
      skill.entry_points = SkillService.safeJsonParse(skill.entry_points, []);
    }

    return skill;
  }

  // 创建技能包
  async createSkill(data) {
    const skill = new SkillPackage(data);
    const validation = skill.validate();

    if (!validation.valid) {
      throw new Error(`验证失败: ${validation.errors.join(', ')}`);
    }

    const stmt = this.db.prepare(`
      INSERT INTO skills (name, version, description, author, tags, dependencies, compatibility, entry_points, notes, file_hash, file_size, file_path, download_url, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      skill.name,
      skill.version,
      skill.description,
      skill.author,
      JSON.stringify(skill.tags),
      JSON.stringify(skill.dependencies),
      JSON.stringify(skill.compatibility),
      JSON.stringify(skill.entry_points),
      skill.notes,
      skill.file_hash,
      skill.file_size,
      skill.file_path || '',
      skill.download_url,
      skill.created_at,
      skill.updated_at
    );

    return this.getSkillById(Number(result.lastInsertRowid));
  }

  // 处理上传的ZIP文件
  async processUpload(filePath, metadata) {
    const uploadMeta = new UploadMetadata({
      ...metadata,
      file_name: path.basename(filePath),
      file_size: fs.statSync(filePath).size
    });

    try {
      // 验证ZIP文件
      if (!this.isValidZip(filePath)) {
        throw new Error('无效的ZIP文件');
      }

      // 解压并验证技能包结构
      const skillData = this.validateSkillPackage(filePath);

      // 计算文件哈希
      const fileHash = this.calculateFileHash(filePath);

      // 保存上传记录（包含 file_hash）
      const uploadStmt = this.db.prepare(`
        INSERT INTO uploads (upload_id, file_name, file_size, file_hash, content_type, source, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      uploadStmt.run(
        uploadMeta.upload_id,
        uploadMeta.file_name,
        uploadMeta.file_size,
        fileHash,
        uploadMeta.content_type,
        uploadMeta.source,
        'processing',
        uploadMeta.created_at,
        uploadMeta.updated_at
      );

      // 创建技能包记录
      const newFilePath = path.join(this.uploadDir, fileHash + '.zip');
      const skill = await this.createSkill({
        name: skillData.name,
        version: skillData.version,
        description: skillData.description,
        author: skillData.author,
        tags: skillData.tags,
        dependencies: skillData.dependencies,
        compatibility: skillData.compatibility,
        entry_points: skillData.entry_points,
        notes: skillData.notes,
        file_hash: fileHash,
        file_size: uploadMeta.file_size,
        file_path: newFilePath,
        download_url: `/api/v1/download/${skillData.name}/${skillData.version}`
      });

      // 重命名上传的文件为哈希值
      fs.renameSync(filePath, newFilePath);

      // 更新上传状态
      this.db.prepare(`
        UPDATE uploads SET status = ?, skill_id = ?, updated_at = ? WHERE upload_id = ?
      `).run('completed', skill.id, new Date().toISOString(), uploadMeta.upload_id);

      return {
        upload: this.getUploadById(uploadMeta.upload_id),
        skill
      };
    } catch (error) {
      // 如果上传记录已创建，更新状态为失败
      if (uploadMeta.upload_id) {
        this.db.prepare(`
          UPDATE uploads SET status = ?, error_message = ?, updated_at = ? WHERE upload_id = ?
        `).run('failed', error.message, new Date().toISOString(), uploadMeta.upload_id);
      }
      throw error;
    }
  }

  // 验证ZIP文件
  isValidZip(filePath) {
    try {
      const zip = new AdmZip(filePath);
      return true;
    } catch (error) {
      return false;
    }
  }

  // 验证技能包结构
  validateSkillPackage(filePath) {
    const zip = new AdmZip(filePath);
    const entries = zip.getEntries();

    // 查找SKILL.md文件
    const skillMdEntry = entries.find(entry => 
      entry.entryName.endsWith('SKILL.md') || entry.entryName.endsWith('skill.md')
    );

    if (!skillMdEntry) {
      throw new Error('技能包必须包含 SKILL.md 文件');
    }

    // 解析SKILL.md内容
    const content = skillMdEntry.getData().toString('utf8');
    const skillData = this.parseSkillMd(content);

    return skillData;
  }

  // 解析SKILL.md文件
  parseSkillMd(content) {
    // 增强解析，支持AI代理需要的完整元数据
    const metadata = {
      name: 'untitled-skill',
      version: '1.0.0',
      description: '',
      author: '',
      tags: [],
      dependencies: [],
      compatibility: [],
      entry_points: [],
      notes: '' // 新增备注字段
    };

    // 解析名称 (# Skill: name 或 name: name)
    const nameMatch = content.match(/#.*Skill:\s*(.+)/i) || content.match(/name:\s*(.+)/i);
    if (nameMatch) {
      metadata.name = nameMatch[1].trim();
    }

    // 解析版本
    const versionMatch = content.match(/version:\s*(.+)/i);
    if (versionMatch) {
      metadata.version = versionMatch[1].trim();
    }

    // 解析描述
    const descriptionMatch = content.match(/description:\s*(.+)/i);
    if (descriptionMatch) {
      metadata.description = descriptionMatch[1].trim();
    }

    // 解析作者
    const authorMatch = content.match(/author:\s*(.+)/i);
    if (authorMatch) {
      metadata.author = authorMatch[1].trim();
    }

    // 解析标签
    const tagsMatch = content.match(/tags:\s*(.+)/i);
    if (tagsMatch) {
      metadata.tags = tagsMatch[1].split(',').map(t => t.trim()).filter(t => t);
    }

    // 解析依赖 (dependencies: skill1, skill2)
    const depsMatch = content.match(/dependencies:\s*\[(.*?)\]/is) || 
                     content.match(/dependencies:\s*(.+)/i);
    if (depsMatch) {
      let depsContent = depsMatch[1].trim();
      if (depsContent.startsWith('[') && depsContent.endsWith(']')) {
        depsContent = depsContent.slice(1, -1);
      }
      metadata.dependencies = depsContent.split(',')
        .map(d => d.trim().replace(/["']/g, ''))
        .filter(d => d);
    }

    // 解析兼容性 (compatibility: monkeycode-ai >= 1.0.0, claude >= 3.0)
    const compatMatch = content.match(/compatibility:\s*\[(.*?)\]/is) || 
                       content.match(/compatibility:\s*(.+)/i);
    if (compatMatch) {
      let compatContent = compatMatch[1].trim();
      if (compatContent.startsWith('[') && compatContent.endsWith(']')) {
        compatContent = compatContent.slice(1, -1);
      }
      metadata.compatibility = compatContent.split(',')
        .map(c => c.trim().replace(/["']/g, ''))
        .filter(c => c);
    }

    // 解析入口点 (entry_points: function1, function2)
    const entryMatch = content.match(/entry_points:\s*\[(.*?)\]/is) || 
                      content.match(/entry_points:\s*(.+)/i);
    if (entryMatch) {
      let entryContent = entryMatch[1].trim();
      if (entryContent.startsWith('[') && entryContent.endsWith(']')) {
        entryContent = entryContent.slice(1, -1);
      }
      metadata.entry_points = entryContent.split(',')
        .map(e => e.trim().replace(/["']/g, ''))
        .filter(e => e);
    }

    // 解析备注 (notes: 这是备注内容)
    const notesMatch = content.match(/notes:\s*(.+)/i);
    if (notesMatch) {
      metadata.notes = notesMatch[1].trim();
    }

    return metadata;
  }

  // 计算文件哈希
  calculateFileHash(filePath) {
    const fileBuffer = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(fileBuffer).digest('hex');
  }

  // 获取上传记录
  getUploadById(id) {
    const stmt = this.db.prepare('SELECT * FROM uploads WHERE upload_id = ?');
    return stmt.get(id);
  }

  // 批量获取技能
  getSkillsByIds(ids) {
    if (!Array.isArray(ids) || ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(',');
    const stmt = this.db.prepare(`SELECT * FROM skills WHERE id IN (${placeholders})`);
    const skills = stmt.all(...ids);
    return skills.map(skill => ({
      ...skill,
      tags: SkillService.safeJsonParse(skill.tags, []),
      dependencies: SkillService.safeJsonParse(skill.dependencies, []),
      compatibility: SkillService.safeJsonParse(skill.compatibility, []),
      entry_points: SkillService.safeJsonParse(skill.entry_points, [])
    }));
  }

  // 批量删除技能
  batchDelete(ids) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new Error('技能ID列表不能为空');
    }
    const results = { success: [], failed: [] };
    for (const id of ids) {
      try {
        const skill = this.getSkillById(id);
        if (!skill) {
          results.failed.push({ id, error: '技能包不存在' });
          continue;
        }
        // 清理磁盘文件
        if (skill.file_path) {
          const filePath = path.resolve(skill.file_path);
          if (filePath.startsWith(this.uploadDir)) {
            try {
              if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
              }
            } catch (err) {
              console.error('删除技能包文件失败:', err.message);
            }
          }
        }
        this.db.prepare('UPDATE skills SET is_active = 0, updated_at = ? WHERE id = ?')
          .run(new Date().toISOString(), id);
        results.success.push(id);
      } catch (error) {
        results.failed.push({ id, error: error.message });
      }
    }
    return results;
  }

  // 批量启用/禁用技能
  batchToggleActive(ids, active) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new Error('技能ID列表不能为空');
    }
    const results = { success: [], failed: [] };
    for (const id of ids) {
      try {
        const skill = this.getSkillById(id);
        if (!skill) {
          results.failed.push({ id, error: '技能包不存在' });
          continue;
        }
        if (active && skill.file_path && !fs.existsSync(path.resolve(skill.file_path))) {
          results.failed.push({ id, error: '技能包文件已丢失，无法恢复' });
          continue;
        }
        this.db.prepare('UPDATE skills SET is_active = ?, updated_at = ? WHERE id = ?')
          .run(active ? 1 : 0, new Date().toISOString(), id);
        results.success.push(id);
      } catch (error) {
        results.failed.push({ id, error: error.message });
      }
    }
    return results;
  }

  // 批量更新标签
  batchUpdateTags(ids, tags) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new Error('技能ID列表不能为空');
    }
    if (!Array.isArray(tags)) {
      throw new Error('标签必须是数组');
    }
    const results = { success: [], failed: [] };
    for (const id of ids) {
      try {
        const skill = this.getSkillById(id);
        if (!skill) {
          results.failed.push({ id, error: '技能包不存在' });
          continue;
        }
        this.db.prepare('UPDATE skills SET tags = ?, updated_at = ? WHERE id = ?')
          .run(JSON.stringify(tags), new Date().toISOString(), id);
        results.success.push(id);
      } catch (error) {
        results.failed.push({ id, error: error.message });
      }
    }
    return results;
  }

  // 删除技能包
  deleteSkill(id) {
    const skill = this.getSkillById(id);
    if (!skill) {
      throw new Error('技能包不存在');
    }

    // 清理磁盘文件
    if (skill.file_path) {
      const filePath = path.resolve(skill.file_path);
      if (filePath.startsWith(this.uploadDir)) {
        try {
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        } catch (err) {
          console.error('删除技能包文件失败:', err.message);
        }
      }
    }

    // 软删除
    this.db.prepare('UPDATE skills SET is_active = 0, updated_at = ? WHERE id = ?')
      .run(new Date().toISOString(), id);

    return true;
  }

  // 获取最新版本
  getLatestVersion(name) {
    const stmt = this.db.prepare(`
      SELECT * FROM skills 
      WHERE name = ? AND is_active = 1 
      ORDER BY created_at DESC 
      LIMIT 1
    `);
    const skill = stmt.get(name);

    if (skill) {
      skill.tags = SkillService.safeJsonParse(skill.tags, []);
      skill.dependencies = SkillService.safeJsonParse(skill.dependencies, []);
      skill.compatibility = SkillService.safeJsonParse(skill.compatibility, []);
      skill.entry_points = SkillService.safeJsonParse(skill.entry_points, []);
    }

    return skill;
  }

  // 获取技能的所有版本
  getAllVersions(name) {
    const stmt = this.db.prepare(`
      SELECT id, name, version, author, description, is_active, created_at, updated_at, file_size, tags
      FROM skills 
      WHERE name = ?
      ORDER BY created_at DESC
    `);
    const skills = stmt.all(name);
    return skills.map(skill => ({
      ...skill,
      tags: SkillService.safeJsonParse(skill.tags, [])
    }));
  }

  // 更新技能信息
  updateSkill(id, data) {
    const skill = this.getSkillById(id);
    if (!skill) {
      throw new Error('技能包不存在');
    }

    const fields = [];
    const params = [];

    if (data.name !== undefined) { fields.push('name = ?'); params.push(data.name); }
    if (data.description !== undefined) { fields.push('description = ?'); params.push(data.description); }
    if (data.author !== undefined) { fields.push('author = ?'); params.push(data.author); }
    if (data.tags !== undefined) { fields.push('tags = ?'); params.push(JSON.stringify(data.tags)); }
    if (data.notes !== undefined) { fields.push('notes = ?'); params.push(data.notes); }
    if (data.dependencies !== undefined) { fields.push('dependencies = ?'); params.push(JSON.stringify(data.dependencies)); }
    if (data.compatibility !== undefined) { fields.push('compatibility = ?'); params.push(JSON.stringify(data.compatibility)); }

    if (fields.length === 0) {
      return this.getSkillById(id);
    }

    fields.push('updated_at = ?');
    params.push(new Date().toISOString());
    params.push(id);

    this.db.prepare(`UPDATE skills SET ${fields.join(', ')} WHERE id = ?`).run(...params);
    return this.getSkillById(id);
  }
}

module.exports = SkillService;
