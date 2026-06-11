const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';
const API_BASE = `${BASE_URL}/api/v1`;
const ADMIN_API_KEY = 'sk_admin_default_key_change_me';

// 测试结果收集
const results = {
  passed: 0,
  failed: 0,
  errors: [],
  sections: {}
};

function logResult(section, name, passed, detail = '') {
  passed = !!passed;
  if (!results.sections[section]) results.sections[section] = [];
  results.sections[section].push({ name, passed, detail });
  if (passed) {
    results.passed++;
    console.log(`  ✓ ${name}`);
  } else {
    results.failed++;
    results.errors.push({ section, name, detail });
    console.log(`  ✗ ${name}${detail ? ' - ' + detail : ''}`);
  }
}

async function testHealthCheck(browser) {
  const section = '1. 健康检查';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  try {
    const response = await page.goto(`${BASE_URL}/health`, { waitUntil: 'networkidle0' });
    const status = response.status();
    logResult(section, 'HTTP 状态码 200', status === 200, `got ${status}`);
    
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '状态 ok', data.status === 'ok', `got ${data.status}`);
    logResult(section, '数据库 ok', data.dependencies.database === 'ok', `got ${data.dependencies.database}`);
  } catch (e) {
    logResult(section, '健康检查请求', false, e.message);
  } finally {
    await page.close();
  }
}

async function testLoginPage(browser) {
  const section = '2. 登录页面';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  try {
    const response = await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle0' });
    logResult(section, '页面加载', response.ok(), `status ${response.status()}`);
    
    const title = await page.title();
    logResult(section, '页面标题', title.includes('登录') || title.includes('Login'), `got "${title}"`);
    
    const hasUsername = await page.$('#username') !== null;
    const hasPassword = await page.$('#password') !== null;
    const hasSubmit = await page.$('button[type="submit"]') !== null;
    logResult(section, '用户名输入框', hasUsername);
    logResult(section, '密码输入框', hasPassword);
    logResult(section, '登录按钮', hasSubmit);
  } catch (e) {
    logResult(section, '登录页面访问', false, e.message);
  } finally {
    await page.close();
  }
}

async function testRegisterPage(browser) {
  const section = '3. 注册页面';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  try {
    const response = await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle0' });
    logResult(section, '页面加载', response.ok(), `status ${response.status()}`);
    
    const title = await page.title();
    logResult(section, '页面标题', title.includes('注册') || title.includes('Register'), `got "${title}"`);
  } catch (e) {
    logResult(section, '注册页面访问', false, e.message);
  } finally {
    await page.close();
  }
}

async function testApiAuthentication(browser) {
  const section = '4. API 认证';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  
  // 无认证
  try {
    const resp = await page.goto(`${API_BASE}/skills`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '无认证拒绝访问', !data.success || resp.status() === 401, `status ${resp.status()}`);
  } catch (e) {
    logResult(section, '无认证测试', false, e.message);
  }
  
  // 使用 API Key 认证
  try {
    await page.setExtraHTTPHeaders({ 'X-API-Key': ADMIN_API_KEY });
    const resp = await page.goto(`${API_BASE}/skills`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, 'API Key 认证成功', data.success === true, `got ${JSON.stringify(data).slice(0, 100)}`);
  } catch (e) {
    logResult(section, 'API Key 认证', false, e.message);
  }
  
  await page.close();
}

