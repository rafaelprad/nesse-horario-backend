import { ServicoModel } from '../models/ServicoModel';

export const DIAS_SEMANA_ORDEM = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'] as const;
export type DiaSemanaChave = (typeof DIAS_SEMANA_ORDEM)[number];

const DIAS_VALIDOS_SET = new Set<string>(DIAS_SEMANA_ORDEM);

export interface JanelaServicoNormalizada {
  janelaRestritaAtiva: boolean;
  janelaDiasSemana: string[];
  janelaHoraInicio: string | null;
  janelaHoraFim: string | null;
}

export function horaParaMinutos(hhmm?: string | null): number | null {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const limpo = hhmm.trim();
  const match = limpo.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function normalizarDiasSemanaServico(dias?: unknown): string[] {
  if (!Array.isArray(dias)) return [];
  const informados = new Set(
    dias
      .map((d) => String(d).trim().toLowerCase())
      .filter((d) => DIAS_VALIDOS_SET.has(d))
  );
  return DIAS_SEMANA_ORDEM.filter((d) => informados.has(d));
}

export function validarENormalizarJanelaServico(
  input: {
    janelaRestritaAtiva?: boolean;
    janelaDiasSemana?: unknown;
    janelaHoraInicio?: string | null;
    janelaHoraFim?: string | null;
  },
  duracaoMin: number
):
  | { ok: true; dados: JanelaServicoNormalizada }
  | { ok: false; mensagem: string } {
  const ativa = Boolean(input.janelaRestritaAtiva);
  if (!ativa) {
    return {
      ok: true,
      dados: {
        janelaRestritaAtiva: false,
        janelaDiasSemana: [],
        janelaHoraInicio: null,
        janelaHoraFim: null
      }
    };
  }

  const diasNorm = normalizarDiasSemanaServico(input.janelaDiasSemana);
  if (diasNorm.length === 0) {
    return {
      ok: false,
      mensagem: 'Selecione ao menos um dia da semana para a janela de tempo do serviço.'
    };
  }

  const horaInicio = input.janelaHoraInicio ? String(input.janelaHoraInicio).trim().slice(0, 5) : '';
  const horaFim = input.janelaHoraFim ? String(input.janelaHoraFim).trim().slice(0, 5) : '';
  const iniMin = horaParaMinutos(horaInicio);
  const fimMin = horaParaMinutos(horaFim);

  if (iniMin === null || fimMin === null) {
    return {
      ok: false,
      mensagem: 'Informe horários válidos (HH:mm) para início e fim da janela de tempo do serviço.'
    };
  }

  if (fimMin <= iniMin) {
    return {
      ok: false,
      mensagem: 'O horário final da janela de tempo do serviço deve ser maior que o horário inicial.'
    };
  }

  const duracaoEfetiva = Math.max(5, Number(duracaoMin) || 30);
  if (fimMin - iniMin < duracaoEfetiva) {
    return {
      ok: false,
      mensagem: `A janela de tempo (${fimMin - iniMin} min) precisa comportar pelo menos a duração do serviço (${duracaoEfetiva} min).`
    };
  }

  return {
    ok: true,
    dados: {
      janelaRestritaAtiva: true,
      janelaDiasSemana: diasNorm,
      janelaHoraInicio: horaInicio,
      janelaHoraFim: horaFim
    }
  };
}

export function verificarSlotNaJanelaServico(
  servico: Pick<
    ServicoModel,
    'janelaRestritaAtiva' | 'janelaDiasSemana' | 'janelaHoraInicio' | 'janelaHoraFim'
  >,
  diaKey: string,
  slotInicioMin: number,
  duracaoMin: number
): { permitido: boolean; motivo?: string } {
  if (!servico.janelaRestritaAtiva) {
    return { permitido: true };
  }

  const diasPermitidos = normalizarDiasSemanaServico(servico.janelaDiasSemana);
  if (diasPermitidos.length > 0 && !diasPermitidos.includes(diaKey)) {
    return {
      permitido: false,
      motivo: 'Este serviço não está disponível no dia da semana selecionado.'
    };
  }

  const iniMin = horaParaMinutos(servico.janelaHoraInicio);
  const fimMin = horaParaMinutos(servico.janelaHoraFim);
  const dur = Math.max(5, duracaoMin);

  if (iniMin !== null && slotInicioMin < iniMin) {
    return {
      permitido: false,
      motivo: `Este serviço só pode ser agendado a partir das ${servico.janelaHoraInicio}.`
    };
  }

  if (fimMin !== null && slotInicioMin + dur > fimMin) {
    return {
      permitido: false,
      motivo: `Este serviço precisa ser concluído até às ${servico.janelaHoraFim}.`
    };
  }

  return { permitido: true };
}
