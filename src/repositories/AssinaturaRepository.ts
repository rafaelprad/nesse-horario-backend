import { DatabaseClient } from '../config/DatabaseClient';
import { TipoAssinaturaModel } from '../models/TipoAssinaturaModel';
import { ValorAssinaturaModel } from '../models/ValorAssinaturaModel';
import { UsuarioAssinaturaModel } from '../models/UsuarioAssinaturaModel';
import { UsuarioVigenciaAssinaturaModel } from '../models/UsuarioVigenciaAssinaturaModel';
import { UsuarioClienteModel } from '../models/UsuarioClienteModel';

export const DIAS_TRIAL_PADRAO = 7;

export class AssinaturaRepository {
  private get tipoRepo() {
    return DatabaseClient.getRepository(TipoAssinaturaModel);
  }

  private get valorRepo() {
    return DatabaseClient.getRepository(ValorAssinaturaModel);
  }

  private get usuarioAssinaturaRepo() {
    return DatabaseClient.getRepository(UsuarioAssinaturaModel);
  }

  private get vigenciaRepo() {
    return DatabaseClient.getRepository(UsuarioVigenciaAssinaturaModel);
  }

  private get usuarioRepo() {
    return DatabaseClient.getRepository(UsuarioClienteModel);
  }

  async listarPlanosAtivos(): Promise<TipoAssinaturaModel[]> {
    return this.tipoRepo.find({
      where: { ativo: true },
      relations: ['valores'],
      order: { limiteProfissionais: 'ASC', nome: 'ASC' }
    });
  }

  async buscarPlanoPorCodigo(codigo: string): Promise<TipoAssinaturaModel | null> {
    return this.tipoRepo.findOne({
      where: { codigo, ativo: true },
      relations: ['valores']
    });
  }

  async buscarValor(
    idTipoAssinatura: string,
    periodicidade: 'mensal' | 'anual',
    moeda = 'BRL'
  ): Promise<ValorAssinaturaModel | null> {
    return this.valorRepo.findOne({
      where: { idTipoAssinatura, periodicidade, moeda: moeda.toUpperCase(), ativo: true }
    });
  }

  async buscarAssinaturaAtiva(idUsuario: string): Promise<UsuarioAssinaturaModel | null> {
    return this.usuarioAssinaturaRepo
      .createQueryBuilder('ua')
      .leftJoinAndSelect('ua.tipoAssinatura', 'ta')
      .where('ua.id_usuario = :idUsuario', { idUsuario })
      .andWhere("ua.status IN ('ativa', 'trial')")
      .andWhere('(ua.data_fim IS NULL OR ua.data_fim >= NOW())')
      .orderBy("CASE WHEN ua.status = 'ativa' THEN 0 ELSE 1 END", 'ASC')
      .addOrderBy('ua.data_fim', 'DESC')
      .getOne();
  }

  async usuarioJaUsouTrial(idUsuario: string): Promise<boolean> {
    const usr = await this.usuarioRepo.findOne({ where: { id: idUsuario } });
    return Boolean(usr?.trialUtilizado);
  }

