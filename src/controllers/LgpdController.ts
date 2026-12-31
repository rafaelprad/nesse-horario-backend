import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import Stripe from 'stripe';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { AppDataSource } from '../config/DatabaseClient';
import { UsuarioRepository } from '../repositories/UsuarioRepository';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AssinaturaRepository } from '../repositories/AssinaturaRepository';
import { TurnstileService } from '../services/TurnstileService';

const usuarioRepo = new UsuarioRepository();
const proprietarioRepo = new ProprietarioAgendaRepository();
const assinaturaRepo = new AssinaturaRepository();

export const VERSAO_TERMOS_LGPD = '1.0';

function extrairIp(req: AuthenticatedRequest): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

export function gerarHashLgpd(valor: string): string {
  const salt = process.env.JWT_SECRET || 'nesse-horario-lgpd-salt';
  return crypto.createHash('sha256').update(`${valor.trim().toLowerCase()}:${salt}`).digest('hex');
}

export async function registrarLogLgpd(params: {
  usuarioIdOuEmail: string;
  tipoSolicitacao: 'consentimento_cadastro' | 'exportacao_dados' | 'exclusao_conta';
  versaoTermos?: string;
  ip?: string;
  detalhe?: string;
}): Promise<void> {
  try {
    await AppDataSource.query(
      `
      INSERT INTO lgpd_solicitacao_log (usuario_hash, tipo_solicitacao, versao_termos, ip_hash, detalhe)
      VALUES ($1, $2, $3, $4, $5)
      `,
      [
        gerarHashLgpd(params.usuarioIdOuEmail),
        params.tipoSolicitacao,
        params.versaoTermos || VERSAO_TERMOS_LGPD,
        params.ip ? gerarHashLgpd(params.ip) : null,
        (params.detalhe || '').slice(0, 240) || null
      ]
    );
  } catch (err) {
    console.warn('⚠️ Falha não bloqueante ao gravar lgpd_solicitacao_log:', (err as Error)?.message || err);
  }
}

export class LgpdController {
  /**
   * GET /api/lgpd/exportar-dados
   * Art. 18, II e V da LGPD — Acesso completo e portabilidade de dados pessoais em formato estruturado (JSON).
   */
  public static async exportarMeusDados(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }

      const usuario = await usuarioRepo.buscarPorId(req.user.id);
      if (!usuario) {
        res.status(404).json({ sucesso: false, mensagem: 'Conta não encontrada.' });
        return;
      }

      const proprietario = await proprietarioRepo.buscarPorUsuarioId(usuario.id);

      const [assinaturas, profissionais, servicos, clientes, pacotes, agendamentos, bloqueios, listaEspera] =
        await Promise.all([
          AppDataSource.query(
            `SELECT id, status, periodicidade, moeda, is_trial, data_inicio, data_fim, cancelar_ao_fim_periodo, cancelada_em, created_at
             FROM usuario_assinatura WHERE id_usuario = $1 ORDER BY created_at DESC`,
            [usuario.id]
          ),
          proprietario
            ? AppDataSource.query(
                `SELECT id, nome, especialidade, whatsapp, cor_hex, ativo, created_at
                 FROM profissional_agenda WHERE id_proprietario = $1 ORDER BY created_at ASC`,
                [proprietario.id]
              )
            : Promise.resolve([]),
          proprietario
            ? AppDataSource.query(
                `SELECT id, nome, descricao, duracao_min, valor_individual, formato_padrao, ativo, created_at
                 FROM servico WHERE id_proprietario = $1 ORDER BY created_at ASC`,
                [proprietario.id]
              )
            : Promise.resolve([]),
          proprietario
            ? AppDataSource.query(
                `SELECT id, nome, responsavel_nome, whatsapp, email, observacoes, created_at
                 FROM cliente_agenda WHERE id_proprietario = $1 ORDER BY created_at DESC`,
                [proprietario.id]
              )
            : Promise.resolve([]),
          proprietario
            ? AppDataSource.query(
                `SELECT id, id_cliente, id_servico, titulo, total_sessoes, sessoes_utilizadas, valor_total, status, created_at
                 FROM pacote_cliente WHERE id_proprietario = $1 ORDER BY created_at DESC`,
                [proprietario.id]
              )
            : Promise.resolve([]),
          proprietario
            ? AppDataSource.query(
                `SELECT id, id_profissional, id_cliente, id_servico, data_hora_inicio, data_hora_fim, tipo_atendimento, formato_atendimento, eh_retorno, valor_cobrado, status, confirmado_cliente, observacoes, created_at
                 FROM agendamento WHERE id_proprietario = $1 ORDER BY data_hora_inicio DESC`,
                [proprietario.id]
              )
            : Promise.resolve([]),
          proprietario
            ? AppDataSource.query(
                `SELECT id, id_profissional, titulo, data_inicio, data_fim, dia_inteiro, created_at
                 FROM bloqueio_agenda WHERE id_proprietario = $1 ORDER BY data_inicio DESC`,
                [proprietario.id]
              )
            : Promise.resolve([]),
          proprietario
            ? AppDataSource.query(
                `SELECT id, id_profissional, nome_cliente, responsavel_nome, whatsapp, periodo_preferencia, status, created_at
                 FROM lista_espera WHERE id_proprietario = $1 ORDER BY created_at DESC`,
                [proprietario.id]
              )
            : Promise.resolve([])
        ]);