async function testSkillManagement(browser) {
  const section = '5. 技能管理';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ 
    'X-API-Key': ADMIN_API_KEY,
    'Content-Type': 'application/json'
  });
  
  // 5.1 技能列表
  try {
    const resp = await page.goto(`${API_BASE}/skills`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '技能列表获取', data.success === true, `total: ${data.total}`);
    logResult(section, '分页信息', data.pagination && data.pagination.limit > 0, JSON.stringify(data.pagination));
  } catch (e) {
    logResult(section, '技能列表', false, e.message);
  }
  
  // 5.2 搜索
  try {
    const resp = await page.goto(`${API_BASE}/skills?search=bbduck`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '按名称搜索', data.success === true && data.total >= 0, `results: ${data.total}`);
  } catch (e) {
    logResult(section, '搜索功能', false, e.message);
  }
  
  // 5.3 标签过滤
  try {
    const resp = await page.goto(`${API_BASE}/skills?tag=test`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '按标签过滤', data.success === true, `results: ${data.total}`);
  } catch (e) {
    logResult(section, '标签过滤', false, e.message);
  }
  
  // 5.4 作者过滤
  try {
    const resp = await page.goto(`${API_BASE}/skills?author=Hermes`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '按作者过滤', data.success === true, `results: ${data.total}`);
  } catch (e) {
    logResult(section, '作者过滤', false, e.message);
  }
  
  // 5.5 排序
  try {
    const resp = await page.goto(`${API_BASE}/skills?sortBy=name&sortOrder=ASC`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '按名称升序排序', data.success === true && data.data.length > 0, `count: ${data.data.length}`);
  } catch (e) {
    logResult(section, '排序功能', false, e.message);
  }
  
  // 5.6 技能详情
  try {
    const resp = await page.goto(`${API_BASE}/skills`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const listData = JSON.parse(body);
    if (listData.data && listData.data.length > 0) {
      const skillId = listData.data[0].id;
      const detailResp = await page.goto(`${API_BASE}/skills/${skillId}`, { waitUntil: 'networkidle0' });
      const detailBody = await page.evaluate(() => document.body.innerText);
      const detailData = JSON.parse(detailBody);
      logResult(section, '技能详情获取', detailData.success === true, `id: ${skillId}`);
    } else {
      logResult(section, '技能详情获取', false, 'no skills available');
    }
  } catch (e) {
    logResult(section, '技能详情', false, e.message);
  }
  
  // 5.7 版本列表
  try {
    const resp = await page.goto(`${API_BASE}/skills/name/bbduck/versions`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '版本列表', data.success === true, `versions: ${data.total}`);
  } catch (e) {
    logResult(section, '版本列表', false, e.message);
  }
  
  // 5.8 最新版本
  try {
    const resp = await page.goto(`${API_BASE}/skills/latest/bbduck`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '最新版本', data.success === true, `version: ${data.data?.version || 'N/A'}`);
  } catch (e) {
    logResult(section, '最新版本', false, e.message);
  }
  
  await page.close();
}

async function testSkillBatchOperations(browser) {
  const section = '6. 批量管理';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ 
    'X-API-Key': ADMIN_API_KEY,
    'Content-Type': 'application/json'
  });
  
  // 获取技能列表用于测试
  await page.goto(`${API_BASE}/skills`, { waitUntil: 'networkidle0' });
  const listBody = await page.evaluate(() => document.body.innerText);
  const listData = JSON.parse(listBody);
  const skillIds = (listData.data || []).map(s => s.id);
  
  // 6.1 批量禁用
  if (skillIds.length > 0) {
    try {
      const payload = JSON.stringify({ ids: [skillIds[0]], active: false });
      const result = await page.evaluate(async (url, body) => {
        const resp = await fetch(url, { method: 'POST', headers: { 'X-API-Key': 'sk_admin_default_key_change_me', 'Content-Type': 'application/json' }, body });
        return await resp.json();
      }, `${API_BASE}/skills/batch-toggle`, payload);
      logResult(section, '批量禁用', result.success === true, JSON.stringify(result.data));
    } catch (e) {
      logResult(section, '批量禁用', false, e.message);
    }
    
    // 6.2 批量启用
    try {
      const payload = JSON.stringify({ ids: [skillIds[0]], active: true });
      const result = await page.evaluate(async (url, body) => {
        const resp = await fetch(url, { method: 'POST', headers: { 'X-API-Key': 'sk_admin_default_key_change_me', 'Content-Type': 'application/json' }, body });
        return await resp.json();
      }, `${API_BASE}/skills/batch-toggle`, payload);
      logResult(section, '批量启用', result.success === true, JSON.stringify(result.data));
    } catch (e) {
      logResult(section, '批量启用', false, e.message);
    }
    
    // 6.3 批量标签更新
    try {
      const payload = JSON.stringify({ ids: [skillIds[0]], tags: ['e2e-test', 'batch'] });
      const result = await page.evaluate(async (url, body) => {
        const resp = await fetch(url, { method: 'POST', headers: { 'X-API-Key': 'sk_admin_default_key_change_me', 'Content-Type': 'application/json' }, body });
        return await resp.json();
      }, `${API_BASE}/skills/batch-tags`, payload);
      logResult(section, '批量标签更新', result.success === true, JSON.stringify(result.data));
    } catch (e) {
      logResult(section, '批量标签', false, e.message);
    }
    
    // 6.4 批量下载
    try {
      const payload = JSON.stringify({ ids: [skillIds[0]] });
      const result = await page.evaluate(async (url, body) => {
        const resp = await fetch(url, { 
          method: 'POST', 
          headers: { 'X-API-Key': 'sk_admin_default_key_change_me', 'Content-Type': 'application/json' },
          body
        });
        const contentType = resp.headers.get('content-type');
        return { ok: resp.ok, contentType, size: resp.headers.get('content-length') };
      }, `${API_BASE}/skills/batch-download`, payload);
      logResult(section, '批量下载', result.ok === true, `type: ${result.contentType}, size: ${result.size}`);
    } catch (e) {
      logResult(section, '批量下载', false, e.message);
    }
  } else {
    logResult(section, '批量操作 (无数据)', false, 'no skills to test with');
  }
  
  await page.close();
}

