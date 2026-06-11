'use strict';

// ============================================================================
// SkillHub - 技能管理中心 JavaScript
// ============================================================================

// i18n 国际化模块
const i18n = {
  locale: localStorage.getItem('language') || window.defaultLanguage || 'zh-CN',
  translations: {},
  
  async loadTranslations(locale) {
    try {
      const response = await fetch(`/locales/${locale}/translation.json`);
      if (response.ok) {
        this.translations[locale] = await response.json();
        this.locale = locale;
        localStorage.setItem('language', locale);
        this.applyTranslations();
      }
    } catch (error) {
      console.error('加载翻译失败:', error);
    }
  },
  
  t(key, params = {}) {
    const keys = key.split('.');
    let value = this.translations[this.locale];
    
    for (const k of keys) {
      if (value && typeof value === 'object') {
        value = value[k];
      } else {
        return key;
      }
    }
    
    if (typeof value !== 'string') return key;
    
    // 替换参数 {{param}}
    return value.replace(/\{\{(\w+)\}\}/g, (match, param) => {
      return params[param] !== undefined ? params[param] : match;
    });
  },
  
  applyTranslations() {
    // 更新所有带有 data-i18n 属性的元素
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      const translation = this.t(key);
      if (translation !== key) {
        el.textContent = translation;
      }
    });
    
    // 更新所有带有 data-i18n-placeholder 属性的元素
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      const translation = this.t(key);
      if (translation !== key) {
        el.placeholder = translation;
      }
    });
    
    // 更新所有带有 data-i18n-title 属性的元素
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      const translation = this.t(key);
      if (translation !== key) {
        el.title = translation;
      }
    });
  },
  
  init() {
    // 加载当前语言的翻译
    this.loadTranslations(this.locale);
    
    // 设置语言选择器
    const languageSelect = document.getElementById('languageSelect');
    if (languageSelect) {
      languageSelect.value = this.locale;
      languageSelect.addEventListener('change', (e) => {
        this.loadTranslations(e.target.value);
      });
    }
  }
};

