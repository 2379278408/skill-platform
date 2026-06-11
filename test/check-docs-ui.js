const puppeteer = require('puppeteer');

const BASE_URL = 'https://3000-22ed5489abb4c8e6.monkeycode-ai.online';

(async () => {
  console.log('\n=== 文档页面UI检查 ===\n');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    // 登录
    console.log('1. 登录中...');
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle0' });
    await page.type('#username', 'admin');
    await page.type('#password', 'admin123');
    await page.click('#loginBtn');
    await page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 });

    // 进入文档页面
    console.log('2. 进入文档页面...');
    const docsLink = await page.$('a[data-page="docs"]');
    if (docsLink) {
      await docsLink.click();
      await page.waitForSelector('#page-docs.active', { timeout: 5000 });
    }

    // 截图
    await page.screenshot({ path: '/workspace/skill-platform/test/docs-page.png', fullPage: true });
    console.log('   已保存文档页面截图: test/docs-page.png');

    // 检查文档页面DOM结构
    console.log('\n3. 检查文档页面DOM结构...');
    const pageStructure = await page.evaluate(() => {
      const result = {};
      
      // 检查主要元素
      result.docsPage = document.getElementById('page-docs')?.classList.contains('active');
      result.docsList = document.getElementById('docsList')?.outerHTML?.substring(0, 200);
      result.docsEditor = document.getElementById('docsEditorBody')?.outerHTML?.substring(0, 200);
      result.docTitle = document.getElementById('docTitle')?.value;
      result.docEditor = document.getElementById('docEditor')?.value?.substring(0, 100);
      result.previewPane = document.querySelector('.docs-preview-pane')?.classList.contains('hidden');
      
      // 检查CSS类
      result.docListItems = document.querySelectorAll('.doc-list-item').length;
      result.activeDoc = document.querySelector('.doc-list-item.active')?.textContent?.trim();
      
      return result;
    });
    console.log('   文档页面结构:', JSON.stringify(pageStructure, null, 2));

    // 检查CSS问题
    console.log('\n4. 检查可能的CSS问题...');
    const cssIssues = await page.evaluate(() => {
      const issues = [];
      
      // 检查文档列表容器
      const docsList = document.getElementById('docsList');
      if (docsList) {
        const style = window.getComputedStyle(docsList);
        if (style.display === 'none' || style.visibility === 'hidden') {
          issues.push('docsList 被隐藏');
        }
        if (parseInt(style.height) < 10) {
          issues.push('docsList 高度异常: ' + style.height);
        }
      }

      // 检查编辑器
      const docEditor = document.getElementById('docEditor');
      if (docEditor) {
        const style = window.getComputedStyle(docEditor);
        if (style.display === 'none' || style.visibility === 'hidden') {
          issues.push('docEditor 被隐藏');
        }
      }

      // 检查预览面板
      const previewPane = document.querySelector('.docs-preview-pane');
      if (previewPane) {
        const style = window.getComputedStyle(previewPane);
        issues.push('previewPane display: ' + style.display);
        issues.push('previewPane visibility: ' + style.visibility);
      }

      // 检查整体布局
      const docsPage = document.getElementById('page-docs');
      if (docsPage) {
        const style = window.getComputedStyle(docsPage);
        issues.push('page-docs display: ' + style.display);
        issues.push('page-docs height: ' + style.height);
      }

      return issues;
    });
    console.log('   CSS检查结果:', cssIssues);

    // 点击第一个文档
    console.log('\n5. 点击第一个文档...');
    const firstDoc = await page.$('.doc-list-item');
    if (firstDoc) {
      await firstDoc.click();
      await new Promise(r => setTimeout(r, 2000));
      
      // 截图
      await page.screenshot({ path: '/workspace/skill-platform/test/doc-opened.png', fullPage: true });
      console.log('   已保存打开文档截图: test/doc-opened.png');

      // 检查打开文档后的状态
      const docState = await page.evaluate(() => {
        return {
          docTitle: document.getElementById('docTitle')?.value,
          docEditorValue: document.getElementById('docEditor')?.value?.substring(0, 100),
          activeDoc: document.querySelector('.doc-list-item.active')?.textContent?.trim(),
          previewVisible: !document.querySelector('.docs-preview-pane')?.classList.contains('hidden'),
          savedStatus: document.getElementById('docSavedStatus')?.textContent
        };
      });
      console.log('   打开文档后状态:', JSON.stringify(docState, null, 2));
    }

    // 进入文件管理页面
    console.log('\n6. 进入文件管理页面...');
    const ftpLink = await page.$('a[data-page="ftp"]');
    if (ftpLink) {
      await ftpLink.click();
      await page.waitForSelector('#page-ftp.active', { timeout: 5000 });
    }

    await page.screenshot({ path: '/workspace/skill-platform/test/ftp-page.png', fullPage: true });
    console.log('   已保存文件管理页面截图: test/ftp-page.png');

    // 检查文件管理页面结构
    const ftpStructure = await page.evaluate(() => {
      return {
        ftpPage: document.getElementById('page-ftp')?.classList.contains('active'),
        ftpFileList: document.getElementById('ftpFileList')?.outerHTML?.substring(0, 300),
        hasBulkActions: !!document.getElementById('ftpBulkActions') || !!document.querySelector('.ftp-bulk-actions'),
        hasPreviewButton: !!document.querySelector('.ftp-preview-btn, [onclick*="preview"]')
      };
    });
    console.log('   文件管理页面结构:', JSON.stringify(ftpStructure, null, 2));

  } catch (error) {
    console.error('检查错误:', error.message);
  } finally {
    await browser.close();
  }

  console.log('\n=== 检查完成 ===\n');
})();
