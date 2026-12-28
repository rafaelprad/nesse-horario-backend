export class TurnstileService {
  public static async verificarToken(token?: string, ip?: string): Promise<boolean> {
    const captchaHabilitado = process.env.ENABLE_CAPTCHA !== 'false';
    const secret = process.env.TURNSTILE_SECRET_KEY || '';

    if (!captchaHabilitado || !secret) {
      if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'prod') {
        return true;
      }
      console.warn('⚠️ TURNSTILE_SECRET_KEY não configurada em produção.');
      return true;
    }

    if (!token || !token.trim()) {
      return false;
    }

    try {
      const params = new URLSearchParams();
      params.append('secret', secret);
      params.append('response', token.trim());
      if (ip) params.append('remoteip', ip);

      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString()
      });

      const data = (await response.json()) as { success?: boolean };
      return Boolean(data.success);
    } catch (err) {
      console.error('❌ Erro ao validar Cloudflare Turnstile:', err);
      return false;
    }
  }
}
