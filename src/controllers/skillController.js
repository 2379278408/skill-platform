const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip');
const archiver = require('archiver');
const SkillService = require('../services/skillService');
const AuthMiddleware = require('../middleware/auth');

const router = express.Router();

class SkillController {
  constructor(db, config = {}) {
    this.uploadDir = path.resolve(config.uploadDir || 'uploads');
    this.skillService = new SkillService(db, this.uploadDir);
    this.auth = new AuthMiddleware(db);

    this.upload = multer({
      storage: multer.diskStorage({
        destination: (req, file, cb) => {
          cb(null, this.uploadDir);
        },
        filename: (req, file, cb) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
          cb(null, 'upload-' + uniqueSuffix + path.extname(file.originalname));
        }
      }),
      limits: { fileSize: 50 * 1024 * 1024 },
      fileFilter: (req, file, cb) => {
        const zipTypes = [
          'application/zip',
          'application/x-zip-compressed',
          'application/x-zip'
        ];
        const isZip = zipTypes.includes(file.mimetype) || file.originalname.endsWith('.zip');
        if (isZip) {
          cb(null, true);
        } else {
          cb(new Error('只支持ZIP文件'), false);
        }
      }
    });
    
    // 绑定方法确保this上下文正确
    this.getSkills = this.getSkills.bind(this);
    this.getSkillById = this.getSkillById.bind(this);
    this.uploadSkill = this.uploadSkill.bind(this);
    this.uploadFromUrl = this.uploadFromUrl.bind(this);
    this.downloadSkill = this.downloadSkill.bind(this);
    this.deleteSkill = this.deleteSkill.bind(this);
    this.getLatestVersion = this.getLatestVersion.bind(this);
    this.batchDeleteSkills = this.batchDeleteSkills.bind(this);
    this.batchToggleSkills = this.batchToggleSkills.bind(this);
    this.batchUpdateTags = this.batchUpdateTags.bind(this);
    this.batchDownloadSkills = this.batchDownloadSkills.bind(this);
    this.getAllVersions = this.getAllVersions.bind(this);
    this.updateSkill = this.updateSkill.bind(this);
    
