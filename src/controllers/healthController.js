const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const PROJECT_ROOT = path.join(__dirname, '..', '..');

class HealthController {
  constructor(db, ftpDir) {
    this.db = db;
    this.ftpDir = ftpDir;
    this.router = express.Router();
    this.setupRoutes();
  }

  setupRoutes() {
    this.router.get('/health', this.basicHealthCheck.bind(this));
    this.router.get('/health/detailed', this.detailedHealthCheck.bind(this));
  }

  basicHealthCheck(req, res) {
    const healthCheck = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      uptime: process.uptime(),
      dependencies: {
        database: 'ok'
      }
    };
    
    try {
      this.db.prepare('SELECT 1').get();
    } catch (error) {
      healthCheck.status = 'degraded';
      healthCheck.dependencies.database = 'error';
      healthCheck.error = error.message;
    }
    
    const statusCode = healthCheck.status === 'ok' ? 200 : 503;
    res.status(statusCode).json(healthCheck);
  }

  detailedHealthCheck(req, res) {
    const startTime = Date.now();
    const healthCheck = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      uptime: process.uptime(),
      system: {
        platform: process.platform,
        arch: process.arch,
        nodeVersion: process.version,
        memory: {
          total: Math.round(process.memoryUsage().heapTotal / (1024 * 1024)),
          used: Math.round(process.memoryUsage().heapUsed / (1024 * 1024)),
          external: Math.round(process.memoryUsage().external / (1024 * 1024)),
          rss: Math.round(process.memoryUsage().rss / (1024 * 1024))
        },
        cpu: {
          usage: process.cpuUsage()
        }
      },
      dependencies: {
        database: {
          status: 'ok',
          responseTime: 0
        },
        filesystem: {
          status: 'ok',
          ftpDir: this.ftpDir,
          exists: fs.existsSync(this.ftpDir)
        }
      },
      statistics: {
        skills: 0,
        apiKeys: 0,
        users: 0,
        ftpFiles: 0,
        aiUsageLogs: 0
      }
    };
    
    try {
      const dbStart = Date.now();
      this.db.prepare('SELECT 1').get();
      healthCheck.dependencies.database.responseTime = Date.now() - dbStart;
      
      const skillsCount = this.db.prepare('SELECT COUNT(*) as count FROM skills').get();
      healthCheck.statistics.skills = skillsCount.count;
      
      const apiKeysCount = this.db.prepare('SELECT COUNT(*) as count FROM api_keys').get();
      healthCheck.statistics.apiKeys = apiKeysCount.count;
      
      const usersCount = this.db.prepare('SELECT COUNT(*) as count FROM users').get();
      healthCheck.statistics.users = usersCount.count;
      
      const ftpFilesCount = this.db.prepare('SELECT COUNT(*) as count FROM ftp_files').get();
      healthCheck.statistics.ftpFiles = ftpFilesCount.count;
      
      const aiUsageLogsCount = this.db.prepare('SELECT COUNT(*) as count FROM ai_usage_logs').get();
      healthCheck.statistics.aiUsageLogs = aiUsageLogsCount.count;
    } catch (error) {
      healthCheck.status = 'degraded';
      healthCheck.dependencies.database.status = 'error';
      healthCheck.dependencies.database.error = error.message;
    }
    
    try {
      const ftpStats = fs.statSync(this.ftpDir);
      healthCheck.dependencies.filesystem.writable = true;
      healthCheck.dependencies.filesystem.stats = {
        created: ftpStats.birthtime.toISOString(),
        modified: ftpStats.mtime.toISOString()
      };
    } catch (error) {
      healthCheck.dependencies.filesystem.status = 'error';
      healthCheck.dependencies.filesystem.error = error.message;
    }
    
    healthCheck.responseTime = Date.now() - startTime;
    
    const statusCode = healthCheck.status === 'ok' ? 200 : 503;
    res.status(statusCode).json(healthCheck);
  }

  getRouter() {
    return this.router;
  }
}

module.exports = HealthController;