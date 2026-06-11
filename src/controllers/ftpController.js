'use strict';

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

class FtpController {
  constructor(db) {
    this.db = db;
    this.ftpDir = path.join(__dirname, '../../uploads/ftp');
    
    // Ensure FTP directory exists
    if (!fs.existsSync(this.ftpDir)) {
      fs.mkdirSync(this.ftpDir, { recursive: true });
    }

    // Configure multer for file uploads
    this.upload = multer({
      storage: multer.diskStorage({
        destination: (req, file, cb) => {
          cb(null, this.ftpDir);
        },
        filename: (req, file, cb) => {
          // Decode UTF-8 filename
          const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
          cb(null, originalName);
        }
      }),
      limits: {
        fileSize: 100 * 1024 * 1024 // 100MB limit
      },
      fileFilter: (req, file, cb) => {
        // Allow common file types
        const allowedTypes = [
          'text/plain', 'text/markdown', 'text/csv', 'text/html', 'text/css', 'text/javascript',
          'application/json', 'application/xml', 'application/javascript', 'application/typescript',
          'application/zip', 'application/x-zip', 'application/x-zip-compressed',
          'application/x-rar-compressed', 'application/x-7z-compressed',
          'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'image/jpeg', 'image/png', 'image/gif', 'image/svg+xml', 'image/webp',
          'audio/mpeg', 'audio/wav', 'audio/ogg',
          'video/mp4', 'video/avi', 'video/quicktime'
        ];
        
        const ext = path.extname(file.originalname).toLowerCase();
        const zipExts = ['.zip', '.rar', '.7z', '.tar', '.gz'];
        const docExts = ['.md', '.txt', '.doc', '.docx', '.pdf', '.xls', '.xlsx', '.csv'];
        const imgExts = ['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp', '.bmp', '.ico'];
        const audioExts = ['.mp3', '.wav', '.ogg', '.flac', '.aac'];
        const videoExts = ['.mp4', '.avi', '.mov', '.mkv', '.webm'];
        const codeExts = ['.json', '.xml', '.js', '.ts', '.html', '.css', '.py', '.go', '.java', '.c', '.cpp', '.h', '.rs', '.rb', '.php', '.sh', '.yaml', '.yml', '.toml'];
        
        const allAllowedExts = [...zipExts, ...docExts, ...imgExts, ...audioExts, ...videoExts, ...codeExts];
        const isAllowedMime = allowedTypes.includes(file.mimetype);
        const isAllowedExt = allAllowedExts.includes(ext);
        
        if (isAllowedMime && isAllowedExt) {
          cb(null, true);
        } else if (isAllowedMime && ext === '') {
          cb(null, true);
        } else if (isAllowedExt && file.mimetype === 'application/octet-stream') {
          cb(null, true);
        } else {
          cb(new Error('不支持的文件类型'), false);
        }
      }
    });

    this.router = express.Router();
    this.setupRoutes();
  }

  setupRoutes() {
    // List files
    this.router.get('/ftp/list', this.listFiles.bind(this));
    
    // Upload files - accept both 'file' and 'files' field names
    this.router.post('/ftp/upload', this.upload.any(), this.uploadFiles.bind(this));
    
    // Download file
    this.router.get('/ftp/download/:filename', this.downloadFile.bind(this));
    
    // Preview file (text)
    this.router.get('/ftp/preview/:filename', this.previewFile.bind(this));
    
    // Delete file
    this.router.delete('/ftp/:filename', this.deleteFile.bind(this));
    this.router.delete('/ftp/delete/:filename', this.deleteFile.bind(this));
    
    // Update file notes
    this.router.put('/ftp/notes/:filename', this.updateFileNotes.bind(this));
    
    // Batch delete files
    this.router.post('/ftp/batch-delete', this.batchDeleteFiles.bind(this));
    
    // Auto-cleanup old files
    this.router.post('/ftp/cleanup', this.cleanupOldFiles.bind(this));
    this.router.get('/ftp/cleanup/stats', this.getCleanupStats.bind(this));
  }

  getRouter() {
    return this.router;
  }

