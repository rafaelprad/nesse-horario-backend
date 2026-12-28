import { Request, Response } from 'express';
import { AssinaturaRepository } from '../repositories/AssinaturaRepository';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { AssinaturaMiddleware } from '../middlewares/AssinaturaMiddleware';

const assinaturaRepo = new AssinaturaRepository();
const proprietarioRepo = new ProprietarioAgendaRepository();

export class AssinaturaController {
  public static async listarPlanos(_req: Request, res: Response): Promise<void> {
    try {
      const planos = await assinaturaRepo.listarPlanosAtivos();
      res.json({
        sucesso: true,
        planos,
        diasTrial: 7,
        stripeConfigurado: Boolean(process.env.STRIPE_SECRET_KEY)
      });
    } catch (err) {
      console.error('❌ Erro ao listar planos:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao carregar planos.' });
    }
  }

  public static async minhaAssinatura(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const resultado = await AssinaturaMiddleware.verificarAcesso(req.user);
      res.json({
        sucesso: true,
        ativo: resultado.ativo,
        isento: resultado.isento,
        emTrial: resultado.emTrial,
        diasRestantesTrial: resultado.diasRestantesTrial,
        podeIniciarTrial: resultado.podeIniciarTrial,
        limiteProfissionais: resultado.limiteProfissionais,
        dataFim: resultado.dataFim,
        motivo: resultado.motivo,
        plano: resultado.plano || null,
        assinatura: resultado.assinatura || null,
        stripeConfigurado: Boolean(process.env.STRIPE_SECRET_KEY)
      });
    } catch (err) {
      console.error('❌ Erro ao consultar assinatura:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar status da assinatura.' });
    }
  }

  public static async iniciarTrial(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }

      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      const trial = await assinaturaRepo.iniciarTrial7Dias(req.user.id, prop?.tipoPessoa || 'PF');
      if (!trial) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'O período de avaliação gratuita de 7 dias já foi utilizado nesta conta.'
        });
        return;
      }

      res.status(201).json({
        sucesso: true,
        mensagem: 'Avaliação gratuita de 7 dias ativada com sucesso!',
        assinatura: trial,
        diasRestantesTrial: 7
      });
    } catch (err) {
      console.error('❌ Erro ao iniciar trial de 7 dias:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao ativar avaliação gratuita.' });
    }
  }
}