  async iniciarTrial7Dias(
    idUsuario: string,
    tipoPessoa: 'PF' | 'PJ' = 'PF'
  ): Promise<UsuarioAssinaturaModel | null> {
    const usr = await this.usuarioRepo.findOne({ where: { id: idUsuario } });
    if (!usr || usr.trialUtilizado) {
      return null;
    }

    const ativaExistente = await this.buscarAssinaturaAtiva(idUsuario);
    if (ativaExistente) {
      return ativaExistente;
    }

    const codigoAlvo = tipoPessoa === 'PJ' ? 'profissional_pj' : 'autonomo_pf';
    const plano =
      (await this.buscarPlanoPorCodigo(codigoAlvo)) ||
      (await this.listarPlanosAtivos())[0];

    if (!plano) return null;

    const agora = new Date();
    const dataFim = new Date(agora.getTime() + DIAS_TRIAL_PADRAO * 24 * 60 * 60 * 1000);

    const nova = this.usuarioAssinaturaRepo.create({
      idUsuario,
      idTipoAssinatura: plano.id,
      status: 'trial',
      isTrial: true,
      periodicidade: 'mensal',
      moeda: 'BRL',
      dataInicio: agora,
      dataFim
    });

    const saved = await this.usuarioAssinaturaRepo.save(nova);
    await this.usuarioRepo.update({ id: idUsuario }, { trialUtilizado: true });

    const vigencia = this.vigenciaRepo.create({
      idUsuarioAssinatura: saved.id,
      stripeSessionId: null,
      eventoOrigem: 'trial_7_dias_cadastro',
      valorPago: '0.00',
      moeda: 'BRL',
      dataInicio: agora,
      dataFim
    });
    await this.vigenciaRepo.save(vigencia);

    return (await this.buscarAssinaturaAtiva(idUsuario)) || saved;
  }

  async ativarOuRenovarAssinatura(params: {
    idUsuario: string;
    idTipoAssinatura: string;
    periodicidade: 'mensal' | 'anual';
    moeda: string;
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
    stripeSessionId?: string | null;
    valorPago?: number;
    eventoOrigem: string;
  }): Promise<UsuarioAssinaturaModel> {
    if (params.stripeSessionId) {
      const jaRegistrada = await this.vigenciaRepo.findOne({
        where: { stripeSessionId: params.stripeSessionId }
      });
      if (jaRegistrada) {
        const atual = await this.usuarioAssinaturaRepo.findOne({
          where: { id: jaRegistrada.idUsuarioAssinatura },
          relations: ['tipoAssinatura']
        });
        if (atual) return atual;
      }
    }

    const agora = new Date();
    const dataFim = new Date(agora);
    if (params.periodicidade === 'anual') {
      dataFim.setDate(dataFim.getDate() + 365);
    } else {
      dataFim.setDate(dataFim.getDate() + 31);
    }

    let assinatura = await this.usuarioAssinaturaRepo.findOne({
      where: { idUsuario: params.idUsuario },
      order: { createdAt: 'DESC' }
    });

    if (!assinatura) {
      assinatura = this.usuarioAssinaturaRepo.create({
        idUsuario: params.idUsuario,
        idTipoAssinatura: params.idTipoAssinatura,
        status: 'ativa',
        isTrial: false,
        periodicidade: params.periodicidade,
        moeda: params.moeda,
        stripeCustomerId: params.stripeCustomerId || null,
        stripeSubscriptionId: params.stripeSubscriptionId || null,
        dataInicio: agora,
        dataFim
      });
    } else {
      assinatura.idTipoAssinatura = params.idTipoAssinatura;
      assinatura.status = 'ativa';
      assinatura.isTrial = false;
      assinatura.periodicidade = params.periodicidade;
      assinatura.moeda = params.moeda;
      if (params.stripeCustomerId) assinatura.stripeCustomerId = params.stripeCustomerId;
      if (params.stripeSubscriptionId) assinatura.stripeSubscriptionId = params.stripeSubscriptionId;
      assinatura.dataInicio = agora;
      assinatura.dataFim = dataFim;
      assinatura.cancelarAoFimPeriodo = false;
      assinatura.canceladaEm = null;
      assinatura.motivoCancelamento = null;
    }

    const saved = await this.usuarioAssinaturaRepo.save(assinatura);

    const vigencia = this.vigenciaRepo.create({
      idUsuarioAssinatura: saved.id,
      stripeSessionId: params.stripeSessionId || null,
      eventoOrigem: params.eventoOrigem,
      valorPago: params.valorPago !== undefined ? params.valorPago.toFixed(2) : null,
      moeda: params.moeda,
      dataInicio: agora,
      dataFim
    });
    await this.vigenciaRepo.save(vigencia);

    return (await this.buscarAssinaturaAtiva(params.idUsuario)) || saved;
  }

