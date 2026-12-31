import crypto from 'crypto';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { AuditoriaAcessoRepository } from '../repositories/AuditoriaAcessoRepository';

const auditoriaRepo = new AuditoriaAcessoRepository();

const BOT_REGEX =
  /bot|crawler|spider|slurp|mediapartners|facebookexternalhit|whatsapp|bingpreview|headlesschrome|lighthouse|pingdom|uptimerobot|curl|wget|python-requests|go-http-client|axios|postman|insomnia|vercel-screenshot/i;

function sanitizarTexto(valor: unknown, maxLen: number): string | null {
  if (typeof valor !== 'string') return null;
  const limpo = valor.trim().replace(/[\r\n\t]+/g, ' ');
  if (!limpo) return null;
  return limpo.slice(0, maxLen);
}

function extrairIp(req: AuthenticatedRequest): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const raw = req.ip || req.socket.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '');
}

function gerarSalt(): string {
  return process.env.JWT_SECRET || 'nesse-horario-audit-salt';
}

function gerarHashIp(ip: string): string {
  return crypto.createHash('sha256').update(`iponly:${ip.trim().toLowerCase()}:${gerarSalt()}`).digest('hex');
}

function gerarHashVisitantePorClientId(visitorClientId: string): string {
  return crypto.createHash('sha256').update(`cid:${visitorClientId.trim()}:${gerarSalt()}`).digest('hex');
}

function mascararIp(ip: string): string {
  const limpo = ip.trim();
  if (limpo.includes('.')) {
    const partes = limpo.split('.');
    if (partes.length === 4) return `${partes[0]}.${partes[1]}.*.*`;
  }
  if (limpo.includes(':')) {
    const partes = limpo.split(':').filter(Boolean);
    if (partes.length >= 2) return `${partes[0]}:${partes[1]}:****`;
  }
  return limpo.slice(0, 24);
}

function ipEstaNaEnvExcluida(ip: string): boolean {
  const lista = (process.env.AUDIT_IGNORED_IPS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lista.length) return false;
  return lista.some((regra) => ip === regra || (regra.endsWith('.') && ip.startsWith(regra)));
}

function normalizarRota(rotaBruta: unknown): string {
  const raw = typeof rotaBruta === 'string' ? rotaBruta.trim() : '/';
  if (!raw) return '/';
  const semQuery = raw.split('?')[0].split('#')[0];
  const comBarra = semQuery.startsWith('/') ? semQuery : `/${semQuery}`;
  const semBarraFinal = comBarra.length > 1 ? comBarra.replace(/\/+$/, '') : comBarra;
  if (/^\/confirmacao\/[^/]+\/[^/]+$/i.test(semBarraFinal)) {
    const partes = semBarraFinal.split('/');
    return `/confirmacao/${partes[2]}/:token`;
  }
  if (/^\/r\/[^/]+$/i.test(semBarraFinal)) {
    return '/r/:token';
  }
  return semBarraFinal.slice(0, 255);
}

function extrairSlugAgenda(rota: string): string | null {
  const mAgendar = rota.match(/^\/agendar\/([^/]+)/i);
  if (mAgendar?.[1]) return mAgendar[1].slice(0, 120).toLowerCase();
  const mConf = rota.match(/^\/confirmacao\/([^/]+)/i);
  if (mConf?.[1]) return mConf[1].slice(0, 120).toLowerCase();
  return null;
}

function extrairHostReferrer(referrerBruto: unknown): string | null {
  if (typeof referrerBruto !== 'string' || !referrerBruto.trim()) return null;
  try {
    const url = new URL(referrerBruto.trim());
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || host === 'nessehorario.com.br' || host.endsWith('.nessehorario.com.br') || host === 'localhost') {
      return null;
    }
    return host.slice(0, 180);
  } catch {
    return null;
  }
}

function detectarDispositivoENavegador(userAgent: string): {
  dispositivo: 'mobile' | 'tablet' | 'desktop' | 'bot';
  navegador: string;
  isBot: boolean;
} {
  const ua = userAgent || '';
  const isInstagramApp = /Instagram/i.test(ua);
  const isFacebookApp = /FBAN|FBAV/i.test(ua);
  const isPreviewBot = !isInstagramApp && !isFacebookApp && BOT_REGEX.test(ua);

  if (isPreviewBot) {
    return { dispositivo: 'bot', navegador: 'Bot/Crawler', isBot: true };
  }

  let dispositivo: 'mobile' | 'tablet' | 'desktop' = 'desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    dispositivo = 'tablet';
  } else if (/Mobile|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) || isInstagramApp) {
    dispositivo = 'mobile';
  }

  let navegador = 'Outro';
  if (isInstagramApp) navegador = 'Instagram In-App';
  else if (isFacebookApp) navegador = 'Facebook In-App';
  else if (/Edg\//i.test(ua)) navegador = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) navegador = 'Opera';
  else if (/Chrome|CriOS/i.test(ua)) navegador = 'Chrome';
  else if (/Firefox|FxiOS/i.test(ua)) navegador = 'Firefox';
  else if (/Safari/i.test(ua)) navegador = 'Safari';

  return { dispositivo, navegador, isBot: false };
}

