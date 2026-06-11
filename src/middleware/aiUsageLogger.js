'use strict';

/**
 * AI 使用统计日志中间件
 * 记录 AI API 的使用情况
 */
class AiUsageLogger {
  constructor(db) {
    this.db = db;
  }

  /**
   * Express 中间件函数
   */
  middleware() {
    return (req, res, next) => {
      const startTime = Date.now();
      
      // 保存原始的 res.end 方法
      const originalEnd = res.end;
      
      // 重写 res.end 方法以记录日志
      res.end = function(chunk, encoding) {
        // 恢复原始方法
        res.end = originalEnd;
        
        // 调用原始方法
        res.end(chunk, encoding);
        
        // 计算响应时间
        const responseTime = Date.now() - startTime;
        
        // 获取 API Key ID
        const apiKeyId = req.apiKey?.key_id || null;
        
        // 只记录 AI API 请求
        if (req.originalUrl.startsWith('/api/v1/ai/')) {
          try {
            const stmt = this.db.prepare(`
              INSERT INTO ai_usage_logs (api_key_id, endpoint, method, response_time, status_code, user_agent, ip_address)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `);
            
            stmt.run(
              apiKeyId,
              req.originalUrl,
              req.method,
              responseTime,
              res.statusCode,
              req.get('User-Agent') || '',
              req.ip || req.connection?.remoteAddress || ''
            );
          } catch (error) {
            console.error('AI 使用日志记录失败:', error);
          }
        }
      }.bind(this);
      
      next();
    };
  }

  /**
   * 获取使用统计
   */
  getStats(apiKeyId = null, days = 30) {
    try {
      let query = `
        SELECT 
          endpoint,
          method,
          COUNT(*) as request_count,
          AVG(response_time) as avg_response_time,
          MAX(response_time) as max_response_time,
          MIN(response_time) as min_response_time,
          SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
          SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) as error_count
        FROM ai_usage_logs
        WHERE created_at >= datetime('now', '-' || ? || ' days')
      `;
      
      const params = [days];
      
      if (apiKeyId) {
        query += ' AND api_key_id = ?';
        params.push(apiKeyId);
      }
      
      query += ' GROUP BY endpoint, method ORDER BY request_count DESC';
      
      const stmt = this.db.prepare(query);
      return stmt.all(...params);
    } catch (error) {
      console.error('获取 AI 使用统计失败:', error);
      return [];
    }
  }

  /**
   * 获取每日使用统计
   */
  getDailyStats(days = 30) {
    try {
      const stmt = this.db.prepare(`
        SELECT 
          DATE(created_at) as date,
          COUNT(*) as request_count,
          AVG(response_time) as avg_response_time,
          SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
          SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) as error_count
        FROM ai_usage_logs
        WHERE created_at >= datetime('now', '-' || ? || ' days')
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      `);
      
      return stmt.all(days);
    } catch (error) {
      console.error('获取每日 AI 使用统计失败:', error);
      return [];
    }
  }

  /**
   * 获取 API Key 使用统计
   */
  getApiKeyStats(days = 30) {
    try {
      const stmt = this.db.prepare(`
        SELECT 
          ak.key_id,
          ak.description,
          COUNT(aul.id) as request_count,
          AVG(aul.response_time) as avg_response_time,
          MAX(aul.created_at) as last_used
        FROM api_keys ak
        LEFT JOIN ai_usage_logs aul ON ak.key_id = aul.api_key_id
          AND aul.created_at >= datetime('now', '-' || ? || ' days')
        GROUP BY ak.key_id, ak.description
        ORDER BY request_count DESC
      `);
      
      return stmt.all(days);
    } catch (error) {
      console.error('获取 API Key 使用统计失败:', error);
      return [];
    }
  }

  /**
   * 清理旧日志
   */
  cleanupOldLogs(daysToKeep = 90) {
    try {
      const stmt = this.db.prepare(`
        DELETE FROM ai_usage_logs
        WHERE created_at < datetime('now', '-' || ? || ' days')
      `);
      
      const result = stmt.run(daysToKeep);
      return result.changes;
    } catch (error) {
      console.error('清理旧日志失败:', error);
      return 0;
    }
  }
}

module.exports = AiUsageLogger;
