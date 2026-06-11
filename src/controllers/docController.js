const express = require('express');
const path = require('path');
const fs = require('fs');
const fsp = require('fs').promises;
const crypto = require('crypto');

const PROJECT_ROOT = path.join(__dirname, '..', '..');

class DocController {
  constructor(db, docsDir) {
    this.db = db;
    this.docsDir = docsDir;
    this.router = express.Router();
    this.setupRoutes();
  }

  setupRoutes() {
    this.router.get('/docs', this.listDocs.bind(this));
    this.router.get('/docs/:id', this.getDoc.bind(this));
    this.router.put('/docs/:id', this.updateDoc.bind(this));
    this.router.delete('/docs/:id', this.deleteDoc.bind(this));
    this.router.get('/docs/:id/versions', this.getVersions.bind(this));
    this.router.get('/docs/:id/versions/:versionId', this.getVersion.bind(this));
    this.router.post('/docs/:id/versions/:versionId/rollback', this.rollbackVersion.bind(this));
  }

  async listDocs(req, res) {
    try {
      try {
        await fsp.access(this.docsDir);
      } catch {
        await fsp.mkdir(this.docsDir, { recursive: true });
      }
      const files = (await fsp.readdir(this.docsDir)).filter(f => f.endsWith('.md'));
      const docs = await Promise.all(files.map(async file => {
        const content = await fsp.readFile(path.join(this.docsDir, file), 'utf8');
        const titleMatch = content.match(/^#\s+(.+)/m);
        const stats = await fsp.stat(path.join(this.docsDir, file));
        return {
          id: file.replace('.md', ''),
          filename: file,
          title: titleMatch ? titleMatch[1] : file.replace('.md', ''),
          updated_at: stats.mtime.toISOString()
        };
      }));
      res.json({ success: true, data: docs });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async getDoc(req, res) {
    try {
      const filePath = path.join(this.docsDir, `${req.params.id}.md`);
      try {
        await fsp.access(filePath);
      } catch {
        return res.status(404).json({ success: false, error: '文档不存在' });
      }
      const content = await fsp.readFile(filePath, 'utf8');
      res.json({ success: true, data: { id: req.params.id, content } });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async updateDoc(req, res) {
    try {
      const { content, title } = req.body;
      const filePath = path.join(this.docsDir, `${req.params.id}.md`);
      
      try {
        await fsp.access(filePath);
        const oldContent = await fsp.readFile(filePath, 'utf8');
        this.saveDocVersion(req.params.id, oldContent, title, req.apiKey?.key_id || 'system', '更新前自动保存');
      } catch {
        // File doesn't exist, no need to save version
      }
      
      await fsp.writeFile(filePath, content, 'utf8');
      this.saveDocVersion(req.params.id, content, title, req.apiKey?.key_id || 'system', '保存新版本');
      
      res.json({ success: true, message: '文档已保存' });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async deleteDoc(req, res) {
    try {
      const filePath = path.join(this.docsDir, `${req.params.id}.md`);
      try {
        await fsp.access(filePath);
        await fsp.unlink(filePath);
      } catch {
        // File doesn't exist, ignore
      }
      res.json({ success: true, message: '文档已删除' });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  getVersions(req, res) {
    try {
      const stmt = this.db.prepare(`
        SELECT version_id, doc_id, title, created_at, created_by, change_summary
        FROM doc_versions
        WHERE doc_id = ?
        ORDER BY created_at DESC
      `);
      const versions = stmt.all(req.params.id);
      res.json({ success: true, data: versions });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  getVersion(req, res) {
    try {
      const stmt = this.db.prepare(`
        SELECT version_id, doc_id, content, title, created_at, created_by, change_summary
        FROM doc_versions
        WHERE version_id = ? AND doc_id = ?
      `);
      const version = stmt.get(req.params.versionId, req.params.id);
      if (!version) {
        return res.status(404).json({ success: false, error: '版本不存在' });
      }
      res.json({ success: true, data: version });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async rollbackVersion(req, res) {
    try {
      const stmt = this.db.prepare(`
        SELECT content, title
        FROM doc_versions
        WHERE version_id = ? AND doc_id = ?
      `);
      const version = stmt.get(req.params.versionId, req.params.id);
      if (!version) {
        return res.status(404).json({ success: false, error: '版本不存在' });
      }
      
      const filePath = path.join(this.docsDir, `${req.params.id}.md`);
      await fsp.writeFile(filePath, version.content, 'utf8');
      
      this.saveDocVersion(req.params.id, version.content, version.title, req.apiKey?.key_id || 'system', `回滚到版本 ${req.params.versionId}`);
      
      res.json({ success: true, message: '文档已回滚' });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  saveDocVersion(docId, content, title, createdBy, changeSummary = '') {
    try {
      const versionId = crypto.randomUUID();
      const stmt = this.db.prepare(`
        INSERT INTO doc_versions (version_id, doc_id, content, title, created_at, created_by, change_summary)
        VALUES (?, ?, ?, ?, datetime('now'), ?, ?)
      `);
      stmt.run(versionId, docId, content, title || '', createdBy, changeSummary);
    } catch (error) {
      console.error('保存文档版本失败:', error);
    }
  }

  getRouter() {
    return this.router;
  }
}

module.exports = DocController;