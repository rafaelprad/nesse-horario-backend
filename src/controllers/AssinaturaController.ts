import { Response } from 'express';
import { AssinaturaRepository } from '../repositories/AssinaturaRepository';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { AssinaturaMiddleware } from '../middlewares/AssinaturaMiddleware';
import {
  isEmailElegivelPlanoExclusivoTeste,
  PLANO_EXCLUSIVO_TESTE_CODIGO
} from '../constants/AssinaturaConstants';
import { StripeService } from '../services/StripeService';

const assinaturaRepo = new AssinaturaRepository();
const proprietarioRepo = new ProprietarioAgendaRepository();

export class AssinaturaController {
  public static async listarPlanos(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const todosPlanos = await assinaturaRepo.listarPlanosAtivos();
      const elegivelExclusivo = isEmailElegivelPlanoExclusivoTeste(req.user?.email);

      const planosVisiveis = todosPlanos
        .filter((p) => p.codigo !== PLANO_EXCLUSIVO_TESTE_CODIGO || elegivelExclusivo)
        .sort((a, b) => {
          if (a.codigo === PLANO_EXCLUSIVO_TESTE_CODIGO) return -1;
          if (b.codigo === PLANO_EXCLUSIVO_TESTE_CODIGO) return 1;
          return 0;
        });

      res.json({
        sucesso: true,
        planos: planosVisiveis,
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

  public static async cancelarMinhaAssinatura(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }

      const assinatura = await assinaturaRepo.buscarAssinaturaAtiva(req.user.id);
      if (!assinatura) {
        res.status(404).json({
          sucesso: false,
          mensagem: 'Nenhuma assinatura ativa encontrada para cancelar.'
        });
        return;
      }

      const imediato = Boolean(req.body?.imediato);
      const motivo = req.body?.motivo ? String(req.body.motivo).slice(0, 500) : null;

      // Se houver assinatura recorrente no Stripe (Cartão de Crédito), cancela diretamente na API do Stripe
      if (assinatura.stripeSubscriptionId) {
        await StripeService.cancelarAssinaturaStripe(assinatura.stripeSubscriptionId, !imediato);
      }

      // Para PIX ou Trial sem cobrança recorrente, o cancelamento encerra imediatamente (se solicitado) ou marca sem renovação
      const encerrarAgora = imediato || assinatura.isTrial;
      const atualizada = await assinaturaRepo.registrarCancelamentoUsuario({
        idAssinatura: assinatura.id,
        imediato: encerrarAgora,
        motivo
      });

      const dataFimFmt = assinatura.dataFim
        ? new Date(assinatura.dataFim).toLocaleDateString('pt-BR')
        : null;

      const mensagem = encerrarAgora
        ? 'Assinatura cancelada imediatamente. Nenhuma cobrança futura será realizada.'
        : `Renovação automática cancelada com sucesso! Nenhuma cobrança futura será feita e você continua com acesso completo até ${dataFimFmt || 'o fim do período pago'}.`;

      res.json({
        sucesso: true,
        imediato: encerrarAgora,
        mensagem,
        assinatura: atualizada
      });
    } catch (err: any) {
      console.error('❌ Erro ao cancelar assinatura:', err);
      res.status(500).json({
        sucesso: false,
        mensagem:
          err?.message || 'Não foi possível concluir o cancelamento agora. Tente novamente em instantes.'
      });
    }
  }
}
