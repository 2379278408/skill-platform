const path = require('path');
const AiUsageLogger = require('../middleware/aiUsageLogger');

class AiOptimizedController {
  constructor(db, skillService) {
    this.db = db;
    this.skillService = skillService;
    this.aiUsageLogger = new AiUsageLogger(db);
    this.router = require('express').Router();
    this.setupRoutes();
  }

  setupRoutes() {
    // 获取技能包列表（AI优化格式）
    this.router.get('/skills', this.listSkillsAi.bind(this));
    
    // 获取单个技能包详情（AI优化格式）
    this.router.get('/skills/:name/:version', this.getSkillAi.bind(this));
    
    // 批量获取技能包元数据
    this.router.get('/skills/metadata', this.getSkillsMetadata.bind(this));
    
    // 版本推荐
    this.router.get('/skills/recommend', this.recommendVersion.bind(this));
    
    // 批量下载
    this.router.post('/skills/batch-download', this.batchDownload.bind(this));
    
    // AI 使用统计
    this.router.get('/usage/stats', this.getUsageStats.bind(this));
    this.router.get('/usage/daily', this.getDailyStats.bind(this));
    this.router.get('/usage/keys', this.getKeyStats.bind(this));
    this.router.post('/usage/cleanup', this.cleanupLogs.bind(this));
  }