  // List files in FTP directory
  listFiles(req, res) {
    try {
      const requestedPath = req.query.path || '/';
      const searchQuery = req.query.search || '';
      
      // 安全路径解析：防止目录遍历
      const fullPath = path.resolve(this.ftpDir, requestedPath === '/' ? '' : requestedPath);
      const ftpDirWithSep = this.ftpDir.endsWith(path.sep) ? this.ftpDir : this.ftpDir + path.sep;
      if (!fullPath.startsWith(ftpDirWithSep) && fullPath !== this.ftpDir) {
        return res.status(400).json({
          success: false,
          error: '无效的路径'
        });
      }

      if (!fs.existsSync(fullPath)) {
        return res.status(404).json({
          success: false,
          error: '目录不存在'
        });
      }

      const stats = fs.statSync(fullPath);
      if (!stats.isDirectory()) {
        return res.status(400).json({
          success: false,
          error: '路径不是目录'
        });
      }

      const files = fs.readdirSync(fullPath);
      const fileList = [];
      const searchLower = searchQuery.toLowerCase();

      for (const file of files) {
        const filePath = path.join(fullPath, file);
        try {
          const fileStats = fs.statSync(filePath);
          const relativePath = path.join(requestedPath, file);
          
          // Search filter: if search query provided, filter by filename
          if (searchQuery && !file.toLowerCase().includes(searchLower)) {
            continue;
          }
          
          // Get notes from database
          let notes = '';
          try {
            const stmt = this.db.prepare('SELECT notes FROM ftp_files WHERE filename = ?');
            const row = stmt.get(file);
            if (row) {
              notes = row.notes || '';
            }
          } catch (dbError) {
            // Ignore database errors
          }

          fileList.push({
            filename: file,
            type: fileStats.isDirectory() ? 'directory' : 'file',
            size: fileStats.size,
            modified: fileStats.mtime.toISOString(),
            path: relativePath,
            notes: notes
          });
        } catch (statError) {
          // Skip files that can't be accessed
          continue;
        }
      }

      // Sort: directories first, then by name
      fileList.sort((a, b) => {
        if (a.type === 'directory' && b.type !== 'directory') return -1;
        if (a.type !== 'directory' && b.type === 'directory') return 1;
        return a.filename.localeCompare(b.filename);
      });

      res.json({
        success: true,
        data: {
          files: fileList,
          path: requestedPath,
          search: searchQuery || undefined
        }
      });
    } catch (error) {
      console.error('列出文件错误:', error);
      res.status(500).json({
        success: false,
        error: '列出文件失败',
        message: error.message
      });
    }
  }

