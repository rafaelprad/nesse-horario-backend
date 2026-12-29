import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { UsuarioRepository } from '../repositories/UsuarioRepository';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AssinaturaRepository } from '../repositories/AssinaturaRepository';
import { AgendaDominioRepository } from '../repositories/AgendaDominioRepository';
import { DatabaseClient } from '../config/DatabaseClient';
import { WhatsappCloudApiService } from '../services/WhatsappCloudApiService';

const usuarioRepo = new UsuarioRepository();
const proprietarioRepo = new ProprietarioAgendaRepository();
const assinaturaRepo = new AssinaturaRepository();
const dominioRepo = new AgendaDominioRepository();

export class AdminController {
  public static async metricas(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const [totalUsuarios, distribuicaoProp, assinaturasAtivas, mrrEstimadoBrl, totalAgendamentos, proprietarios] =
        await Promise.all([
          usuarioRepo.contarUsuarios(),
          proprietarioRepo.contarPorTipoPessoa(),
          assinaturaRepo.contarAssinaturasAtivas(),
          assinaturaRepo.calcularMrrEstimadoBrl(),
          dominioRepo.contarAgendamentosTotais(),
          proprietarioRepo.listarTodos()
        ]);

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
          turnstileConfigurado: Boolean(process.env.TURNSTILE_SECRET_KEY),
          emailConfigurado: Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY),
          whatsappOficialConfigurado: WhatsappCloudApiService.isConfigurado()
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
}