const App = {
  state: {
    currentPage: 'dashboard',
    apiKey: localStorage.getItem('apiKey') || 'sk_admin_default_key_change_me',
    currentUser: null,
    skills: [],
    apiKeys: [],
    docs: [],
    currentDocId: null,
    docPreviewVisible: false,
    docVersions: [],
    autoSaveTimer: null,
    docAutoSaveEnabled: true,
    docAutoSaveInterval: 30000,
    networkRetryCount: 3,
    networkRetryDelay: 1000,
    // FTP state
    ftpFiles: [],
    ftpCurrentPath: '/',
    ftpSelectedFiles: new Set(),
    ftpSearchQuery: '',
    ftpViewMode: 'list',
    ftpSortBy: 'name',
    ftpSortAsc: true,
    ftpLastSelectedIndex: -1
  },

  // 初始化
  init() {
    i18n.init();
    this.checkAuthStatus();
    this.setupNavigation();
    this.setupSearch();
    this.setupUploadHandlers();
    this.setupUrlForm();
    this.setupKeyboardShortcuts();
    this.setupDocEditor();
    this.setupAutoSave();
  },

  // 检查认证状态
  async checkAuthStatus() {
    try {
      const response = await fetch('/api/v1/auth/me', {
        credentials: 'include'
      });
      
      if (response.ok) {
        const data = await response.json();
        this.state.currentUser = data.data;
        this.updateUserUI();
        this.loadDashboard();
      } else {
        window.location.href = '/login';
      }
    } catch (error) {
      console.error('检查认证状态失败:', error);
      window.location.href = '/login';
    }
  },

  // 更新用户界面
  updateUserUI() {
    const userMenu = document.querySelector('.user-menu');
    if (userMenu && this.state.currentUser) {
      userMenu.innerHTML = `
        <div class="user-avatar">${this.state.currentUser.username.charAt(0).toUpperCase()}</div>
        <span class="user-name">${this.escapeHtml(this.state.currentUser.username)}</span>
        <button class="logout-btn" onclick="App.logout()" title="退出登录">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
        </button>
      `;
    }
  },

  // 登出
  async logout() {
    try {
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });
    } catch (error) {
      console.error('登出请求失败:', error);
    } finally {
      window.location.href = '/login';
    }
  },

  // 导航设置
  setupNavigation() {
    document.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const page = link.dataset.page;
        this.switchPage(page);
      });
    });

    // 侧边栏切换（移动端）
    const toggle = document.getElementById('sidebarToggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
      });
    }
  },

  // 页面切换
  switchPage(page) {
    // 更新导航状态
    document.querySelectorAll('.nav-link').forEach(link => {
      link.classList.toggle('active', link.dataset.page === page);
    });

    // 更新页面可见性
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(`page-${page}`).classList.add('active');

    // 更新标题和面包屑
    const titles = {
      'dashboard': '仪表板',
      'skills': '技能包',
      'docs': '文档',
      'upload': '导入技能',
      'api-keys': 'API 密钥',
      'ftp': '文件管理'
    };

    document.getElementById('pageTitle').textContent = titles[page];
    document.getElementById('breadcrumbCurrent').textContent = titles[page];

    this.state.currentPage = page;

    // 加载数据
    switch(page) {
      case 'dashboard': this.loadDashboard(); break;
      case 'skills': this.loadSkills(); break;
      case 'docs': this.loadDocs(); break;
      case 'api-keys': this.loadApiKeys(); break;
      case 'ftp': this.loadFtpFiles(); break;
    }
  },

  // 全局搜索
  setupSearch() {
    const searchInput = document.getElementById('globalSearch');
    if (searchInput) {
      searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          this.switchPage('skills');
          document.getElementById('skillSearch').value = searchInput.value;
          this.filterSkills();
        }
      });
    }
  },

  // 键盘快捷键
  setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // Ctrl+K / Cmd+K 聚焦搜索
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        document.getElementById('globalSearch')?.focus();
      }

      // FTP 页面快捷键
      const isFtpPage = document.getElementById('page-ftp')?.classList.contains('active');
      if (isFtpPage) {
        // Ctrl+A / Cmd+A: 全选
        if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
          const activeEl = document.activeElement;
          if (activeEl.tagName !== 'INPUT' && activeEl.tagName !== 'TEXTAREA') {
            e.preventDefault();
            this.toggleFtpSelectAll(true);
          }
        }

        // Escape: 清除选中
        if (e.key === 'Escape' && this.state.ftpSelectedFiles.size > 0) {
          e.preventDefault();
          this.clearFtpSelection();
        }

        // Delete/Backspace: 批量删除
        if (e.key === 'Delete' && this.state.ftpSelectedFiles.size > 0) {
          const activeEl = document.activeElement;
          if (activeEl.tagName !== 'INPUT' && activeEl.tagName !== 'TEXTAREA') {
            e.preventDefault();
            this.deleteSelectedFtpFiles();
          }
        }
      }
    });
  },

  // API 请求封装 - 带重试机制
  async api(endpoint, options = {}) {
    const url = `/api/v1${endpoint}`;
    const config = {
      credentials: 'include',
      headers: {
        'X-API-Key': this.state.apiKey,
        ...options.headers
      },
      ...options
    };

    let lastError;
    for (let attempt = 1; attempt <= this.state.networkRetryCount; attempt++) {
      try {
        const response = await fetch(url, config);
        
        // 401 未授权，跳转到登录
        if (response.status === 401) {
          window.location.href = '/login';
          throw new Error('未授权');
        }

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || data.error || '请求失败');
        }

        return data;
      } catch (error) {
        lastError = error;
        if (attempt === this.state.networkRetryCount) {
          throw new Error(`请求失败 (已重试${this.state.networkRetryCount}次): ${lastError.message}`);
        }
        await new Promise(resolve => setTimeout(resolve, this.state.networkRetryDelay * attempt));
      }
    }
  },

  // ==========================================================================
  // 仪表板
  // ==========================================================================

  async loadDashboard() {
    try {
      const [skillsData, keysData] = await Promise.all([
        this.api('/skills').catch(() => ({ success: true, data: [] })),
        this.api('/keys').catch(() => ({ success: true, data: [] }))
      ]);

      // 更新统计
      const skills = skillsData.data || [];
      const keys = keysData.data || [];

      document.getElementById('statSkills').textContent = skills.length;
      document.getElementById('statUploads').textContent = skills.length;
      document.getElementById('statKeys').textContent = keys.length;
      document.getElementById('statDownloads').textContent = '0';

      // 最近活动
      this.renderRecentActivity(skills.slice(0, 5));
    } catch (error) {
      console.error('加载仪表板失败:', error);
    }
  },

  renderRecentActivity(skills) {
    const container = document.getElementById('recentActivityList');

    if (!skills.length) {
      container.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
          <p>暂无活动记录</p>
        </div>
      `;
      return;
    }

    container.innerHTML = skills.map(skill => `
      <div class="activity-item">
        <div class="activity-icon upload">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
          </svg>
        </div>
        <div class="activity-content">
          <div class="activity-title">${skill.name} <span class="text-mono text-muted">v${skill.version}</span></div>
          <div class="activity-time">${this.formatDate(skill.created_at)}</div>
        </div>
      </div>
    `).join('');
  },

  // ==========================================================================
  // 技能包管理
  // ==========================================================================

  async loadSkills(search = '') {
    const container = document.getElementById('skillsTableBody');
    container.innerHTML = `
      <div class="table-loading">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    `;

    try {
      const endpoint = search ? `/skills?search=${encodeURIComponent(search)}` : '/skills';
      const data = await this.api(endpoint);
      this.state.skills = data.data || [];
      this.renderSkillsTable();
    } catch (error) {
      container.innerHTML = `<div class="empty-state"><p>加载失败: ${this.escapeHtml(error.message)}</p></div>`;
    }
  },

  renderSkillsTable() {
    const container = document.getElementById('skillsTableBody');

    if (!this.state.skills.length) {
      container.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
          </svg>
          <p>暂无技能包</p>
        </div>
      `;
      return;
    }

    container.innerHTML = this.state.skills.map(skill => `
      <div class="table-row">
        <div class="col col-name">
          <div class="skill-name">${this.escapeHtml(skill.name)}</div>
          <div class="skill-author">${this.escapeHtml(skill.author || '未知作者')}</div>
        </div>
        <div class="col col-version">
          <span class="version-badge-sm">v${this.escapeHtml(skill.version)}</span>
        </div>
        <div class="col col-tags">
          <div class="tag-list">
            ${(skill.tags || []).slice(0, 3).map(tag => `<span class="tag-sm">${this.escapeHtml(tag)}</span>`).join('')}
          </div>
        </div>
        <div class="col col-date">
          <span class="date-text">${this.formatDate(skill.updated_at)}</span>
        </div>
        <div class="col col-actions">
          <div class="row-actions">
            <button class="btn btn-outline btn-sm" onclick="App.downloadSkill(${JSON.stringify(skill.name)}, ${JSON.stringify(skill.version)})">下载</button>
            <button class="btn btn-outline btn-sm" onclick="App.deleteSkill(${JSON.stringify(skill.id)})" style="color: var(--color-danger); border-color: var(--color-danger-border);">删除</button>
          </div>
        </div>
      </div>
    `).join('');
  },

  filterSkills() {
    const search = document.getElementById('skillSearch').value;
    this.loadSkills(search);
  },

  async downloadSkill(name, version) {
    try {
      // 直接触发文件下载
      const downloadUrl = `/api/v1/download/${name}/${version}`;
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${name}-v${version}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      this.notify('技能包下载已开始', 'success');
    } catch (error) {
      this.notify(`下载失败: ${error.message}`, 'error');
    }
  },

  async deleteSkill(id) {
    if (!confirm('确定要删除此技能包吗？')) return;

    try {
      await this.api(`/skills/${id}`, { method: 'DELETE' });
      this.notify('技能包已删除', 'success');
      this.loadSkills();
    } catch (error) {
      this.notify(`删除失败: ${error.message}`, 'error');
    }
  },

  // ==========================================================================
  // 上传功能
  // ==========================================================================

  setupUploadHandlers() {
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');

    if (!dropZone) return;

    dropZone.addEventListener('click', () => fileInput.click());

    ['dragenter', 'dragover'].forEach(event => {
      dropZone.addEventListener(event, (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(event => {
      dropZone.addEventListener(event, () => {
        dropZone.classList.remove('dragover');
      });
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file && file.name.endsWith('.zip')) {
        this.handleFileUpload(file);
      } else {
        this.notify('请上传 ZIP 格式文件', 'error');
      }
    });

    fileInput.addEventListener('change', (e) => {
      if (e.target.files[0]) {
        this.handleFileUpload(e.target.files[0]);
      }
    });
  },

  async handleFileUpload(file) {
    const progressContainer = document.getElementById('uploadProgress');
    const progressFill = document.getElementById('progressFill');
    const progressPercent = document.getElementById('progressPercent');

    progressContainer.classList.remove('hidden');
    progressFill.style.width = '0%';
    progressPercent.textContent = '0%';

    try {
      const formData = new FormData();
      formData.append('file', file);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/v1/upload');
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-API-Key', this.state.apiKey);

      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          const percent = Math.round((e.loaded / e.total) * 100);
          progressFill.style.width = `${percent}%`;
          progressPercent.textContent = `${percent}%`;
        }
      });

      xhr.addEventListener('load', () => {
        const data = JSON.parse(xhr.responseText);
        
        if (xhr.status === 200 && data.success) {
          this.showUploadResult(data.data.skill);
          this.notify('技能包上传成功', 'success');
        } else {
          throw new Error(data.message || '上传失败');
        }
      });

      xhr.addEventListener('error', () => {
        throw new Error('网络错误');
      });

      xhr.send(formData);
    } catch (error) {
      this.notify(`上传失败: ${error.message}`, 'error');
      progressContainer.classList.add('hidden');
    }
  },

  setupUrlForm() {
    const form = document.getElementById('urlImportForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = document.getElementById('skillUrl').value;

      try {
        const data = await this.api('/upload-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url })
        });

        this.showUploadResult(data.data.skill);
        this.notify('技能包导入成功', 'success');
        document.getElementById('skillUrl').value = '';
      } catch (error) {
        this.notify(`导入失败: ${error.message}`, 'error');
      }
    });
  },

  showUploadResult(skill) {
    const resultCard = document.getElementById('uploadResult');
    document.getElementById('resultTitle').textContent = `"${skill.name}" 已导入`;
    document.getElementById('resultMessage').textContent = `版本 v${skill.version} 已成功添加到技能库`;
    resultCard.classList.remove('hidden');
    document.getElementById('uploadProgress').classList.add('hidden');
  },

  // ==========================================================================
  // API 密钥管理
  // ==========================================================================

  async loadApiKeys() {
    const container = document.getElementById('apiKeysTableBody');
    container.innerHTML = `
      <div class="table-loading">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    `;

    try {
      const data = await this.api('/keys');
      this.state.apiKeys = data.data || [];
      this.renderApiKeysTable();
    } catch (error) {
      container.innerHTML = `<div class="empty-state"><p>加载失败: ${this.escapeHtml(error.message)}</p></div>`;
    }
  },

  renderApiKeysTable() {
    const container = document.getElementById('apiKeysTableBody');

    if (!this.state.apiKeys.length) {
      container.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>
          </svg>
          <p>暂无 API 密钥</p>
        </div>
      `;
      return;
    }

    container.innerHTML = this.state.apiKeys.map(key => `
      <div class="table-row">
        <div class="col col-description">
          <div class="skill-name">${this.escapeHtml(key.description)}</div>
          <div class="skill-author text-mono" style="font-size: 11px;">${this.escapeHtml(key.api_key?.substring(0, 16))}...</div>
        </div>
        <div class="col col-permissions">
          <div class="tag-list">
            ${(key.permissions || []).map(p => `<span class="tag-sm">${this.escapeHtml(p)}</span>`).join('')}
          </div>
        </div>
        <div class="col col-status">
          <span class="status-badge ${key.active ? 'active' : 'inactive'}">
            ${key.active ? '活跃' : '已吊销'}
          </span>
        </div>
        <div class="col col-usage">
          <span class="date-text">${key.usage_count || 0} 次</span>
        </div>
        <div class="col col-actions">
          <div class="row-actions">
            ${key.active ? `
              <button class="btn btn-outline btn-sm" onclick="App.revokeKey('${this.escapeHtml(key.key_id)}')" style="color: var(--color-warning); border-color: var(--color-warning-border);">吊销</button>
            ` : '<span class="text-muted">已吊销</span>'}
          </div>
        </div>
      </div>
    `).join('');
  },

  async revokeKey(keyId) {
    if (!confirm('确定要吊销此 API 密钥吗？吊销后将无法恢复。')) return;

    try {
      await this.api(`/keys/${keyId}/revoke`, { method: 'POST' });
      this.notify('API 密钥已吊销', 'success');
      this.loadApiKeys();
    } catch (error) {
      this.notify(`吊销失败: ${error.message}`, 'error');
    }
  },

  // ==========================================================================
  // 模态框
  // ==========================================================================

  openCreateKeyModal() {
    const modal = document.getElementById('modal');
    const title = document.getElementById('modalTitle');
    const body = document.getElementById('modalBody');

    title.textContent = '创建 API 密钥';
    body.innerHTML = `
      <form id="createKeyForm">
        <div class="form-group">
          <label class="form-label">描述</label>
          <input type="text" id="keyDescription" class="input-field" placeholder="例如：生产环境密钥" required style="width: 100%; height: 40px;">
        </div>
        <div class="form-group">
          <label class="form-label">权限</label>
          <div style="display: flex; flex-wrap: wrap; gap: 8px;">
            <label style="display: flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--color-border); border-radius: 6px; cursor: pointer;">
              <input type="checkbox" value="read" checked> <span style="font-size: 13px;">读取</span>
            </label>
            <label style="display: flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--color-border); border-radius: 6px; cursor: pointer;">
              <input type="checkbox" value="write"> <span style="font-size: 13px;">写入</span>
            </label>
            <label style="display: flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--color-border); border-radius: 6px; cursor: pointer;">
              <input type="checkbox" value="delete"> <span style="font-size: 13px;">删除</span>
            </label>
            <label style="display: flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--color-border); border-radius: 6px; cursor: pointer;">
              <input type="checkbox" value="admin"> <span style="font-size: 13px;">管理员</span>
            </label>
          </div>
        </div>
        <div style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 24px;">
          <button type="button" class="btn btn-outline" onclick="App.closeModal()">取消</button>
          <button type="submit" class="btn btn-primary">创建</button>
        </div>
      </form>
    `;

    document.getElementById('createKeyForm').addEventListener('submit', async (e) => {
      e.preventDefault();

      const description = document.getElementById('keyDescription').value;
      const permissions = Array.from(document.querySelectorAll('#createKeyForm input[type="checkbox"]:checked'))
        .map(cb => cb.value);

      if (!permissions.length) {
        this.notify('请至少选择一个权限', 'error');
        return;
      }

      try {
        const data = await this.api('/keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description, permissions })
        });

        this.notify('API 密钥创建成功', 'success');
        this.closeModal();
        this.loadApiKeys();
      } catch (error) {
        this.notify(`创建失败: ${error.message}`, 'error');
      }
    });

    modal.classList.remove('hidden');
  },

  closeModal() {
    document.getElementById('modal').classList.add('hidden');
  },

  // ==========================================================================
  // 工具函数
  // ==========================================================================

  notify(message, type = 'info') {
    const container = document.getElementById('notifications');
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;

    const icon = type === 'success' 
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';

    notification.innerHTML = `
      <div class="notification-icon">${icon}</div>
      <div class="notification-message">${message}</div>
      <button class="notification-close" onclick="this.parentElement.remove()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    `;

    container.appendChild(notification);

    setTimeout(() => {
      notification.style.opacity = '0';
      notification.style.transform = 'translateX(100%)';
      notification.style.transition = 'all 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }, 4000);
  },

  formatDate(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  },

  // 文档管理
  setupDocEditor() {
    const editor = document.getElementById('docEditor');
    if (editor) {
      editor.addEventListener('input', () => {
        document.getElementById('docSavedStatus').textContent = '未保存';
        document.getElementById('docSavedStatus').className = 'doc-status unsaved';
      });
    }
  },

  async loadDocs() {
    try {
      const res = await this.api('/docs');
      this.state.docs = res.data || [];
      this.renderDocsList();
      if (this.state.docs.length > 0 && !this.state.currentDocId) {
        this.openDoc(this.state.docs[0].id);
      } else if (this.state.docs.length === 0) {
        this.showDocEmptyState();
      }
    } catch (err) {
      this.notify('加载文档列表失败', 'error');
    }
  },

  renderDocsList() {
    const container = document.getElementById('docsList');
    if (this.state.docs.length === 0) {
      container.innerHTML = '<div class="table-empty">暂无文档，点击"新建"创建</div>';
      return;
    }
    container.innerHTML = this.state.docs.map(doc => `
      <div class="doc-list-item ${doc.id === this.state.currentDocId ? 'active' : ''}"
           onclick="App.openDoc('${doc.id}')">
        <div class="doc-item-title">${this.escapeHtml(doc.title)}</div>
        <div class="doc-item-time">${this.formatDate(doc.updated_at)}</div>
      </div>
    `).join('');
  },

  showDocEmptyState() {
    document.getElementById('docTitle').value = '';
    document.getElementById('docEditor').value = '';
    document.getElementById('docsEditorBody').innerHTML = `
      <div class="table-empty" style="display:flex;align-items:center;justify-content:center;height:100%;">
        暂无文档，点击"新建"创建
      </div>
    `;
  },

  async openDoc(id) {
    try {
      const res = await this.api(`/docs/${id}`);
      this.state.currentDocId = id;
      const doc = this.state.docs.find(d => d.id === id);
      document.getElementById('docTitle').value = doc ? doc.title : id;
      document.getElementById('docEditor').value = res.data.content;
      document.getElementById('docSavedStatus').textContent = '已保存';
      document.getElementById('docSavedStatus').className = 'doc-status saved';
      this.renderDocsList();
    } catch (err) {
      this.notify('加载文档失败', 'error');
    }
  },

  createNewDoc() {
    const id = 'doc-' + Date.now();
    const title = prompt('请输入文档标题：', '新文档');
    if (!title) return;
    this.state.currentDocId = id;
    document.getElementById('docTitle').value = title;
    document.getElementById('docEditor').value = `# ${title}\n\n在此输入 Markdown 内容...`;
    document.getElementById('docSavedStatus').textContent = '未保存';
    document.getElementById('docSavedStatus').className = 'doc-status unsaved';
  },

  async deleteCurrentDoc() {
    if (!this.state.currentDocId) return;
    if (!confirm('确定要删除此文档吗？')) return;
    try {
      await this.api(`/docs/${this.state.currentDocId}`, { method: 'DELETE' });
      this.state.currentDocId = null;
      await this.loadDocs();
      this.notify('文档已删除', 'success');
    } catch (err) {
      this.notify('删除失败', 'error');
    }
  },

  toggleDocPreview() {
    this.state.docPreviewVisible = !this.state.docPreviewVisible;
    const preview = document.getElementById('docsPreviewPane');
    const editor = document.getElementById('docsEditorPane');
    if (this.state.docPreviewVisible) {
      preview.classList.remove('hidden');
      editor.style.flex = '0 0 50%';
      preview.style.flex = '0 0 50%';
      this.renderDocPreview();
    } else {
      preview.classList.add('hidden');
      editor.style.flex = '1';
    }
  },

  renderDocPreview() {
    const content = document.getElementById('docEditor').value;
    document.getElementById('docPreview').innerHTML = this.simpleMarkdownRender(content);
  },

  simpleMarkdownRender(text) {
    let html = this.escapeHtml(text);
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>');
    html = html.replace(/^\- (.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');
    html = html.replace(/\n\n/g, '</p><p>');
    html = '<p>' + html + '</p>';
    html = html.replace(/<p><(h[1-3]|ul|blockquote)/g, '<$1');
    html = html.replace(/<\/(h[1-3]|ul|blockquote)><\/p>/g, '</$1>');
    html = html.replace(/<p><\/p>/g, '');
    return html;
  },

  // 导出文档为Markdown文件
  exportDocAsMarkdown() {
    if (!this.state.currentDocId) {
      this.notify('请先选择文档', 'warning');
      return;
    }
    
    const title = document.getElementById('docTitle').value.trim();
    const content = document.getElementById('docEditor').value;
    
    if (!title || !content) {
      this.notify('文档标题或内容为空', 'warning');
      return;
    }
    
    // 创建Blob并触发下载
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    this.notify('文档已导出为Markdown文件', 'success');
  },

  // 复制直链
  copyDirectLink() {
    if (!this.state.currentDocId) {
      this.notify('请先选择文档', 'warning');
      return;
    }
    
    const baseUrl = window.location.origin;
    const docLink = `${baseUrl}/docs/${this.state.currentDocId}.html`;
    
    navigator.clipboard.writeText(docLink).then(() => {
      this.notify('直链已复制到剪贴板', 'success');
    }).catch(() => {
      this.notify('复制失败，请手动复制', 'error');
    });
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  // ==========================================================================
  // 密钥强制修改功能
  // ==========================================================================

  // 检查密钥状态
  async checkKeyStatus() {
    try {
      const data = await this.api('/auth/key-status');
      if (data.data.must_change) {
        this.showKeyChangeModal();
      }
    } catch (error) {
      // 如果检查失败，不阻断应用加载
      console.error('检查密钥状态失败:', error);
    }
  },

  // 显示密钥修改弹窗
  showKeyChangeModal() {
    const modal = document.getElementById('modal');
    const title = document.getElementById('modalTitle');
    const body = document.getElementById('modalBody');

    title.textContent = '首次登录 - 修改 API 密钥';
    body.innerHTML = `
      <div class="key-change-warning">
        <div style="background: #fff3cd; border: 1px solid #ffeaa7; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
          <strong>安全提醒</strong>
          <p style="margin: 8px 0 0 0; font-size: 13px; color: #856404;">
            检测到您正在使用默认 API 密钥。为了安全起见，请立即修改为您的专属密钥。
          </p>
        </div>
        <form id="keyChangeForm">
          <div class="form-group">
            <label class="form-label">当前密钥</label>
            <input type="text" class="input-field" value="${this.state.apiKey}" disabled style="width: 100%; background: #f5f5f5;">
          </div>
          <div class="form-group">
            <label class="form-label">新 API 密钥 <span style="color: #dc3545;">*</span></label>
            <input type="text" id="newApiKey" class="input-field" placeholder="请输入新的 API 密钥 (至少16位)" required style="width: 100%; height: 40px;">
            <small style="color: #666; font-size: 12px;">建议使用随机生成的字符串，长度至少 32 位</small>
          </div>
          <div class="form-group">
            <label class="form-label">密钥描述</label>
            <input type="text" id="newKeyDescription" class="input-field" placeholder="例如：管理员密钥" style="width: 100%; height: 40px;">
          </div>
          <div style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 24px;">
            <button type="submit" class="btn btn-primary">确认修改</button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('keyChangeForm').addEventListener('submit', async (e) => {
      e.preventDefault();

      const newKey = document.getElementById('newApiKey').value;
      const description = document.getElementById('newKeyDescription').value;

      if (newKey.length < 16) {
        this.notify('新密钥长度不能少于16个字符', 'error');
        return;
      }

      try {
        const data = await this.api('/auth/change-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ new_key: newKey, description })
        });

        // 更新本地存储的密钥
        this.state.apiKey = data.data.api_key;
        localStorage.setItem('apiKey', data.data.api_key);
        
        this.notify('密钥修改成功，请妥善保管新密钥', 'success');
        this.closeModal();
        
        // 刷新页面以应用新密钥
        setTimeout(() => window.location.reload(), 1500);
      } catch (error) {
        this.notify(`修改失败: ${error.message}`, 'error');
      }
    });

    modal.classList.remove('hidden');
  },

  // ==========================================================================
  // 自动保存功能
  // ==========================================================================

  // 设置自动保存
  setupAutoSave() {
    if (!this.state.docAutoSaveEnabled) return;

    // 清除现有定时器
    if (this.state.autoSaveTimer) {
      clearInterval(this.state.autoSaveTimer);
    }

    // 设置新的自动保存定时器
    this.state.autoSaveTimer = setInterval(() => {
      if (this.state.currentDocId && this.state.currentPage === 'docs') {
        const statusEl = document.getElementById('docSavedStatus');
        if (statusEl && statusEl.textContent === '未保存') {
          this.saveCurrentDoc(true);
        }
      }
    }, this.state.docAutoSaveInterval);
  },

  // 保存文档（支持静默模式）
  async saveCurrentDoc(isAutoSave = false) {
    if (!this.state.currentDocId) {
      if (!isAutoSave) {
        this.notify('请先选择或创建文档', 'warning');
      }
      return;
    }
    const title = document.getElementById('docTitle').value.trim();
    const content = document.getElementById('docEditor').value;
    try {
      await this.api(`/docs/${this.state.currentDocId}`, {
        method: 'PUT',
        body: JSON.stringify({ title, content })
      });
      const statusEl = document.getElementById('docSavedStatus');
      if (statusEl) {
        statusEl.textContent = isAutoSave ? '自动保存' : '已保存';
        statusEl.className = 'doc-status saved';
      }
      await this.loadDocs();
      if (!isAutoSave) {
        this.notify('文档已保存', 'success');
      }
    } catch (err) {
      if (!isAutoSave) {
        this.notify('保存失败: ' + err.message, 'error');
      } else {
        console.error('自动保存失败:', err);
      }
    }
  },

  // ==========================================================================
  // 文档版本历史
  // ==========================================================================

  // 加载文档版本历史
  async loadDocVersions(docId) {
    try {
      const data = await this.api(`/docs/${docId}/versions`);
      this.state.docVersions = data.data || [];
      this.renderDocVersions();
    } catch (error) {
      this.notify('加载版本历史失败: ' + error.message, 'error');
    }
  },

  // 渲染版本历史列表
  renderDocVersions() {
    const container = document.getElementById('docVersionsList');
    if (!container) return;

    if (!this.state.docVersions.length) {
      container.innerHTML = '<div class="table-empty">暂无版本历史</div>';
      return;
    }

    container.innerHTML = this.state.docVersions.map(version => `
      <div class="version-item" data-version-id="${version.version_id}">
        <div class="version-header">
          <span class="version-time">${this.formatDate(version.created_at)}</span>
          <span class="version-author">${version.created_by}</span>
        </div>
        <div class="version-summary">${this.escapeHtml(version.change_summary || '无变更说明')}</div>
        <div class="version-actions">
          <button class="btn btn-outline btn-sm" onclick="App.viewDocVersion('${version.version_id}')">查看</button>
          <button class="btn btn-outline btn-sm" onclick="App.rollbackDocVersion('${version.version_id}')" 
                  style="color: var(--color-warning); border-color: var(--color-warning-border);">回滚</button>
        </div>
      </div>
    `).join('');
  },

  // 查看特定版本
  async viewDocVersion(versionId) {
    try {
      const data = await this.api(`/docs/${this.state.currentDocId}/versions/${versionId}`);
      // 在预览面板显示历史版本
      this.state.docPreviewVisible = true;
      const preview = document.getElementById('docsPreviewPane');
      const editor = document.getElementById('docsEditorPane');
      preview.classList.remove('hidden');
      editor.style.flex = '0 0 50%';
      preview.style.flex = '0 0 50%';
      document.getElementById('docPreview').innerHTML = this.simpleMarkdownRender(data.data.content);
    } catch (error) {
      this.notify('查看版本失败: ' + error.message, 'error');
    }
  },

  // 回滚到特定版本
  async rollbackDocVersion(versionId) {
    if (!confirm('确定要回滚到此版本吗？当前内容将被覆盖。')) return;

    try {
      await this.api(`/docs/${this.state.currentDocId}/versions/${versionId}/rollback`, {
        method: 'POST'
      });
      this.notify('文档已回滚', 'success');
      // 重新加载当前文档
      await this.openDoc(this.state.currentDocId);
      await this.loadDocVersions(this.state.currentDocId);
    } catch (error) {
      this.notify('回滚失败: ' + error.message, 'error');
    }
  },

  // ==========================================================================
  // FTP 文件管理
  // ==========================================================================

  // 加载 FTP 文件列表
  async loadFtpFiles(path = '/') {
    try {
      this.state.ftpCurrentPath = path;
      this.state.ftpSelectedFiles.clear();
      this.state.ftpLastSelectedIndex = -1;
      this.renderBreadcrumb();
      this.renderFtpSkeleton();
      const data = await this.api(`/ftp/list?path=${encodeURIComponent(path)}`);
      this.state.ftpFiles = (data.data && data.data.files) || [];
      this.renderFtpFiles();
      this.updateFtpFileCount();
      this.updateFtpBulkBar();
      this.updateViewButtons();
    } catch (error) {
      this.notify('加载文件列表失败: ' + error.message, 'error');
    }
  },

  // 渲染骨架屏
  renderFtpSkeleton() {
    const container = document.getElementById('ftpFileList');
    const emptyState = document.getElementById('ftpEmptyState');
    if (!container) return;
    if (emptyState) emptyState.classList.add('hidden');

    let rows = '';
    for (let i = 0; i < 5; i++) {
      rows += `
        <div class="ftp-item skeleton-row">
          <div class="ftp-col ftp-col-select"><div class="skeleton skeleton-sm"></div></div>
          <div class="ftp-col ftp-col-icon"><div class="skeleton skeleton-sm"></div></div>
          <div class="ftp-col ftp-col-name"><div class="skeleton skeleton-md"></div></div>
          <div class="ftp-col ftp-col-size"><div class="skeleton skeleton-sm"></div></div>
          <div class="ftp-col ftp-col-modified"><div class="skeleton skeleton-sm"></div></div>
          <div class="ftp-col ftp-col-notes"><div class="skeleton skeleton-sm"></div></div>
          <div class="ftp-col ftp-col-actions"><div class="skeleton skeleton-sm"></div></div>
        </div>
      `;
    }
    container.innerHTML = `
      <div class="ftp-file-list-header">
        <div class="ftp-col ftp-col-select"><input type="checkbox" disabled></div>
        <div class="ftp-col ftp-col-icon"></div>
        <div class="ftp-col ftp-col-name">文件名</div>
        <div class="ftp-col ftp-col-size">大小</div>
        <div class="ftp-col ftp-col-modified">修改时间</div>
        <div class="ftp-col ftp-col-notes">备注</div>
        <div class="ftp-col ftp-col-actions" style="text-align: right;">操作</div>
      </div>
      ${rows}
    `;
  },

  // 渲染面包屑导航
  renderBreadcrumb() {
    const breadcrumb = document.getElementById('ftpBreadcrumb');
    if (!breadcrumb) return;

    const segments = this.state.ftpCurrentPath.split('/').filter(s => s);
    let html = `<a href="#" class="breadcrumb-item" onclick="App.loadFtpFiles('/'); return false;">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
      根目录
    </a>`;

    let currentPath = '';
    segments.forEach((seg, i) => {
      currentPath += '/' + seg;
      const isLast = i === segments.length - 1;
      html += `<span class="breadcrumb-sep">/</span>`;
      if (isLast) {
        html += `<span class="breadcrumb-item active">${this.escapeHtml(seg)}</span>`;
      } else {
        html += `<a href="#" class="breadcrumb-item" onclick="App.loadFtpFiles(${JSON.stringify(currentPath)}); return false;">${this.escapeHtml(seg)}</a>`;
      }
    });

    breadcrumb.innerHTML = html;
  },

  // 获取排序后的文件列表
  getSortedFiles(files) {
    const { ftpSortBy: sortBy, ftpSortAsc: asc } = this.state;
    return [...files].sort((a, b) => {
      // 文件夹始终在前
      if (a.type === 'directory' && b.type !== 'directory') return -1;
      if (a.type !== 'directory' && b.type === 'directory') return 1;

      let cmp = 0;
      switch (sortBy) {
        case 'name': cmp = a.filename.localeCompare(b.filename); break;
        case 'size': cmp = (a.size || 0) - (b.size || 0); break;
        case 'modified': cmp = new Date(a.modified || 0) - new Date(b.modified || 0); break;
      }
      return asc ? cmp : -cmp;
    });
  },

  // 获取当前可见文件列表
  getVisibleFiles() {
    const query = this.state.ftpSearchQuery.toLowerCase();
    const filtered = query
      ? this.state.ftpFiles.filter(f => f.filename.toLowerCase().includes(query))
      : this.state.ftpFiles;
    return this.getSortedFiles(filtered);
  },

  // 渲染文件列表
  renderFtpFiles() {
    const container = document.getElementById('ftpFileList');
    const emptyState = document.getElementById('ftpEmptyState');
    if (!container) return;

    const visibleFiles = this.getVisibleFiles();

    if (!this.state.ftpFiles.length) {
      container.innerHTML = '';
      if (emptyState) emptyState.classList.remove('hidden');
      return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    if (!visibleFiles.length) {
      container.innerHTML = '<div style="padding: 60px 20px; text-align: center; color: var(--color-text-secondary);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48" style="margin: 0 auto 12px; opacity: 0.4;"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg><p style="margin: 0;">没有匹配的文件</p></div>';
      return;
    }

    if (this.state.ftpViewMode === 'grid') {
      this.renderFtpGrid(container, visibleFiles);
    } else {
      this.renderFtpList(container, visibleFiles);
    }
  },

  // 渲染列表视图
  renderFtpList(container, files) {
    const sortIcon = (col) => {
      if (this.state.ftpSortBy !== col) return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12" style="opacity: 0.3;"><path d="M7 15l5 5 5-5M7 9l5-5 5 5"/></svg>`;
      return this.state.ftpSortAsc
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><path d="M7 15l5 5 5-5"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><path d="M7 9l5-5 5 5"/></svg>`;
    };

    const header = `
      <div class="ftp-file-list-header">
        <div class="ftp-col ftp-col-select">
          <input type="checkbox" id="ftpSelectAllHeader" onchange="App.toggleFtpSelectAll(this.checked)" ${files.length > 0 && this.state.ftpSelectedFiles.size === files.length ? 'checked' : ''}>
        </div>
        <div class="ftp-col ftp-col-icon"></div>
        <div class="ftp-col ftp-col-name sortable-header" onclick="App.sortFtpFiles('name')">文件名 ${sortIcon('name')}</div>
        <div class="ftp-col ftp-col-size sortable-header" onclick="App.sortFtpFiles('size')">大小 ${sortIcon('size')}</div>
        <div class="ftp-col ftp-col-modified sortable-header" onclick="App.sortFtpFiles('modified')">修改时间 ${sortIcon('modified')}</div>
        <div class="ftp-col ftp-col-notes">备注</div>
        <div class="ftp-col ftp-col-actions" style="text-align: right;">操作</div>
      </div>
    `;

    const rows = files.map((file, index) => {
      const isSelected = this.state.ftpSelectedFiles.has(file.filename);
      const isDir = file.type === 'directory';
      const icon = isDir ? this.getFileIcon('folder') : this.getFileIcon(file.filename);
      const ext = isDir ? '' : file.filename.split('.').pop().toLowerCase();
      const size = isDir ? '-' : this.formatFileSize(file.size);
      const modified = this.formatDate(file.modified);
      const notes = file.notes || '';
      const previewAction = this.getPreviewAction(file.filename);

      return `
        <div class="ftp-item ${isSelected ? 'selected' : ''}" 
             data-filename="${this.escapeHtml(file.filename)}"
             data-index="${index}"
             onclick="App.handleFtpRowClick(event, ${JSON.stringify(file.filename)}, ${index})">
          <div class="ftp-col ftp-col-select" onclick="event.stopPropagation()">
            <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="App.toggleFtpFileSelection(${JSON.stringify(file.filename)})">
          </div>
          <div class="ftp-col ftp-col-icon" style="pointer-events: none;">${icon}</div>
          <div class="ftp-col ftp-col-name">
            ${isDir
              ? `<a href="#" class="ftp-folder-link" onclick="event.stopPropagation(); App.loadFtpFiles(${JSON.stringify(file.path)}); return false;">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                  ${this.escapeHtml(file.filename)}
                </a>`
              : `<span class="ftp-file-name">${this.escapeHtml(file.filename)}${ext ? `<span class="ftp-file-ext">${ext}</span>` : ''}</span>`
            }
          </div>
          <div class="ftp-col ftp-col-size" style="pointer-events: none;">${size}</div>
          <div class="ftp-col ftp-col-modified" style="pointer-events: none;">${modified}</div>
          <div class="ftp-col ftp-col-notes">
            <span class="ftp-notes-text" title="${this.escapeHtml(notes)}">${this.escapeHtml(notes) || '-'}</span>
          </div>
          <div class="ftp-col ftp-col-actions" onclick="event.stopPropagation()">
            <div class="ftp-file-actions">
              ${previewAction}
              <button class="btn-icon" onclick="App.editFtpFileNotes(${JSON.stringify(file.filename)}, ${JSON.stringify(notes)})" title="编辑备注">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
              </button>
              <a href="/api/v1/ftp/download/${encodeURIComponent(file.filename)}" class="btn-icon" title="下载">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
              </a>
              <button class="btn-icon btn-danger" onclick="App.deleteFtpFile(${JSON.stringify(file.filename)})" title="删除">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
                  <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = header + rows;
  },

  // 处理行点击选择
  handleFtpRowClick(event, filename, index) {
    // 阻止 checkbox 和链接重复触发
    if (event.target.closest('input, a, button')) return;

    const isCtrl = event.ctrlKey || event.metaKey;
    const isShift = event.shiftKey;

    if (isShift && this.state.ftpLastSelectedIndex >= 0) {
      // Shift+Click: 范围选择
      const start = Math.min(this.state.ftpLastSelectedIndex, index);
      const end = Math.max(this.state.ftpLastSelectedIndex, index);
      const visibleFiles = this.getVisibleFiles();
      for (let i = start; i <= end; i++) {
        this.state.ftpSelectedFiles.add(visibleFiles[i].filename);
      }
    } else if (isCtrl) {
      // Ctrl/Cmd+Click: 切换单个
      if (this.state.ftpSelectedFiles.has(filename)) {
        this.state.ftpSelectedFiles.delete(filename);
      } else {
        this.state.ftpSelectedFiles.add(filename);
      }
      this.state.ftpLastSelectedIndex = index;
    } else {
      // 普通点击: 单选
      this.state.ftpSelectedFiles.clear();
      this.state.ftpSelectedFiles.add(filename);
      this.state.ftpLastSelectedIndex = index;
    }

    this.renderFtpFiles();
    this.updateFtpBulkBar();
  },

  // 排序
  sortFtpFiles(by) {
    if (this.state.ftpSortBy === by) {
      this.state.ftpSortAsc = !this.state.ftpSortAsc;
    } else {
      this.state.ftpSortBy = by;
      this.state.ftpSortAsc = true;
    }
    this.renderFtpFiles();
  },

  // 渲染网格视图
  renderFtpGrid(container, files) {
    const items = files.map((file, index) => {
      const isSelected = this.state.ftpSelectedFiles.has(file.filename);
      const isDir = file.type === 'directory';
      const icon = isDir ? this.getFileIcon('folder') : this.getFileIcon(file.filename);
      const size = isDir ? '-' : this.formatFileSize(file.size);

      return `
        <div class="ftp-grid-item ${isSelected ? 'selected' : ''}"
             data-index="${index}"
             onclick="App.handleGridItemClick(event, ${JSON.stringify(file)}, ${index})">
          <div class="ftp-grid-check" onclick="event.stopPropagation(); App.toggleFtpFileSelection(${JSON.stringify(file.filename)})">
            <input type="checkbox" ${isSelected ? 'checked' : ''}>
          </div>
          <div class="ftp-grid-icon">${icon}</div>
          <div class="ftp-grid-name" title="${this.escapeHtml(file.filename)}">${this.escapeHtml(file.filename)}</div>
          <div class="ftp-grid-meta">${size}</div>
        </div>
      `;
    }).join('');

    container.innerHTML = `<div class="ftp-grid">${items}</div>`;
  },

  // 网格视图点击处理
  handleGridItemClick(event, file, index) {
    if (event.target.closest('input')) return;

    const isCtrl = event.ctrlKey || event.metaKey;
    if (isCtrl) {
      this.toggleFtpFileSelection(file.filename);
      return;
    }

    if (file.type === 'directory') {
      this.loadFtpFiles(file.path);
    } else {
      const previewAction = this.getPreviewAction(file.filename);
      if (previewAction) {
        this.previewFtpFile(file.filename);
      } else {
        window.location.href = `/api/v1/ftp/download/${encodeURIComponent(file.filename)}`;
      }
    }
  },

  // 设置视图模式
  setFtpViewMode(mode) {
    this.state.ftpViewMode = mode;
    this.updateViewButtons();
    this.renderFtpFiles();
  },

  // 更新视图按钮状态
  updateViewButtons() {
    const listBtn = document.getElementById('viewListBtn');
    const gridBtn = document.getElementById('viewGridBtn');
    if (listBtn) listBtn.classList.toggle('active', this.state.ftpViewMode === 'list');
    if (gridBtn) gridBtn.classList.toggle('active', this.state.ftpViewMode === 'grid');
  },

  // 更新文件计数
  updateFtpFileCount() {
    const badge = document.getElementById('ftpFileCount');
    if (badge) {
      const total = this.state.ftpFiles.length;
      const selected = this.state.ftpSelectedFiles.size;
      badge.textContent = selected > 0 ? `已选 ${selected} / ${total}` : `${total} 个文件`;
    }
  },

  // 更新批量操作栏
  updateFtpBulkBar() {
    const bar = document.getElementById('ftpBulkBar');
    const countEl = document.getElementById('ftpSelectedCount');
    const headerCheckbox = document.getElementById('ftpSelectAllHeader');
    const bulkCheckbox = document.getElementById('ftpSelectAllBulk');
    if (!bar) return;

    const count = this.state.ftpSelectedFiles.size;
    const total = this.state.ftpFiles.length;
    const allSelected = total > 0 && count === total;
    if (count > 0) {
      bar.classList.remove('hidden');
      if (countEl) countEl.textContent = count;
      if (headerCheckbox) headerCheckbox.checked = allSelected;
      if (bulkCheckbox) bulkCheckbox.checked = allSelected;
    } else {
      bar.classList.add('hidden');
      if (headerCheckbox) headerCheckbox.checked = false;
      if (bulkCheckbox) bulkCheckbox.checked = false;
    }
    this.updateFtpFileCount();
  },

  // 清除选中
  clearFtpSelection() {
    this.state.ftpSelectedFiles.clear();
    this.state.ftpLastSelectedIndex = -1;
    this.renderFtpFiles();
    this.updateFtpBulkBar();
  },

  // 获取文件图标
  getFileIcon(filename) {
    if (filename === 'folder') {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
    }
    const ext = filename.split('.').pop().toLowerCase();
    const icons = {
      'zip': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
      'rar': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
      '7z': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
      'tar': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
      'gz': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
      'js': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      'ts': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      'jsx': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      'tsx': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      'py': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      'rb': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      'go': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      'rs': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      'html': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>`,
      'css': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`,
      'scss': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`,
      'less': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`,
      'json': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/></svg>`,
      'yaml': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/></svg>`,
      'yml': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/></svg>`,
      'toml': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/></svg>`,
      'md': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
      'txt': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
      'log': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
      'png': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
      'jpg': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
      'jpeg': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
      'gif': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
      'svg': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
      'webp': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
      'mp3': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
      'wav': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
      'ogg': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
      'mp4': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`,
      'avi': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`,
      'mov': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`,
      'pdf': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
      'doc': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
      'docx': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
      'xls': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
      'xlsx': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`
    };
    return icons[ext] || `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
  },

  // 获取预览操作按钮
  getPreviewAction(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    const textExts = ['txt', 'md', 'json', 'js', 'ts', 'jsx', 'tsx', 'py', 'rb', 'go', 'rs', 'html', 'css', 'scss', 'less', 'yaml', 'yml', 'toml', 'log', 'env', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd'];
    const imageExts = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'];

    if (textExts.includes(ext)) {
      return `<button class="btn-icon" onclick="App.previewFtpFile('${this.escapeHtml(filename)}')" title="预览">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
        </svg>
      </button>`;
    }
    if (imageExts.includes(ext)) {
      return `<button class="btn-icon" onclick="App.previewFtpImage('${this.escapeHtml(filename)}')" title="预览">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
        </svg>
      </button>`;
    }
    return '';
  },

  // 切换文件选中状态
  toggleFtpFileSelection(filename) {
    const visibleFiles = this.getVisibleFiles();
    const index = visibleFiles.findIndex(f => f.filename === filename);
    if (this.state.ftpSelectedFiles.has(filename)) {
      this.state.ftpSelectedFiles.delete(filename);
    } else {
      this.state.ftpSelectedFiles.add(filename);
      this.state.ftpLastSelectedIndex = index;
    }
    this.updateFtpBulkBar();
    this.renderFtpFiles();
  },

  // 全选/取消全选
  toggleFtpSelectAll(checked) {
    if (checked) {
      this.state.ftpFiles.forEach(f => this.state.ftpSelectedFiles.add(f.filename));
    } else {
      this.state.ftpSelectedFiles.clear();
    }
    this.updateFtpBulkBar();
    this.renderFtpFiles();
  },

  // 上传 FTP 文件
  async uploadFtpFiles(files) {
    if (!files || files.length === 0) return;

    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    formData.append('path', this.state.ftpCurrentPath);

    try {
      const data = await this.api('/ftp/upload', {
        method: 'POST',
        body: formData,
        headers: {} // Let browser set Content-Type with boundary
      });
      this.notify(`成功上传 ${files.length} 个文件`, 'success');
      await this.loadFtpFiles(this.state.ftpCurrentPath);
    } catch (error) {
      this.notify('上传失败: ' + error.message, 'error');
    }
  },

  // 删除单个 FTP 文件
  async deleteFtpFile(filename) {
    if (!confirm(`确定要删除文件 "${filename}" 吗？`)) return;

    try {
      await this.api(`/ftp/${encodeURIComponent(filename)}`, {
        method: 'DELETE'
      });
      this.notify('文件已删除', 'success');
      await this.loadFtpFiles(this.state.ftpCurrentPath);
    } catch (error) {
      this.notify('删除失败: ' + error.message, 'error');
    }
  },

  // 批量删除选中的文件
  async deleteSelectedFtpFiles() {
    const count = this.state.ftpSelectedFiles.size;
    if (count === 0) return;

    if (!confirm(`确定要删除选中的 ${count} 个文件吗？`)) return;

    try {
      const response = await this.api('/ftp/batch-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filenames: Array.from(this.state.ftpSelectedFiles) })
      });

      this.state.ftpSelectedFiles.clear();
      await this.loadFtpFiles(this.state.ftpCurrentPath);

      if (response.failed_count === 0) {
        this.notify(`成功删除 ${response.success_count} 个文件`, 'success');
      } else {
        this.notify(`删除完成: ${response.success_count} 成功, ${response.failed_count} 失败`, 'warning');
      }
    } catch (error) {
      this.notify(`批量删除失败: ${error.message}`, 'error');
    }
  },

  // 批量下载选中的文件
  async downloadSelectedFtpFiles() {
    const count = this.state.ftpSelectedFiles.size;
    if (count === 0) return;

    for (const filename of this.state.ftpSelectedFiles) {
      const file = this.state.ftpFiles.find(f => f.filename === filename);
      const downloadPath = file ? file.path : filename;
      const link = document.createElement('a');
      link.href = `/api/v1/ftp/download/${encodeURIComponent(downloadPath)}`;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  },

  // 刷新 FTP 文件列表
  async refreshFtpList() {
    await this.loadFtpFiles(this.state.ftpCurrentPath);
    this.notify('文件列表已刷新', 'success');
  },

  // 过滤 FTP 文件
  filterFtpFiles() {
    const searchInput = document.getElementById('ftpSearch');
    this.state.ftpSearchQuery = searchInput ? searchInput.value : '';
    this.renderFtpFiles();
  },

  // 预览文本文件
  async previewFtpFile(filename) {
    try {
      const data = await this.api(`/ftp/preview/${encodeURIComponent(filename)}`);
      const modal = document.getElementById('modal');
      const title = document.getElementById('modalTitle');
      const body = document.getElementById('modalBody');

      title.textContent = `预览: ${filename}`;
      body.innerHTML = `
        <div class="ftp-preview">
          <pre class="ftp-preview-content"><code>${this.escapeHtml(data.data.content)}</code></pre>
        </div>
      `;
      modal.classList.remove('hidden');
    } catch (error) {
      this.notify('预览失败: ' + error.message, 'error');
    }
  },

  // 预览图片文件
  previewFtpImage(filename) {
    const modal = document.getElementById('modal');
    const title = document.getElementById('modalTitle');
    const body = document.getElementById('modalBody');

    title.textContent = `预览: ${filename}`;
    body.innerHTML = `
      <div class="ftp-image-preview">
        <img src="/api/v1/ftp/preview/${encodeURIComponent(filename)}" alt="${this.escapeHtml(filename)}" style="max-width: 100%; max-height: 80vh; object-fit: contain;">
      </div>
    `;
    modal.classList.remove('hidden');
  },

  // 编辑文件备注
  async editFtpFileNotes(filename, currentNotes) {
    const newNotes = prompt(`编辑文件备注: ${filename}`, currentNotes);
    if (newNotes === null) return; // User cancelled

    try {
      await this.api(`/ftp/notes/${encodeURIComponent(filename)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: newNotes })
      });
      this.notify('备注已更新', 'success');
      await this.loadFtpFiles(this.state.ftpCurrentPath);
    } catch (error) {
      this.notify('更新备注失败: ' + error.message, 'error');
    }
  },

  // 格式化文件大小
  formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  },

  // 显示版本历史面板
  showDocVersions() {
    if (!this.state.currentDocId) {
      this.notify('请先选择文档', 'warning');
      return;
    }
    
    // 创建版本历史模态框
    const modal = document.getElementById('modal');
    const title = document.getElementById('modalTitle');
    const body = document.getElementById('modalBody');

    title.textContent = '版本历史';
    body.innerHTML = `
      <div id="docVersionsList" class="versions-list">
        <div class="table-loading">
          <div class="spinner"></div>
          <span>加载中...</span>
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
    this.loadDocVersions(this.state.currentDocId);
  },
};

// 全局暴露
window.App = App;
window.switchPage = (page) => App.switchPage(page);
window.filterSkills = () => App.filterSkills();
window.downloadSkill = (name, version) => App.downloadSkill(name, version);
window.deleteSkill = (id) => App.deleteSkill(id);
window.revokeKey = (id) => App.revokeKey(id);
window.openCreateKeyModal = () => App.openCreateKeyModal();
window.closeModal = () => App.closeModal();
window.copyToClipboard = (elementId) => {
  const text = document.getElementById(elementId).textContent;
  navigator.clipboard.writeText(text).then(() => {
    App.notify('已复制到剪贴板', 'success');
  });
};
window.showDocVersions = () => App.showDocVersions();
window.loadFtpFiles = (path) => App.loadFtpFiles(path);
window.uploadFtpFiles = (files) => App.uploadFtpFiles(files);
window.deleteFtpFile = (filename) => App.deleteFtpFile(filename);
window.deleteSelectedFtpFiles = () => App.deleteSelectedFtpFiles();
window.downloadSelectedFtpFiles = () => App.downloadSelectedFtpFiles();
window.refreshFtpList = () => App.refreshFtpList();
window.filterFtpFiles = () => App.filterFtpFiles();
window.toggleFtpSelectAll = () => App.toggleFtpSelectAll();
window.toggleFtpFileSelection = (filename) => App.toggleFtpFileSelection(filename);
window.previewFtpFile = (filename) => App.previewFtpFile(filename);
window.previewFtpImage = (filename) => App.previewFtpImage(filename);
window.editFtpFileNotes = (filename, notes) => App.editFtpFileNotes(filename, notes);
window.setFtpViewMode = (mode) => App.setFtpViewMode(mode);
window.clearFtpSelection = () => App.clearFtpSelection();
window.sortFtpFiles = (by) => App.sortFtpFiles(by);

// 初始化
document.addEventListener('DOMContentLoaded', () => App.init());
