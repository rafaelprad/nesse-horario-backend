import crypto from 'crypto';
import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { AssinaturaMiddleware } from '../middlewares/AssinaturaMiddleware';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AgendaDominioRepository } from '../repositories/AgendaDominioRepository';
import { WhatsappTemplateService } from '../services/WhatsappTemplateService';
import { WhatsappCloudApiService } from '../services/WhatsappCloudApiService';

const proprietarioRepo = new ProprietarioAgendaRepository();
const dominioRepo = new AgendaDominioRepository();

interface RepeticaoInput {
  ativo?: boolean;
  tipo?: 'semanal' | 'quinzenal' | 'dias_semana' | 'mensal';
  diasSemana?: number[]; // 0=Dom .. 6=Sab
  quantidade?: number;
}

function gerarDatasRecorrentes(dataBase: Date, repetir?: RepeticaoInput): Date[] {
  if (!repetir?.ativo) {
    return [dataBase];
  }

  const maxOcorrencias = Math.min(52, Math.max(2, Number(repetir.quantidade) || 4));
  const tipo = repetir.tipo || 'semanal';
  const datas: Date[] = [];

  if (tipo === 'dias_semana') {
    const diasSet = new Set(
      (Array.isArray(repetir.diasSemana) ? repetir.diasSemana : [dataBase.getDay()])
        .map((n) => Number(n))
        .filter((n) => !isNaN(n) && n >= 0 && n <= 6)
    );
    if (diasSet.size === 0) diasSet.add(dataBase.getDay());

    const cursor = new Date(dataBase);
    let safetyDays = 0;
    while (datas.length < maxOcorrencias && safetyDays < 366) {
      if (diasSet.has(cursor.getDay())) {
        datas.push(new Date(cursor));
      }
      cursor.setDate(cursor.getDate() + 1);
      safetyDays += 1;
    }
    return datas;
  }

  for (let i = 0; i < maxOcorrencias; i++) {
    const d = new Date(dataBase);
    if (tipo === 'quinzenal') {
      d.setDate(dataBase.getDate() + i * 14);
    } else if (tipo === 'mensal') {
      d.setMonth(dataBase.getMonth() + i);
    } else {
      d.setDate(dataBase.getDate() + i * 7);
    }
    datas.push(d);
  }

  return datas;
}