function classificarCanal(params: {
  utmSource: string | null;
  utmMedium: string | null;
  referrerHost: string | null;
  userAgent: string;
}): string {
  const src = (params.utmSource || '').toLowerCase();
  const med = (params.utmMedium || '').toLowerCase();
  const ref = (params.referrerHost || '').toLowerCase();
  const ua = params.userAgent || '';

  if (src.includes('insta') || src === 'ig' || ref.includes('instagram.com') || /Instagram/i.test(ua)) {
    return 'instagram';
  }
  if (src.includes('whats') || src === 'wpp' || src === 'zap' || ref.includes('whatsapp.com') || ref.includes('wa.me')) {
    return 'whatsapp';
  }
  if (src.includes('google') || ref.includes('google.')) {
    return 'google';
  }
  if (src.includes('face') || src === 'fb' || ref.includes('facebook.com') || ref.includes('fb.com') || /FBAN|FBAV/i.test(ua)) {
    return 'facebook';
  }
  if (src.includes('linkedin') || ref.includes('linkedin.com') || ref.includes('lnkd.in')) {
    return 'linkedin';
  }
  if (src.includes('tiktok') || ref.includes('tiktok.com')) {
    return 'tiktok';
  }
  if (src.includes('youtube') || ref.includes('youtube.com') || ref.includes('youtu.be')) {
    return 'youtube';
  }
  if (med === 'email' || src.includes('email') || src.includes('mail')) {
    return 'email';
  }
  if (src) {
    return src.replace(/[^a-z0-9_-]/g, '').slice(0, 40) || 'campanha';
  }
  if (ref) {
    return 'referencia';
  }
  return 'direto';
}

export class AuditoriaController {
  /**
   * POST /api/publico/auditoria/acesso
   * Registra um acesso anônimo LGPD-safe e marca automaticamente tráfego interno (IP excluído ou administrador).
   */
  public static async registrarAcesso(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const body = req.body || {};
      const rota = normalizarRota(body.rota);

      if (rota.startsWith('/admin')) {
        res.status(200).json({ sucesso: true, ignorado: true });
        return;
      }

      const ipReal = extrairIp(req);
      const ipHash = ipReal && ipReal !== 'unknown' ? gerarHashIp(ipReal) : null;
      const perfil = String(req.user?.perfil || '').toLowerCase().trim();
      const ehAdmin = perfil === 'administrador' || perfil === 'admin';
      const ipExcluido =
        ehAdmin ||
        (ipReal ? ipEstaNaEnvExcluida(ipReal) : false) ||
        (ipHash ? await auditoriaRepo.ipEstaExcluido(ipHash) : false);

      const userAgent = String(req.headers['user-agent'] || '');
      const { dispositivo, navegador, isBot } = detectarDispositivoENavegador(userAgent);

      const visitorClientId = sanitizarTexto(body.visitanteId, 64);
      const sessaoId = sanitizarTexto(body.sessaoId, 64);
      const visitanteHash = visitorClientId
        ? gerarHashVisitantePorClientId(visitorClientId)
        : crypto.createHash('sha256').update(`ip:${ipReal}:${userAgent.slice(0, 120)}:${gerarSalt()}`).digest('hex');

      const utmSource = sanitizarTexto(body.utmSource, 100);
      const utmMedium = sanitizarTexto(body.utmMedium, 100);
      const utmCampaign = sanitizarTexto(body.utmCampaign, 120);
      const utmContent = sanitizarTexto(body.utmContent, 120);
      const referrerHost = extrairHostReferrer(body.referrer || req.headers.referer);
      const origemCanal = classificarCanal({ utmSource, utmMedium, referrerHost, userAgent });
      const slugAgenda = extrairSlugAgenda(rota);
      const tipoEvento = sanitizarTexto(body.tipoEvento, 40) || 'pageview';

      const pais = sanitizarTexto(req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'], 8);
      const cidadeRaw = sanitizarTexto(req.headers['cf-ipcity'] || req.headers['x-vercel-ip-city'], 120);
      let cidade = cidadeRaw;
      if (cidadeRaw) {
        try {
          cidade = decodeURIComponent(cidadeRaw);
        } catch {
          cidade = cidadeRaw;
        }
      }

      await auditoriaRepo.registrar({
        visitanteHash,
        ipHash,
        sessaoId,
        idUsuario: req.user?.id || null,
        rota,
        tipoEvento,
        slugAgenda,
        origemCanal,
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        referrerHost,
        dispositivo,
        navegador,
        pais,
        cidade,
        isBot,
        isInterno: ipExcluido
      });

      res.status(200).json({ sucesso: true, interno: ipExcluido });
    } catch (err) {
      console.warn('⚠️ Falha ao registrar auditoria de acesso:', (err as Error)?.message || err);
      res.status(200).json({ sucesso: false });
    }
  }

