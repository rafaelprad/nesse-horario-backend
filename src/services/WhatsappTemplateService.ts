export interface MensagemWhatsappParams {
  nomeCliente: string;
  responsavelCliente?: string | null;
  telefoneCliente: string;
  nomeNegocio: string;
  slugPublico?: string | null;
  nomeProfissional?: string | null;
  nomeServico: string;
  dataHoraInicio: Date;
  tokenPublico: string;
  tipoAtendimento: 'individual' | 'pacote' | 'retorno';
  formatoAtendimento?: 'presencial' | 'online';
  tipoComunicador?: string | null;
  linkReuniao?: string | null;
  pacoteInfo?: {
    titulo: string;
    sessoesUtilizadas: number;
    totalSessoes: number;
  } | null;
  endereco?: string | null;
  tipoMensagem?: 'confirmacao' | 'lembrete' | 'cancelamento';
}

export class WhatsappTemplateService {
  public static normalizarTelefoneBr(telefone: string): string {
    const digitos = (telefone || '').replace(/\D/g, '');
    if (!digitos) return '';
    if (digitos.length === 10 || digitos.length === 11) {
      return `55${digitos}`;
    }
    return digitos;
  }

  public static gerarLinkManual(params: MensagemWhatsappParams): {
    url: string;
    mensagem: string;
    linkGerenciar: string;
  } {
    const appUrl = (process.env.APP_URL || 'https://nessehorario.com.br').replace(/\/+$/, '');
    const dominioPlg = (process.env.PUBLIC_DOMAIN || 'nessehorario.com.br').replace(/^https?:\/\//, '');
    const linkGerenciar = params.slugPublico
      ? `${appUrl}/confirmacao/${encodeURIComponent(params.slugPublico)}/${params.tokenPublico}`
      : `${appUrl}/r/${params.tokenPublico}`;

    const dataFormatada = params.dataHoraInicio.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'America/Sao_Paulo'
    });
    const horaFormatada = params.dataHoraInicio.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Sao_Paulo'
    });

    const linhas: string[] = [];
    const destinatario = params.responsavelCliente?.trim();

    if (params.tipoMensagem === 'cancelamento') {
      linhas.push(`Olá, ${destinatario || params.nomeCliente}!`);
      linhas.push(
        destinatario
          ? `Informamos que o horário de *${params.nomeCliente}* com *${params.nomeNegocio}* em ${dataFormatada} às ${horaFormatada} foi cancelado.`
          : `Informamos que o seu horário com *${params.nomeNegocio}* em ${dataFormatada} às ${horaFormatada} foi cancelado.`
      );
    } else if (params.tipoMensagem === 'confirmacao') {
      linhas.push(
        destinatario
          ? `✅ Olá, ${destinatario}! O horário de *${params.nomeCliente}* está confirmado com *${params.nomeNegocio}*:`
          : `✅ Olá, ${params.nomeCliente}! Seu horário está confirmado com *${params.nomeNegocio}*:`
      );
    } else {
      linhas.push(
        destinatario
          ? `🗓️ Olá, ${destinatario}! Lembrete do horário de *${params.nomeCliente}* com *${params.nomeNegocio}*:`
          : `🗓️ Olá, ${params.nomeCliente}! Lembrete do seu horário com *${params.nomeNegocio}*:`
      );
    }

    linhas.push(`📌 Serviço: ${params.nomeServico}`);
    if (params.nomeProfissional && params.nomeProfissional !== params.nomeNegocio) {
      linhas.push(`👤 Profissional: ${params.nomeProfissional}`);
    }
    linhas.push(`📅 Data: ${dataFormatada} às ${horaFormatada}`);

    if (params.tipoAtendimento === 'pacote' && params.pacoteInfo) {
      const restantes = Math.max(0, params.pacoteInfo.totalSessoes - params.pacoteInfo.sessoesUtilizadas);
      linhas.push(
        `🎟️ Pacote: ${params.pacoteInfo.titulo} (${params.pacoteInfo.sessoesUtilizadas}/${params.pacoteInfo.totalSessoes} usadas · ${restantes} restantes)`
      );
    } else if (params.tipoAtendimento === 'retorno') {
      linhas.push('🔄 Modalidade: Retorno (custo já incluso)');
    } else {
      linhas.push('💳 Modalidade: Atendimento individual');
    }

    const COMUNICADOR_LABEL: Record<string, string> = {
      google_meet: 'Google Meet',
      microsoft_teams: 'Microsoft Teams',
      zoom: 'Zoom',
      whatsapp_video: 'WhatsApp Vídeo',
      outro: 'Videochamada'
    };

    if (params.formatoAtendimento === 'online') {
      const labelCom = params.tipoComunicador
        ? COMUNICADOR_LABEL[params.tipoComunicador] || params.tipoComunicador
        : null;
      linhas.push(
        labelCom ? `💻 Formato: Atendimento Online (${labelCom})` : '💻 Formato: Atendimento Online'
      );
      if (params.linkReuniao) {
        linhas.push(`🎥 Link da sala: ${params.linkReuniao}`);
      }
    } else {
      linhas.push('🏢 Formato: Atendimento Presencial');
      if (params.endereco) {
        linhas.push(`📍 Local: ${params.endereco}`);
      }
    }

    if (params.tipoMensagem !== 'cancelamento') {
      linhas.push('');
      linhas.push(`🔗 Confirmar presença ou desmarcar: ${linkGerenciar}`);
    }

    // Assinatura Orgânica PLG (Motor Viral)
    linhas.push('');
    linhas.push(`✨ Agendamento organizado com *Nesse Horário* — https://${dominioPlg}`);

    const mensagem = linhas.join('\n');
    const numero = this.normalizarTelefoneBr(params.telefoneCliente);
    const url = `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;

    return { url, mensagem, linkGerenciar };
  }
}
