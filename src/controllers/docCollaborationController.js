// 文档协作控制器
const express = require('express');

class DocCollaborationController {
  constructor(db) {
    this.db = db;
    this.router = express.Router();
    this.setupRoutes();
    
    // 内存中的实时文档状态（生产环境应使用 Redis 或 WebSocket）
    this.documentStates = new Map();
  }

  setupRoutes() {
    // 获取文档实时状态
    this.router.get('/docs/:id/realtime', this.authenticate, this.getDocumentRealtime.bind(this));
    
    // 更新文档实时状态
    this.router.post('/docs/:id/realtime', this.authenticate, this.updateDocumentRealtime.bind(this));
    
    // 获取协作者列表
    this.router.get('/docs/:id/collaborators', this.authenticate, this.getCollaborators.bind(this));
  }

  authenticate(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: '未登录'
      });
    }
    next();
  }

  // 获取文档实时状态
  async getDocumentRealtime(req, res) {
    try {
      const docId = req.params.id;
      const state = this.documentStates.get(docId) || null;
      
      res.json({
        success: true,
        data: state
      });
    } catch (error) {
      console.error('获取文档实时状态错误:', error);
      res.status(500).json({
        success: false,
        error: '获取文档实时状态失败',
        message: error.message
      });
    }
  }

  // 更新文档实时状态
  async updateDocumentRealtime(req, res) {
    try {
      const docId = req.params.id;
      const { content, cursorPosition, userId } = req.body;
      
      if (!content && !cursorPosition) {
        return res.status(400).json({
          success: false,
          error: '必须提供内容或光标位置'
        });
      }
      
      // 更新文档状态
      const currentState = this.documentStates.get(docId) || {};
      const newState = {
        ...currentState,
        content: content !== undefined ? content : currentState.content,
        collaborators: currentState.collaborators || {},
        updatedAt: new Date().toISOString()
      };
      
      if (userId && cursorPosition !== undefined) {
        newState.collaborators[userId] = {
          cursorPosition,
          lastActive: new Date().toISOString()
        };
      }
      
      // 清理不活跃的协作者（5分钟内无活动）
      const now = new Date();
      Object.keys(newState.collaborators).forEach(collabId => {
        const lastActive = new Date(newState.collaborators[collabId].lastActive);
        if (now - lastActive > 5 * 60 * 1000) {
          delete newState.collaborators[collabId];
        }
      });
      
      this.documentStates.set(docId, newState);
      
      res.json({
        success: true,
        message: '文档状态更新成功'
      });
    } catch (error) {
      console.error('更新文档实时状态错误:', error);
      res.status(500).json({
        success: false,
        error: '更新文档实时状态失败',
        message: error.message
      });
    }
  }

  // 获取协作者列表
  async getCollaborators(req, res) {
    try {
      const docId = req.params.id;
      const state = this.documentStates.get(docId);
      
      if (!state) {
        return res.json({
          success: true,
          data: []
        });
      }
      
      const collaborators = Object.entries(state.collaborators).map(([userId, info]) => ({
        userId,
        cursorPosition: info.cursorPosition,
        lastActive: info.lastActive
      }));
      
      res.json({
        success: true,
        data: collaborators
      });
    } catch (error) {
      console.error('获取协作者列表错误:', error);
      res.status(500).json({
        success: false,
        error: '获取协作者列表失败',
        message: error.message
      });
    }
  }

  getRouter() {
    return this.router;
  }
}

module.exports = DocCollaborationController;