async function testSkillUpdate(browser) {
  const section = '7. 技能更新';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  
  try {
    // 获取第一个技能
    await page.setExtraHTTPHeaders({ 'X-API-Key': ADMIN_API_KEY });
    await page.goto(`${API_BASE}/skills`, { waitUntil: 'networkidle0' });
    const listBody = await page.evaluate(() => document.body.innerText);
    const listData = JSON.parse(listBody);
    
    if (listData.data && listData.data.length > 0) {
      const skillId = listData.data[0].id;
      const updatePayload = JSON.stringify({ notes: 'E2E 测试更新', description: 'E2E 测试描述' });
      
      const result = await page.evaluate(async (url, body) => {
        const resp = await fetch(url, { 
          method: 'PUT', 
          headers: { 'X-API-Key': 'sk_admin_default_key_change_me', 'Content-Type': 'application/json' },
          body 
        });
        return await resp.json();
      }, `${API_BASE}/skills/${skillId}`, updatePayload);
      
      logResult(section, '更新技能', result.success === true, result.message);
      
      // 验证更新
      const verifyResp = await page.goto(`${API_BASE}/skills/${skillId}`, { waitUntil: 'networkidle0' });
      const verifyBody = await page.evaluate(() => document.body.innerText);
      const verifyData = JSON.parse(verifyBody);
      logResult(section, '验证更新', verifyData.data?.notes === 'E2E 测试更新', `notes: ${verifyData.data?.notes}`);
    } else {
      logResult(section, '更新技能', false, 'no skills available');
    }
  } catch (e) {
    logResult(section, '技能更新', false, e.message);
  }
  
  await page.close();
}

async function testFtpService(browser) {
  const section = '8. FTP 文件服务';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ 'X-API-Key': ADMIN_API_KEY });
  
  // 8.1 文件列表
  try {
    const resp = await page.goto(`${API_BASE}/ftp/list`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '文件列表', data.success === true, `files: ${data.data?.files?.length || 0}`);
  } catch (e) {
    logResult(section, '文件列表', false, e.message);
  }
  
  // 8.2 文件上传
  try {
    const result = await page.evaluate(async () => {
      const formData = new FormData();
      const blob = new Blob(['E2E test content ' + Date.now()], { type: 'text/plain' });
      formData.append('file', blob, 'e2e-test-' + Date.now() + '.txt');
      const resp = await fetch('/api/v1/ftp/upload', { 
        method: 'POST', 
        headers: { 'X-API-Key': 'sk_admin_default_key_change_me' },
        body: formData 
      });
      return await resp.json();
    });
    logResult(section, '文件上传', result.success === true, result.data?.filename || result.error);
    
    if (result.data?.filename) {
      const filename = result.data.filename;
      
      // 8.3 文件预览
      const previewResp = await page.goto(`${API_BASE}/ftp/preview/${filename}`, { waitUntil: 'networkidle0' });
      const previewBody = await page.evaluate(() => document.body.innerText);
      const previewData = JSON.parse(previewBody);
      logResult(section, '文件预览', previewData.success === true && previewData.data?.content, `has content: ${!!previewData.data?.content}`);
      
      // 8.4 文件下载
      try {
        const downloadResult = await page.evaluate(async (fname) => {
          const resp = await fetch(`/api/v1/ftp/download/${fname}`, { 
            headers: { 'X-API-Key': 'sk_admin_default_key_change_me' }
          });
          return { ok: resp.ok, text: await resp.text() };
        }, filename);
        logResult(section, '文件下载', downloadResult.ok === true && downloadResult.text.includes('E2E'), `content: ${downloadResult.text.slice(0, 30)}`);
      } catch (e) {
        logResult(section, '文件下载', false, e.message);
      }
      
      // 8.5 更新备注
      const notesResult = await page.evaluate(async (fname) => {
        const resp = await fetch(`/api/v1/ftp/notes/${fname}`, { 
          method: 'PUT', 
          headers: { 'X-API-Key': 'sk_admin_default_key_change_me', 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: 'E2E test notes' })
        });
        return await resp.json();
      }, filename);
      logResult(section, '更新备注', notesResult.success === true, notesResult.message);
      
      // 8.6 批量删除
      const batchResult = await page.evaluate(async (fname) => {
        const resp = await fetch('/api/v1/ftp/batch-delete', { 
          method: 'POST', 
          headers: { 'X-API-Key': 'sk_admin_default_key_change_me', 'Content-Type': 'application/json' },
          body: JSON.stringify({ filenames: [fname] })
        });
        return await resp.json();
      }, filename);
      logResult(section, '批量删除', batchResult.success === true, `deleted: ${batchResult.data?.success_count || 0}`);
      
      // 验证删除
      const listResp = await page.goto(`${API_BASE}/ftp/list`, { waitUntil: 'networkidle0' });
      const listBody = await page.evaluate(() => document.body.innerText);
      const listData = JSON.parse(listBody);
      const stillExists = (listData.data?.files || []).some(f => f.filename === filename);
      logResult(section, '验证删除', !stillExists, `exists: ${stillExists}`);
    }
  } catch (e) {
    logResult(section, '文件上传', false, e.message);
  }
  
  await page.close();
}