export class AgendaController {
  public static async listarAgendamentos(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const inicio = typeof req.query.inicio === 'string' ? new Date(req.query.inicio) : undefined;
      const fim = typeof req.query.fim === 'string' ? new Date(req.query.fim) : undefined;
      const idProfissional =
        typeof req.query.idProfissional === 'string' && req.query.idProfissional.trim()
          ? req.query.idProfissional.trim()
          : undefined;
      const agendamentos = await dominioRepo.listarAgendamentos(prop.id, inicio, fim, idProfissional);

      res.json({ sucesso: true, agendamentos });
    } catch (err) {
      console.error('❌ Erro ao listar agendamentos:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao carregar agendamentos.' });
    }
  }

  public static async criarAgendamento(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const {
        idCliente,
        nomeCliente,
        responsavelCliente,
        whatsappCliente,
        idServico,
        idProfissional,
        tipoAtendimento = 'individual',
        formatoAtendimento,
        tipoComunicador,
        linkReuniao,
        idPacoteCliente,
        idAgendamentoOrigem,
        dataHoraInicio,
        dataHoraFim,
        duracaoMin,
        valorCobrado,
        pago = false,
        corHex,
        observacoes,
        repetir
      } = req.body || {};

      if (!dataHoraInicio) {
        res.status(400).json({ sucesso: false, mensagem: 'Informe a data e hora do agendamento.' });
        return;
      }

      let cliente = idCliente ? await dominioRepo.buscarClientePorId(String(idCliente), prop.id) : null;
      if (!cliente) {
        if (!nomeCliente || !whatsappCliente) {
          res.status(400).json({
            sucesso: false,
            mensagem: 'Selecione um cliente ou informe nome e WhatsApp.'
          });
          return;
        }
        cliente = await dominioRepo.buscarOuCriarClientePorWhatsapp(
          prop.id,
          String(nomeCliente),
          String(whatsappCliente),
          null,
          responsavelCliente ? String(responsavelCliente) : null
        );
      }

      const servico = idServico ? await dominioRepo.buscarServicoPorId(String(idServico), prop.id) : null;
      const idProfInferido =
        !idProfissional &&
        servico &&
        Array.isArray(servico.idsProfissionais) &&
        servico.idsProfissionais.length === 1
          ? servico.idsProfissionais[0]
          : idProfissional;
      const profissional = idProfInferido
        ? await dominioRepo.buscarProfissionalPorId(String(idProfInferido), prop.id)
        : await dominioRepo.buscarOuGarantirProfissionalPadrao(
            prop.id,
            prop.nomeNegocio,
            prop.categoria,
            prop.whatsapp
          );
      const idProfissionalFinal = profissional?.id || null;
      const inicioBase = new Date(dataHoraInicio);
      if (isNaN(inicioBase.getTime())) {
        res.status(400).json({ sucesso: false, mensagem: 'Data e hora inicial inválida.' });
        return;
      }

      let duracaoMs: number;
      if (dataHoraFim) {
        const fimBase = new Date(dataHoraFim);
        if (isNaN(fimBase.getTime())) {
          res.status(400).json({ sucesso: false, mensagem: 'Data e hora final inválida.' });
          return;
        }
        if (fimBase.getTime() <= inicioBase.getTime()) {
          res.status(400).json({
            sucesso: false,
            mensagem: 'A data e hora final deve ser posterior à data e hora inicial.'
          });
          return;
        }
        duracaoMs = fimBase.getTime() - inicioBase.getTime();
      } else {
        const duracaoEfetiva = Math.max(
          5,
          Number(duracaoMin) || servico?.duracaoMin || prop.duracaoPadraoMin || 60
        );
        duracaoMs = duracaoEfetiva * 60 * 1000;
      }

      const datasAlvo = gerarDatasRecorrentes(inicioBase, repetir);
      const ehRecorrente = datasAlvo.length > 1;
      const grupoRecorrenciaId = ehRecorrente ? crypto.randomUUID() : null;
      const regraRecorrencia = ehRecorrente ? String(repetir?.tipo || 'semanal') : null;

      const formatoNorm: 'presencial' | 'online' =
        formatoAtendimento === 'online' ||
        (!formatoAtendimento && servico?.formatoPadrao === 'online')
          ? 'online'
          : 'presencial';
      const linkSalaFinal =
        formatoNorm === 'online'
          ? (linkReuniao ? String(linkReuniao).trim() : prop.linkReuniaoPadrao || null)
          : null;
      const comunicadorFinal =
        formatoNorm === 'online'
          ? (tipoComunicador ? String(tipoComunicador).trim() : prop.tipoComunicadorPadrao || 'google_meet')
          : null;

      const modalidade: 'individual' | 'pacote' | 'retorno' =
        tipoAtendimento === 'pacote'
          ? 'pacote'
          : tipoAtendimento === 'retorno'
          ? 'retorno'
          : 'individual';
      if (modalidade === 'pacote' && !idPacoteCliente) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Selecione qual pacote de sessões será utilizado neste agendamento.'
        });
        return;
      }

      const criados = [];
      const pulados: Array<{ data: string; motivo: string }> = [];

      for (let idx = 0; idx < datasAlvo.length; idx++) {
        const inicioDate = datasAlvo[idx];
        const fimDate = new Date(inicioDate.getTime() + duracaoMs);

        const bloqueioAtivo = await dominioRepo.existeBloqueioHorario(
          prop.id,
          inicioDate,
          fimDate,
          idProfissionalFinal
        );
        if (bloqueioAtivo) {
          if (!ehRecorrente) {
            res.status(409).json({
              sucesso: false,
              mensagem: `Horário bloqueado na agenda (${bloqueioAtivo.titulo}). Remova o bloqueio para agendar.`
            });
            return;
          }
          pulados.push({ data: inicioDate.toISOString(), motivo: `Bloqueio: ${bloqueioAtivo.titulo}` });
          continue;
        }

        const conflito = await dominioRepo.existeConflitoHorario(
          prop.id,
          inicioDate,
          fimDate,
          undefined,
          idProfissionalFinal
        );
        if (conflito) {
          if (!ehRecorrente) {
            res.status(409).json({
              sucesso: false,
              mensagem: 'Já existe um agendamento confirmado nesse horário.'
            });
            return;
          }
          pulados.push({ data: inicioDate.toISOString(), motivo: 'Horário já ocupado' });
          continue;
        }

        let pacoteIdFinal: string | null = null;
        let creditoConsumido = false;
        let valorFinal =
          modalidade === 'retorno'
            ? 0
            : Number(valorCobrado ?? servico?.valorIndividual ?? prop.valorAtendimentoPadrao ?? 0);

        if (modalidade === 'pacote') {
          try {
            const pacoteAtualizado = await dominioRepo.consumirCreditoPacote(String(idPacoteCliente), prop.id);
            pacoteIdFinal = pacoteAtualizado.id;
            creditoConsumido = true;
            valorFinal = 0;
          } catch (pkgErr: unknown) {
            const msg = pkgErr instanceof Error ? pkgErr.message : 'Saldo indisponível no pacote.';
            if (!ehRecorrente || criados.length === 0) {
              res.status(400).json({ sucesso: false, mensagem: msg });
              return;
            }
            pulados.push({ data: inicioDate.toISOString(), motivo: msg });
            break;
          }
        }

        const ag = await dominioRepo.criarAgendamento({
          idProprietario: prop.id,
          idProfissional: idProfissionalFinal,
          idCliente: cliente.id,
          idServico: servico?.id || null,
          idPacoteCliente: pacoteIdFinal,
          idAgendamentoOrigem: modalidade === 'retorno' && idAgendamentoOrigem ? String(idAgendamentoOrigem) : null,
          tipoAtendimento: modalidade,
          formatoAtendimento: formatoNorm,
          tipoComunicador: comunicadorFinal,
          linkReuniao: linkSalaFinal,
          dataHoraInicio: inicioDate,
          dataHoraFim: fimDate,
          status: 'confirmado',
          valorCobrado: valorFinal.toFixed(2),
          pago: modalidade === 'pacote' || modalidade === 'retorno' ? true : Boolean(pago),
          creditoPacoteConsumido: creditoConsumido,
          corHex: corHex ? String(corHex).trim() : profissional?.corHex || servico?.corHex || '#0F766E',
          grupoRecorrenciaId,
          regraRecorrencia,
          recorrenciaIndice: ehRecorrente ? criados.length + 1 : null,
          recorrenciaTotal: ehRecorrente ? datasAlvo.length : null,
          observacoes: observacoes ? String(observacoes).trim() : null
        });
        criados.push(ag);
      }

      if (criados.length === 0) {
        res.status(409).json({
          sucesso: false,
          mensagem: 'Nenhuma data da repetição pôde ser agendada devido a conflitos ou bloqueios.',
          pulados
        });
        return;
      }

      const primeiro = criados[0];
      const whatsappLink = WhatsappTemplateService.gerarLinkManual({
        nomeCliente: cliente.nome,
        responsavelCliente: cliente.responsavel,
        telefoneCliente: cliente.whatsapp,
        nomeNegocio: prop.nomeNegocio,
        slugPublico: prop.slugPublico,
        nomeProfissional: profissional?.nome || null,
        nomeServico: servico?.nome || 'Atendimento',
        dataHoraInicio: primeiro.dataHoraInicio,
        tokenPublico: primeiro.tokenPublico,
        tipoAtendimento: modalidade,
        formatoAtendimento: formatoNorm,
        tipoComunicador: comunicadorFinal,
        linkReuniao: linkSalaFinal,
        pacoteInfo: primeiro.pacote
          ? {
              titulo: primeiro.pacote.titulo,
              sessoesUtilizadas: primeiro.pacote.sessoesUtilizadas,
              totalSessoes: primeiro.pacote.totalSessoes
            }
          : null,
        endereco: prop.endereco,
        tipoMensagem: 'confirmacao'
      });

      res.status(201).json({
        sucesso: true,
        agendamento: primeiro,
        agendamentosCriados: criados,
        totalCriados: criados.length,
        pulados,
        whatsapp: whatsappLink
      });
    } catch (err) {
      console.error('❌ Erro ao criar agendamento:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao registrar agendamento.' });
    }
  }

  public static async reagendarOuEditar(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const { id } = req.params;
      const agendamento = await dominioRepo.buscarAgendamentoPorId(id, prop.id);
      if (!agendamento) {
        res.status(404).json({ sucesso: false, mensagem: 'Agendamento não encontrado.' });
        return;
      }

      const {
        dataHoraInicio,
        dataHoraFim,
        idProfissional,
        formatoAtendimento,
        tipoComunicador,
        linkReuniao,
        valorCobrado,
        corHex,
        observacoes
      } = req.body || {};

      const novoInicio = dataHoraInicio ? new Date(dataHoraInicio) : new Date(agendamento.dataHoraInicio);
      const duracaoOriginalMs = Math.max(
        5 * 60 * 1000,
        new Date(agendamento.dataHoraFim).getTime() - new Date(agendamento.dataHoraInicio).getTime()
      );
      const novoFim = dataHoraFim
        ? new Date(dataHoraFim)
        : dataHoraInicio
        ? new Date(novoInicio.getTime() + duracaoOriginalMs)
        : new Date(agendamento.dataHoraFim);

      if (isNaN(novoInicio.getTime()) || isNaN(novoFim.getTime())) {
        res.status(400).json({ sucesso: false, mensagem: 'Data/hora de início ou fim inválida.' });
        return;
      }
      if (novoFim.getTime() <= novoInicio.getTime()) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'A data e hora final deve ser posterior à data e hora inicial.'
        });
        return;
      }

      const idProfFinal =
        idProfissional !== undefined
          ? idProfissional
            ? String(idProfissional)
            : null
          : agendamento.idProfissional;

      const mudouHorarioOuProf =
        novoInicio.getTime() !== new Date(agendamento.dataHoraInicio).getTime() ||
        novoFim.getTime() !== new Date(agendamento.dataHoraFim).getTime() ||
        idProfFinal !== agendamento.idProfissional;

      if (mudouHorarioOuProf && !agendamento.status.startsWith('cancelado')) {
        const bloqueioAtivo = await dominioRepo.existeBloqueioHorario(
          prop.id,
          novoInicio,
          novoFim,
          idProfFinal
        );
        if (bloqueioAtivo) {
          res.status(409).json({
            sucesso: false,
            mensagem: `Horário bloqueado na agenda (${bloqueioAtivo.titulo}).`
          });
          return;
        }

        const conflito = await dominioRepo.existeConflitoHorario(
          prop.id,
          novoInicio,
          novoFim,
          agendamento.id,
          idProfFinal
        );
        if (conflito) {
          res.status(409).json({
            sucesso: false,
            mensagem: 'Já existe outro agendamento confirmado nesse novo horário.'
          });
          return;
        }
      }

      agendamento.dataHoraInicio = novoInicio;
      agendamento.dataHoraFim = novoFim;
      if (idProfissional !== undefined) agendamento.idProfissional = idProfFinal;
      if (formatoAtendimento === 'online' || formatoAtendimento === 'presencial') {
        agendamento.formatoAtendimento = formatoAtendimento;
        if (formatoAtendimento === 'presencial') {
          agendamento.linkReuniao = null;
          agendamento.tipoComunicador = null;
        }
      }
      if (tipoComunicador !== undefined && agendamento.formatoAtendimento === 'online') {
        agendamento.tipoComunicador = tipoComunicador ? String(tipoComunicador).trim() : null;
      }
      if (linkReuniao !== undefined && agendamento.formatoAtendimento === 'online') {
        agendamento.linkReuniao = linkReuniao ? String(linkReuniao).trim() : null;
      }
      if (valorCobrado !== undefined && agendamento.tipoAtendimento === 'individual') {
        agendamento.valorCobrado = Math.max(0, Number(valorCobrado) || 0).toFixed(2);
      }
      if (corHex !== undefined) {
        agendamento.corHex = corHex ? String(corHex).trim() : agendamento.corHex;
      }
      if (observacoes !== undefined) {
        agendamento.observacoes = observacoes ? String(observacoes).trim() : null;
      }
      if (mudouHorarioOuProf) {
        // Se mudou o horário, limpa confirmação antiga para o cliente confirmar o novo horário
        agendamento.confirmadoClienteEm = null;
      }

      const salvo = await dominioRepo.salvarAgendamento(agendamento);
      const completo = (await dominioRepo.buscarAgendamentoPorId(salvo.id, prop.id)) || salvo;
      res.json({ sucesso: true, agendamento: completo });
    } catch (err) {
      console.error('❌ Erro ao reagendar/editar agendamento:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao editar agendamento.' });
    }
  }

  public static async atualizarStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const { id } = req.params;
      const {
        status,
        motivoCancelamento,
        pago,
        corHex,
        tipoComunicador,
        linkReuniao,
        estornarCreditoPacote = true
      } = req.body || {};
      const agendamento = await dominioRepo.buscarAgendamentoPorId(id, prop.id);
      if (!agendamento) {
        res.status(404).json({ sucesso: false, mensagem: 'Agendamento não encontrado.' });
        return;
      }

      const statusPermitidos = [
        'confirmado',
        'concluido',
        'cancelado_cliente',
        'cancelado_proprietario',
        'falta'
      ];
      if (status && !statusPermitidos.includes(status)) {
        res.status(400).json({ sucesso: false, mensagem: 'Status inválido.' });
        return;
      }

      const estavaCancelado =
        agendamento.status === 'cancelado_cliente' || agendamento.status === 'cancelado_proprietario';
      const vaiCancelar = status === 'cancelado_cliente' || status === 'cancelado_proprietario';

      if (vaiCancelar && !estavaCancelado) {
        agendamento.canceladoEm = new Date();
        agendamento.motivoCancelamento = motivoCancelamento ? String(motivoCancelamento).trim() : null;

        if (
          estornarCreditoPacote &&
          agendamento.tipoAtendimento === 'pacote' &&
          agendamento.idPacoteCliente &&
          agendamento.creditoPacoteConsumido
        ) {
          await dominioRepo.estornarCreditoPacote(agendamento.idPacoteCliente, prop.id);
          agendamento.creditoPacoteConsumido = false;
        }
      }

      if (status) agendamento.status = status;
      if (pago !== undefined) agendamento.pago = Boolean(pago);
      if (corHex !== undefined) agendamento.corHex = corHex ? String(corHex).trim() : null;
      if (tipoComunicador !== undefined) {
        agendamento.tipoComunicador = tipoComunicador ? String(tipoComunicador).trim() : null;
      }
      if (linkReuniao !== undefined) {
        agendamento.linkReuniao = linkReuniao ? String(linkReuniao).trim() : null;
      }

      const salvo = await dominioRepo.salvarAgendamento(agendamento);

      let sugestoesListaEspera: Array<{
        id: string;
        nomeCliente: string;
        responsavel: string | null;
        whatsapp: string;
        periodoPreferencia: string;
        horarioPreferenciaInicio: string | null;
        horarioPreferenciaFim: string | null;
      }> = [];

      if (vaiCancelar && !estavaCancelado && agendamento.dataHoraInicio.getTime() > Date.now()) {
        const compativeis = await dominioRepo.buscarCompativeisListaEspera(
          prop.id,
          agendamento.dataHoraInicio,
          agendamento.idProfissional
        );
        sugestoesListaEspera = compativeis.map((c) => ({
          id: c.id,
          nomeCliente: c.nomeCliente,
          responsavel: c.responsavel,
          whatsapp: c.whatsapp,
          periodoPreferencia: c.periodoPreferencia,
          horarioPreferenciaInicio: c.horarioPreferenciaInicio,
          horarioPreferenciaFim: c.horarioPreferenciaFim
        }));
      }

      res.json({ sucesso: true, agendamento: salvo, sugestoesListaEspera });
    } catch (err) {
      console.error('❌ Erro ao atualizar status do agendamento:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao atualizar agendamento.' });
    }
  }

  public static async gerarLinkWhatsapp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const { id } = req.params;
      const tipoMensagem =
        req.query.tipo === 'confirmacao' || req.query.tipo === 'cancelamento'
          ? req.query.tipo
          : 'lembrete';
      const canalSolicitado =
        req.query.canal === 'oficial_meta' || req.query.canal === 'manual'
          ? req.query.canal
          : prop.whatsappModoEnvio || 'manual';

      const agendamento = await dominioRepo.buscarAgendamentoPorId(id, prop.id);
      if (!agendamento) {
        res.status(404).json({ sucesso: false, mensagem: 'Agendamento não encontrado.' });
        return;
      }

      const whatsapp = WhatsappTemplateService.gerarLinkManual({
        nomeCliente: agendamento.cliente?.nome || 'Cliente',
        responsavelCliente: agendamento.cliente?.responsavel || null,
        telefoneCliente: agendamento.cliente?.whatsapp || '',
        nomeNegocio: prop.nomeNegocio,
        slugPublico: prop.slugPublico,
        nomeProfissional: agendamento.profissional?.nome || null,
        nomeServico: agendamento.servico?.nome || 'Atendimento',
        dataHoraInicio: agendamento.dataHoraInicio,
        tokenPublico: agendamento.tokenPublico,
        tipoAtendimento: agendamento.tipoAtendimento,
        formatoAtendimento: agendamento.formatoAtendimento,
        tipoComunicador: agendamento.tipoComunicador || prop.tipoComunicadorPadrao || null,
        linkReuniao: agendamento.linkReuniao || prop.linkReuniaoPadrao || null,
        pacoteInfo: agendamento.pacote
          ? {
              titulo: agendamento.pacote.titulo,
              sessoesUtilizadas: agendamento.pacote.sessoesUtilizadas,
              totalSessoes: agendamento.pacote.totalSessoes
            }
          : null,
        endereco: prop.endereco,
        tipoMensagem
      });

      // Se solicitado envio pela API Oficial Meta, valida configuração + cota mensal; caso contrário cai com segurança para manual (R$ 0)
      if (canalSolicitado === 'oficial_meta' && WhatsappCloudApiService.isConfigurado()) {
        const acesso = await AssinaturaMiddleware.verificarAcesso(req.user);
        const cotaPlano = acesso.isento
          ? 9999
          : Number(acesso.assinatura?.tipoAssinatura?.cotaMensalWhatsappOficial || 0);
        const usadosNoMes = await dominioRepo.contarEnviosWhatsappOficialNoMes(prop.id);

        if (cotaPlano > 0 && usadosNoMes < cotaPlano) {
          const dataHoraFmt = agendamento.dataHoraInicio.toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'America/Sao_Paulo'
          });

          const envioOficial = await WhatsappCloudApiService.enviarTemplateLembrete({
            telefoneDestino: agendamento.cliente?.whatsapp || '',
            nomeDestinatario:
              agendamento.cliente?.responsavel || agendamento.cliente?.nome || 'Cliente',
            nomeNegocio: prop.nomeNegocio,
            nomeServico: agendamento.servico?.nome || 'Atendimento',
            dataHoraFormatada: dataHoraFmt,
            linkGerenciar: whatsapp.linkGerenciar
          });

          await dominioRepo.registrarLogWhatsapp({
            idProprietario: prop.id,
            idAgendamento: agendamento.id,
            canal: 'oficial_meta',
            telefoneDestino: agendamento.cliente?.whatsapp || '',
            tipoMensagem,
            templateNome: WhatsappCloudApiService.getTemplatePadrao(),
            statusEnvio: envioOficial.sucesso ? 'enviado' : 'erro',
            metaMessageId: envioOficial.metaMessageId || null,
            erroDetalhe: envioOficial.erro || null
          });

          if (envioOficial.sucesso) {
            agendamento.lembreteEnviadoEm = new Date();
            await dominioRepo.salvarAgendamento(agendamento);
            res.json({
              sucesso: true,
              modoExecutado: 'oficial_meta',
              metaMessageId: envioOficial.metaMessageId,
              whatsapp,
              lembreteEnviadoEm: agendamento.lembreteEnviadoEm
            });
            return;
          }
        }
      }

      // Caminho padrão custo R$ 0: ação manual via wa.me (fallback automático e seguro)
      await dominioRepo.registrarLogWhatsapp({
        idProprietario: prop.id,
        idAgendamento: agendamento.id,
        canal: 'manual',
        telefoneDestino: agendamento.cliente?.whatsapp || '',
        tipoMensagem,
        statusEnvio: 'aberto_manual'
      });

      agendamento.lembreteEnviadoEm = new Date();
      await dominioRepo.salvarAgendamento(agendamento);

      res.json({
        sucesso: true,
        modoExecutado: 'manual',
        whatsapp,
        lembreteEnviadoEm: agendamento.lembreteEnviadoEm
      });
    } catch (err) {
      console.error('❌ Erro ao gerar link WhatsApp manual:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao montar mensagem de WhatsApp.' });
    }
  }

  public static async resumoDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const [agendamentos, pacotes, clientes, servicos] = await Promise.all([
        dominioRepo.listarAgendamentos(prop.id),
        dominioRepo.listarPacotes(prop.id),
        dominioRepo.listarClientes(prop.id),
        dominioRepo.listarServicos(prop.id, true)
      ]);

      const agora = new Date();
      const hojeInicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
      const hojeFim = new Date(hojeInicio.getTime() + 24 * 60 * 60 * 1000);

      const agendamentosHoje = agendamentos.filter(
        (a) =>
          a.dataHoraInicio >= hojeInicio &&
          a.dataHoraInicio < hojeFim &&
          (a.status === 'confirmado' || a.status === 'concluido')
      ).length;

      const pacotesAtivos = pacotes.filter((p) => p.status === 'ativo');
      const pacotesAcabando = pacotesAtivos.filter((p) => p.totalSessoes - p.sessoesUtilizadas <= 1).length;

      const receitaAvulsaMes = agendamentos
        .filter(
          (a) =>
            a.tipoAtendimento === 'individual' &&
            a.status !== 'cancelado_cliente' &&
            a.status !== 'cancelado_proprietario' &&
            a.dataHoraInicio.getMonth() === agora.getMonth() &&
            a.dataHoraInicio.getFullYear() === agora.getFullYear()
        )
        .reduce((acc, a) => acc + Number(a.valorCobrado || 0), 0);

      const receitaPacotesAtivos = pacotesAtivos.reduce((acc, p) => acc + Number(p.valorTotal || 0), 0);

      res.json({
        sucesso: true,
        resumo: {
          agendamentosHoje,
          totalClientes: clientes.length,
          totalServicosAtivos: servicos.length,
          pacotesAtivos: pacotesAtivos.length,
          pacotesAcabando,
          receitaAvulsaMes: Number(receitaAvulsaMes.toFixed(2)),
          receitaPacotesAtivos: Number(receitaPacotesAtivos.toFixed(2))
        }
      });
    } catch (err) {
      console.error('❌ Erro ao gerar resumo:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao gerar resumo.' });
    }
  }

  // --- BLOQUEIOS DE AGENDA ---
  public static async listarBloqueios(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const inicio = typeof req.query.inicio === 'string' ? new Date(req.query.inicio) : undefined;
      const fim = typeof req.query.fim === 'string' ? new Date(req.query.fim) : undefined;
      const idProfissional =
        typeof req.query.idProfissional === 'string' && req.query.idProfissional.trim()
          ? req.query.idProfissional.trim()
          : undefined;
      const bloqueios = await dominioRepo.listarBloqueios(prop.id, inicio, fim, idProfissional);
      res.json({ sucesso: true, bloqueios });
    } catch (err) {
      console.error('❌ Erro ao listar bloqueios:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao listar bloqueios.' });
    }
  }

  public static async criarBloqueio(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const {
        titulo = 'Horário Bloqueado',
        idProfissional,
        diaInteiro = false,
        data,
        horaInicio,
        horaFim,
        dataHoraInicio,
        dataHoraFim,
        corHex = '#DC2626',
        observacoes
      } = req.body || {};

      let inicioDate: Date;
      let fimDate: Date;

      if (diaInteiro && data) {
        inicioDate = new Date(`${data}T00:00:00-03:00`);
        fimDate = new Date(`${data}T23:59:59-03:00`);
      } else if (data && horaInicio && horaFim) {
        inicioDate = new Date(`${data}T${horaInicio}:00-03:00`);
        fimDate = new Date(`${data}T${horaFim}:00-03:00`);
      } else if (dataHoraInicio && dataHoraFim) {
        inicioDate = new Date(dataHoraInicio);
        fimDate = new Date(dataHoraFim);
      } else {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Informe a data (para dia inteiro) ou data + hora início e hora fim.'
        });
        return;
      }

      if (isNaN(inicioDate.getTime()) || isNaN(fimDate.getTime()) || fimDate <= inicioDate) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'A hora de término deve ser maior que a hora de início.'
        });
        return;
      }

      const bloqueio = await dominioRepo.criarBloqueio({
        idProprietario: prop.id,
        idProfissional: idProfissional ? String(idProfissional) : null,
        titulo: String(titulo || 'Horário Bloqueado').trim(),
        diaInteiro: Boolean(diaInteiro),
        dataHoraInicio: inicioDate,
        dataHoraFim: fimDate,
        corHex: String(corHex || '#DC2626').trim(),
        observacoes: observacoes ? String(observacoes).trim() : null
      });

      res.status(201).json({ sucesso: true, bloqueio });
    } catch (err) {
      console.error('❌ Erro ao criar bloqueio:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao criar bloqueio de agenda.' });
    }
  }

  public static async removerBloqueio(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const removido = await dominioRepo.removerBloqueio(req.params.id, prop.id);
      if (!removido) {
        res.status(404).json({ sucesso: false, mensagem: 'Bloqueio não encontrado.' });
        return;
      }
      res.json({ sucesso: true, mensagem: 'Bloqueio removido com sucesso.' });
    } catch (err) {
      console.error('❌ Erro ao remover bloqueio:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao remover bloqueio.' });
    }
  }

  // --- CANCELAR SÉRIE RECORRENTE FUTURA ---
  public static async cancelarSerieRecorrente(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const { grupoId } = req.params;
      const futuros = await dominioRepo.listarFuturosPorGrupoRecorrencia(prop.id, grupoId);
      let cancelados = 0;

      for (const ag of futuros) {
        if (ag.tipoAtendimento === 'pacote' && ag.idPacoteCliente && ag.creditoPacoteConsumido) {
          await dominioRepo.estornarCreditoPacote(ag.idPacoteCliente, prop.id);
          ag.creditoPacoteConsumido = false;
        }
        ag.status = 'cancelado_proprietario';
        ag.canceladoEm = new Date();
        ag.motivoCancelamento = 'Série recorrente cancelada pelo proprietário';
        await dominioRepo.salvarAgendamento(ag);
        cancelados += 1;
      }

      res.json({
        sucesso: true,
        cancelados,
        mensagem: `${cancelados} agendamento(s) futuro(s) da série foram cancelados.`
      });
    } catch (err) {
      console.error('❌ Erro ao cancelar série recorrente:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao cancelar série recorrente.' });
    }
  }

  // --- RELATÓRIO MENSAL FINANCEIRO & VALOR ESTIMADO ESPERADO ---
  public static async relatorioMensal(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const agora = new Date();
      const mesParam =
        typeof req.query.mes === 'string' && /^\d{4}-\d{2}$/.test(req.query.mes)
          ? req.query.mes
          : `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;

      const [anoNum, mesNum] = mesParam.split('-').map(Number);
      const inicioMes = new Date(anoNum, mesNum - 1, 1, 0, 0, 0);
      const fimMes = new Date(anoNum, mesNum, 0, 23, 59, 59, 999);
      const idProfissionalFiltro =
        typeof req.query.idProfissional === 'string' && req.query.idProfissional.trim()
          ? req.query.idProfissional.trim()
          : undefined;

      const [agendamentosMes, pacotes] = await Promise.all([
        dominioRepo.listarAgendamentos(prop.id, inicioMes, fimMes, idProfissionalFiltro),
        dominioRepo.listarPacotes(prop.id)
      ]);

      const calcularValorUnitarioSessao = (ag: (typeof agendamentosMes)[number]): number => {
        if (ag.tipoAtendimento === 'retorno') {
          return 0;
        }
        if (ag.tipoAtendimento === 'pacote' && ag.pacote && ag.pacote.totalSessoes > 0) {
          return Number(ag.pacote.valorTotal || 0) / ag.pacote.totalSessoes;
        }
        const cobrado = Number(ag.valorCobrado || 0);
        if (cobrado > 0) return cobrado;
        return Number(ag.servico?.valorIndividual || prop.valorAtendimentoPadrao || 0);
      };

      let valorRealizado = 0;
      let valorARealizar = 0;
      let valorPerdidoCancelados = 0;
      let qtdConcluidos = 0;
      let qtdConfirmados = 0;
      let qtdCancelados = 0;
      let qtdFaltas = 0;
      let qtdRecorrentes = 0;
      let qtdIndividuaisAtivos = 0;
      let qtdPacotesAtivosSessoes = 0;
      let qtdRetornosAtivos = 0;

      const porServicoMap = new Map<
        string,
        { nome: string; sessoesAtivas: number; concluidos: number; valorRealizado: number; valorEsperado: number }
      >();
      const porProfissionalMap = new Map<
        string,
        { idProfissional: string; nome: string; sessoesAtivas: number; concluidos: number; valorRealizado: number; valorEsperado: number }
      >();
      const porClienteMap = new Map<
        string,
        {
          idCliente: string;
          nome: string;
          responsavel: string | null;
          sessoesAtivas: number;
          modalidades: Set<string>;
          valorRealizado: number;
          valorEsperado: number;
        }
      >();

      for (const ag of agendamentosMes) {
        const valorSessao = calcularValorUnitarioSessao(ag);
        const ehCancelado = ag.status === 'cancelado_cliente' || ag.status === 'cancelado_proprietario';
        const ehFalta = ag.status === 'falta';
        const ehConcluido = ag.status === 'concluido';
        const ehConfirmado = ag.status === 'confirmado';

        if (ag.grupoRecorrenciaId) qtdRecorrentes += 1;

        if (ehCancelado) {
          qtdCancelados += 1;
          valorPerdidoCancelados += valorSessao;
          continue;
        }
        if (ehFalta) {
          qtdFaltas += 1;
          valorPerdidoCancelados += valorSessao;
          continue;
        }

        if (ehConcluido) {
          qtdConcluidos += 1;
          valorRealizado += valorSessao;
        } else if (ehConfirmado) {
          qtdConfirmados += 1;
          valorARealizar += valorSessao;
        }

        if (ag.tipoAtendimento === 'pacote') {
          qtdPacotesAtivosSessoes += 1;
        } else if (ag.tipoAtendimento === 'retorno') {
          qtdRetornosAtivos += 1;
        } else {
          qtdIndividuaisAtivos += 1;
        }

        const srvNome = ag.servico?.nome || 'Atendimento Padrão';
        const srvItem = porServicoMap.get(srvNome) || {
          nome: srvNome,
          sessoesAtivas: 0,
          concluidos: 0,
          valorRealizado: 0,
          valorEsperado: 0
        };
        srvItem.sessoesAtivas += 1;
        if (ehConcluido) {
          srvItem.concluidos += 1;
          srvItem.valorRealizado += valorSessao;
        }
        srvItem.valorEsperado += valorSessao;
        porServicoMap.set(srvNome, srvItem);

        const profId = ag.idProfissional || 'padrao';
        const profNome = ag.profissional?.nome || prop.nomeNegocio;
        const profItem = porProfissionalMap.get(profId) || {
          idProfissional: profId,
          nome: profNome,
          sessoesAtivas: 0,
          concluidos: 0,
          valorRealizado: 0,
          valorEsperado: 0
        };
        profItem.sessoesAtivas += 1;
        if (ehConcluido) {
          profItem.concluidos += 1;
          profItem.valorRealizado += valorSessao;
        }
        profItem.valorEsperado += valorSessao;
        porProfissionalMap.set(profId, profItem);

        const cliId = ag.idCliente;
        const cliItem = porClienteMap.get(cliId) || {
          idCliente: cliId,
          nome: ag.cliente?.nome || 'Cliente',
          responsavel: ag.cliente?.responsavel || null,
          sessoesAtivas: 0,
          modalidades: new Set<string>(),
          valorRealizado: 0,
          valorEsperado: 0
        };
        cliItem.sessoesAtivas += 1;
        cliItem.modalidades.add(ag.tipoAtendimento);
        if (ehConcluido) cliItem.valorRealizado += valorSessao;
        cliItem.valorEsperado += valorSessao;
        porClienteMap.set(cliId, cliItem);
      }

      const valorEstimadoEsperadoMes = valorRealizado + valorARealizar;
      const totalAtivos = qtdConcluidos + qtdConfirmados;
      const totalCobraveis = Math.max(0, totalAtivos - qtdRetornosAtivos);
      const totalGeral = totalAtivos + qtdCancelados + qtdFaltas;
      const ticketMedio = totalCobraveis > 0 ? valorEstimadoEsperadoMes / totalCobraveis : 0;
      const taxaComparecimento =
        qtdConcluidos + qtdFaltas > 0 ? (qtdConcluidos / (qtdConcluidos + qtdFaltas)) * 100 : 100;

      const pacotesParaRenovar = pacotes
        .filter((p) => p.status === 'ativo' && p.totalSessoes - p.sessoesUtilizadas <= 2)
        .map((p) => ({
          id: p.id,
          titulo: p.titulo,
          cliente: p.cliente?.nome || 'Cliente',
          responsavel: p.cliente?.responsavel || null,
          sessoesRestantes: Math.max(0, p.totalSessoes - p.sessoesUtilizadas),
          totalSessoes: p.totalSessoes,
          valorRenovacaoEstimado: Number(p.valorTotal || 0)
        }));

      const potencialRenovacaoPacotes = pacotesParaRenovar.reduce(
        (acc, p) => acc + p.valorRenovacaoEstimado,
        0
      );

      res.json({
        sucesso: true,
        relatorio: {
          mesReferencia: mesParam,
          nomeNegocio: prop.nomeNegocio,
          tipoPessoa: prop.tipoPessoa,
          documento: prop.documento,
          resumoFinanceiro: {
            valorEstimadoEsperadoMes: Number(valorEstimadoEsperadoMes.toFixed(2)),
            valorRealizado: Number(valorRealizado.toFixed(2)),
            valorARealizar: Number(valorARealizar.toFixed(2)),
            valorPerdidoCancelados: Number(valorPerdidoCancelados.toFixed(2)),
            potencialRenovacaoPacotes: Number(potencialRenovacaoPacotes.toFixed(2)),
            ticketMedio: Number(ticketMedio.toFixed(2))
          },
          resumoOperacional: {
            totalAgendamentosMes: totalGeral,
            totalAtivos,
            qtdConcluidos,
            qtdConfirmados,
            qtdCancelados,
            qtdFaltas,
            qtdRecorrentes,
            qtdIndividuaisAtivos,
            qtdPacotesAtivosSessoes,
            qtdRetornosAtivos,
            taxaComparecimento: Number(taxaComparecimento.toFixed(1))
          },
          porServico: Array.from(porServicoMap.values())
            .map((s) => ({
              ...s,
              valorRealizado: Number(s.valorRealizado.toFixed(2)),
              valorEsperado: Number(s.valorEsperado.toFixed(2))
            }))
            .sort((a, b) => b.valorEsperado - a.valorEsperado),
          porProfissional: Array.from(porProfissionalMap.values())
            .map((p) => ({
              ...p,
              valorRealizado: Number(p.valorRealizado.toFixed(2)),
              valorEsperado: Number(p.valorEsperado.toFixed(2))
            }))
            .sort((a, b) => b.valorEsperado - a.valorEsperado),
          porCliente: Array.from(porClienteMap.values())
            .map((c) => ({
              idCliente: c.idCliente,
              nome: c.nome,
              responsavel: c.responsavel,
              sessoesAtivas: c.sessoesAtivas,
              modalidades: Array.from(c.modalidades),
              valorRealizado: Number(c.valorRealizado.toFixed(2)),
              valorEsperado: Number(c.valorEsperado.toFixed(2))
            }))
            .sort((a, b) => b.valorEsperado - a.valorEsperado),
          pacotesParaRenovar
        }
      });
    } catch (err) {
      console.error('❌ Erro ao gerar relatório mensal:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao gerar relatório mensal.' });
    }
  }

  // --- LISTA DE ESPERA POR PROFISSIONAL COM PREVISIBILIDADE DE HORÁRIOS ---
  public static async listarListaEspera(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const idProfissional =
        typeof req.query.idProfissional === 'string' && req.query.idProfissional.trim()
          ? req.query.idProfissional.trim()
          : undefined;
      const status =
        typeof req.query.status === 'string' && req.query.status.trim()
          ? req.query.status.trim()
          : undefined;
      const listaEspera = await dominioRepo.listarListaEspera(prop.id, idProfissional, status);
      res.json({ sucesso: true, listaEspera });
    } catch (err) {
      console.error('❌ Erro ao listar lista de espera:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao carregar lista de espera.' });
    }
  }

  public static async criarListaEspera(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const {
        idProfissional,
        idCliente,
        idServico,
        nomeCliente,
        responsavel,
        whatsapp,
        diasPreferencia = [],
        periodoPreferencia = 'qualquer',
        horarioPreferenciaInicio,
        horarioPreferenciaFim,
        dataDesejada,
        formatoPreferencia = 'qualquer',
        prioridade = 0,
        observacoes
      } = req.body || {};

      let nomeFinal = nomeCliente ? String(nomeCliente).trim() : '';
      let respFinal = responsavel ? String(responsavel).trim() : null;
      let whatsFinal = whatsapp ? String(whatsapp).replace(/\D/g, '') : '';

      if (idCliente) {
        const cli = await dominioRepo.buscarClientePorId(String(idCliente), prop.id);
        if (cli) {
          if (!nomeFinal) nomeFinal = cli.nome;
          if (!respFinal) respFinal = cli.responsavel || null;
          if (!whatsFinal) whatsFinal = cli.whatsapp;
        }
      }

      if (!nomeFinal || !whatsFinal) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Informe o cliente (ou nome e WhatsApp) para incluir na lista de espera.'
        });
        return;
      }

      const prof = idProfissional
        ? await dominioRepo.buscarProfissionalPorId(String(idProfissional), prop.id)
        : await dominioRepo.buscarOuGarantirProfissionalPadrao(
            prop.id,
            prop.nomeNegocio,
            prop.categoria,
            prop.whatsapp
          );

      const item = await dominioRepo.criarListaEspera({
        idProprietario: prop.id,
        idProfissional: prof?.id || null,
        idCliente: idCliente ? String(idCliente) : null,
        idServico: idServico ? String(idServico) : null,
        nomeCliente: nomeFinal,
        responsavel: respFinal,
        whatsapp: whatsFinal,
        diasPreferencia: Array.isArray(diasPreferencia) ? diasPreferencia.map(String) : [],
        periodoPreferencia:
          periodoPreferencia === 'manha' ||
          periodoPreferencia === 'tarde' ||
          periodoPreferencia === 'noite'
            ? periodoPreferencia
            : 'qualquer',
        horarioPreferenciaInicio: horarioPreferenciaInicio ? String(horarioPreferenciaInicio) : null,
        horarioPreferenciaFim: horarioPreferenciaFim ? String(horarioPreferenciaFim) : null,
        dataDesejada: dataDesejada ? String(dataDesejada) : null,
        formatoPreferencia:
          formatoPreferencia === 'presencial' || formatoPreferencia === 'online'
            ? formatoPreferencia
            : 'qualquer',
        status: 'aguardando',
        prioridade: Number(prioridade) || 0,
        observacoes: observacoes ? String(observacoes).trim() : null
      });

      res.status(201).json({ sucesso: true, item });
    } catch (err) {
      console.error('❌ Erro ao adicionar à lista de espera:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao registrar lista de espera.' });
    }
  }

  public static async atualizarListaEspera(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const { id } = req.params;
      const statusNovo = req.body?.status;
      const atualizado = await dominioRepo.atualizarListaEspera(id, prop.id, {
        ...(statusNovo ? { status: statusNovo } : {}),
        ...(statusNovo === 'contatado' ? { contatadoEm: new Date() } : {}),
        ...(req.body?.prioridade !== undefined ? { prioridade: Number(req.body.prioridade) } : {}),
        ...(req.body?.observacoes !== undefined ? { observacoes: req.body.observacoes } : {})
      });
      if (!atualizado) {
        res.status(404).json({ sucesso: false, mensagem: 'Registro na lista de espera não encontrado.' });
        return;
      }
      res.json({ sucesso: true, item: atualizado });
    } catch (err) {
      console.error('❌ Erro ao atualizar lista de espera:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao atualizar lista de espera.' });
    }
  }

  public static async removerListaEspera(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const ok = await dominioRepo.removerListaEspera(req.params.id, prop.id);
      if (!ok) {
        res.status(404).json({ sucesso: false, mensagem: 'Registro não encontrado.' });
        return;
      }
      res.json({ sucesso: true, mensagem: 'Removido da lista de espera.' });
    } catch (err) {
      console.error('❌ Erro ao remover da lista de espera:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao remover da lista de espera.' });
    }
  }

  // --- STATUS E WEBHOOK WHATSAPP CLOUD API OFICIAL (META / BR DID) ---
  public static async statusWhatsapp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.id) {
        res.status(401).json({ sucesso: false, mensagem: 'Não autenticado.' });
        return;
      }
      const prop = await proprietarioRepo.buscarPorUsuarioId(req.user.id);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const [acesso, usadosNoMesOficial] = await Promise.all([
        AssinaturaMiddleware.verificarAcesso(req.user),
        dominioRepo.contarEnviosWhatsappOficialNoMes(prop.id)
      ]);
      const cotaMensalOficial = acesso.isento
        ? 9999
        : Number(acesso.assinatura?.tipoAssinatura?.cotaMensalWhatsappOficial || 0);

      res.json({
        sucesso: true,
        whatsapp: {
          oficialConfiguradoNoServidor: WhatsappCloudApiService.isConfigurado(),
          modoAtual: prop.whatsappModoEnvio || 'manual',
          envioAutomaticoAtivo: Boolean(prop.whatsappEnvioAutomaticoLembrete),
          antecedenciaLembreteHoras: prop.whatsappAntecedenciaLembreteHoras || 24,
          cotaMensalOficial,
          usadosNoMesOficial,
          restantesOficial: Math.max(0, cotaMensalOficial - usadosNoMesOficial),
          templatePadrao: WhatsappCloudApiService.getTemplatePadrao()
        }
      });
    } catch (err) {
      console.error('❌ Erro ao consultar status WhatsApp:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro ao carregar status do WhatsApp.' });
    }
  }

  public static verificarWebhookMeta(req: Request, res: Response): void {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const verifyTokenEsperado = process.env.WHATSAPP_VERIFY_TOKEN || 'nesse-horario-meta-webhook-2026';

    if (mode === 'subscribe' && token === verifyTokenEsperado) {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
  }

  public static receberWebhookMeta(req: Request, res: Response): void {
    try {
      const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
      if (entries.length > 0) {
        console.log('📩 [WhatsApp Cloud API Webhook] Evento recebido:', JSON.stringify(entries).slice(0, 300));
      }
      res.sendStatus(200);
    } catch (err) {
      console.error('❌ Erro ao processar webhook Meta WhatsApp:', err);
      res.sendStatus(200);
    }
  }
}