      await registrarLogLgpd({
        usuarioIdOuEmail: usuario.id,
        tipoSolicitacao: 'exportacao_dados',
        versaoTermos: usuario.lgpdVersaoTermos || VERSAO_TERMOS_LGPD,
        ip: extrairIp(req),
        detalhe: 'Exportação JSON via portal de privacidade (Art. 18, V LGPD).'
      });

      res.json({
        sucesso: true,
        metadataLgpd: {
          leiReferencia: 'Lei nº 13.709/2018 (LGPD) — Art. 18, II e V',
          exportadoEm: new Date().toISOString(),
          versaoTermosAceita: usuario.lgpdVersaoTermos || VERSAO_TERMOS_LGPD,
          consentimentoRegistradoEm: usuario.lgpdAceitoEm || usuario.createdAt,
          canalDpo: 'Canal Oficial de Privacidade em /privacidade#canal-dpo'
        },
        dadosPessoaisConta: {
          id: usuario.id,
          nome: usuario.nome,
          email: usuario.email,
          telefone: usuario.telefone,
          perfil: usuario.tipoUsuario?.nome || 'proprietario',
          criadoEm: usuario.createdAt,
          ultimoAcesso: usuario.ultimoAcesso
        },
        agendaProfissional: proprietario
          ? {
              id: proprietario.id,
              tipoPessoa: proprietario.tipoPessoa,
              documento: proprietario.documento,
              nomeNegocio: proprietario.nomeNegocio,
              categoria: proprietario.categoria,
              slugPublico: proprietario.slugPublico,
              whatsapp: proprietario.whatsapp,
              endereco: proprietario.endereco,
              fusoHorario: proprietario.fusoHorario,
              valorAtendimentoPadrao: proprietario.valorAtendimentoPadrao,
              sobreTitulo: proprietario.sobreTitulo,
              sobreBio: proprietario.sobreBio,
              sobreEspecialidades: proprietario.sobreEspecialidades,
              sobreInstagram: proprietario.sobreInstagram,
              sobreSite: proprietario.sobreSite
            }
          : null,
        assinaturas,
        profissionais,
        servicos,
        clientes,
        pacotes,
        agendamentos,
        bloqueios,
        listaEspera
      });
    } catch (err) {
      console.error('❌ Erro ao exportar dados LGPD:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao gerar exportação de dados.' });
    }
  }

  /**
   * POST /api/lgpd/excluir-conta
   * Art. 18, VI da LGPD — Eliminação definitiva da conta e dados pessoais (com cancelamento automático no Stripe).
   */
  public static async excluirMinhaConta(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }

      const perfil = String(req.user.perfil || '').toLowerCase();
      if (perfil === 'administrador' || perfil === 'admin') {
        res.status(403).json({
          sucesso: false,
          mensagem: 'Contas administrativas internas não podem ser autoexcluídas por segurança operacional.'
        });
        return;
      }

      const senhaAtual = String(req.body?.senhaAtual || '');
      const confirmacao = String(req.body?.confirmacao || '').trim().toUpperCase();

      if (confirmacao !== 'EXCLUIR') {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Para confirmar a exclusão definitiva, digite exatamente a palavra EXCLUIR.'
        });
        return;
      }

      const usuario = await usuarioRepo.buscarPorId(req.user.id);
      if (!usuario) {
        res.status(404).json({ sucesso: false, mensagem: 'Conta não encontrada.' });
        return;
      }

      const senhaValida = await bcrypt.compare(senhaAtual, usuario.senhaHash);
      if (!senhaValida) {
        res.status(401).json({ sucesso: false, mensagem: 'Senha atual incorreta.' });
        return;
      }

      // 1. Cancela automaticamente qualquer assinatura recorrente ativa no Stripe antes de eliminar os dados
      const assinaturaAtiva = await assinaturaRepo.buscarAssinaturaAtiva(usuario.id);
      const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();
      if (assinaturaAtiva?.stripeSubscriptionId && stripeSecret && !stripeSecret.startsWith('pk_')) {
        try {
          const stripe = new Stripe(stripeSecret);
          await stripe.subscriptions.cancel(assinaturaAtiva.stripeSubscriptionId);
        } catch (stripeErr: any) {
          console.warn('⚠️ Aviso ao cancelar assinatura Stripe durante exclusão LGPD:', stripeErr?.message || stripeErr);
        }
      }

      // 2. Grava prova anônima de atendimento ao Art. 18, VI (apenas hash, sem e-mail/nome)
      await registrarLogLgpd({
        usuarioIdOuEmail: usuario.id,
        tipoSolicitacao: 'exclusao_conta',
        versaoTermos: usuario.lgpdVersaoTermos || VERSAO_TERMOS_LGPD,
        ip: extrairIp(req),
        detalhe: 'Eliminação definitiva solicitada pelo titular (Art. 18, VI LGPD).'
      });

      // 3. Remove registros sincronizados e elimina o usuário (ON DELETE CASCADE apaga agenda, clientes, pacotes, agendamentos e tokens)
      await AppDataSource.query(`DELETE FROM sync_item WHERE id_usuario = $1`, [usuario.id]).catch(() => undefined);
      await AppDataSource.query(`DELETE FROM usuario_cliente WHERE id = $1`, [usuario.id]);

      res.json({
        sucesso: true,
        mensagem:
          'Sua conta, assinatura e todos os dados vinculados foram eliminados definitivamente conforme a LGPD (Art. 18, VI).'
      });
    } catch (err) {
      console.error('❌ Erro ao excluir conta LGPD:', err);
      res.status(500).json({
        sucesso: false,
        mensagem: 'Não foi possível concluir a exclusão da conta. Abra uma solicitação no Canal Oficial de Privacidade (/privacidade).'
      });
    }
  }

  /**
   * POST /api/publico/lgpd/solicitacao
   * Canal Oficial do Encarregado (DPO — Art. 41 LGPD) direto na plataforma, sem depender de servidor de e-mail.
   */
  public static async criarSolicitacaoDpo(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const body = req.body || {};
      const captchaOk = await TurnstileService.verificarToken(body.turnstileToken, extrairIp(req));
      if (!captchaOk) {
        res.status(400).json({ sucesso: false, mensagem: 'Verificação anti-bot falhou. Tente novamente.' });
        return;
      }

      const nomeSolicitante = String(body.nomeSolicitante || '').trim().slice(0, 160);
      const contatoRetorno = String(body.contatoRetorno || '').trim().slice(0, 160);
      const tipoRaw = String(body.tipoSolicitacao || 'duvida_geral').trim();
      const tiposValidos = ['acesso_dados', 'correcao', 'eliminacao', 'revogacao_consentimento', 'duvida_geral'];
      const tipoSolicitacao = tiposValidos.includes(tipoRaw) ? tipoRaw : 'duvida_geral';
      const mensagem = String(body.mensagem || '').trim().slice(0, 2000);

      if (nomeSolicitante.length < 2 || contatoRetorno.length < 5 || mensagem.length < 10) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Informe seu nome, um WhatsApp ou e-mail para retorno e descreva a solicitação (mín. 10 caracteres).'
        });
        return;
      }

      const sufixo = crypto.randomBytes(3).toString('hex').toUpperCase();
      const protocolo = `LGPD-${new Date().getFullYear()}-${sufixo}`;

      await AppDataSource.query(
        `
        INSERT INTO lgpd_chamado_dpo (protocolo, nome_solicitante, contato_retorno, tipo_solicitacao, mensagem)
        VALUES ($1, $2, $3, $4, $5)
        `,
        [protocolo, nomeSolicitante, contatoRetorno, tipoSolicitacao, mensagem]
      );

      res.status(201).json({
        sucesso: true,
        protocolo,
        mensagem: `Solicitação LGPD registrada com sucesso! Protocolo: ${protocolo}. O Encarregado (DPO) responderá pelo contato informado.`
      });
    } catch (err) {
      console.error('❌ Erro ao registrar solicitação DPO:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Não foi possível registrar sua solicitação agora.' });
    }
  }

  /**
   * GET /api/admin/lgpd-chamados
   * Lista todas as solicitações recebidas pelo Canal Oficial DPO (somente Administrador).
   */
  public static async listarChamadosDpo(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const rows = await AppDataSource.query(
        `
        SELECT id, protocolo, nome_solicitante, contato_retorno, tipo_solicitacao, mensagem, status, resposta_admin, atendido_em, created_at
        FROM lgpd_chamado_dpo
        ORDER BY CASE WHEN status = 'aberto' THEN 0 WHEN status = 'em_analise' THEN 1 ELSE 2 END, created_at DESC
        LIMIT 50
        `
      );
      res.json({
        sucesso: true,
        chamados: (rows || []).map((r: any) => ({
          id: String(r.id),
          protocolo: String(r.protocolo),
          nomeSolicitante: String(r.nome_solicitante),
          contatoRetorno: String(r.contato_retorno),
          tipoSolicitacao: String(r.tipo_solicitacao),
          mensagem: String(r.mensagem),
          status: String(r.status),
          respostaAdmin: r.resposta_admin ? String(r.resposta_admin) : null,
          atendidoEm: r.atendido_em instanceof Date ? r.atendido_em.toISOString() : r.atendido_em || null,
          createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
        }))
      });
    } catch (err) {
      console.error('❌ Erro ao listar chamados DPO:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao carregar solicitações LGPD/DPO.' });
    }
  }

  /**
   * PATCH /api/admin/lgpd-chamados/:id
   * Atualiza o status e observação de atendimento de um chamado DPO (somente Administrador).
   */
  public static async atualizarChamadoDpo(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id || '').trim();
      const status = String(req.body?.status || '').trim();
      const respostaAdmin =
        typeof req.body?.respostaAdmin === 'string' ? req.body.respostaAdmin.trim().slice(0, 1500) : null;

      if (!id || !['aberto', 'em_analise', 'atendido'].includes(status)) {
        res.status(400).json({ sucesso: false, mensagem: 'ID ou status inválido.' });
        return;
      }

      const atendidoEm = status === 'atendido' ? new Date() : null;
      await AppDataSource.query(
        `
        UPDATE lgpd_chamado_dpo
        SET status = $1, resposta_admin = COALESCE($2, resposta_admin), atendido_em = COALESCE($3, atendido_em)
        WHERE id = $4
        `,
        [status, respostaAdmin, atendidoEm, id]
      );

      res.json({ sucesso: true, mensagem: 'Status da solicitação LGPD atualizado!' });
    } catch (err) {
      console.error('❌ Erro ao atualizar chamado DPO:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao atualizar solicitação LGPD.' });
    }
  }
}