  // Upload files
  uploadFiles(req, res) {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          success: false,
          error: '没有上传文件'
        });
      }

      // If single file, return single file object
      if (req.files.length === 1) {
        const file = req.files[0];
        res.json({
          success: true,
          message: '文件上传成功',
          data: {
            filename: file.filename,
            size: file.size,
            path: file.path
          }
        });
      } else {
        // Multiple files
        const uploadedFiles = req.files.map(file => ({
          filename: file.filename,
          size: file.size,
          path: file.path
        }));

        res.json({
          success: true,
          message: `成功上传 ${uploadedFiles.length} 个文件`,
          data: uploadedFiles
        });
      }
    } catch (error) {
      console.error('上传文件错误:', error);
      res.status(500).json({
        success: false,
        error: '上传文件失败',
        message: error.message
      });
    }
  }

  // 安全路径解析：防止目录遍历
  resolveSafePath(filePath) {
    const resolved = path.resolve(this.ftpDir, filePath);
    const ftpDirWithSep = this.ftpDir.endsWith(path.sep) ? this.ftpDir : this.ftpDir + path.sep;
    if (!resolved.startsWith(ftpDirWithSep) && resolved !== this.ftpDir) {
      return null;
    }
    return resolved;
  }

  // Download file
  downloadFile(req, res) {
    try {
      const { filename } = req.params;
      if (!filename) {
        return res.status(400).json({ success: false, error: '文件名不能为空' });
      }

      const filePath = this.resolveSafePath(filename);
      if (!filePath) {
        return res.status(400).json({ success: false, error: '无效的文件路径' });
      }

      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: '文件不存在' });
      }

      const stats = fs.statSync(filePath);
      if (stats.isDirectory()) {
        return res.status(400).json({ success: false, error: '不能下载目录' });
      }

      const displayName = path.basename(filename);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(displayName)}"`);
      res.setHeader('Content-Length', stats.size);
      
      const readStream = fs.createReadStream(filePath);
      readStream.pipe(res);
    } catch (error) {
      console.error('下载文件错误:', error);
      res.status(500).json({ success: false, error: '下载文件失败', message: error.message });
    }
  }

  // Preview file (text content)
  previewFile(req, res) {
    try {
      const { filename } = req.params;
      if (!filename) {
        return res.status(400).json({ success: false, error: '文件名不能为空' });
      }

      const filePath = this.resolveSafePath(filename);
      if (!filePath) {
        return res.status(400).json({ success: false, error: '无效的文件路径' });
      }

      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: '文件不存在' });
      }

      const stats = fs.statSync(filePath);
      if (stats.isDirectory()) {
        return res.status(400).json({ success: false, error: '不能预览目录' });
      }

      const ext = path.extname(filename).toLowerCase();
      const textExtensions = ['.txt', '.md', '.json', '.js', '.ts', '.jsx', '.tsx', '.py', '.rb', '.go', '.rs', '.html', '.css', '.scss', '.less', '.yaml', '.yml', '.toml', '.log', '.env', '.sh', '.bash', '.zsh', '.fish', '.ps1', '.bat', '.cmd', '.xml', '.csv'];
      
      if (!textExtensions.includes(ext)) {
        return res.status(400).json({ success: false, error: '不支持预览此文件类型' });
      }

      const maxSize = 1024 * 1024;
      const content = fs.readFileSync(filePath, 'utf8').substring(0, maxSize);
      
      res.json({
        success: true,
        data: {
          filename: path.basename(filename),
          content: content,
          truncated: stats.size > maxSize
        }
      });
    } catch (error) {
      console.error('预览文件错误:', error);
      res.status(500).json({ success: false, error: '预览文件失败', message: error.message });
    }
  }

  // Delete file
  deleteFile(req, res) {
    try {
      const { filename } = req.params;
      if (!filename) {
        return res.status(400).json({ success: false, error: '文件名不能为空' });
      }

      const filePath = this.resolveSafePath(filename);
      if (!filePath) {
        return res.status(400).json({ success: false, error: '无效的文件路径' });
      }

      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: '文件不存在' });
      }

      const stats = fs.statSync(filePath);
      if (stats.isDirectory()) {
        fs.rmSync(filePath, { recursive: true, force: true });
      } else {
        fs.unlinkSync(filePath);
      }

      try {
        const stmt = this.db.prepare('DELETE FROM ftp_files WHERE filename = ?');
        stmt.run(path.basename(filename));
      } catch (dbError) {
        // Ignore database errors
      }

      res.json({ success: true, message: '文件删除成功' });
    } catch (error) {
      console.error('删除文件错误:', error);
      res.status(500).json({ success: false, error: '删除文件失败', message: error.message });
    }
  }

  // Update file notes
  updateFileNotes(req, res) {
    try {
      const { filename } = req.params;
      const { notes } = req.body;

      if (!filename) {
        return res.status(400).json({ success: false, error: '文件名不能为空' });
      }

      const filePath = this.resolveSafePath(filename);
      if (!filePath) {
        return res.status(400).json({ success: false, error: '无效的文件路径' });
      }

      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: '文件不存在' });
      }

      const stmt = this.db.prepare(`
        INSERT INTO ftp_files (filename, original_name, size, mime_type, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(filename) DO UPDATE SET
        notes = excluded.notes,
        updated_at = excluded.updated_at
      `);

      const stats = fs.statSync(filePath);
      
      stmt.run(
        path.basename(filename),
        path.basename(filename),
        stats.size,
        '',
        notes || '',
        new Date().toISOString(),
        new Date().toISOString()
      );

      res.json({
        success: true,
        message: '文件备注更新成功',
        data: {
          filename: path.basename(filename),
          notes: notes || ''
        }
      });
    } catch (error) {
      console.error('更新文件备注错误:', error);
      res.status(500).json({
        success: false,
        error: '更新文件备注失败',
        message: error.message
      });
    }
  }

  // 清理旧文件
  cleanupOldFiles(req, res) {
    try {
      const daysToKeep = parseInt(req.body.days_to_keep) || 30;
      const maxFiles = parseInt(req.body.max_files) || 1000;
      const dryRun = req.body.dry_run === true;
      
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
      
      const files = fs.readdirSync(this.ftpDir);
      const filesToDelete = [];
      let totalSize = 0;
      
      // 扫描需要删除的文件
      for (const file of files) {
        const filePath = path.join(this.ftpDir, file);
        try {
          const stats = fs.statSync(filePath);
          
          if (stats.isFile()) {
            const isOld = stats.mtime < cutoffDate;
            const isOverLimit = files.length - filesToDelete.length > maxFiles;
            
            if (isOld || isOverLimit) {
              filesToDelete.push({
                filename: file,
                size: stats.size,
                modified: stats.mtime.toISOString(),
                reason: isOld ? '过期' : '超过数量限制'
              });
              totalSize += stats.size;
            }
          }
        } catch (error) {
          // 忽略无法访问的文件
          continue;
        }
      }
      
      // 如果不是试运行，执行删除
      let deletedCount = 0;
      if (!dryRun) {
        for (const file of filesToDelete) {
          try {
            const filePath = path.join(this.ftpDir, file.filename);
            fs.unlinkSync(filePath);
            deletedCount++;
            
            // 从数据库中删除记录
            try {
              const stmt = this.db.prepare('DELETE FROM ftp_files WHERE filename = ?');
              stmt.run(file.filename);
            } catch (dbError) {
              // 忽略数据库错误
            }
          } catch (error) {
            console.error(`删除文件 ${file.filename} 失败:`, error);
          }
        }
      }
      
      res.json({
        success: true,
        message: dryRun ? '试运行完成' : `成功清理 ${deletedCount} 个文件`,
        data: {
          dry_run: dryRun,
          days_to_keep: daysToKeep,
          max_files: maxFiles,
          files_to_delete: filesToDelete.length,
          deleted_count: deletedCount,
          total_size: totalSize,
          files: filesToDelete.slice(0, 100) // 最多返回100个文件信息
        }
      });
    } catch (error) {
      console.error('清理旧文件错误:', error);
      res.status(500).json({
        success: false,
        error: '清理旧文件失败',
        message: error.message
      });
    }
  }

  // 获取清理统计信息
  getCleanupStats(req, res) {
    try {
      const files = fs.readdirSync(this.ftpDir);
      let totalSize = 0;
      let oldestFile = null;
      let newestFile = null;
      const fileTypes = {};
      
      for (const file of files) {
        const filePath = path.join(this.ftpDir, file);
        try {
          const stats = fs.statSync(filePath);
          
          if (stats.isFile()) {
            totalSize += stats.size;
            
            // 统计文件类型
            const ext = path.extname(file).toLowerCase() || '无扩展名';
            fileTypes[ext] = (fileTypes[ext] || 0) + 1;
            
            // 找最旧和最新的文件
            if (!oldestFile || stats.mtime < oldestFile.modified) {
              oldestFile = { filename: file, modified: stats.mtime.toISOString() };
            }
            if (!newestFile || stats.mtime > newestFile.modified) {
              newestFile = { filename: file, modified: stats.mtime.toISOString() };
            }
          }
        } catch (error) {
          continue;
        }
      }
      
      res.json({
        success: true,
        data: {
          total_files: files.length,
          total_size: totalSize,
          total_size_mb: Math.round(totalSize / (1024 * 1024) * 100) / 100,
          oldest_file: oldestFile,
          newest_file: newestFile,
          file_types: fileTypes
        }
      });
    } catch (error) {
      console.error('获取清理统计信息错误:', error);
      res.status(500).json({
        success: false,
        error: '获取清理统计信息失败',
        message: error.message
      });
    }
  }

  // Batch delete multiple files
  batchDeleteFiles(req, res) {
    try {
      const { filenames } = req.body;

      if (!Array.isArray(filenames) || filenames.length === 0) {
        return res.status(400).json({ success: false, error: '文件名列表不能为空' });
      }

      const results = { success: [], failed: [] };

      for (const filename of filenames) {
        try {
          const filePath = this.resolveSafePath(filename);
          if (!filePath) {
            results.failed.push({ filename, error: '无效的文件路径' });
            continue;
          }

          if (!fs.existsSync(filePath)) {
            results.failed.push({ filename, error: '文件不存在' });
            continue;
          }

          const stats = fs.statSync(filePath);
          if (stats.isDirectory()) {
            fs.rmSync(filePath, { recursive: true, force: true });
          } else {
            fs.unlinkSync(filePath);
          }

          try {
            const stmt = this.db.prepare('DELETE FROM ftp_files WHERE filename = ?');
            stmt.run(path.basename(filename));
          } catch (dbError) {
            // Ignore database errors
          }

          results.success.push(filename);
        } catch (error) {
          results.failed.push({ filename, error: error.message });
        }
      }

      res.json({
        success: true,
        data: {
          total: filenames.length,
          success_count: results.success.length,
          failed_count: results.failed.length,
          results: results
        }
      });
    } catch (error) {
      console.error('批量删除文件错误:', error);
      res.status(500).json({
        success: false,
        error: '批量删除文件失败',
        message: error.message
      });
    }
  }
}

module.exports = FtpController;
