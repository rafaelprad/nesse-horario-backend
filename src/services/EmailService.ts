import nodemailer from 'nodemailer';

export class EmailService {
  public static async enviarEmail(params: {
    para: string;
    assunto: string;
    html: string;
  }): Promise<void> {
    const from = process.env.EMAIL_FROM || 'nao-responda@nessehorario.com.br';

    // Camada 1: SMTP
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });

      await transporter.sendMail({
        from,
        to: params.para,
        subject: params.assunto,
        html: params.html
      });
      return;
    }

    // Camada 2: Resend API
    if (process.env.RESEND_API_KEY) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from,
          to: [params.para],
          subject: params.assunto,
          html: params.html
        })
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Falha no envio via Resend: ${body}`);
      }
      return;
    }

    // Camada 4: Fallback local seguro (log)
    console.log('📧 [EmailService - Fallback Local]');
    console.log(`   Para: ${params.para}`);
    console.log(`   Assunto: ${params.assunto}`);
    console.log(`   Conteúdo: ${params.html}`);
  }
}
