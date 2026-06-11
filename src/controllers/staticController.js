const express = require('express');
const path = require('path');
const fs = require('fs');

const PROJECT_ROOT = path.join(__dirname, '..', '..');

class StaticController {
  constructor(db, docsDir) {
    this.db = db;
    this.docsDir = docsDir;
    this.router = express.Router();
    this.setupRoutes();
  }

  setupRoutes() {
    // 特定页面路由
    this.router.get('/login', this.serveLogin.bind(this));
    this.router.get('/register', this.serveRegister.bind(this));
    this.router.get('/system-settings', this.serveSystemSettings.bind(this));
    this.router.get('/docs/:id.html', this.serveDocPage.bind(this));
  }

  serveLogin(req, res) {
    res.sendFile(path.join(PROJECT_ROOT, 'public', 'login.html'));
  }

  serveRegister(req, res) {
    res.sendFile(path.join(PROJECT_ROOT, 'public', 'register.html'));
  }

  serveSystemSettings(req, res) {
    const sessionId = req.cookies?.session_id;
    if (sessionId) {
      const session = this.db.prepare(
        'SELECT s.id, u.is_admin FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ? AND s.expires_at > datetime("now")'
      ).get(sessionId);
      if (session && session.is_admin) {
        return res.sendFile(path.join(PROJECT_ROOT, 'public', 'system-settings.html'));
      }
    }
    res.redirect('/login');
  }

  serveDocPage(req, res) {
    try {
      const filePath = path.join(this.docsDir, `${req.params.id}.md`);
      if (!fs.existsSync(filePath)) {
        return res.status(404).sendFile(path.join(PROJECT_ROOT, 'public', 'index.html'));
      }
      const content = fs.readFileSync(filePath, 'utf8');
      const titleMatch = content.match(/^#\s+(.+)/m);
      const title = titleMatch ? titleMatch[1] : req.params.id;
      const escapedTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      
      res.send(`
        <!DOCTYPE html>
        <html lang="zh-CN">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${escapedTitle} - SkillHub</title>
          <link rel="stylesheet" href="/css/style.css">
          <style>
            body { margin: 0; padding: 2rem; background: var(--color-bg); }
            .doc-container { max-width: 900px; margin: 0 auto; background: var(--color-surface); padding: 2rem; border-radius: var(--radius-lg); box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
            .doc-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem; padding-bottom: 1rem; border-bottom: 1px solid var(--color-border); }
            .doc-header h1 { margin: 0; font-size: 1.5rem; }
            .back-btn { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem; background: var(--color-primary); color: white; border-radius: var(--radius-sm); text-decoration: none; font-size: 0.875rem; }
            .back-btn:hover { opacity: 0.9; }
            .doc-content { line-height: 1.7; }
            .doc-content h1, .doc-content h2, .doc-content h3 { margin-top: 1.5rem; margin-bottom: 0.75rem; }
            .doc-content p { margin-bottom: 1rem; }
            .doc-content code { background: var(--color-surface-hover); padding: 0.2rem 0.4rem; border-radius: 3px; font-family: var(--font-mono); font-size: 0.875em; }
            .doc-content pre { background: var(--color-surface-hover); padding: 1rem; border-radius: var(--radius-md); overflow-x: auto; }
            .doc-content pre code { background: none; padding: 0; }
            .doc-content blockquote { border-left: 4px solid var(--color-primary); padding-left: 1rem; margin: 1rem 0; color: var(--color-text-secondary); }
            .doc-content ul, .doc-content ol { padding-left: 1.5rem; }
            .doc-content a { color: var(--color-primary); }
          </style>
        </head>
        <body>
          <div class="doc-container">
            <div class="doc-header">
              <h1>${escapedTitle}</h1>
              <a href="/" class="back-btn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                返回 SkillHub
              </a>
            </div>
            <div class="doc-content" id="docContent"></div>
          </div>
          <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
          <script>
            const content = ${JSON.stringify(content)};
            document.getElementById('docContent').innerHTML = marked.parse(content);
          </script>
        </body>
        </html>
      `);
    } catch (error) {
      console.error('文档直链访问错误:', error);
      res.status(500).json({ success: false, error: '文档加载失败' });
    }
  }

  getRouter() {
    return this.router;
  }
}

module.exports = StaticController;