  async renovarPorStripeSubscription(params: {
    stripeSubscriptionId: string;
    invoiceId: string;
    valorPago?: number;
    moeda?: string;
  }): Promise<void> {
    const assinatura = await this.usuarioAssinaturaRepo.findOne({
      where: { stripeSubscriptionId: params.stripeSubscriptionId }
    });
    if (!assinatura) return;

    await this.ativarOuRenovarAssinatura({
      idUsuario: assinatura.idUsuario,
      idTipoAssinatura: assinatura.idTipoAssinatura,
      periodicidade: assinatura.periodicidade === 'anual' ? 'anual' : 'mensal',
      moeda: (params.moeda || assinatura.moeda || 'BRL').toUpperCase(),
      stripeCustomerId: assinatura.stripeCustomerId,
      stripeSubscriptionId: params.stripeSubscriptionId,
      stripeSessionId: params.invoiceId,
      valorPago: params.valorPago,
      eventoOrigem: 'webhook_invoice_payment_succeeded'
    });
  }

  async registrarCancelamentoUsuario(params: {
    idAssinatura: string;
    imediato: boolean;
    motivo?: string | null;
  }): Promise<UsuarioAssinaturaModel | null> {
    const agora = new Date();
    if (params.imediato) {
      await this.usuarioAssinaturaRepo.update(
        { id: params.idAssinatura },
        {
          status: 'cancelada',
          cancelarAoFimPeriodo: false,
          canceladaEm: agora,
          dataFim: agora,
          motivoCancelamento: params.motivo ? params.motivo.trim() : null
        }
      );
    } else {
      await this.usuarioAssinaturaRepo.update(
        { id: params.idAssinatura },
        {
          cancelarAoFimPeriodo: true,
          canceladaEm: agora,
          motivoCancelamento: params.motivo ? params.motivo.trim() : null
        }
      );
    }
    return this.usuarioAssinaturaRepo.findOne({
      where: { id: params.idAssinatura },
      relations: ['tipoAssinatura']
    });
  }

  async cancelarPorStripeSubscription(stripeSubscriptionId: string): Promise<void> {
    await this.usuarioAssinaturaRepo.update(
      { stripeSubscriptionId },
      { status: 'cancelada', canceladaEm: new Date() }
    );
  }

  async contarAssinaturasAtivas(): Promise<number> {
    return this.usuarioAssinaturaRepo
      .createQueryBuilder('ua')
      .where("ua.status = 'ativa'")
      .andWhere('(ua.data_fim IS NULL OR ua.data_fim >= NOW())')
      .getCount();
  }

  async calcularMrrEstimadoBrl(): Promise<number> {
    const ativas = await this.usuarioAssinaturaRepo
      .createQueryBuilder('ua')
      .leftJoinAndSelect('ua.tipoAssinatura', 'ta')
      .where("ua.status = 'ativa'")
      .andWhere('(ua.data_fim IS NULL OR ua.data_fim >= NOW())')
      .getMany();

    let mrr = 0;
    for (const item of ativas) {
      const codigo = item.tipoAssinatura?.codigo;
      if (codigo === 'teste_exclusivo_1_real') {
        mrr += 1.0;
      } else if (codigo === 'rede_pj_ilimitado') {
        mrr += item.periodicidade === 'anual' ? 1439 / 12 : 159.9;
      } else if (codigo === 'clinica_pj_10') {
        mrr += item.periodicidade === 'anual' ? 809 / 12 : 89.9;
      } else if (codigo === 'profissional_pj') {
        mrr += item.periodicidade === 'anual' ? 359 / 12 : 39.9;
      } else {
        mrr += item.periodicidade === 'anual' ? 179 / 12 : 19.9;
      }
    }
    return Number(mrr.toFixed(2));
  }
}
