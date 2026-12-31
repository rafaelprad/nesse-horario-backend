import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UsuarioRepository } from '../repositories/UsuarioRepository';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AgendaDominioRepository } from '../repositories/AgendaDominioRepository';
import { AssinaturaRepository } from '../repositories/AssinaturaRepository';
import { TurnstileService } from '../services/TurnstileService';
import { EmailService } from '../services/EmailService';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { gerarHashLgpd, registrarLogLgpd, VERSAO_TERMOS_LGPD } from './LgpdController';

const usuarioRepo = new UsuarioRepository();
const proprietarioRepo = new ProprietarioAgendaRepository();
const dominioRepo = new AgendaDominioRepository();
const assinaturaRepo = new AssinaturaRepository();

function gerarSlugBase(texto: string): string {
  return (
    texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'minha-agenda'
  );
}

export class AutenticacaoController {
  public static async cadastrar(req: Request, res: Response): Promise<void> {
    try {
      const {
        nome,
        email,
        senha,
        telefone,
        tipoPessoa = 'PF',
        documento,
        nomeNegocio,
        categoria,
        whatsapp,
        turnstileToken,
        aceiteLgpd
      } = req.body || {};

      if (aceiteLgpd !== true) {
        res.status(400).json({
          sucesso: false,
          mensagem:
            'Para criar sua conta, é obrigatório ler e concordar com os Termos de Uso e a Política de Privacidade (LGPD).'
        });
        return;
      }

      const captchaOk = await TurnstileService.verificarToken(turnstileToken, req.ip);
      if (!captchaOk) {
        res.status(400).json({ sucesso: false, mensagem: 'Verificação anti-bot falhou. Tente novamente.' });
        return;
      }

      if (!nome || !email || !senha || senha.length < 6) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Informe nome, e-mail válido e senha com pelo menos 6 caracteres.'
        });
        return;
      }

      const emailNorm = String(email).trim().toLowerCase();
      const existente = await usuarioRepo.buscarPorEmail(emailNorm);
      if (existente) {
        res.status(409).json({ sucesso: false, mensagem: 'Este e-mail já está cadastrado.' });
        return;
      }

      // Regra de ouro: cadastro público cria SEMPRE perfil proprietario (nunca administrador)
      const tipoProp = await usuarioRepo.buscarTipoPorNome('proprietario');
      if (!tipoProp) {
        res.status(500).json({ sucesso: false, mensagem: 'Perfil proprietário não configurado no banco.' });
        return;
      }

      const ipCadastro = String(
        req.headers['cf-connecting-ip'] ||
          (typeof req.headers['x-forwarded-for'] === 'string' ? req.headers['x-forwarded-for'].split(',')[0] : '') ||
          req.ip ||
          ''
      ).trim();

      const senhaHash = await bcrypt.hash(String(senha), 10);
      const novoUsuario = await usuarioRepo.criarUsuario({
        nome: String(nome).trim(),
        email: emailNorm,
        senhaHash,
        telefone: telefone ? String(telefone).trim() : null,
        idTipoUsuario: tipoProp.id,
        ativo: true,
        lgpdAceitoEm: new Date(),
        lgpdVersaoTermos: VERSAO_TERMOS_LGPD,
        lgpdIpHash: ipCadastro ? gerarHashLgpd(ipCadastro) : null
      });

      await registrarLogLgpd({
        usuarioIdOuEmail: novoUsuario.id,
        tipoSolicitacao: 'consentimento_cadastro',
        versaoTermos: VERSAO_TERMOS_LGPD,
        ip: ipCadastro,
        detalhe: 'Aceite explícito dos Termos de Uso e Política de Privacidade no cadastro.'
      });

      const tipoPessoaNorm: 'PF' | 'PJ' = String(tipoPessoa).toUpperCase() === 'PJ' ? 'PJ' : 'PF';
      const nomeAgenda = String(nomeNegocio || nome).trim();
      let slugCandidato = gerarSlugBase(nomeAgenda);
      const slugExistente = await proprietarioRepo.buscarPorSlug(slugCandidato);
      if (slugExistente) {
        slugCandidato = `${slugCandidato}-${Math.floor(1000 + Math.random() * 9000)}`;
      }

      const proprietario = await proprietarioRepo.criar({
        idUsuario: novoUsuario.id,
        tipoPessoa: tipoPessoaNorm,
        documento: documento ? String(documento).replace(/\D/g, '') : null,
        nomeNegocio: nomeAgenda,
        categoria: categoria ? String(categoria).trim() : 'Atendimento com Hora Marcada',
        slugPublico: slugCandidato,
        whatsapp: String(whatsapp || telefone || '').replace(/\D/g, '') || '11999999999',
        horarioFuncionamento: {
          seg: { ativo: true, inicio: '08:00', fim: '19:00' },
          ter: { ativo: true, inicio: '08:00', fim: '19:00' },
          qua: { ativo: true, inicio: '08:00', fim: '19:00' },
          qui: { ativo: true, inicio: '08:00', fim: '19:00' },
          sex: { ativo: true, inicio: '08:00', fim: '19:00' },
          sab: { ativo: true, inicio: '08:00', fim: '13:00' },
          dom: { ativo: false, inicio: '08:00', fim: '12:00' }
        }
      });

      // Cria 1 profissional padrão vinculado à agenda inicial
      await dominioRepo.buscarOuGarantirProfissionalPadrao(
        proprietario.id,
        nomeAgenda,
        proprietario.categoria,
        proprietario.whatsapp
      );

      // Cria 1 serviço padrão inicial para onboarding sem atrito
      await dominioRepo.salvarServico({
        idProprietario: proprietario.id,
        nome: 'Atendimento Padrão',
        descricao: 'Sessão individual com hora marcada',
        duracaoMin: 60,
        valorIndividual: '100.00',
        corHex: '#0F766E',
        ativo: true
      });

      // Premissa Agent Code Framework v2.0: concede avaliação gratuita de 7 dias automaticamente no cadastro
      const trial = await assinaturaRepo.iniciarTrial7Dias(novoUsuario.id, tipoPessoaNorm);

      const token = await AutenticacaoController.emitirSessao(
        novoUsuario.id,
        novoUsuario.nome,
        novoUsuario.email,
        'proprietario',
        proprietario.id,
        req
      );

      res.status(201).json({
        sucesso: true,
        mensagem: 'Conta criada com sucesso! Você ganhou 7 dias de avaliação gratuita no Nesse Horário.',
        token,
        trialAtivo: Boolean(trial),
        diasRestantesTrial: trial ? 7 : 0,
        usuario: {
          id: novoUsuario.id,
          nome: novoUsuario.nome,
          email: novoUsuario.email,
          perfil: 'proprietario',
          idProprietario: proprietario.id,
          slugPublico: proprietario.slugPublico,
          tipoPessoa: proprietario.tipoPessoa,
          nomeNegocio: proprietario.nomeNegocio
        }
      });
    } catch (err) {
      console.error('❌ Erro no cadastro:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao criar conta.' });
    }
  }

  public static async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, senha, turnstileToken } = req.body || {};

      const captchaOk = await TurnstileService.verificarToken(turnstileToken, req.ip);
      if (!captchaOk) {
        res.status(400).json({ sucesso: false, mensagem: 'Verificação anti-bot falhou. Tente novamente.' });
        return;
      }

      if (!email || !senha) {
        res.status(400).json({ sucesso: false, mensagem: 'Informe e-mail e senha.' });
        return;
      }

      const usuario = await usuarioRepo.buscarPorEmail(String(email));
      if (!usuario || !usuario.ativo) {
        res.status(401).json({ sucesso: false, mensagem: 'E-mail ou senha inválidos.' });
        return;
      }

      const senhaValida = await bcrypt.compare(String(senha), usuario.senhaHash);
      if (!senhaValida) {
        res.status(401).json({ sucesso: false, mensagem: 'E-mail ou senha inválidos.' });
        return;
      }

      const perfil = usuario.tipoUsuario?.nome || 'proprietario';
      const proprietario =
        perfil === 'proprietario' ? await proprietarioRepo.buscarPorUsuarioId(usuario.id) : null;

      await usuarioRepo.atualizarUltimoAcesso(usuario.id);

      const token = await AutenticacaoController.emitirSessao(
        usuario.id,
        usuario.nome,
        usuario.email,
        perfil,
        proprietario?.id || null,
        req
      );

      res.json({
        sucesso: true,
        token,
        usuario: {
          id: usuario.id,
          nome: usuario.nome,
          email: usuario.email,
          perfil,
          idProprietario: proprietario?.id || null,
          slugPublico: proprietario?.slugPublico || null,
          tipoPessoa: proprietario?.tipoPessoa || null,
          nomeNegocio: proprietario?.nomeNegocio || null
        }
      });
    } catch (err) {
      console.error('❌ Erro no login:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao autenticar.' });
    }
  }

  public static async logout(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (req.authToken) {
        await usuarioRepo.revogarToken(req.authToken);
      }
      res.json({ sucesso: true, mensagem: 'Sessão encerrada com sucesso.' });
    } catch (err) {
      console.error('❌ Erro no logout:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao encerrar sessão.' });
    }
  }

  public static async logoutAll(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (req.user?.id) {
        await usuarioRepo.revogarTodosTokens(req.user.id);
      }
      res.json({ sucesso: true, mensagem: 'Todas as sessões foram encerradas.' });
    } catch (err) {
      console.error('❌ Erro no logout-all:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao encerrar sessões.' });
    }
  }

  public static async recuperarSenha(req: Request, res: Response): Promise<void> {
    try {
      const { email, turnstileToken } = req.body || {};
      const captchaOk = await TurnstileService.verificarToken(turnstileToken, req.ip);
      if (!captchaOk) {
        res.status(400).json({ sucesso: false, mensagem: 'Verificação anti-bot falhou.' });
        return;
      }

      if (!email) {
        res.status(400).json({ sucesso: false, mensagem: 'Informe o e-mail cadastrado.' });
        return;
      }

      const usuario = await usuarioRepo.buscarPorEmail(String(email));
      if (usuario && usuario.ativo) {
        const recupSecret =
          process.env.JWT_RECUPERACAO_SECRET ||
          process.env.JWT_SECRET ||
          'NesseHor@rio#Recup2026*';

        const resetToken = jwt.sign(
          { id: usuario.id, email: usuario.email, tipo: 'recuperacao' },
          recupSecret,
          { algorithm: 'HS256', expiresIn: '1h' }
        );

        const appUrl = (process.env.APP_URL || 'http://localhost:3400').replace(/\/+$/, '');
        const link = `${appUrl}/redefinir-senha?token=${encodeURIComponent(resetToken)}`;

        await EmailService.enviarEmail({
          para: usuario.email,
          assunto: 'Recuperação de Senha — Nesse Horário',
          html: `<p>Olá, <strong>${usuario.nome}</strong>!</p>
                 <p>Recebemos uma solicitação para redefinir sua senha no <strong>Nesse Horário</strong>.</p>
                 <p><a href="${link}">Clique aqui para definir uma nova senha</a> (link válido por 1 hora).</p>`
        });
      }

      res.json({
        sucesso: true,
        mensagem: 'Se o e-mail estiver cadastrado, você receberá as instruções em instantes.'
      });
    } catch (err) {
      console.error('❌ Erro na recuperação de senha:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao solicitar recuperação de senha.' });
    }
  }

  public static async redefinirSenha(req: Request, res: Response): Promise<void> {
    try {
      const { token, novaSenha } = req.body || {};
      if (!token || !novaSenha || String(novaSenha).length < 6) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Token inválido ou senha muito curta (mínimo 6 caracteres).'
        });
        return;
      }

      const recupSecret =
        process.env.JWT_RECUPERACAO_SECRET ||
        process.env.JWT_SECRET ||
        'NesseHor@rio#Recup2026*';

      let decoded: { id: string; tipo?: string };
      try {
        decoded = jwt.verify(String(token), recupSecret, { algorithms: ['HS256'] }) as {
          id: string;
          tipo?: string;
        };
      } catch (_err) {
        res.status(400).json({ sucesso: false, mensagem: 'Link de recuperação expirado ou inválido.' });
        return;
      }

      if (decoded.tipo !== 'recuperacao') {
        res.status(400).json({ sucesso: false, mensagem: 'Token de recuperação inválido.' });
        return;
      }

      const senhaHash = await bcrypt.hash(String(novaSenha), 10);
      await usuarioRepo.atualizarSenha(decoded.id, senhaHash);
      await usuarioRepo.revogarTodosTokens(decoded.id);

      res.json({ sucesso: true, mensagem: 'Senha redefinida com sucesso! Faça login novamente.' });
    } catch (err) {
      console.error('❌ Erro ao redefinir senha:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao redefinir senha.' });
    }
  }

  public static async perfil(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const usuario = await usuarioRepo.buscarPorId(req.user.id);
      if (!usuario) {
        res.status(404).json({ sucesso: false, mensagem: 'Usuário não encontrado.' });
        return;
      }
      const proprietario = await proprietarioRepo.buscarPorUsuarioId(usuario.id);
      res.json({
        sucesso: true,
        usuario: {
          id: usuario.id,
          nome: usuario.nome,
          email: usuario.email,
          perfil: usuario.tipoUsuario?.nome || 'proprietario',
          idProprietario: proprietario?.id || null,
          slugPublico: proprietario?.slugPublico || null,
          tipoPessoa: proprietario?.tipoPessoa || null,
          nomeNegocio: proprietario?.nomeNegocio || null
        }
      });
    } catch (err) {
      console.error('❌ Erro ao carregar perfil:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao buscar perfil.' });
    }
  }

  private static async emitirSessao(
    id: string,
    nome: string,
    email: string,
    perfil: string,
    idProprietario: string | null,
    req: Request
  ): Promise<string> {
    const secret = process.env.JWT_SECRET || 'NesseHor@rio#JWT2026*';
    const token = jwt.sign(
      { id, nome, email, perfil, idProprietario },
      secret,
      { algorithm: 'HS256', expiresIn: '7d' }
    );
    const exp = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await usuarioRepo.salvarToken(
      id,
      token,
      exp,
      req.ip,
      String(req.headers['user-agent'] || '')
    );
    return token;
  }
}