async function testApiKeyManagement(browser) {
  const section = '9. API Key 管理';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ 'X-API-Key': ADMIN_API_KEY });
  
  // 9.1 列表
  try {
    const resp = await page.goto(`${API_BASE}/keys`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '密钥列表', data.success === true, `keys: ${data.data?.length || 0}`);
  } catch (e) {
    logResult(section, '密钥列表', false, e.message);
  }
  
  // 9.2 创建
  try {
    const result = await page.evaluate(async () => {
      const resp = await fetch('/api/v1/keys', { 
        method: 'POST', 
        headers: { 'X-API-Key': 'sk_admin_default_key_change_me', 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: 'E2E test key', permissions: ['read'] })
      });
      return await resp.json();
    });
    logResult(section, '创建密钥', result.success === true, result.data?.key_id ? `id: ${result.data.key_id}` : result.error);
    
    // 9.3 验证新密钥可用
    if (result.data?.api_key) {
      const newKey = result.data.api_key;
      const testResult = await page.evaluate(async (key) => {
        const resp = await fetch('/api/v1/skills', { headers: { 'X-API-Key': key } });
        return await resp.json();
      }, newKey);
      logResult(section, '新密钥可用', testResult.success === true, `skills: ${testResult.total}`);
    }
  } catch (e) {
    logResult(section, '创建密钥', false, e.message);
  }
  
  await page.close();
}

async function testDocumentManagement(browser) {
  const section = '10. 文档管理';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ 'X-API-Key': ADMIN_API_KEY });
  
  // 10.1 文档列表
  try {
    const resp = await page.goto(`${API_BASE}/docs`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '文档列表', data.success === true, `docs: ${data.data?.length || 0}`);
  } catch (e) {
    logResult(section, '文档列表', false, e.message);
  }
  
  await page.close();
}

async function testSystemSettings(browser) {
  const section = '11. 系统设置';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  
  // 11.1 Admin 访问
  try {
    await page.setExtraHTTPHeaders({ 'X-API-Key': ADMIN_API_KEY });
    const resp = await page.goto(`${API_BASE}/settings`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '管理员访问', data.success === true, `settings found`);
  } catch (e) {
    logResult(section, '管理员访问', false, e.message);
  }
  
  // 11.2 非 Admin 拒绝
  try {
    await page.setExtraHTTPHeaders({ 'X-API-Key': 'sk_76de67fcd630424eb51a6d3f2432dcd5' });
    const resp = await page.goto(`${API_BASE}/settings`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '非管理员拒绝', data.success === false && data.error, `error: ${data.error}`);
  } catch (e) {
    logResult(section, '非管理员拒绝', false, e.message);
  }
  
  await page.close();
}

async function testWebPages(browser) {
  const section = '12. 静态页面';
  console.log(`\n=== ${section} ===`);
  
  const pages = [
    { url: `${BASE_URL}/`, name: '首页' },
    { url: `${BASE_URL}/login`, name: '登录页' },
    { url: `${BASE_URL}/register`, name: '注册页' },
    { url: `${BASE_URL}/profile.html`, name: '个人资料页' },
    { url: `${BASE_URL}/api-docs`, name: 'API 文档' },
  ];
  
  const page = await browser.newPage();
  for (const p of pages) {
    try {
      const resp = await page.goto(p.url, { waitUntil: 'networkidle0', timeout: 10000 });
      // 304 Not Modified 也是成功的响应
      const isOk = resp.ok() || resp.status() === 304;
      logResult(section, `${p.name} (HTTP ${resp.status()})`, isOk, 'ok');
    } catch (e) {
      logResult(section, `${p.name}`, false, e.message.slice(0, 100));
    }
  }
  await page.close();
}

