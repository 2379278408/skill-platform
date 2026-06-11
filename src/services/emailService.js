const nodemailer = require('nodemailer');

class EmailService {
  constructor() {
    this.transporter = null;
    this.enabled = false;
    this.init();
  }

  init() {
    const host = process.env.SMTP_HOST;
    const port = process.env.SMTP_PORT;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (host && port && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port: parseInt(port),
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user, pass }
      });
      this.enabled = true;
      console.log('邮件服务已启用');
    } else {
      console.log('邮件服务未配置，密码重置将仅在控制台输出令牌');
    }
  }

  async sendPasswordReset(email, resetToken, resetUrl) {
    if (!this.enabled) {
      console.log(`[开发模式] 密码重置链接已生成（令牌已隐藏）`);
      return { success: true, message: '开发模式：密码重置功能已触发' };
    }

    try {
      const from = process.env.SMTP_FROM || process.env.SMTP_USER;
      
      await this.transporter.sendMail({
        from: `SkillHub <${from}>`,
        to: email,
        subject: '密码重置请求',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333;">密码重置</h2>
            <p>您收到了这封邮件，是因为有人请求重置您的 SkillHub 账户密码。</p>
            <p>如果是您本人操作，请点击下方链接重置密码：</p>
            <a href="${resetUrl}" 
               style="display: inline-block; padding: 12px 24px; background: #007bff; color: white; text-decoration: none; border-radius: 4px; margin: 16px 0;">
              重置密码
            </a>
            <p style="color: #666; font-size: 14px;">此链接将在 1 小时后失效。</p>
            <p style="color: #666; font-size: 14px;">如果这不是您本人的操作，请忽略此邮件。</p>
          </div>
        `,
        text: `密码重置\n\n您收到了这封邮件，是因为有人请求重置您的 SkillHub 账户密码。\n\n如果是您本人操作，请访问以下链接重置密码：\n${resetUrl}\n\n此链接将在 1 小时后失效。\n\n如果这不是您本人的操作，请忽略此邮件。`
      });

      return { success: true, message: '重置邮件已发送' };
    } catch (error) {
      console.error('发送邮件失败:', error);
      return { success: false, error: '邮件发送失败' };
    }
  }
}

module.exports = new EmailService();