  /**
   * GET /api/admin/auditoria-acessos?dias=30
   */
  public static async obterAuditoriaAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const dias = parseInt(String(req.query.dias || '30'), 10);
      const resumo = await auditoriaRepo.obterResumo(Number.isFinite(dias) ? dias : 30);
      res.json({
        sucesso: true,
        auditoria: resumo
      });
    } catch (err) {
      console.error('❌ Erro ao consultar auditoria de acessos:', err);
      res.status(500).json({
        sucesso: false,
        mensagem: 'Não foi possível carregar a auditoria de acessos.'
      });
    }
  }

  /**
   * GET /api/admin/auditoria-exclusoes
   * Retorna o IP atual detectado (mascarado) e a lista de IPs internos excluídos das métricas.
   */
  public static async listarExclusoesIp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const ipAtual = extrairIp(req);
      const ipAtualHash = ipAtual && ipAtual !== 'unknown' ? gerarHashIp(ipAtual) : null;
      const [exclusoes, ipAtualJaExcluido] = await Promise.all([
        auditoriaRepo.listarExclusoesIp(),
        ipAtualHash ? auditoriaRepo.ipEstaExcluido(ipAtualHash) : Promise.resolve(false)
      ]);

      res.json({
        sucesso: true,
        ipAtualMascarado: ipAtual && ipAtual !== 'unknown' ? mascararIp(ipAtual) : null,
        ipAtualJaExcluido: ipAtualJaExcluido || ipEstaNaEnvExcluida(ipAtual),
        exclusoes
      });
    } catch (err) {
      console.error('❌ Erro ao listar exclusões de IP:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar IPs excluídos.' });
    }
  }

  /**
   * POST /api/admin/auditoria-exclusoes/ip
   * Cadastra o IP atual (ou um IP informado manualmente) para ser ignorado nas métricas
   * e oculta retroativamente os acessos já gravados desse IP e/ou navegador.
   */
  public static async adicionarExclusaoIp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const ipInformado = sanitizarTexto(req.body?.ip, 64);
      const ipAlvo = ipInformado || extrairIp(req);

      if (!ipAlvo || ipAlvo === 'unknown') {
        res.status(400).json({ sucesso: false, mensagem: 'Não foi possível identificar o endereço IP.' });
        return;
      }

      const rotulo = sanitizarTexto(req.body?.rotulo, 120) || 'Minha estrutura / escritório';
      const visitanteId = sanitizarTexto(req.body?.visitanteId, 64);
      const ipHash = gerarHashIp(ipAlvo);
      const ipMascarado = mascararIp(ipAlvo);
      const visitanteHashRetroativo = visitanteId ? gerarHashVisitantePorClientId(visitanteId) : null;

      const { id, acessosHistoricosOcultados } = await auditoriaRepo.adicionarExclusaoIp({
        ipHash,
        ipMascarado,
        rotulo,
        visitanteHashRetroativo
      });

      res.json({
        sucesso: true,
        id,
        ipMascarado,
        acessosHistoricosOcultados,
        mensagem: `IP ${ipMascarado} adicionado à lista de exclusão! ${acessosHistoricosOcultados} acesso(s) anterior(es) da sua estrutura também foram ocultados das métricas.`
      });
    } catch (err) {
      console.error('❌ Erro ao adicionar exclusão de IP:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao registrar exclusão de IP.' });
    }
  }

  /**
   * DELETE /api/admin/auditoria-exclusoes/:id
   */
  public static async removerExclusaoIp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        return;
      }
      const removido = await auditoriaRepo.removerExclusaoIp(id);
      if (!removido) {
        res.status(404).json({ sucesso: false, mensagem: 'Regra de exclusão não encontrada.' });
        return;
      }
      res.json({ sucesso: true, mensagem: 'Exclusão de IP removida.' });
    } catch (err) {
      console.error('❌ Erro ao remover exclusão de IP:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao remover exclusão de IP.' });
    }
  }
}
