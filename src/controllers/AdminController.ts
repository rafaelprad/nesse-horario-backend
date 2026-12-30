import bcrypt from 'bcryptjs';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { UsuarioRepository } from '../repositories/UsuarioRepository';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AssinaturaRepository } from '../repositories/AssinaturaRepository';
import { AgendaDominioRepository } from '../repositories/AgendaDominioRepository';
import { DatabaseClient } from '../config/DatabaseClient';
import { WhatsappCloudApiService } from '../services/WhatsappCloudApiService';
import { EmailService } from '../services/EmailService';

const usuarioRepo = new UsuarioRepository();
const proprietarioRepo = new ProprietarioAgendaRepository();
const assinaturaRepo = new AssinaturaRepository();
const dominioRepo = new AgendaDominioRepository();

const HASH_SEED_ADMIN = '$2a$10$m8W6fY7o0pZ9sD2x6K8w3e7R4vB5tL2nQ9yU1wX3cV5bN7mK8jL9i';

export class AdminController {
  public static async metricas(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const [
        totalUsuarios,
        distribuicaoProp,
        assinaturasAtivas,
        mrrEstimadoBrl,
        totalAgendamentos,
        proprietarios,
        adminSeed
      ] = await Promise.all([
        usuarioRepo.contarUsuarios(),
        proprietarioRepo.contarPorTipoPessoa(),
        assinaturaRepo.contarAssinaturasAtivas(),
        assinaturaRepo.calcularMrrEstimadoBrl(),
        dominioRepo.contarAgendamentosTotais(),
        proprietarioRepo.listarTodos(),
        usuarioRepo.buscarPorEmail('admin@nessehorario.com.br')
      ]);

      let adminSenhaPadraoEmRisco = false;
      if (adminSeed) {
        if (adminSeed.senhaHash === HASH_SEED_ADMIN) {
          adminSenhaPadraoEmRisco = true;
        } else {
          adminSenhaPadraoEmRisco = await bcrypt
            .compare('AdminNesseHorario#2026*', adminSeed.senhaHash)
            .catch(() => false);
        }
      }

      const emailProvider =
        process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
          ? 'SMTP'
          : process.env.RESEND_API_KEY
          ? 'Resend'
          : 'Log Local';

      res.json({
        sucesso: true,
        metricas: {
          totalUsuarios,
          proprietariosPF: distribuicaoProp.pf,
          proprietariosPJ: distribuicaoProp.pj,
          totalProprietarios: distribuicaoProp.total,
          assinaturasAtivas,
          mrrEstimadoBrl,
          totalAgendamentos
        },
        saudeServicos: {
          database: DatabaseClient.isInitialized() ? 'online' : 'offline',
          stripeConfigurado: Boolean(process.env.STRIPE_SECRET_KEY),
          stripeWebhookConfigurado: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
          turnstileConfigurado: Boolean(process.env.TURNSTILE_SECRET_KEY),
          emailConfigurado: emailProvider !== 'Log Local',
          emailProvider,
          whatsappOficialConfigurado: WhatsappCloudApiService.isConfigurado(),
          adminSenhaPadraoEmRisco
        },
        proprietariosRecentes: proprietarios.slice(0, 20).map((p) => ({
          id: p.id,
          nomeNegocio: p.nomeNegocio,
          tipoPessoa: p.tipoPessoa,
          slugPublico: p.slugPublico,
          categoria: p.categoria,
          createdAt: p.createdAt
        }))
      });
    } catch (err) {
      console.error('❌ Erro ao buscar métricas admin:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno no painel administrativo.' });
    }
  }

  public static async testarEmail(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const destino = String(req.body?.email || req.user?.email || '').trim().toLowerCase();
      if (!destino || !destino.includes('@')) {
        res.status(400).json({ sucesso: false, mensagem: 'Informe um e-mail de destino válido.' });
        return;
      }

      const emailProvider =
        process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
          ? 'SMTP'
          : process.env.RESEND_API_KEY
          ? 'Resend'
          : 'Log Local';

      if (emailProvider === 'Log Local') {
        res.status(400).json({
          sucesso: false,
          provider: emailProvider,
          mensagem:
            'Nenhum provedor de e-mail configurado no servidor. Cadastre RESEND_API_KEY (ou SMTP_HOST/USER/PASS) nas secrets do GitHub (production).'
        });
        return;
      }

      await EmailService.enviarEmail({
        para: destino,
        assunto: '✅ Teste de E-mail Transacional — Nesse Horário',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto;">
            <h2 style="color: #0F766E;">Nesse Horário — Teste de E-mail OK!</h2>
            <p>Este e-mail confirma que o provedor <strong>${emailProvider}</strong> está operacional em produção.</p>
            <p style="color: #64748B; font-size: 12px;">Enviado em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (horário de Brasília).</p>
          </div>
        `
      });

      res.json({
        sucesso: true,
        provider: emailProvider,
        mensagem: `E-mail de teste enviado para ${destino} via ${emailProvider}! Verifique sua caixa de entrada e spam.`
      });
    } catch (err: any) {
      console.error('❌ Erro no teste de e-mail:', err);
      res.status(500).json({
        sucesso: false,
        mensagem: err?.message || 'Falha ao enviar e-mail de teste.'
      });
    }
  }

  public static async alterarSenhaAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const novaSenha = String(req.body?.novaSenha || '');
      if (novaSenha.length < 8) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'A nova senha do administrador deve ter pelo menos 8 caracteres.'
        });
        return;
      }

      const hash = await bcrypt.hash(novaSenha, 10);
      await usuarioRepo.atualizarSenha(req.user.id, hash);
      res.json({
        sucesso: true,
        mensagem: 'Senha do administrador atualizada com segurança!'
      });
    } catch (err) {
      console.error('❌ Erro ao alterar senha do administrador:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao atualizar senha.' });
    }
  }
}