  // AI优化的技能包列表
  async listSkillsAi(req, res) {
    try {
      const filters = {
        search: req.query.search,
        tag: req.query.tag,
        limit: parseInt(req.query.limit) || 100,
        offset: parseInt(req.query.offset) || 0
      };

      const skills = this.skillService.getAllSkills(filters);
      const total = this.skillService.getSkillsCount(filters);
      
      const aiResponse = {
        status: 'success',
        result: skills.map(skill => ({
          skill_name: skill.name,
          version: skill.version,
          description: skill.description,
          author: skill.author,
          tags: skill.tags,
          download_url: `/api/v1/download/${skill.name}/${skill.version}`,
          function_signatures: skill.entry_points,
          usage_example: skill.notes ? `// ${skill.notes}` : '',
          compatibility: skill.compatibility,
          dependencies: skill.dependencies,
          metadata: {
            last_updated: skill.updated_at,
            file_size: skill.file_size,
            file_hash: skill.file_hash
          }
        })),
        pagination: {
          limit: filters.limit,
          offset: filters.offset,
          total: total
        }
      };

      res.json(aiResponse);
    } catch (error) {
      console.error('AI技能列表错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '获取技能列表失败'
      });
    }
  }

  // AI优化的单个技能包详情
  async getSkillAi(req, res) {
    try {
      const { name, version } = req.params;
      const skill = this.skillService.getSkillByNameVersion(name, version);
      
      if (!skill) {
        return res.status(404).json({
          status: 'error',
          error: 'SKILL_NOT_FOUND',
          message: '技能包不存在'
        });
      }

      const aiResponse = {
        status: 'success',
        result: {
          skill_name: skill.name,
          version: skill.version,
          description: skill.description,
          author: skill.author,
          tags: skill.tags,
          download_url: `/api/v1/download/${skill.name}/${skill.version}`,
          function_signatures: skill.entry_points,
          usage_example: skill.notes ? `// ${skill.notes}` : '',
          compatibility: skill.compatibility,
          dependencies: skill.dependencies,
          metadata: {
            last_updated: skill.updated_at,
            file_size: skill.file_size,
            file_hash: skill.file_hash
          }
        }
      };

      res.json(aiResponse);
    } catch (error) {
      console.error('AI技能详情错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '获取技能详情失败'
      });
    }
  }

  // 批量获取元数据
  async getSkillsMetadata(req, res) {
    try {
      const names = req.query.names ? req.query.names.split(',') : [];
      
      if (names.length === 0) {
        return res.status(400).json({
          status: 'error',
          error: 'INVALID_INPUT',
          message: '必须提供技能包名称列表'
        });
      }

      const metadata = [];
      for (const name of names) {
        const latest = this.skillService.getLatestVersion(name);
        if (latest) {
          metadata.push({
            skill_name: latest.name,
            version: latest.version,
            download_url: `/api/v1/download/${latest.name}/${latest.version}`,
            function_signatures: latest.entry_points,
            compatibility: latest.compatibility
          });
        }
      }

      res.json({
        status: 'success',
        result: metadata
      });
    } catch (error) {
      console.error('批量元数据错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '获取元数据失败'
      });
    }
  }

  // 版本推荐
  async recommendVersion(req, res) {
    try {
      const { skill_name, ai_platform, ai_version } = req.query;
      
      if (!skill_name) {
        return res.status(400).json({
          status: 'error',
          error: 'INVALID_INPUT',
          message: '必须提供技能包名称'
        });
      }

      // 获取所有版本的技能包
      const allVersions = this.skillService.getAllSkills({ search: skill_name });
      
      if (allVersions.length === 0) {
        return res.status(404).json({
          status: 'error',
          error: 'SKILL_NOT_FOUND',
          message: '技能包不存在'
        });
      }

      // 如果没有提供AI平台信息，返回最新版本
      if (!ai_platform || !ai_version) {
        const latest = allVersions[0]; // getAllSkills returns sorted by created_at DESC
        return res.json({
          status: 'success',
          result: {
            recommended_version: latest.version,
            reason: 'Latest version available',
            alternatives: allVersions.slice(1, 4).map(s => s.version)
          }
        });
      }

      // 查找兼容的版本
      let compatibleVersion = null;
      let fallbackVersion = allVersions[0]; // 默认最新版本

      for (const skill of allVersions) {
        if (skill.compatibility && skill.compatibility.length > 0) {
          // 检查兼容性声明
          for (const compat of skill.compatibility) {
            // 简单的兼容性匹配：platform >= version
            const compatMatch = compat.match(/(\w+)\s*(>=|<=|==|>|<)\s*(.+)/);
            if (compatMatch) {
              const platform = compatMatch[1].trim();
              const operator = compatMatch[2];
              const requiredVersion = compatMatch[3].trim();
              
              if (platform.toLowerCase() === ai_platform.toLowerCase()) {
                if (this.checkVersionCompatibility(ai_version, requiredVersion, operator)) {
                  compatibleVersion = skill;
                  break;
                }
              }
            }
          }
        }
        
        if (compatibleVersion) break;
      }

      const recommendation = {
        recommended_version: compatibleVersion ? compatibleVersion.version : fallbackVersion.version,
        reason: compatibleVersion ? 
          `Compatible with ${ai_platform} ${ai_version}` : 
          `No compatible version found, using latest: ${fallbackVersion.version}`,
        alternatives: allVersions
          .filter(s => s.version !== (compatibleVersion ? compatibleVersion.version : fallbackVersion.version))
          .slice(0, 3)
          .map(s => s.version)
      };

      res.json({
        status: 'success',
        result: recommendation
      });
    } catch (error) {
      console.error('版本推荐错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '版本推荐失败'
      });
    }
  }

  // 版本兼容性检查
  checkVersionCompatibility(currentVersion, requiredVersion, operator) {
    try {
      const current = this.parseVersion(currentVersion);
      const required = this.parseVersion(requiredVersion);
      
      switch (operator) {
        case '>=':
          return this.compareVersions(current, required) >= 0;
        case '>':
          return this.compareVersions(current, required) > 0;
        case '<=':
          return this.compareVersions(current, required) <= 0;
        case '<':
          return this.compareVersions(current, required) < 0;
        case '==':
        case '=':
          return this.compareVersions(current, required) === 0;
        default:
          return true; // 默认兼容
      }
    } catch (e) {
      console.warn('版本比较失败:', e);
      return true; // 安全默认值
    }
  }

  // 解析版本号
  parseVersion(version) {
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/);
    if (!match) {
      throw new Error(`Invalid version format: ${version}`);
    }
    return {
      major: parseInt(match[1]),
      minor: parseInt(match[2]),
      patch: parseInt(match[3]),
      prerelease: match[4],
      build: match[5]
    };
  }

  // 比较版本号
  compareVersions(v1, v2) {
    // 比较主版本
    if (v1.major !== v2.major) {
      return v1.major - v2.major;
    }
    // 比较次版本
    if (v1.minor !== v2.minor) {
      return v1.minor - v2.minor;
    }
    // 比较修订版本
    if (v1.patch !== v2.patch) {
      return v1.patch - v2.patch;
    }
    // 预发布版本处理（简化）
    if (v1.prerelease || v2.prerelease) {
      if (!v1.prerelease) return 1; // 正式版 > 预发布版
      if (!v2.prerelease) return -1; // 预发布版 < 正式版
      return v1.prerelease.localeCompare(v2.prerelease);
    }
    return 0;
  }

  // 批量下载
  async batchDownload(req, res) {
    try {
      const { skills } = req.body;
      
      if (!Array.isArray(skills) || skills.length === 0) {
        return res.status(400).json({
          status: 'error',
          error: 'INVALID_INPUT',
          message: '必须提供技能包列表'
        });
      }

      const downloadList = [];
      for (const skill of skills) {
        const found = this.skillService.getSkillByNameVersion(skill.name, skill.version);
        if (found) {
          downloadList.push({
            skill_name: found.name,
            version: found.version,
            download_url: `/api/v1/download/${found.name}/${found.version}`,
            file_hash: found.file_hash
          });
        }
      }

      res.json({
        status: 'success',
        result: {
          downloads: downloadList,
          total: downloadList.length
        }
      });
    } catch (error) {
      console.error('批量下载错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '批量下载失败'
      });
    }
  }

  // 获取使用统计
  async getUsageStats(req, res) {
    try {
      const days = parseInt(req.query.days) || 30;
      const apiKeyId = req.query.api_key_id || null;
      
      const stats = this.aiUsageLogger.getStats(apiKeyId, days);
      
      res.json({
        status: 'success',
        result: {
          period_days: days,
          api_key_id: apiKeyId,
          endpoints: stats
        }
      });
    } catch (error) {
      console.error('获取使用统计错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '获取使用统计失败'
      });
    }
  }

  // 获取每日统计
  async getDailyStats(req, res) {
    try {
      const days = parseInt(req.query.days) || 30;
      const stats = this.aiUsageLogger.getDailyStats(days);
      
      res.json({
        status: 'success',
        result: {
          period_days: days,
          daily: stats
        }
      });
    } catch (error) {
      console.error('获取每日统计错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '获取每日统计失败'
      });
    }
  }

  // 获取 API Key 统计
  async getKeyStats(req, res) {
    try {
      const days = parseInt(req.query.days) || 30;
      const stats = this.aiUsageLogger.getApiKeyStats(days);
      
      res.json({
        status: 'success',
        result: {
          period_days: days,
          api_keys: stats
        }
      });
    } catch (error) {
      console.error('获取 API Key 统计错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '获取 API Key 统计失败'
      });
    }
  }

  // 清理旧日志
  async cleanupLogs(req, res) {
    try {
      const daysToKeep = parseInt(req.body.days_to_keep) || 90;
      const deletedCount = this.aiUsageLogger.cleanupOldLogs(daysToKeep);
      
      res.json({
        status: 'success',
        result: {
          deleted_count: deletedCount,
          days_kept: daysToKeep
        }
      });
    } catch (error) {
      console.error('清理日志错误:', error);
      res.status(500).json({
        status: 'error',
        error: 'INTERNAL_SERVER_ERROR',
        message: '清理日志失败'
      });
    }
  }

  getRouter() {
    return this.router;
  }
}

module.exports = AiOptimizedController;