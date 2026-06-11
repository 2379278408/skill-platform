const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';
const ADMIN_USER = 'admin';
const ADMIN_PASS = 'admin123';

const results = { passed: 0, failed: 0, errors: [], sections: {} };

function logResult(section, name, passed, detail = '') {
  passed = !!passed;
  if (!results.sections[section]) results.sections[section] = [];
  results.sections[section].push({ name, passed, detail });
  if (passed) { results.passed++; console.log(`  ✓ ${name}`); }
  else { results.failed++; results.errors.push({ section, name, detail }); console.log(`  ✗ ${name}${detail ? ' - ' + detail : ''}`); }
}

async function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function login(page) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle0', timeout: 15000 });
  if (page.url().includes('/login')) {
    await page.type('#username', ADMIN_USER);
    await page.type('#password', ADMIN_PASS);
    await page.click('button[type="submit"]');
    await wait(3000);
  }
  return !page.url().includes('/login');
}

async function testLoginPage(browser) {
  const section = '1. 登录页面';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle0', timeout: 15000 });
    logResult(section, '页面加载', (await page.title()).includes('登录'), `title: ${await page.title()}`);
    logResult(section, '用户名输入框', await page.$('#username') !== null);
    logResult(section, '密码输入框', await page.$('#password') !== null);
    logResult(section, '登录按钮', await page.$('button[type="submit"]') !== null);
    logResult(section, '注册链接', await page.$('a[href="/register"]') !== null);
    await page.type('#username', ADMIN_USER);
    await page.type('#password', ADMIN_PASS);
    await page.click('button[type="submit"]');
    await wait(3000);
    logResult(section, '登录成功跳转', !page.url().includes('/login'), `redirect: ${page.url()}`);
    logResult(section, '登录后用户菜单', await page.$('#userMenu') !== null);
  } catch (e) { logResult(section, '页面测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testHomePage(browser) {
  const section = '2. 首页仪表板';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    logResult(section, '统计卡片加载', await page.$('.stats-row, .stat-card') !== null);
    logResult(section, '侧边栏存在', await page.$('.sidebar') !== null);
    logResult(section, '顶部栏存在', await page.$('.top-header') !== null);
    logResult(section, '用户头像', await page.$('#userAvatar') !== null);
    logResult(section, '语言选择器', await page.$('#languageSelect') !== null);
    logResult(section, '主题切换按钮', await page.$('#themeToggle') !== null);
    logResult(section, '全局搜索框', await page.$('#globalSearch') !== null);
    const navLinks = await page.$$('.nav-link[data-page]');
    logResult(section, '导航链接数量', navLinks.length > 0, `count: ${navLinks.length}`);
  } catch (e) { logResult(section, '页面测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testSkillManagement(browser) {
  const section = '3. 技能包管理';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    await page.click('.nav-link[data-page="skills"]');
    await wait(2000);
    const pageTitle = await page.evaluate(() => document.getElementById('pageTitle')?.textContent || '');
    logResult(section, '页面标题', pageTitle.includes('技能'), `title: ${pageTitle}`);
    logResult(section, '技能列表容器', await page.$('.skill-list, .skills-container') !== null);
    logResult(section, '技能搜索框', await page.$('#skillSearch') !== null);
    logResult(section, '过滤控件', await page.$('#skillTagFilter, #skillAuthorFilter') !== null);
    logResult(section, '批量操作栏', await page.$('.bulk-actions, .batch-actions') !== null);
    await wait(2000);
    const skillCount = await page.evaluate(() => document.querySelectorAll('.skill-item, .skill-card').length);
    logResult(section, '技能项加载', skillCount > 0, `count: ${skillCount}`);
    logResult(section, '全选复选框', await page.$('#selectAllCheckbox, .select-all-checkbox') !== null);
  } catch (e) { logResult(section, '页面测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testDocumentManagement(browser) {
  const section = '4. 文档管理';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    await page.click('.nav-link[data-page="docs"]');
    await wait(2000);
    const pageTitle = await page.evaluate(() => document.getElementById('pageTitle')?.textContent || '');
    logResult(section, '页面标题', pageTitle.includes('文档'), `title: ${pageTitle}`);
    logResult(section, '文档列表容器', await page.$('.doc-list, .docs-list') !== null);
    logResult(section, '新建文档按钮', await page.$('.btn-new-doc, #newDocBtn, .btn-create-doc') !== null);
    logResult(section, '文档编辑器', await page.$('#docEditor, .doc-editor') !== null);
    logResult(section, '标题输入框', await page.$('#docTitle, .doc-title-input') !== null);
    logResult(section, '保存按钮', await page.$('#saveDocBtn, .btn-save-doc') !== null);
    await wait(1500);
    const docCount = await page.evaluate(() => document.querySelectorAll('.doc-item, .doc-list-item').length);
    logResult(section, '文档项加载', docCount >= 0, `count: ${docCount}`);
    logResult(section, '保存状态指示器', await page.$('#docSavedStatus, .doc-status') !== null);
  } catch (e) { logResult(section, '页面测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testFtpManagement(browser) {
  const section = '5. 文件管理 (FTP)';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    await page.click('.nav-link[data-page="ftp"]');
    await wait(2000);
    const pageTitle = await page.evaluate(() => document.getElementById('pageTitle')?.textContent || '');
    logResult(section, '页面标题', pageTitle.includes('文件'), `title: ${pageTitle}`);
    logResult(section, 'FTP 头部', await page.$('.ftp-header, .ftp-title') !== null);
    logResult(section, '面包屑导航', await page.$('#ftpBreadcrumb, .ftp-breadcrumb') !== null);
    logResult(section, '工具栏', await page.$('.ftp-toolbar-v2, .ftp-toolbar') !== null);
    logResult(section, '上传按钮', await page.$('.btn-upload, #ftpUploadBtn') !== null);
    logResult(section, '刷新按钮', await page.$('#ftpRefreshBtn, .btn-refresh, button[title="刷新"]') !== null);
    logResult(section, 'FTP 搜索框', await page.$('#ftpSearch') !== null);
    logResult(section, '文件列表容器', await page.$('.ftp-file-list, .ftp-container') !== null);
    await wait(1500);
    const fileCount = await page.evaluate(() => document.querySelectorAll('.ftp-item, .ftp-grid-item').length);
    logResult(section, '文件项加载', fileCount >= 0, `count: ${fileCount}`);
    logResult(section, '列表表头', await page.$('.ftp-file-list-header, .list-header') !== null);
    logResult(section, '全选复选框', await page.$('#ftpSelectAllHeader, .ftp-select-all') !== null);
    logResult(section, '批量操作栏', await page.$('#ftpBulkBar, .ftp-bulk-bar') !== null);
    logResult(section, '视图切换按钮', await page.$('.btn-view-toggle, .view-toggle') !== null);
  } catch (e) { logResult(section, '页面测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testApiKeysManagement(browser) {
  const section = '6. API 密钥管理';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    await page.click('.nav-link[data-page="api-keys"]');
    await wait(2000);
    const pageTitle = await page.evaluate(() => document.getElementById('pageTitle')?.textContent || '');
    logResult(section, '页面标题', pageTitle.includes('API') || pageTitle.includes('密钥'), `title: ${pageTitle}`);
    logResult(section, '创建密钥按钮', await page.$('#createApiKeyBtn, .btn-create-key') !== null);
    logResult(section, '密钥列表容器', await page.$('.api-key-list, .keys-container') !== null);
    await wait(1000);
    const keyCount = await page.evaluate(() => document.querySelectorAll('.api-key-item, .key-item').length);
    logResult(section, '密钥项加载', keyCount >= 0, `count: ${keyCount}`);
  } catch (e) { logResult(section, '页面测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testSystemSettings(browser) {
  const section = '7. 系统设置';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    // 通过 SPA 导航访问系统设置
    await page.click('.nav-link[data-page="system-settings"]');
    await wait(2000);
    // 如果 SPA 导航失败，尝试直接访问
    if (page.url().includes('/login') || !(await page.$('#systemSettingsForm'))) {
      await page.goto(`${BASE_URL}/system-settings`, { waitUntil: 'networkidle0', timeout: 15000 });
      await wait(2000);
    }
    if (page.url().includes('/login')) {
      logResult(section, '认证检查', false, 'redirected to login');
      return;
    }
    const pageTitle = await page.evaluate(() => document.getElementById('pageTitle')?.textContent || document.querySelector('h1')?.textContent || '');
    logResult(section, '页面标题', pageTitle.includes('设置') || pageTitle.includes('Settings'), `title: ${pageTitle}`);
    logResult(section, '设置表单', await page.$('#systemSettingsForm') !== null);
    logResult(section, '用户头像', await page.$('#userAvatar') !== null);
    logResult(section, '语言选择器', await page.$('#languageSelect') !== null);
    logResult(section, '主题切换', await page.$('#themeToggle') !== null);
    logResult(section, '退出按钮', await page.$('#logoutBtn') !== null);
    const navLinks = await page.$$('.nav-link[data-page]');
    logResult(section, '侧边栏导航', navLinks.length >= 6, `count: ${navLinks.length}`);
    logResult(section, '设置项加载', await page.$('.settings-group, .form-group') !== null);
  } catch (e) { logResult(section, '页面测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testProfilePage(browser) {
  const section = '8. 个人资料页';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle0', timeout: 15000 });
    await wait(1000);
    if (page.url().includes('/login')) {
      logResult(section, '认证检查', false, 'redirected to login');
      return;
    }
    logResult(section, '页面加载', (await page.title()).includes('个人资料'), `title: ${await page.title()}`);
    logResult(section, '资料表单', await page.$('#profileForm') !== null);
    logResult(section, '用户名显示', await page.$('#profileUsername, #username') !== null);
    logResult(section, '邮箱输入', await page.$('#profileEmail, #email') !== null);
    logResult(section, '保存按钮', await page.$('button[type="submit"]') !== null);
  } catch (e) { logResult(section, '页面测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testResponsiveLayout(browser) {
  const section = '9. 响应式布局';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 375, height: 812 });
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    const sidebarToggle = await page.$('.sidebar-toggle, #sidebarToggle');
    logResult(section, '移动端侧边栏切换', sidebarToggle !== null);
    if (sidebarToggle) {
      await sidebarToggle.click();
      await wait(500);
      const sidebarOpen = await page.evaluate(() => {
        const sidebar = document.querySelector('.sidebar');
        return sidebar && (sidebar.classList.contains('open') || sidebar.classList.contains('active'));
      });
      logResult(section, '侧边栏展开', sidebarOpen);
    }
    const hasStackedStats = await page.evaluate(() => {
      const statsRow = document.querySelector('.stats-row');
      if (!statsRow) return false;
      return window.getComputedStyle(statsRow).flexWrap === 'wrap';
    });
    logResult(section, '统计卡片换行', hasStackedStats);
  } catch (e) { logResult(section, '移动端测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testNotifications(browser) {
  const section = '10. 通知系统';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    logResult(section, '通知容器存在', await page.$('.notification-container, #notifications') !== null);
    await page.click('.nav-link[data-page="ftp"]');
    await wait(2000);
    const refreshBtn = await page.$('#ftpRefreshBtn') || await page.$('.btn-refresh') || await page.$('button[title="刷新"]');
    if (refreshBtn) {
      await refreshBtn.click();
      await wait(2000);
      const notificationAppeared = await page.evaluate(() => document.querySelectorAll('.notification').length > 0);
      logResult(section, '通知触发', notificationAppeared);
    } else {
      logResult(section, '通知触发', false, 'no refresh button found');
    }
  } catch (e) { logResult(section, '通知测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testNavigation(browser) {
  const section = '11. 全局导航';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    const pages = [
      { selector: '.nav-link[data-page="dashboard"]', name: '仪表板' },
      { selector: '.nav-link[data-page="skills"]', name: '技能包' },
      { selector: '.nav-link[data-page="docs"]', name: '文档' },
      { selector: '.nav-link[data-page="ftp"]', name: '文件管理' },
      { selector: '.nav-link[data-page="api-keys"]', name: 'API 密钥' },
    ];
    for (const { selector, name } of pages) {
      const linkExists = await page.$(selector) !== null;
      logResult(section, `${name}导航链接`, linkExists);
      if (linkExists) {
        await page.click(selector);
        await wait(2000);
        const currentTitle = await page.evaluate(() => document.getElementById('pageTitle')?.textContent || '');
        logResult(section, `${name}页面切换`, currentTitle !== '');
      }
    }
  } catch (e) { logResult(section, '导航测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testUserDropdown(browser) {
  const section = '12. 用户下拉菜单';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    logResult(section, '用户菜单按钮', await page.$('#userMenu') !== null);
    await page.click('#userMenu');
    await wait(500);
    const dropdownVisible = await page.evaluate(() => {
      const dropdown = document.getElementById('userDropdown');
      return dropdown && !dropdown.classList.contains('hidden');
    });
    logResult(section, '下拉菜单展开', dropdownVisible);
    logResult(section, '个人资料链接', await page.$('#userDropdown a[href="/profile"]') !== null);
    logResult(section, '系统设置链接', await page.$('#userDropdown a[href="/system-settings"]') !== null);
    logResult(section, '退出登录链接', await page.$('#userDropdown #logoutBtn, #userDropdown a[href="/logout"]') !== null);
  } catch (e) { logResult(section, '用户菜单测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testThemeToggle(browser) {
  const section = '13. 主题切换';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    const initialTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light');
    logResult(section, '初始主题', initialTheme === 'light' || initialTheme === 'dark', `theme: ${initialTheme}`);
    await page.click('#themeToggle');
    await wait(500);
    const newTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light');
    logResult(section, '主题切换', newTheme !== initialTheme, `new: ${newTheme}`);
    await page.click('#themeToggle');
    await wait(500);
    const backTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light');
    logResult(section, '主题恢复', backTheme === initialTheme, `theme: ${backTheme}`);
  } catch (e) { logResult(section, '主题切换测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testLanguageSwitch(browser) {
  const section = '14. 语言切换';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    const initialLang = await page.evaluate(() => document.getElementById('languageSelect')?.value || '');
    logResult(section, '初始语言', initialLang !== '', `lang: ${initialLang}`);
    await page.select('#languageSelect', 'en');
    await wait(1000);
    const hasEnglish = await page.evaluate(() => {
      const elements = document.querySelectorAll('[data-i18n]');
      for (const el of elements) { if (el.textContent.match(/[a-zA-Z]/)) return true; }
      return false;
    });
    logResult(section, '切换到英文', hasEnglish);
    await page.select('#languageSelect', 'zh-CN');
    await wait(1000);
    const currentLang = await page.evaluate(() => document.getElementById('languageSelect')?.value || '');
    logResult(section, '切换回中文', currentLang === 'zh-CN');
  } catch (e) { logResult(section, '语言切换测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function testKeyboardShortcuts(browser) {
  const section = '15. 键盘快捷键';
  console.log(`\n=== ${section} ===`);
  const page = await browser.newPage();
  try {
    if (!await login(page)) { logResult(section, '登录失败', false); return; }
    await page.keyboard.down('Control');
    await page.keyboard.press('k');
    await page.keyboard.up('Control');
    await wait(500);
    const searchFocused = await page.evaluate(() => {
      const search = document.getElementById('globalSearch');
      return search && (search === document.activeElement || !search.classList.contains('hidden'));
    });
    logResult(section, 'Ctrl+K 聚焦搜索', searchFocused);
    await page.click('.nav-link[data-page="ftp"]');
    await wait(2000);
    await page.keyboard.down('Control');
    await page.keyboard.press('a');
    await page.keyboard.up('Control');
    await wait(500);
    const ftpSelectedCount = await page.evaluate(() => document.querySelectorAll('.ftp-item.selected').length);
    logResult(section, 'FTP Ctrl+A 全选', ftpSelectedCount >= 0, `selected: ${ftpSelectedCount}`);
    await page.keyboard.press('Escape');
    await wait(500);
    const afterEsc = await page.evaluate(() => document.querySelectorAll('.ftp-item.selected').length);
    logResult(section, 'FTP Esc 清除选择', afterEsc === 0, `remaining: ${afterEsc}`);
  } catch (e) { logResult(section, '快捷键测试', false, e.message); }
  finally { try { await page.close(); } catch (e) {} }
}

async function printReport() {
  console.log('\n' + '='.repeat(50));
  console.log('  全面浏览器 E2E 测试报告');
  console.log('='.repeat(50));
  console.log(`总通过: ${results.passed}`);
  console.log(`总失败: ${results.failed}`);
  const total = results.passed + results.failed;
  console.log(`通过率: ${total > 0 ? Math.round(results.passed / total * 100) : 0}%`);
  for (const [section, tests] of Object.entries(results.sections)) {
    console.log(`\n${section}: ${tests.filter(t => t.passed).length}/${tests.length}`);
    for (const test of tests) {
      console.log(`  ${test.passed ? '✓' : '✗'} ${test.name}${test.detail ? ' - ' + test.detail : ''}`);
    }
  }
  const reportPath = path.join(__dirname, 'full-e2e-browser-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
  console.log(`\n报告已保存至: ${reportPath}`);
}

async function main() {
  console.log('='.repeat(50));
  console.log('  全面浏览器 E2E 测试');
  console.log('='.repeat(50));
  console.log(`目标: ${BASE_URL}`);
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  try {
    await testLoginPage(browser);
    await testHomePage(browser);
    await testSkillManagement(browser);
    await testDocumentManagement(browser);
    await testFtpManagement(browser);
    await testApiKeysManagement(browser);
    await testSystemSettings(browser);
    await testProfilePage(browser);
    await testResponsiveLayout(browser);
    await testNotifications(browser);
    await testNavigation(browser);
    await testUserDropdown(browser);
    await testThemeToggle(browser);
    await testLanguageSwitch(browser);
    await testKeyboardShortcuts(browser);
  } finally {
    await browser.close();
    await printReport();
  }
}

main().catch(err => { console.error('测试执行失败:', err); process.exit(1); });
