import { Response, NextFunction } from 'express';
import { AuthenticatedRequest, AuthenticatedUser } from './AuthMiddleware';
import { isEmailIsentoAssinatura } from '../constants/AssinaturaConstants';
import { AssinaturaRepository } from '../repositories/AssinaturaRepository';
import { UsuarioAssinaturaModel } from '../models/UsuarioAssinaturaModel';

export interface ResultadoVerificacaoAssinatura {
  ativo: boolean;
  isento: boolean;
  emTrial: boolean;
  diasRestantesTrial: number;
  podeIniciarTrial: boolean;
  limiteProfissionais: number;
  dataFim: Date | null;
  motivo:
    | 'administrador'
    | 'isento_vip'
    | 'assinatura_propria'
    | 'trial_ativo'
    | 'assinatura_inativa'
    | 'nao_autenticado';
  plano?: string;
  assinatura?: UsuarioAssinaturaModel | null;
}

const assinaturaRepo = new AssinaturaRepository();

export class AssinaturaMiddleware {
  public static async verificarAcesso(
    user?: Partial<AuthenticatedUser> | null
  ): Promise<ResultadoVerificacaoAssinatura> {
    if (!user?.id) {
      return {
        ativo: false,
        isento: false,
        emTrial: false,
        diasRestantesTrial: 0,
        podeIniciarTrial: false,
        limiteProfissionais: 0,
        dataFim: null,
        motivo: 'nao_autenticado'
      };
    }

    const perfil = String(user.perfil || '').toLowerCase().trim();
    if (perfil === 'administrador' || perfil === 'admin') {
      return {
        ativo: true,
        isento: true,
        emTrial: false,
        diasRestantesTrial: 0,
        podeIniciarTrial: false,
        limiteProfissionais: 999,
        dataFim: null,
        motivo: 'administrador',
        plano: 'Acesso Administrativo (Isento)'
      };
    }

    if (isEmailIsentoAssinatura(user.email)) {
      return {
        ativo: true,
        isento: true,
        emTrial: false,
        diasRestantesTrial: 0,
        podeIniciarTrial: false,
        limiteProfissionais: 999,
        dataFim: null,
        motivo: 'isento_vip',
        plano: 'Plano VIP Fundador (Isento)'
      };
    }

    const ativa = await assinaturaRepo.buscarAssinaturaAtiva(user.id);
    if (ativa) {
      const ehTrial = ativa.status === 'trial' || Boolean(ativa.isTrial);
      const msRestantes = ativa.dataFim ? Math.max(0, ativa.dataFim.getTime() - Date.now()) : 0;
      const diasRestantes = ehTrial ? Math.max(1, Math.ceil(msRestantes / (1000 * 60 * 60 * 24))) : 0;

      return {
        ativo: true,
        isento: false,
        emTrial: ehTrial,
        diasRestantesTrial: diasRestantes,
        podeIniciarTrial: false,
        limiteProfissionais: Number(ativa.tipoAssinatura?.limiteProfissionais || 1),
        dataFim: ativa.dataFim || null,
        motivo: ehTrial ? 'trial_ativo' : 'assinatura_propria',
        plano: ehTrial
          ? `Avaliação Gratuita 7 dias (${ativa.tipoAssinatura?.nome || 'Completo'})`
          : ativa.tipoAssinatura?.nome || 'Assinatura Ativa',
        assinatura: ativa
      };
    }

    const jaUsouTrial = await assinaturaRepo.usuarioJaUsouTrial(user.id);
    return {
      ativo: false,
      isento: false,
      emTrial: false,
      diasRestantesTrial: 0,
      podeIniciarTrial: !jaUsouTrial,
      limiteProfissionais: 0,
      dataFim: null,
      motivo: 'assinatura_inativa'
    };
  }

  public static requireActiveSubscription = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const resultado = await AssinaturaMiddleware.verificarAcesso(req.user);
      if (!resultado.ativo) {
        res.status(402).json({
          sucesso: false,
          codigo: 'ASSINATURA_INATIVA',
          mensagem:
            'Seu período de avaliação encerrou ou não há assinatura ativa. Escolha um plano na aba Planos para continuar.'
        });
        return;
      }
      next();
    } catch (err) {
      console.error('❌ Erro no AssinaturaMiddleware:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao validar assinatura.' });
    }
  };
}
