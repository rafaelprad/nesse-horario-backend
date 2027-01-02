import { Request, Response } from 'express';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AgendaDominioRepository } from '../repositories/AgendaDominioRepository';
import { UsuarioRepository } from '../repositories/UsuarioRepository';
import { AssinaturaMiddleware } from '../middlewares/AssinaturaMiddleware';
import { TurnstileService } from '../services/TurnstileService';
import { IcalService } from '../services/IcalService';
import {
  horaParaMinutos,
  normalizarDiasSemanaServico,
  servicoAtendeProfissional,
  verificarSlotNaJanelaServico
} from '../services/ServicoJanelaHelper';

const proprietarioRepo = new ProprietarioAgendaRepository();
const dominioRepo = new AgendaDominioRepository();
const usuarioRepo = new UsuarioRepository();

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

function sanitizarTextoPublico(valor?: string | null): string | null {
  if (!valor) return null;
  const limpo = String(valor).trim();
  if (!limpo || limpo.toLowerCase() === 'null' || limpo.toLowerCase() === 'undefined') {
    return null;
  }
  return limpo;
}

export class PublicoAgendamentoController {
  public static async obterAgendaPublica(req: Request, res: Response): Promise<void> {
    try {
      const { slug } = req.params;
      const dataStr = typeof req.query.data === 'string' ? req.query.data : new Date().toISOString().slice(0, 10);

      const prop = await proprietarioRepo.buscarPorSlug(slug);
      if (!prop || !prop.permitirAgendamentoPublico) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda pública não encontrada ou indisponível.' });
        return;
      }

      const usuarioDono = await usuarioRepo.buscarPorId(prop.idUsuario);
      const acesso = await AssinaturaMiddleware.verificarAcesso(
        usuarioDono
          ? {
              id: usuarioDono.id,
              email: usuarioDono.email,
              perfil: usuarioDono.tipoUsuario?.nome || 'proprietario'
            }
          : null
      );

      if (!acesso.ativo) {
        res.status(402).json({
          sucesso: false,
          mensagem: 'Esta agenda está temporariamente indisponível.'
        });
        return;
      }

      const servicosAtivos = await dominioRepo.listarServicos(prop.id, true);
      const exibirServicosPublico = Boolean(prop.exibirServicosNoPublico);
      const exibirValoresPublico = exibirServicosPublico && Boolean(prop.exibirValoresServicosNoPublico);
      const servicosPublicosTodos = exibirServicosPublico
        ? servicosAtivos.filter((s) => s.exibirNoPublico !== false)
        : [];

      const profissionais = await dominioRepo.listarProfissionais(prop.id, true);
      const idProfissionalSelecionado =
        typeof req.query.idProfissional === 'string' && req.query.idProfissional.trim()
          ? req.query.idProfissional.trim()
          : profissionais[0]?.id;

      const servicosAutorizados = servicosPublicosTodos.filter((s) =>
        servicoAtendeProfissional(s, idProfissionalSelecionado)
      );

      const idServicoSelecionado =
        typeof req.query.idServico === 'string' && req.query.idServico.trim()
          ? req.query.idServico.trim()
          : undefined;
      const servicoSelecionado = idServicoSelecionado
        ? servicosAutorizados.find((s) => s.id === idServicoSelecionado)
        : undefined;

      // Calcula slots livres para a data, profissional e duração mínima/serviço solicitados
      const dataRef = new Date(`${dataStr}T00:00:00-03:00`);
      const diaKey = DIAS_SEMANA[dataRef.getDay()];
      const configDia = prop.horarioFuncionamento?.[diaKey];
      const horariosDisponiveis: string[] = [];

      const diasPermitidosServico = servicoSelecionado?.janelaRestritaAtiva
        ? normalizarDiasSemanaServico(servicoSelecionado.janelaDiasSemana)
        : [];
      const diaPermitidoParaServico =
        !servicoSelecionado?.janelaRestritaAtiva ||
        diasPermitidosServico.length === 0 ||
        diasPermitidosServico.includes(diaKey);

      if (configDia?.ativo && diaPermitidoParaServico) {
        const [iniH, iniM] = configDia.inicio.split(':').map(Number);
        const [fimH, fimM] = configDia.fim.split(':').map(Number);
        const tempoMinimo = Math.max(5, prop.duracaoPadraoMin || 60);
        const duracao = Math.max(5, servicoSelecionado?.duracaoMin || tempoMinimo);
        const intervalo = Math.max(0, prop.intervaloEntreSessoesMin || 0);
        const passoMin = Math.max(5, Math.min(tempoMinimo, duracao) + intervalo);

        let minutosAtuais = iniH * 60 + iniM;
        let limiteMinutos = fimH * 60 + fimM;

        if (servicoSelecionado?.janelaRestritaAtiva) {
          const janelaIni = horaParaMinutos(servicoSelecionado.janelaHoraInicio);
          const janelaFim = horaParaMinutos(servicoSelecionado.janelaHoraFim);
          if (janelaIni !== null) minutosAtuais = Math.max(minutosAtuais, janelaIni);
          if (janelaFim !== null) limiteMinutos = Math.min(limiteMinutos, janelaFim);
        }

        if (minutosAtuais + duracao <= limiteMinutos) {
          const diaInicio = new Date(`${dataStr}T00:00:00-03:00`);
          const diaFim = new Date(`${dataStr}T23:59:59-03:00`);
          const [agendamentosDia, bloqueiosDia] = await Promise.all([
            dominioRepo.listarAgendamentos(prop.id, diaInicio, diaFim, idProfissionalSelecionado),
            dominioRepo.listarBloqueios(prop.id, diaInicio, diaFim, idProfissionalSelecionado)
          ]);
          const ativosDia = agendamentosDia.filter(
            (a) => a.status === 'confirmado' || a.status === 'concluido'
          );

          while (minutosAtuais + duracao <= limiteMinutos) {
            const janelaOk = servicoSelecionado
              ? verificarSlotNaJanelaServico(servicoSelecionado, diaKey, minutosAtuais, duracao).permitido
              : true;

            if (janelaOk) {
              const h = String(Math.floor(minutosAtuais / 60)).padStart(2, '0');
              const m = String(minutosAtuais % 60).padStart(2, '0');
              const slotInicio = new Date(`${dataStr}T${h}:${m}:00-03:00`);
              const slotFim = new Date(slotInicio.getTime() + duracao * 60 * 1000);

              const ocupado = ativosDia.some(
                (a) => a.dataHoraInicio < slotFim && a.dataHoraFim > slotInicio
              );
              const bloqueado = bloqueiosDia.some(
                (b) => b.diaInteiro || (b.dataHoraInicio < slotFim && b.dataHoraFim > slotInicio)
              );
              if (!ocupado && !bloqueado && slotInicio.getTime() > Date.now() + 15 * 60 * 1000) {
                horariosDisponiveis.push(`${h}:${m}`);
              }
            }
            minutosAtuais += passoMin;
          }
        }
      }

      const servicosPublicosPayload = servicosAutorizados.map((s) => ({
        id: s.id,
        nome: s.nome,
        descricao: s.descricao,
        duracaoMin: s.duracaoMin,
        valorIndividual: exibirValoresPublico ? s.valorIndividual : null,
        corHex: s.corHex,
        formatoPadrao: s.formatoPadrao,
        exibirNoPublico: s.exibirNoPublico !== false,
        janelaRestritaAtiva: Boolean(s.janelaRestritaAtiva),
        janelaDiasSemana: normalizarDiasSemanaServico(s.janelaDiasSemana),
        janelaHoraInicio: s.janelaHoraInicio || null,
        janelaHoraFim: s.janelaHoraFim || null,
        idsProfissionais: Array.isArray(s.idsProfissionais) ? s.idsProfissionais : []
      }));

      res.json({
        sucesso: true,
        agenda: {
          nomeNegocio: prop.nomeNegocio,
          tipoPessoa: prop.tipoPessoa,
          categoria: sanitizarTextoPublico(prop.categoria),
          slugPublico: prop.slugPublico,
          endereco: sanitizarTextoPublico(prop.endereco),
          bannerUrl: prop.bannerUrl || null,
          corPrimaria: prop.corPrimaria || null,
          antecedenciaCancelamentoHoras: prop.antecedenciaCancelamentoHoras,
          duracaoPadraoMin: prop.duracaoPadraoMin,
          exibirServicosNoPublico: exibirServicosPublico,
          exibirValoresServicosNoPublico: exibirValoresPublico,
          sobre: {
            titulo: prop.sobreTitulo,
            bio: prop.sobreBio,
            especialidades: prop.sobreEspecialidades
              ? prop.sobreEspecialidades
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
            fotoUrl: prop.sobreFotoUrl,
            instagram: prop.sobreInstagram,
            site: prop.sobreSite
          }
        },
        servicos: servicosPublicosPayload,
        profissionais: profissionais.map((p) => ({
          id: p.id,
          nome: p.nome,
          especialidade: p.especialidade,
          corHex: p.corHex,
          qtdServicos: servicosPublicosTodos.filter((s) => servicoAtendeProfissional(s, p.id)).length
        })),
        idProfissionalSelecionado: idProfissionalSelecionado || null,
        data: dataStr,
        horariosDisponiveis
      });
    } catch (err) {
      console.error('❌ Erro ao consultar agenda pública:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao consultar agenda.' });
    }
  }

  public static async agendarPublico(req: Request, res: Response): Promise<void> {
    try {
      const { slug } = req.params;
      const {
        nome,
        responsavel,
        whatsapp,
        email,
        idServico,
        idProfissional,
        formatoAtendimento,
        data,
        horario,
        observacoes,
        turnstileToken
      } = req.body || {};

      const captchaOk = await TurnstileService.verificarToken(turnstileToken, req.ip);
      if (!captchaOk) {
        res.status(400).json({ sucesso: false, mensagem: 'Verificação anti-bot falhou.' });
        return;
      }

      if (!nome || !whatsapp || !data || !horario) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Informe seu nome, WhatsApp, data e horário desejado.'
        });
        return;
      }

      const prop = await proprietarioRepo.buscarPorSlug(slug);
      if (!prop || !prop.permitirAgendamentoPublico) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      let servico = null;
      if (idServico) {
        if (!prop.exibirServicosNoPublico) {
          res.status(403).json({
            sucesso: false,
            mensagem: 'A seleção pública de serviços não está autorizada nesta agenda.'
          });
          return;
        }
        servico = await dominioRepo.buscarServicoPorId(String(idServico), prop.id);
        if (!servico || !servico.ativo || servico.exibirNoPublico === false) {
          res.status(400).json({
            sucesso: false,
            mensagem: 'O serviço selecionado não está disponível para agendamento público.'
          });
          return;
        }
      }

      const profissional = idProfissional
        ? await dominioRepo.buscarProfissionalPorId(String(idProfissional), prop.id)
        : await dominioRepo.buscarOuGarantirProfissionalPadrao(
            prop.id,
            prop.nomeNegocio,
            prop.categoria,
            prop.whatsapp
          );
      const idProfissionalFinal = profissional?.id || null;
      if (servico && idProfissionalFinal && !servicoAtendeProfissional(servico, idProfissionalFinal)) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'O serviço selecionado não é realizado pelo profissional escolhido.'
        });
        return;
      }

      const duracao = servico?.duracaoMin || prop.duracaoPadraoMin || 60;
      const inicioDate = new Date(`${data}T${horario}:00-03:00`);
      const fimDate = new Date(inicioDate.getTime() + duracao * 60 * 1000);

      if (servico?.janelaRestritaAtiva) {
        const dataRef = new Date(`${data}T00:00:00-03:00`);
        const diaKey = DIAS_SEMANA[dataRef.getDay()];
        const slotInicioMin = horaParaMinutos(String(horario).slice(0, 5));
        if (slotInicioMin !== null) {
          const validacaoJanela = verificarSlotNaJanelaServico(servico, diaKey, slotInicioMin, duracao);
          if (!validacaoJanela.permitido) {
            res.status(400).json({
              sucesso: false,
              mensagem: validacaoJanela.motivo || 'Horário fora da janela permitida para este serviço.'
            });
            return;
          }
        }
      }

      const bloqueio = await dominioRepo.existeBloqueioHorario(
        prop.id,
        inicioDate,
        fimDate,
        idProfissionalFinal
      );
      if (bloqueio) {
        res.status(409).json({
          sucesso: false,
          mensagem: 'Este horário está bloqueado pelo profissional. Escolha outro horário disponível.'
        });
        return;
      }

      const conflito = await dominioRepo.existeConflitoHorario(
        prop.id,
        inicioDate,
        fimDate,
        undefined,
        idProfissionalFinal
      );
      if (conflito) {
        res.status(409).json({
          sucesso: false,
          mensagem: 'Este horário acabou de ser reservado. Escolha outro horário disponível.'
        });
        return;
      }

      const cliente = await dominioRepo.buscarOuCriarClientePorWhatsapp(
        prop.id,
        String(nome),
        String(whatsapp),
        email ? String(email) : null,
        responsavel ? String(responsavel) : null
      );

      // Verifica se o cliente já possui pacote ativo compatível
      const pacotesCliente = await dominioRepo.listarPacotes(prop.id, cliente.id);
      const pacoteAtivo = pacotesCliente.find(
        (p) =>
          p.status === 'ativo' &&
          p.sessoesUtilizadas < p.totalSessoes &&
          (!p.idServico || !servico || p.idServico === servico.id)
      );

      let tipoAtendimento: 'individual' | 'pacote' = 'individual';
      let idPacoteCliente: string | null = null;
      let creditoConsumido = false;
      let valorCobrado = Number(servico ? servico.valorIndividual : prop.valorAtendimentoPadrao || 0);

      if (pacoteAtivo) {
        await dominioRepo.consumirCreditoPacote(pacoteAtivo.id, prop.id);
        tipoAtendimento = 'pacote';
        idPacoteCliente = pacoteAtivo.id;
        creditoConsumido = true;
        valorCobrado = 0;
      }

      const formatoFinal: 'presencial' | 'online' =
        servico?.formatoPadrao === 'online'
          ? 'online'
          : servico?.formatoPadrao === 'presencial'
          ? 'presencial'
          : formatoAtendimento === 'online'
          ? 'online'
          : 'presencial';

      const agendamento = await dominioRepo.criarAgendamento({
        idProprietario: prop.id,
        idProfissional: idProfissionalFinal,
        idCliente: cliente.id,
        idServico: servico?.id || null,
        idPacoteCliente,
        tipoAtendimento,
        formatoAtendimento: formatoFinal,
        tipoComunicador: formatoFinal === 'online' ? prop.tipoComunicadorPadrao || 'google_meet' : null,
        linkReuniao: formatoFinal === 'online' ? prop.linkReuniaoPadrao || null : null,
        dataHoraInicio: inicioDate,
        dataHoraFim: fimDate,
        status: 'confirmado',
        valorCobrado: valorCobrado.toFixed(2),
        pago: tipoAtendimento === 'pacote',
        creditoPacoteConsumido: creditoConsumido,
        corHex: servico?.corHex || '#0F766E',
        observacoes: observacoes ? String(observacoes).trim() : null
      });

      res.status(201).json({
        sucesso: true,
        mensagem: 'Horário reservado com sucesso!',
        reserva: {
          id: agendamento.id,
          tokenPublico: agendamento.tokenPublico,
          dataHoraInicio: agendamento.dataHoraInicio,
          tipoAtendimento: agendamento.tipoAtendimento,
          servico: servico?.nome || 'Atendimento',
          nomeNegocio: prop.nomeNegocio
        }
      });
    } catch (err) {
      console.error('❌ Erro ao realizar agendamento público:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao confirmar agendamento.' });
    }
  }

  public static async obterReservaPorToken(req: Request, res: Response): Promise<void> {
    try {
      const { token } = req.params;
      const agendamento = await dominioRepo.buscarAgendamentoPorToken(token);
      if (!agendamento) {
        res.status(404).json({ sucesso: false, mensagem: 'Reserva não encontrada.' });
        return;
      }

      const prop = await proprietarioRepo.buscarPorId(agendamento.idProprietario);
      const horasRestantes = (agendamento.dataHoraInicio.getTime() - Date.now()) / (1000 * 60 * 60);
      const antecedenciaMin = prop?.antecedenciaCancelamentoHoras ?? 2;
      const podeDesmarcar = agendamento.status === 'confirmado' && horasRestantes >= antecedenciaMin;

      // LGPD: expor apenas primeiro nome + dados mínimos da reserva
      const primeiroNome = (agendamento.cliente?.nome || 'Cliente').split(' ')[0];

      res.json({
        sucesso: true,
        reserva: {
          tokenPublico: agendamento.tokenPublico,
          primeiroNomeCliente: primeiroNome,
          responsavelCliente: agendamento.cliente?.responsavel
            ? agendamento.cliente.responsavel.split(' ')[0]
            : null,
          nomeNegocio: prop?.nomeNegocio || 'Agenda',
          tipoPessoa: prop?.tipoPessoa || 'PF',
          categoria: sanitizarTextoPublico(prop?.categoria),
          slugPublico: prop?.slugPublico || null,
          endereco: sanitizarTextoPublico(prop?.endereco),
          bannerUrl: prop?.bannerUrl || null,
          corPrimaria: prop?.corPrimaria || null,
          sobre: prop
            ? {
                titulo: prop.sobreTitulo,
                bio: prop.sobreBio,
                especialidades: prop.sobreEspecialidades
                  ? prop.sobreEspecialidades
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : [],
                fotoUrl: prop.sobreFotoUrl,
                instagram: prop.sobreInstagram,
                site: prop.sobreSite
              }
            : null,
          servico: agendamento.servico?.nome || 'Atendimento',
          nomeProfissional: agendamento.profissional?.nome || null,
          tipoAtendimento: agendamento.tipoAtendimento,
          formatoAtendimento: agendamento.formatoAtendimento || 'presencial',
          tipoComunicador:
            agendamento.formatoAtendimento === 'online'
              ? agendamento.tipoComunicador || prop?.tipoComunicadorPadrao || 'google_meet'
              : null,
          linkReuniao:
            agendamento.formatoAtendimento === 'online'
              ? agendamento.linkReuniao || prop?.linkReuniaoPadrao || null
              : null,
          pacoteResumo: agendamento.pacote
            ? {
                titulo: agendamento.pacote.titulo,
                sessoesUtilizadas: agendamento.pacote.sessoesUtilizadas,
                totalSessoes: agendamento.pacote.totalSessoes
              }
            : null,
          dataHoraInicio: agendamento.dataHoraInicio,
          dataHoraFim: agendamento.dataHoraFim,
          status: agendamento.status,
          confirmadoClienteEm: agendamento.confirmadoClienteEm,
          antecedenciaCancelamentoHoras: antecedenciaMin,
          podeDesmarcar
        }
      });
    } catch (err) {
      console.error('❌ Erro ao consultar reserva por token:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao consultar reserva.' });
    }
  }

  public static async confirmarPresencaPorToken(req: Request, res: Response): Promise<void> {
    try {
      const { token } = req.params;
      const agendamento = await dominioRepo.buscarAgendamentoPorToken(token);
      if (!agendamento) {
        res.status(404).json({ sucesso: false, mensagem: 'Reserva não encontrada.' });
        return;
      }

      if (agendamento.status !== 'confirmado') {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Este agendamento não está mais ativo para confirmação.'
        });
        return;
      }

      if (!agendamento.confirmadoClienteEm) {
        agendamento.confirmadoClienteEm = new Date();
        await dominioRepo.salvarAgendamento(agendamento);
      }

      res.json({
        sucesso: true,
        mensagem: 'Presença confirmada com sucesso! Te esperamos nesse horário.',
        confirmadoClienteEm: agendamento.confirmadoClienteEm
      });
    } catch (err) {
      console.error('❌ Erro ao confirmar presença pelo cliente:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao confirmar presença.' });
    }
  }

  public static async cancelarReservaPorToken(req: Request, res: Response): Promise<void> {
    try {
      const { token } = req.params;
      const { motivo } = req.body || {};

      const agendamento = await dominioRepo.buscarAgendamentoPorToken(token);
      if (!agendamento) {
        res.status(404).json({ sucesso: false, mensagem: 'Reserva não encontrada.' });
        return;
      }

      if (agendamento.status !== 'confirmado') {
        res.status(400).json({ sucesso: false, mensagem: 'Esta reserva não pode mais ser desmarcada.' });
        return;
      }

      const prop = await proprietarioRepo.buscarPorId(agendamento.idProprietario);
      const horasRestantes = (agendamento.dataHoraInicio.getTime() - Date.now()) / (1000 * 60 * 60);
      const antecedenciaMin = prop?.antecedenciaCancelamentoHoras ?? 2;

      if (horasRestantes < antecedenciaMin) {
        res.status(400).json({
          sucesso: false,
          mensagem: `Desmarcação permitida com no mínimo ${antecedenciaMin}h de antecedência. Fale diretamente com ${prop?.nomeNegocio || 'o profissional'}.`
        });
        return;
      }

      let creditoEstornado = false;
      if (
        agendamento.tipoAtendimento === 'pacote' &&
        agendamento.idPacoteCliente &&
        agendamento.creditoPacoteConsumido
      ) {
        await dominioRepo.estornarCreditoPacote(agendamento.idPacoteCliente, agendamento.idProprietario);
        agendamento.creditoPacoteConsumido = false;
        creditoEstornado = true;
      }

      agendamento.status = 'cancelado_cliente';
      agendamento.canceladoEm = new Date();
      agendamento.motivoCancelamento = motivo ? String(motivo).trim() : 'Desmarcado pelo cliente via link';
      await dominioRepo.salvarAgendamento(agendamento);

      res.json({
        sucesso: true,
        mensagem: creditoEstornado
          ? 'Horário desmarcado com sucesso! O crédito da sua sessão foi devolvido automaticamente ao seu pacote.'
          : 'Horário desmarcado com sucesso!',
        creditoEstornado
      });
    } catch (err) {
      console.error('❌ Erro ao desmarcar reserva pelo cliente:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao desmarcar reserva.' });
    }
  }

  public static async entrarListaEsperaPublica(req: Request, res: Response): Promise<void> {
    try {
      const { slug } = req.params;
      const {
        nome,
        responsavel,
        whatsapp,
        idProfissional,
        idServico,
        diasPreferencia = [],
        periodoPreferencia = 'qualquer',
        horarioPreferenciaInicio,
        horarioPreferenciaFim,
        dataDesejada,
        formatoPreferencia = 'qualquer',
        observacoes,
        turnstileToken
      } = req.body || {};

      const captchaOk = await TurnstileService.verificarToken(turnstileToken, req.ip);
      if (!captchaOk) {
        res.status(400).json({ sucesso: false, mensagem: 'Verificação anti-bot falhou.' });
        return;
      }

      if (!nome || !whatsapp) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Informe seu nome e WhatsApp para entrar na lista de espera.'
        });
        return;
      }

      const prop = await proprietarioRepo.buscarPorSlug(slug);
      if (!prop || !prop.permitirAgendamentoPublico) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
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

      const cliente = await dominioRepo.buscarOuCriarClientePorWhatsapp(
        prop.id,
        String(nome),
        String(whatsapp),
        null,
        responsavel ? String(responsavel) : null
      );

      let idServicoAutorizado: string | null = null;
      if (idServico && prop.exibirServicosNoPublico) {
        const srv = await dominioRepo.buscarServicoPorId(String(idServico), prop.id);
        if (
          srv &&
          srv.ativo &&
          srv.exibirNoPublico !== false &&
          servicoAtendeProfissional(srv, prof?.id)
        ) {
          idServicoAutorizado = srv.id;
        }
      }

      const item = await dominioRepo.criarListaEspera({
        idProprietario: prop.id,
        idProfissional: prof?.id || null,
        idCliente: cliente.id,
        idServico: idServicoAutorizado,
        nomeCliente: String(nome).trim(),
        responsavel: responsavel ? String(responsavel).trim() : null,
        whatsapp: String(whatsapp).replace(/\D/g, ''),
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
        prioridade: 0,
        observacoes: observacoes ? String(observacoes).trim() : null
      });

      res.status(201).json({
        sucesso: true,
        mensagem: `Você entrou na lista de espera de ${prof?.nome || prop.nomeNegocio}! Avisaremos pelo WhatsApp assim que surgir uma vaga no horário da sua preferência.`,
        item
      });
    } catch (err) {
      console.error('❌ Erro ao registrar na lista de espera pública:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao entrar na lista de espera.' });
    }
  }

  public static async obterFeedIcal(req: Request, res: Response): Promise<void> {
    try {
      const tokenBruto = String(req.params.token || '').replace(/\.ics$/i, '').trim();
      if (!tokenBruto) {
        res.status(404).send('Feed de calendário não encontrado.');
        return;
      }

      const prop = await proprietarioRepo.buscarPorCalendarioIcalToken(tokenBruto);
      if (!prop || !prop.calendarioIcalAtivo) {
        res.status(404).send('Sincronização de calendário desativada ou link inválido.');
        return;
      }

      const idProfissional =
        typeof req.query.profissional === 'string' && req.query.profissional.trim()
          ? req.query.profissional.trim()
          : undefined;

      const inicioJanela = new Date();
      inicioJanela.setDate(inicioJanela.getDate() - 30);
      const fimJanela = new Date();
      fimJanela.setDate(fimJanela.getDate() + 365);

      const [agendamentos, bloqueios, profFiltro] = await Promise.all([
        dominioRepo.listarAgendamentos(prop.id, inicioJanela, fimJanela, idProfissional),
        prop.calendarioIcalIncluirBloqueios
          ? dominioRepo.listarBloqueios(prop.id, inicioJanela, fimJanela, idProfissional)
          : Promise.resolve([]),
        idProfissional ? dominioRepo.buscarProfissionalPorId(idProfissional, prop.id) : Promise.resolve(null)
      ]);

      const appUrl = process.env.APP_URL || 'https://nessehorario.com.br';
      const ics = IcalService.gerarFeedProprietario({
        proprietario: prop,
        agendamentos,
        bloqueios,
        nomeProfissionalFiltro: profFiltro?.nome || null,
        appUrl
      });

      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `inline; filename="nesse-horario-${prop.slugPublico}.ics"`);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.status(200).send(ics);
    } catch (err) {
      console.error('❌ Erro ao gerar feed iCal:', err);
      res.status(500).send('Erro interno ao gerar calendário.');
    }
  }

  public static async baixarEventoReservaIcal(req: Request, res: Response): Promise<void> {
    try {
      const { token } = req.params;
      const ag = await dominioRepo.buscarAgendamentoPorToken(token);
      if (!ag) {
        res.status(404).send('Reserva não encontrada.');
        return;
      }
      const prop = await proprietarioRepo.buscarPorId(ag.idProprietario);
      if (!prop) {
        res.status(404).send('Agenda não encontrada.');
        return;
      }

      const appUrl = process.env.APP_URL || 'https://nessehorario.com.br';
      const ics = IcalService.gerarEventoUnicoCliente({
        agendamento: ag,
        proprietario: prop,
        appUrl
      });

      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="agendamento-${prop.slugPublico}.ics"`);
      res.status(200).send(ics);
    } catch (err) {
      console.error('❌ Erro ao gerar evento iCal da reserva:', err);
      res.status(500).send('Erro interno ao gerar arquivo de calendário.');
    }
  }
}
