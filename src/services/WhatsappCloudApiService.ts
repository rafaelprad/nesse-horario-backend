import { WhatsappTemplateService } from './WhatsappTemplateService';

export interface EnvioTemplateOficialParams {
  telefoneDestino: string;
  nomeDestinatario: string;
  nomeNegocio: string;
  nomeServico: string;
  dataHoraFormatada: string;
  linkGerenciar: string;
  templateNome?: string;
  idioma?: string;
}

export interface ResultadoEnvioOficial {
  sucesso: boolean;
  metaMessageId?: string | null;
  erro?: string;
}

export class WhatsappCloudApiService {
  public static isConfigurado(): boolean {
    return Boolean(
      process.env.WHATSAPP_CLOUD_API_TOKEN &&
        process.env.WHATSAPP_CLOUD_API_TOKEN.trim() &&
        process.env.WHATSAPP_PHONE_NUMBER_ID &&
        process.env.WHATSAPP_PHONE_NUMBER_ID.trim()
    );
  }

  public static getTemplatePadrao(): string {
    return process.env.WHATSAPP_TEMPLATE_LEMBRETE || 'lembrete_agendamento_nesse_horario';
  }

  /**
   * Envia mensagem via WhatsApp Cloud API Oficial da Meta (Graph API v21.0).
   * Requer número validado (ex.: número virtual BR DID ativado por chamada de voz na Meta)
   * e template de categoria Utility aprovado no WhatsApp Business Manager.
   */
  public static async enviarTemplateLembrete(
    params: EnvioTemplateOficialParams
  ): Promise<ResultadoEnvioOficial> {
    if (!this.isConfigurado()) {
      return {
        sucesso: false,
        erro: 'WhatsApp Cloud API Oficial ainda não configurada no servidor (use envio manual wa.me).'
      };
    }

    const token = process.env.WHATSAPP_CLOUD_API_TOKEN!.trim();
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
    const templateName = params.templateNome || this.getTemplatePadrao();
    const languageCode = params.idioma || process.env.WHATSAPP_TEMPLATE_LANG || 'pt_BR';
    const numeroNormalizado = WhatsappTemplateService.normalizarTelefoneBr(params.telefoneDestino);

    if (!numeroNormalizado) {
      return { sucesso: false, erro: 'Telefone de destino inválido.' };
    }

    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: numeroNormalizado,
          type: 'template',
          template: {
            name: templateName,
            language: { code: languageCode },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: params.nomeDestinatario.slice(0, 80) },
                  { type: 'text', text: params.nomeNegocio.slice(0, 80) },
                  { type: 'text', text: params.nomeServico.slice(0, 80) },
                  { type: 'text', text: params.dataHoraFormatada.slice(0, 80) },
                  { type: 'text', text: params.linkGerenciar.slice(0, 200) }
                ]
              }
            ]
          }
        })
      });

      const data = (await response.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };

      if (!response.ok) {
        return {
          sucesso: false,
          erro: data?.error?.message || `Erro HTTP ${response.status} na Meta Cloud API`
        };
      }

      return {
        sucesso: true,
        metaMessageId: data?.messages?.[0]?.id || null
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha de rede ao chamar Meta Graph API';
      return { sucesso: false, erro: msg };
    }
  }
}
