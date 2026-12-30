import { AgendamentoModel } from '../models/AgendamentoModel';
import { BloqueioAgendaModel } from '../models/BloqueioAgendaModel';
import { ProprietarioAgendaModel } from '../models/ProprietarioAgendaModel';

function formatarUtcIcs(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function escaparTextoIcs(texto: string): string {
  return texto
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function dobrarLinhaIcs(linha: string): string {
  // RFC 5545 recomenda linhas <= 75 octetos
  if (linha.length <= 73) return linha;
  const partes: string[] = [];
  let cursor = 0;
  while (cursor < linha.length) {
    const limite = cursor === 0 ? 73 : 72;
    const pedaco = linha.slice(cursor, cursor + limite);
    partes.push(cursor === 0 ? pedaco : ` ${pedaco}`);
    cursor += limite;
  }
  return partes.join('\r\n');
}

function montarLinhasIcs(linhas: string[]): string {
  return `${linhas.map(dobrarLinhaIcs).join('\r\n')}\r\n`;
}

export class IcalService {
  public static gerarFeedProprietario(params: {
    proprietario: ProprietarioAgendaModel;
    agendamentos: AgendamentoModel[];
    bloqueios: BloqueioAgendaModel[];
    nomeProfissionalFiltro?: string | null;
    appUrl: string;
  }): string {
    const { proprietario, agendamentos, bloqueios, nomeProfissionalFiltro, appUrl } = params;
    const nomeCalendario = nomeProfissionalFiltro
      ? `Nesse Horário — ${nomeProfissionalFiltro} (${proprietario.nomeNegocio})`
      : `Nesse Horário — ${proprietario.nomeNegocio}`;

    const agoraUtc = formatarUtcIcs(new Date());
    const linhas: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Nesse Horario//Agenda Online//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${escaparTextoIcs(nomeCalendario)}`,
      `X-WR-CALDESC:${escaparTextoIcs('Sincronização automática de agendamentos do Nesse Horário')}`,
      `X-WR-TIMEZONE:${proprietario.fusoHorario || 'America/Sao_Paulo'}`,
      'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
      'X-PUBLISHED-TTL:PT15M'
    ];

    for (const ag of agendamentos) {
      const cancelado = ag.status.startsWith('cancelado');
      const clienteNome = ag.cliente?.nome || 'Cliente';
      const servicoNome = ag.servico?.nome || 'Atendimento';
      const prefixo =
        ag.formatoAtendimento === 'online'
          ? '[Online] '
          : ag.tipoAtendimento === 'retorno'
          ? '[Retorno] '
          : '';
      const resumo = `${prefixo}${clienteNome} — ${servicoNome}`;

      const detalhes: string[] = [
        `Cliente: ${clienteNome}`,
        `Serviço: ${servicoNome}`
      ];
      if (ag.cliente?.responsavel) detalhes.push(`Responsável: ${ag.cliente.responsavel}`);
      if (ag.cliente?.whatsapp) detalhes.push(`WhatsApp: ${ag.cliente.whatsapp}`);
      if (ag.profissional?.nome) detalhes.push(`Profissional: ${ag.profissional.nome}`);
      if (ag.tipoAtendimento === 'pacote') detalhes.push('Modalidade: Sessão de Pacote');
      if (ag.tipoAtendimento === 'retorno') detalhes.push('Modalidade: Retorno (custo incluso)');
      if (ag.confirmadoClienteEm && !cancelado) detalhes.push('Presença confirmada pelo cliente');

      const linkSala =
        ag.formatoAtendimento === 'online'
          ? ag.linkReuniao || proprietario.linkReuniaoPadrao || null
          : null;
      if (linkSala) detalhes.push(`Sala Online: ${linkSala}`);

      const linkConfirmacao = `${appUrl.replace(/\/+$/, '')}/confirmacao/${proprietario.slugPublico}/${ag.tokenPublico}`;
      detalhes.push(`Gerenciar/Confirmar: ${linkConfirmacao}`);
      if (ag.observacoes) detalhes.push(`Obs.: ${ag.observacoes}`);
      detalhes.push('Agendado com Nesse Horário (nessehorario.com.br)');

      const localEvento =
        ag.formatoAtendimento === 'online'
          ? linkSala || 'Atendimento Online'
          : proprietario.endereco || proprietario.nomeNegocio;

      linhas.push(
        'BEGIN:VEVENT',
        `UID:agendamento-${ag.id}@nessehorario.com.br`,
        `DTSTAMP:${agoraUtc}`,
        `DTSTART:${formatarUtcIcs(new Date(ag.dataHoraInicio))}`,
        `DTEND:${formatarUtcIcs(new Date(ag.dataHoraFim))}`,
        `SUMMARY:${escaparTextoIcs(resumo)}`,
        `DESCRIPTION:${escaparTextoIcs(detalhes.join('\n'))}`,
        `LOCATION:${escaparTextoIcs(localEvento)}`,
        `URL:${linkSala || linkConfirmacao}`,
        `STATUS:${cancelado ? 'CANCELLED' : 'CONFIRMED'}`,
        'TRANSP:OPAQUE',
        'BEGIN:VALARM',
        'TRIGGER:-PT15M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escaparTextoIcs(`Lembrete: ${resumo}`)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    }

    if (proprietario.calendarioIcalIncluirBloqueios) {
      for (const b of bloqueios) {
        const resumoBloq = b.diaInteiro ? `[Bloqueio Dia Inteiro] ${b.titulo}` : `[Bloqueado] ${b.titulo}`;
        const descBloq = b.observacoes
          ? `${b.observacoes}\nBloqueio cadastrado no Nesse Horário.`
          : 'Horário bloqueado no Nesse Horário.';

        linhas.push(
          'BEGIN:VEVENT',
          `UID:bloqueio-${b.id}@nessehorario.com.br`,
          `DTSTAMP:${agoraUtc}`,
          `DTSTART:${formatarUtcIcs(new Date(b.dataHoraInicio))}`,
          `DTEND:${formatarUtcIcs(new Date(b.dataHoraFim))}`,
          `SUMMARY:${escaparTextoIcs(resumoBloq)}`,
          `DESCRIPTION:${escaparTextoIcs(descBloq)}`,
          'STATUS:CONFIRMED',
          'TRANSP:OPAQUE',
          'END:VEVENT'
        );
      }
    }

    linhas.push('END:VCALENDAR');
    return montarLinhasIcs(linhas);
  }

  public static gerarEventoUnicoCliente(params: {
    agendamento: AgendamentoModel;
    proprietario: ProprietarioAgendaModel;
    appUrl: string;
  }): string {
    const { agendamento: ag, proprietario, appUrl } = params;
    const agoraUtc = formatarUtcIcs(new Date());
    const servicoNome = ag.servico?.nome || 'Atendimento';
    const resumo = `${servicoNome} — ${proprietario.nomeNegocio}`;

    const linkSala =
      ag.formatoAtendimento === 'online'
        ? ag.linkReuniao || proprietario.linkReuniaoPadrao || null
        : null;
    const linkConfirmacao = `${appUrl.replace(/\/+$/, '')}/confirmacao/${proprietario.slugPublico}/${ag.tokenPublico}`;

    const detalhes: string[] = [
      `Local / Profissional: ${proprietario.nomeNegocio}`,
      `Serviço: ${servicoNome}`
    ];
    if (ag.profissional?.nome) detalhes.push(`Profissional: ${ag.profissional.nome}`);
    if (linkSala) detalhes.push(`Link da reunião online: ${linkSala}`);
    detalhes.push(`Confirmar ou desmarcar: ${linkConfirmacao}`);
    detalhes.push('Agendado pelo Nesse Horário (nessehorario.com.br)');

    const localEvento =
      ag.formatoAtendimento === 'online'
        ? linkSala || 'Atendimento Online'
        : proprietario.endereco || proprietario.nomeNegocio;

    const linhas: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Nesse Horario//Agenda Online//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:reserva-${ag.id}@nessehorario.com.br`,
      `DTSTAMP:${agoraUtc}`,
      `DTSTART:${formatarUtcIcs(new Date(ag.dataHoraInicio))}`,
      `DTEND:${formatarUtcIcs(new Date(ag.dataHoraFim))}`,
      `SUMMARY:${escaparTextoIcs(resumo)}`,
      `DESCRIPTION:${escaparTextoIcs(detalhes.join('\n'))}`,
      `LOCATION:${escaparTextoIcs(localEvento)}`,
      `URL:${linkSala || linkConfirmacao}`,
      `STATUS:${ag.status.startsWith('cancelado') ? 'CANCELLED' : 'CONFIRMED'}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT30M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escaparTextoIcs(`Lembrete: ${resumo}`)}`,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ];

    return montarLinhasIcs(linhas);
  }
}