    this.setupRoutes();
  }

  setupRoutes() {
    // 公开路由 - 获取技能列表
    router.get('/skills', this.auth.authenticate, this.getSkills.bind(this));
    router.get('/skills/latest/:name', this.getLatestVersion.bind(this));
    router.get('/skills/name/:name/versions', this.auth.authenticate, this.getAllVersions.bind(this));
    router.get('/skills/:id', this.auth.authenticate, this.getSkillById.bind(this));

    router.put('/skills/:id',
      this.auth.authenticate,
      this.auth.requirePermission('write'),
      this.updateSkill.bind(this)
    );

    // 受保护路由 - 需要写入权限
    router.post('/upload', 
      this.auth.authenticate, 
      this.auth.requirePermission('write'),
      this.upload.single('file'),
      this.uploadSkill.bind(this)
    );

    router.post('/upload-url',
      this.auth.authenticate,
      this.auth.requirePermission('write'),
      this.uploadFromUrl.bind(this)
    );

    router.delete('/skills/:id',
      this.auth.authenticate,
      this.auth.requirePermission('delete'),
      this.deleteSkill.bind(this)
    );

    // 批量管理路由 - 需要写入/删除权限
    router.post('/skills/batch-delete',
      this.auth.authenticate,
      this.auth.requirePermission('delete'),
      this.batchDeleteSkills.bind(this)
    );

    router.post('/skills/batch-toggle',
      this.auth.authenticate,
      this.auth.requirePermission('write'),
      this.batchToggleSkills.bind(this)
    );

    router.post('/skills/batch-tags',
      this.auth.authenticate,
      this.auth.requirePermission('write'),
      this.batchUpdateTags.bind(this)
    );

    router.post('/skills/batch-download',
      this.auth.authenticate,
      this.batchDownloadSkills.bind(this)
    );

    // 下载路由 - 公开但可追踪
    router.get('/download/:name/:version', this.downloadSkill.bind(this));
  }

  // 获取所有技能包
  getSkills(req, res) {
    try {
      const filters = {
        search: req.query.search,
        tag: req.query.tag,
        author: req.query.author,
        status: req.query.status,
        sortBy: req.query.sortBy,
        sortOrder: req.query.sortOrder,
        limit: parseInt(req.query.limit) || 100,
        offset: parseInt(req.query.offset) || 0
      };

      const skills = this.skillService.getAllSkills(filters);
      const total = this.skillService.getSkillsCount(filters);

      res.json({
        success: true,
        data: skills,
        total: total,
        pagination: {
          limit: filters.limit,
          offset: filters.offset
        }
      });
    } catch (error) {
      console.error('获取技能列表错误:', error);
      res.status(500).json({
        success: false,
        error: '获取技能列表失败',
        message: error.message
      });
    }
  }

  // 上传技能包
  async uploadSkill(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: '未上传文件'
        });
      }

      const metadata = {
        source: 'upload',
        content_type: req.file.mimetype
      };

      const result = await this.skillService.processUpload(req.file.path, metadata);

      res.json({
        success: true,
        message: '技能包上传成功',
        data: {
          upload: result.upload,
          skill: result.skill
        }
      });
    } catch (error) {
      console.error('上传技能包错误:', error);
      res.status(500).json({
        success: false,
        error: '上传技能包失败',
        message: error.message
      });
    }
  }

  // 从URL下载技能包
  async uploadFromUrl(req, res) {
    try {
      const { url } = req.body;

      if (!url) {
        return res.status(400).json({
          success: false,
          error: '请提供URL'
        });
      }

      // 验证URL格式
      const urlPattern = /^https?:\/\/.+/i;
      if (!urlPattern.test(url)) {
        return res.status(400).json({
          success: false,
          error: '无效的URL格式'
        });
      }

      // SSRF防护：禁止访问内网地址
      const parsedUrl = new URL(url);
      const hostname = parsedUrl.hostname;
      const blockedHosts = [
        'localhost', '127.0.0.1', '0.0.0.0', '::1',
        '169.254.169.254', // 云服务元数据
        'metadata.google.internal'
      ];
      const blockedPatterns = [
        /^10\./, // 10.0.0.0/8
        /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // 172.16.0.0/12
        /^192\.168\./, // 192.168.0.0/16
        /^0\./, // 0.0.0.0/8
        /^\[::/, // IPv6 内网地址
      ];

      if (blockedHosts.includes(hostname.toLowerCase()) || 
          blockedPatterns.some(pattern => pattern.test(hostname))) {
        return res.status(400).json({
          success: false,
          error: '禁止访问内网地址'
        });
      }

      // 下载文件
      const fetch = (await import('node-fetch')).default;
      const response = await fetch(url, { timeout: 30000 });

      if (!response.ok) {
        throw new Error(`下载失败: HTTP ${response.status}`);
      }

      // 保存到临时文件
      const tempFile = path.join(this.uploadDir, `url-${Date.now()}.zip`);
      const writeStream = fs.createWriteStream(tempFile);

      await new Promise((resolve, reject) => {
        response.body.pipe(writeStream);
        response.body.on('error', reject);
        writeStream.on('error', reject);
        writeStream.on('finish', resolve);
      });

      const stat = fs.statSync(tempFile);
      const metadata = {
        source: 'url',
        content_type: 'application/zip',
        file_size: stat.size
      };

      const result = await this.skillService.processUpload(tempFile, metadata);

      res.json({
        success: true,
        message: '技能包从URL导入成功',
        data: {
          upload: result.upload,
          skill: result.skill
        }
      });
    } catch (error) {
      console.error('从URL导入错误:', error);
      res.status(500).json({
        success: false,
        error: '从URL导入失败',
        message: error.message
      });
    }
  }

  // 下载技能包
  downloadSkill(req, res) {
    try {
      const { name, version } = req.params;
      const skill = this.skillService.getSkillByNameVersion(name, version);

      if (!skill) {
        return res.status(404).json({
          success: false,
          error: '技能包不存在'
        });
      }

      // 获取文件路径
      const filePath = path.join(this.skillService.uploadDir, skill.file_hash + '.zip');
      
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({
          success: false,
          error: '技能包文件不存在'
        });
      }

      // 设置响应头以触发文件下载
      res.setHeader('Content-Disposition', `attachment; filename="${name}-v${version}.zip"`);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', fs.statSync(filePath).size);

      const fileStream = fs.createReadStream(filePath);

      fileStream.on('error', (error) => {
        console.error('文件流错误:', error);
        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            error: '文件读取失败'
          });
        } else {
          res.destroy();
        }
      });

      fileStream.pipe(res);
    } catch (error) {
      console.error('下载技能包错误:', error);
      res.status(500).json({
        success: false,
        error: '下载技能包失败',
        message: error.message
      });
    }
  }

  // 获取单个技能包详情
  getSkillById(req, res) {
    try {
      const { id } = req.params;
      const skill = this.skillService.getSkillById(id);

      if (!skill) {
        return res.status(404).json({
          success: false,
          error: '未找到技能包'
        });
      }

      res.json({
        success: true,
        data: skill
      });
    } catch (error) {
      console.error('获取技能包详情错误:', error);
      res.status(500).json({
        success: false,
        error: '获取技能包详情失败',
        message: error.message
      });
    }
  }

  // 删除技能包
  deleteSkill(req, res) {
    try {
      const { id } = req.params;
      this.skillService.deleteSkill(id);

      res.json({
        success: true,
        message: '技能包已删除'
      });
    } catch (error) {
      console.error('删除技能包错误:', error);
      res.status(500).json({
        success: false,
        error: '删除技能包失败',
        message: error.message
      });
    }
  }

  // 批量删除技能
  batchDeleteSkills(req, res) {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ success: false, error: '技能ID列表不能为空' });
      }
      const results = this.skillService.batchDelete(ids);
      res.json({ success: true, message: '批量删除完成', data: results });
    } catch (error) {
      console.error('批量删除技能错误:', error);
      res.status(500).json({ success: false, error: '批量删除失败', message: error.message });
    }
  }

  // 批量启用/禁用技能
  batchToggleSkills(req, res) {
    try {
      const { ids, active } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ success: false, error: '技能ID列表不能为空' });
      }
      if (typeof active !== 'boolean') {
        return res.status(400).json({ success: false, error: 'active 必须是布尔值' });
      }
      const results = this.skillService.batchToggleActive(ids, active);
      res.json({ success: true, message: active ? '批量启用完成' : '批量禁用完成', data: results });
    } catch (error) {
      console.error('批量切换技能状态错误:', error);
      res.status(500).json({ success: false, error: '批量操作失败', message: error.message });
    }
  }

  // 批量更新标签
  batchUpdateTags(req, res) {
    try {
      const { ids, tags } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ success: false, error: '技能ID列表不能为空' });
      }
      if (!Array.isArray(tags)) {
        return res.status(400).json({ success: false, error: 'tags 必须是数组' });
      }
      const results = this.skillService.batchUpdateTags(ids, tags);
      res.json({ success: true, message: '批量标签更新完成', data: results });
    } catch (error) {
      console.error('批量更新标签错误:', error);
      res.status(500).json({ success: false, error: '批量标签更新失败', message: error.message });
    }
  }

  // 批量下载技能
  async batchDownloadSkills(req, res) {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ success: false, error: '技能ID列表不能为空' });
      }

      const skills = this.skillService.getSkillsByIds(ids);
      if (skills.length === 0) {
        return res.status(404).json({ success: false, error: '未找到任何技能' });
      }

      let addedCount = 0;
      for (const skill of skills) {
        const filePath = path.join(this.skillService.uploadDir, skill.file_hash + '.zip');
        if (fs.existsSync(filePath)) {
          addedCount++;
        }
      }

      if (addedCount === 0) {
        return res.status(404).json({ success: false, error: '未找到可下载的文件' });
      }

      // 使用流式传输避免内存峰值
      res.setHeader('Content-Disposition', 'attachment; filename="skills-batch.zip"');
      res.setHeader('Content-Type', 'application/zip');

      const archive = archiver('zip', { zlib: { level: 6 } });
      archive.on('error', (err) => {
        if (!res.headersSent) {
          console.error('批量下载技能错误:', err);
          res.status(500).json({ success: false, error: '批量下载失败', message: err.message });
        } else {
          res.destroy();
        }
      });
      archive.pipe(res);

      for (const skill of skills) {
        const filePath = path.join(this.skillService.uploadDir, skill.file_hash + '.zip');
        if (fs.existsSync(filePath)) {
          archive.file(filePath, { name: `skills/${skill.name}-${skill.version}/${path.basename(filePath)}` });
        }
      }

      await archive.finalize();
    } catch (error) {
      if (!res.headersSent) {
        console.error('批量下载技能错误:', error);
        res.status(500).json({ success: false, error: '批量下载失败', message: error.message });
      }
    }
  }

  // 更新技能
  updateSkill(req, res) {
    try {
      const { id } = req.params;
      const data = req.body;
      const result = this.skillService.updateSkill(id, data);
      res.json({ success: true, message: '技能包更新成功', data: result });
    } catch (error) {
      console.error('更新技能包错误:', error);
      res.status(500).json({ success: false, error: '更新失败', message: error.message });
    }
  }

  // 获取所有版本
  getAllVersions(req, res) {
    try {
      const { name } = req.params;
      const versions = this.skillService.getAllVersions(name);
      res.json({ success: true, data: versions, total: versions.length });
    } catch (error) {
      console.error('获取版本列表错误:', error);
      res.status(500).json({ success: false, error: '获取版本列表失败', message: error.message });
    }
  }

  // 获取最新版本
  getLatestVersion(req, res) {
    try {
      const { name } = req.params;
      const skill = this.skillService.getLatestVersion(name);

      if (!skill) {
        return res.status(404).json({
          success: false,
          error: '未找到技能包'
        });
      }

      res.json({
        success: true,
        data: skill
      });
    } catch (error) {
      console.error('获取最新版本错误:', error);
      res.status(500).json({
        success: false,
        error: '获取最新版本失败',
        message: error.message
      });
    }
  }

  getRouter() {
    return router;
  }
}

module.exports = SkillController;