async function testErrorHandling(browser) {
  const section = '13. 错误处理';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  
  // 13.1 404 资源 - 带认证的 404
  try {
    await page.setExtraHTTPHeaders({ 'X-API-Key': ADMIN_API_KEY });
    const resp = await page.goto(`${API_BASE}/nonexistent`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    // 带认证时应该返回 RESOURCE_NOT_FOUND
    logResult(section, '404 资源 (认证)', resp.status() === 404 && data.error === 'RESOURCE_NOT_FOUND', `status: ${resp.status()}, error: ${data.error}`);
  } catch (e) {
    logResult(section, '404 资源', false, e.message);
  }
  
  // 13.2 无效 API Key
  try {
    await page.setExtraHTTPHeaders({ 'X-API-Key': 'invalid_key_12345' });
    const resp = await page.goto(`${API_BASE}/skills`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '无效 API Key', data.success === false, `error: ${data.error}`);
  } catch (e) {
    logResult(section, '无效 API Key', false, e.message);
  }
  
  // 13.3 缺少认证
  try {
    await page.setExtraHTTPHeaders({});
    const resp = await page.goto(`${API_BASE}/skills`, { waitUntil: 'networkidle0' });
    const body = await page.evaluate(() => document.body.innerText);
    const data = JSON.parse(body);
    logResult(section, '缺少认证', data.success === false || resp.status() === 401, `status: ${resp.status()}`);
  } catch (e) {
    logResult(section, '缺少认证', false, e.message);
  }
  
  await page.close();
}

async function testSecurityHeaders(browser) {
  const section = '14. 安全响应头';
  console.log(`\n=== ${section} ===`);
  
  const page = await browser.newPage();
  try {
    const resp = await page.goto(`${BASE_URL}/health`, { waitUntil: 'networkidle0' });
    const headers = resp.headers();
    
    logResult(section, 'X-Content-Type-Options', headers['x-content-type-options'] === 'nosniff', `got: ${headers['x-content-type-options']}`);
    logResult(section, 'X-Frame-Options', headers['x-frame-options'] !== undefined, `got: ${headers['x-frame-options']}`);
    logResult(section, 'Strict-Transport-Security', headers['strict-transport-security'] !== undefined, `got: ${headers['strict-transport-security']?.slice(0, 30)}`);
    logResult(section, 'X-XSS-Protection', headers['x-xss-protection'] !== undefined, `got: ${headers['x-xss-protection']}`);
  } catch (e) {
    logResult(section, '安全头检查', false, e.message);
  }
  await page.close();
}

// 主测试流程
async function main() {
  console.log('========================================');
  console.log('  全链路全功能 E2E 测试');
  console.log('========================================');
  console.log('目标:', BASE_URL);
  
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });
  
  try {
    await testHealthCheck(browser);
    await testLoginPage(browser);
    await testRegisterPage(browser);
    await testApiAuthentication(browser);
    await testSkillManagement(browser);
    await testSkillBatchOperations(browser);
    await testSkillUpdate(browser);
    await testFtpService(browser);
    await testApiKeyManagement(browser);
    await testDocumentManagement(browser);
    await testSystemSettings(browser);
    await testWebPages(browser);
    await testErrorHandling(browser);
    await testSecurityHeaders(browser);
  } finally {
    await browser.close();
  }
  
  // 打印报告
  console.log('\n========================================');
  console.log('  测试报告');
  console.log('========================================');
  console.log(`总通过: ${results.passed}`);
  console.log(`总失败: ${results.failed}`);
  console.log(`通过率: ${results.passed + results.failed > 0 ? Math.round(results.passed / (results.passed + results.failed) * 100) : 0}%`);
  
  for (const [section, tests] of Object.entries(results.sections)) {
    const passCount = tests.filter(t => t.passed).length;
    console.log(`\n${section}: ${passCount}/${tests.length}`);
    for (const t of tests) {
      console.log(`  ${t.passed ? '✓' : '✗'} ${t.name}${t.detail ? ' - ' + t.detail : ''}`);
    }
  }
  
  if (results.errors.length > 0) {
    console.log('\n--- 失败详情 ---');
    for (const e of results.errors) {
      console.log(`  [${e.section}] ${e.name}: ${e.detail}`);
    }
  }
  
  // 写入报告文件
  const reportPath = path.join(__dirname, 'e2e-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
  console.log(`\n报告已保存至: ${reportPath}`);
  
  process.exit(results.failed > 0 ? 1 : 0);
}

main().catch(e => {
  console.error('测试执行异常:', e);
  process.exit(1);
});
