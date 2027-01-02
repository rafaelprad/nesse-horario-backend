import crypto from 'crypto';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { AssinaturaMiddleware } from '../middlewares/AssinaturaMiddleware';
import { ProprietarioAgendaRepository } from '../repositories/ProprietarioAgendaRepository';
import { AgendaDominioRepository } from '../repositories/AgendaDominioRepository';
import {
  normalizarIdsProfissionais,
  validarBannerUrl,
  validarCorHexOpcional,
  validarENormalizarJanelaServico
} from '../services/ServicoJanelaHelper';

const proprietarioRepo = new ProprietarioAgendaRepository();
const dominioRepo = new AgendaDominioRepository();

async function resolverProprietario(req: AuthenticatedRequest) {
  if (!req.user?.id) return null;
  return proprietarioRepo.buscarPorUsuarioId(req.user.id);
}

function limparTextoOpcional(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const limpo = String(valor).trim();
  if (!limpo || limpo.toLowerCase() === 'null' || limpo.toLowerCase() === 'undefined') {
    return null;
  }
  return limpo;
}

export class ProprietarioController {
  public static async obterConfiguracao(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Perfil de agenda não encontrado.' });
        return;
      }
      res.json({ sucesso: true, proprietario: prop });
    } catch (err) {
      console.error('❌ Erro ao obter configuração da agenda:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao carregar agenda.' });
    }
  }

  public static async atualizarConfiguracao(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Perfil de agenda não encontrado.' });
        return;
      }

      const {
        tipoPessoa,
        documento,
        nomeNegocio,
        categoria,
        slugPublico,
        whatsapp,
        endereco,
        duracaoPadraoMin,
        valorAtendimentoPadrao,
        intervaloEntreSessoesMin,
        antecedenciaCancelamentoHoras,
        horarioFuncionamento,
        mensagemPersonalizada,
        permitirAgendamentoPublico,
        exibirServicosNoPublico,
        exibirValoresServicosNoPublico,
        sobreTitulo,
        sobreBio,
        sobreEspecialidades,
        sobreFotoUrl,
        sobreInstagram,
        sobreSite,
        bannerUrl,
        corPrimaria,
        linkReuniaoPadrao,
        tipoComunicadorPadrao,
        whatsappModoEnvio,
        whatsappEnvioAutomaticoLembrete,
        whatsappAntecedenciaLembreteHoras,
        calendarioIcalAtivo,
        calendarioIcalIncluirBloqueios
      } = req.body || {};

      let slugValidado = prop.slugPublico;
      if (slugPublico && slugPublico !== prop.slugPublico) {
        const slugNorm = String(slugPublico)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '');
        const jaUsado = await proprietarioRepo.buscarPorSlug(slugNorm);
        if (jaUsado && jaUsado.id !== prop.id) {
          res.status(409).json({ sucesso: false, mensagem: 'Este endereço público (slug) já está em uso.' });
          return;
        }
        slugValidado = slugNorm;
      }

      let bannerUrlFinal = prop.bannerUrl;
      if (bannerUrl !== undefined) {
        const validBanner = validarBannerUrl(bannerUrl);
        if (!validBanner.ok) {
          res.status(400).json({ sucesso: false, mensagem: validBanner.mensagem });
          return;
        }
        bannerUrlFinal = validBanner.valor;
      }

      const corPrimariaFinal =
        corPrimaria !== undefined ? validarCorHexOpcional(corPrimaria) : prop.corPrimaria;

      const icalAtivoFinal =
        calendarioIcalAtivo !== undefined ? Boolean(calendarioIcalAtivo) : prop.calendarioIcalAtivo;
      const icalTokenFinal =
        icalAtivoFinal && !prop.calendarioIcalToken
          ? crypto.randomBytes(18).toString('hex')
          : prop.calendarioIcalToken;

      const atualizado = await proprietarioRepo.atualizar(prop.id, {
        tipoPessoa: tipoPessoa === 'PJ' ? 'PJ' : tipoPessoa === 'PF' ? 'PF' : prop.tipoPessoa,
        documento:
          documento !== undefined
            ? (limparTextoOpcional(documento)?.replace(/\D/g, '') || null)
            : prop.documento,
        nomeNegocio: nomeNegocio ? String(nomeNegocio).trim() : prop.nomeNegocio,
        categoria: categoria !== undefined ? limparTextoOpcional(categoria) : prop.categoria,
        slugPublico: slugValidado,
        whatsapp: whatsapp ? String(whatsapp).replace(/\D/g, '') : prop.whatsapp,
        endereco: endereco !== undefined ? limparTextoOpcional(endereco) : prop.endereco,
        duracaoPadraoMin:
          duracaoPadraoMin !== undefined
            ? Math.max(5, Math.min(480, Number(duracaoPadraoMin) || prop.duracaoPadraoMin || 30))
            : prop.duracaoPadraoMin,
        valorAtendimentoPadrao:
          valorAtendimentoPadrao !== undefined
            ? Math.max(0, Number(valorAtendimentoPadrao) || 0).toFixed(2)
            : prop.valorAtendimentoPadrao,
        intervaloEntreSessoesMin:
          intervaloEntreSessoesMin !== undefined
            ? Math.max(0, Math.min(120, Number(intervaloEntreSessoesMin) || 0))
            : prop.intervaloEntreSessoesMin,
        antecedenciaCancelamentoHoras:
          antecedenciaCancelamentoHoras !== undefined
            ? Number(antecedenciaCancelamentoHoras)
            : prop.antecedenciaCancelamentoHoras,
        horarioFuncionamento: horarioFuncionamento || prop.horarioFuncionamento,
        mensagemPersonalizada:
          mensagemPersonalizada !== undefined ? mensagemPersonalizada : prop.mensagemPersonalizada,
        permitirAgendamentoPublico:
          permitirAgendamentoPublico !== undefined
            ? Boolean(permitirAgendamentoPublico)
            : prop.permitirAgendamentoPublico,
        exibirServicosNoPublico:
          exibirServicosNoPublico !== undefined
            ? Boolean(exibirServicosNoPublico)
            : prop.exibirServicosNoPublico,
        exibirValoresServicosNoPublico:
          exibirValoresServicosNoPublico !== undefined
            ? Boolean(exibirValoresServicosNoPublico)
            : prop.exibirValoresServicosNoPublico,
        sobreTitulo: sobreTitulo !== undefined ? limparTextoOpcional(sobreTitulo) : prop.sobreTitulo,
        sobreBio: sobreBio !== undefined ? limparTextoOpcional(sobreBio) : prop.sobreBio,
        sobreEspecialidades:
          sobreEspecialidades !== undefined
            ? limparTextoOpcional(sobreEspecialidades)
            : prop.sobreEspecialidades,
        sobreFotoUrl: sobreFotoUrl !== undefined ? limparTextoOpcional(sobreFotoUrl) : prop.sobreFotoUrl,
        sobreInstagram:
          sobreInstagram !== undefined ? limparTextoOpcional(sobreInstagram) : prop.sobreInstagram,
        sobreSite: sobreSite !== undefined ? limparTextoOpcional(sobreSite) : prop.sobreSite,
        bannerUrl: bannerUrlFinal,
        corPrimaria: corPrimariaFinal,
        linkReuniaoPadrao:
          linkReuniaoPadrao !== undefined ? limparTextoOpcional(linkReuniaoPadrao) : prop.linkReuniaoPadrao,
        tipoComunicadorPadrao:
          tipoComunicadorPadrao !== undefined
            ? limparTextoOpcional(tipoComunicadorPadrao)
            : prop.tipoComunicadorPadrao,
        whatsappModoEnvio:
          whatsappModoEnvio === 'oficial_meta' || whatsappModoEnvio === 'manual'
            ? whatsappModoEnvio
            : prop.whatsappModoEnvio,
        whatsappEnvioAutomaticoLembrete:
          whatsappEnvioAutomaticoLembrete !== undefined
            ? Boolean(whatsappEnvioAutomaticoLembrete)
            : prop.whatsappEnvioAutomaticoLembrete,
        whatsappAntecedenciaLembreteHoras:
          whatsappAntecedenciaLembreteHoras !== undefined
            ? Math.max(1, Number(whatsappAntecedenciaLembreteHoras) || 24)
            : prop.whatsappAntecedenciaLembreteHoras,
        calendarioIcalAtivo: icalAtivoFinal,
        calendarioIcalToken: icalTokenFinal,
        calendarioIcalIncluirBloqueios:
          calendarioIcalIncluirBloqueios !== undefined
            ? Boolean(calendarioIcalIncluirBloqueios)
            : prop.calendarioIcalIncluirBloqueios
      });

      if (valorAtendimentoPadrao !== undefined) {
        const novoValorFmt = Math.max(0, Number(valorAtendimentoPadrao) || 0).toFixed(2);
        const servicosAtuais = await dominioRepo.listarServicos(prop.id, false);
        const servicoPadrao = servicosAtuais.find(
          (s) => s.nome.trim().toLowerCase() === 'atendimento padrão'
        );
        if (servicoPadrao) {
          await dominioRepo.atualizarServico(servicoPadrao.id, prop.id, {
            valorIndividual: novoValorFmt
          });
        }
      }

      res.json({ sucesso: true, proprietario: atualizado });
    } catch (err) {
      console.error('❌ Erro ao atualizar configuração da agenda:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao salvar configurações.' });
    }
  }

  public static async regenerarTokenCalendarioIcal(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Perfil de agenda não encontrado.' });
        return;
      }

      const novoToken = crypto.randomBytes(18).toString('hex');
      const atualizado = await proprietarioRepo.atualizar(prop.id, {
        calendarioIcalAtivo: true,
        calendarioIcalToken: novoToken
      });

      res.json({
        sucesso: true,
        calendarioIcalToken: novoToken,
        proprietario: atualizado
      });
    } catch (err) {
      console.error('❌ Erro ao regenerar token iCal:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao gerar novo link de calendário.' });
    }
  }

  // --- SERVIÇOS ---
  public static async listarServicos(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const servicos = await dominioRepo.listarServicos(prop.id);
      res.json({ sucesso: true, servicos });
    } catch (err) {
      console.error('❌ Erro ao listar serviços:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao listar serviços.' });
    }
  }

  public static async criarServico(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const {
        nome,
        descricao,
        duracaoMin = 60,
        valorIndividual = 0,
        corHex = '#0F766E',
        formatoPadrao = 'presencial',
        exibirNoPublico = true,
        janelaRestritaAtiva = false,
        janelaDiasSemana = [],
        janelaHoraInicio = null,
        janelaHoraFim = null,
        idsProfissionais = []
      } = req.body || {};
      if (!nome || !String(nome).trim()) {
        res.status(400).json({ sucesso: false, mensagem: 'Nome do serviço é obrigatório.' });
        return;
      }
      const duracaoNorm = Math.max(5, Math.min(480, Number(duracaoMin) || 60));
      const valorNum = Number(valorIndividual ?? 0);
      if (isNaN(valorNum) || valorNum < 0) {
        res.status(400).json({ sucesso: false, mensagem: 'Informe um valor de serviço válido (>= 0).' });
        return;
      }
      const validacaoJanela = validarENormalizarJanelaServico(
        { janelaRestritaAtiva, janelaDiasSemana, janelaHoraInicio, janelaHoraFim },
        duracaoNorm
      );
      if (!validacaoJanela.ok) {
        res.status(400).json({ sucesso: false, mensagem: validacaoJanela.mensagem });
        return;
      }
      const formatoNorm: 'presencial' | 'online' | 'ambos' =
        formatoPadrao === 'online' || formatoPadrao === 'ambos' ? formatoPadrao : 'presencial';
      const profsExistentes = await dominioRepo.listarProfissionais(prop.id, false);
      const idsProfsPermitidos = new Set(profsExistentes.map((p) => p.id));
      const idsProfissionaisNorm = normalizarIdsProfissionais(idsProfissionais, idsProfsPermitidos);

      const servico = await dominioRepo.salvarServico({
        idProprietario: prop.id,
        nome: String(nome).trim(),
        descricao: descricao ? String(descricao).trim() : null,
        duracaoMin: duracaoNorm,
        valorIndividual: valorNum.toFixed(2),
        corHex: String(corHex || '#0F766E').trim(),
        formatoPadrao: formatoNorm,
        exibirNoPublico: Boolean(exibirNoPublico),
        janelaRestritaAtiva: validacaoJanela.dados.janelaRestritaAtiva,
        janelaDiasSemana: validacaoJanela.dados.janelaDiasSemana,
        janelaHoraInicio: validacaoJanela.dados.janelaHoraInicio,
        janelaHoraFim: validacaoJanela.dados.janelaHoraFim,
        idsProfissionais: idsProfissionaisNorm,
        ativo: true
      });
      res.status(201).json({ sucesso: true, servico });
    } catch (err) {
      console.error('❌ Erro ao criar serviço:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao criar serviço.' });
    }
  }

  public static async atualizarServico(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const { id } = req.params;
      const existente = await dominioRepo.buscarServicoPorId(id, prop.id);
      if (!existente) {
        res.status(404).json({ sucesso: false, mensagem: 'Serviço não encontrado.' });
        return;
      }

      const duracaoFinal =
        req.body.duracaoMin !== undefined
          ? Math.max(5, Math.min(480, Number(req.body.duracaoMin) || existente.duracaoMin))
          : existente.duracaoMin;

      let valorFinalFmt: string | undefined;
      if (req.body.valorIndividual !== undefined) {
        const valorNum = Number(req.body.valorIndividual);
        if (isNaN(valorNum) || valorNum < 0) {
          res.status(400).json({ sucesso: false, mensagem: 'Informe um valor de serviço válido (>= 0).' });
          return;
        }
        valorFinalFmt = valorNum.toFixed(2);
      }

      const alterouJanelaOuDuracao =
        req.body.janelaRestritaAtiva !== undefined ||
        req.body.janelaDiasSemana !== undefined ||
        req.body.janelaHoraInicio !== undefined ||
        req.body.janelaHoraFim !== undefined ||
        req.body.duracaoMin !== undefined;

      let patchJanela: Partial<{
        janelaRestritaAtiva: boolean;
        janelaDiasSemana: string[];
        janelaHoraInicio: string | null;
        janelaHoraFim: string | null;
      }> = {};

      if (alterouJanelaOuDuracao) {
        const validacaoJanela = validarENormalizarJanelaServico(
          {
            janelaRestritaAtiva:
              req.body.janelaRestritaAtiva !== undefined
                ? Boolean(req.body.janelaRestritaAtiva)
                : existente.janelaRestritaAtiva,
            janelaDiasSemana:
              req.body.janelaDiasSemana !== undefined
                ? req.body.janelaDiasSemana
                : existente.janelaDiasSemana,
            janelaHoraInicio:
              req.body.janelaHoraInicio !== undefined
                ? req.body.janelaHoraInicio
                : existente.janelaHoraInicio,
            janelaHoraFim:
              req.body.janelaHoraFim !== undefined
                ? req.body.janelaHoraFim
                : existente.janelaHoraFim
          },
          duracaoFinal
        );
        if (!validacaoJanela.ok) {
          res.status(400).json({ sucesso: false, mensagem: validacaoJanela.mensagem });
          return;
        }
        patchJanela = validacaoJanela.dados;
      }

      let idsProfissionaisPatch: string[] | undefined;
      if (req.body.idsProfissionais !== undefined) {
        const profsExistentes = await dominioRepo.listarProfissionais(prop.id, false);
        const idsProfsPermitidos = new Set(profsExistentes.map((p) => p.id));
        idsProfissionaisPatch = normalizarIdsProfissionais(req.body.idsProfissionais, idsProfsPermitidos);
      }

      const atualizado = await dominioRepo.atualizarServico(id, prop.id, {
        ...(req.body.nome !== undefined ? { nome: String(req.body.nome).trim() } : {}),
        ...(req.body.descricao !== undefined
          ? { descricao: req.body.descricao ? String(req.body.descricao).trim() : null }
          : {}),
        ...(req.body.duracaoMin !== undefined ? { duracaoMin: duracaoFinal } : {}),
        ...(valorFinalFmt !== undefined ? { valorIndividual: valorFinalFmt } : {}),
        ...(req.body.formatoPadrao === 'online' ||
        req.body.formatoPadrao === 'ambos' ||
        req.body.formatoPadrao === 'presencial'
          ? { formatoPadrao: req.body.formatoPadrao }
          : {}),
        ...(req.body.corHex !== undefined ? { corHex: String(req.body.corHex).trim() } : {}),
        ...(req.body.exibirNoPublico !== undefined
          ? { exibirNoPublico: Boolean(req.body.exibirNoPublico) }
          : {}),
        ...(idsProfissionaisPatch !== undefined ? { idsProfissionais: idsProfissionaisPatch } : {}),
        ...patchJanela,
        ...(req.body.ativo !== undefined ? { ativo: Boolean(req.body.ativo) } : {})
      });
      if (!atualizado) {
        res.status(404).json({ sucesso: false, mensagem: 'Serviço não encontrado.' });
        return;
      }
      res.json({ sucesso: true, servico: atualizado });
    } catch (err) {
      console.error('❌ Erro ao atualizar serviço:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao atualizar serviço.' });
    }
  }

  // --- CLIENTES ---
  public static async listarClientes(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const clientes = await dominioRepo.listarClientes(prop.id);
      res.json({ sucesso: true, clientes });
    } catch (err) {
      console.error('❌ Erro ao listar clientes:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao listar clientes.' });
    }
  }

  public static async criarCliente(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const { nome, responsavel, whatsapp, email, observacoes } = req.body || {};
      if (!nome || !whatsapp) {
        res.status(400).json({ sucesso: false, mensagem: 'Nome e WhatsApp do cliente são obrigatórios.' });
        return;
      }
      const cliente = await dominioRepo.salvarCliente({
        idProprietario: prop.id,
        nome: String(nome).trim(),
        responsavel: responsavel ? String(responsavel).trim() : null,
        whatsapp: String(whatsapp).replace(/\D/g, ''),
        email: email ? String(email).trim().toLowerCase() : null,
        observacoes: observacoes ? String(observacoes).trim() : null,
        ativo: true
      });
      res.status(201).json({ sucesso: true, cliente });
    } catch (err) {
      console.error('❌ Erro ao criar cliente:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao cadastrar cliente.' });
    }
  }

  // --- PACOTES DE SESSÕES ---
  public static async listarPacotes(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const idCliente = typeof req.query.idCliente === 'string' ? req.query.idCliente : undefined;
      const pacotes = await dominioRepo.listarPacotes(prop.id, idCliente);
      res.json({
        sucesso: true,
        pacotes: pacotes.map((p) => ({
          ...p,
          sessoesRestantes: Math.max(0, p.totalSessoes - p.sessoesUtilizadas)
        }))
      });
    } catch (err) {
      console.error('❌ Erro ao listar pacotes:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao listar pacotes.' });
    }
  }

  public static async criarPacote(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const {
        idCliente,
        idServico,
        titulo,
        totalSessoes,
        valorTotal = 0,
        pago = false,
        dataValidade,
        observacoes
      } = req.body || {};

      if (!idCliente || !titulo || !totalSessoes || Number(totalSessoes) <= 0) {
        res.status(400).json({
          sucesso: false,
          mensagem: 'Informe cliente, título do pacote e quantidade total de sessões (> 0).'
        });
        return;
      }

      const cliente = await dominioRepo.buscarClientePorId(String(idCliente), prop.id);
      if (!cliente) {
        res.status(404).json({ sucesso: false, mensagem: 'Cliente não encontrado nesta agenda.' });
        return;
      }

      const pacote = await dominioRepo.criarPacote({
        idProprietario: prop.id,
        idCliente: cliente.id,
        idServico: idServico || null,
        titulo: String(titulo).trim(),
        totalSessoes: Number(totalSessoes),
        sessoesUtilizadas: 0,
        valorTotal: Number(valorTotal || 0).toFixed(2),
        pago: Boolean(pago),
        status: 'ativo',
        dataValidade: dataValidade || null,
        observacoes: observacoes ? String(observacoes).trim() : null
      });

      res.status(201).json({
        sucesso: true,
        pacote: {
          ...pacote,
          sessoesRestantes: Math.max(0, pacote.totalSessoes - pacote.sessoesUtilizadas)
        }
      });
    } catch (err) {
      console.error('❌ Erro ao criar pacote:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao criar pacote.' });
    }
  }

  public static async atualizarPacote(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const { id } = req.params;
      const atualizado = await dominioRepo.atualizarPacote(id, prop.id, {
        ...(req.body.titulo !== undefined ? { titulo: String(req.body.titulo).trim() } : {}),
        ...(req.body.pago !== undefined ? { pago: Boolean(req.body.pago) } : {}),
        ...(req.body.status !== undefined ? { status: req.body.status } : {}),
        ...(req.body.dataValidade !== undefined ? { dataValidade: req.body.dataValidade } : {}),
        ...(req.body.observacoes !== undefined ? { observacoes: req.body.observacoes } : {})
      });
      if (!atualizado) {
        res.status(404).json({ sucesso: false, mensagem: 'Pacote não encontrado.' });
        return;
      }
      res.json({
        sucesso: true,
        pacote: {
          ...atualizado,
          sessoesRestantes: Math.max(0, atualizado.totalSessoes - atualizado.sessoesUtilizadas)
        }
      });
    } catch (err) {
      console.error('❌ Erro ao atualizar pacote:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao atualizar pacote.' });
    }
  }

  // --- PROFISSIONAIS / AGENDAS DISTINTAS (CONFORME CAPACIDADE DO PLANO PJ) ---
  public static async listarProfissionais(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      await dominioRepo.buscarOuGarantirProfissionalPadrao(
        prop.id,
        prop.nomeNegocio,
        prop.categoria,
        prop.whatsapp
      );

      const [profissionais, acesso] = await Promise.all([
        dominioRepo.listarProfissionais(prop.id, false),
        AssinaturaMiddleware.verificarAcesso(req.user)
      ]);

      const ativos = profissionais.filter((p) => p.ativo).length;
      const limitePlano = prop.tipoPessoa === 'PF' ? 1 : Math.max(1, acesso.limiteProfissionais || 1);

      res.json({
        sucesso: true,
        profissionais,
        capacidade: {
          tipoPessoa: prop.tipoPessoa,
          ativos,
          limiteProfissionais: limitePlano,
          vagasDisponiveis: Math.max(0, limitePlano - ativos)
        }
      });
    } catch (err) {
      console.error('❌ Erro ao listar profissionais:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao listar profissionais.' });
    }
  }

  public static async criarProfissional(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }

      const [ativos, acesso] = await Promise.all([
        dominioRepo.contarProfissionaisAtivos(prop.id),
        AssinaturaMiddleware.verificarAcesso(req.user)
      ]);

      const limitePlano = prop.tipoPessoa === 'PF' ? 1 : Math.max(1, acesso.limiteProfissionais || 1);

      if (ativos >= limitePlano) {
        res.status(403).json({
          sucesso: false,
          codigo: 'LIMITE_PROFISSIONAIS_ATINGIDO',
          mensagem:
            prop.tipoPessoa === 'PF'
              ? 'Contas Pessoa Física (PF) possuem 1 agenda. Altere para conta PJ e escolha um plano multi-profissionais em Planos.'
              : `Seu plano atual permite até ${limitePlano} profissional(is). Faça upgrade na aba Planos para adicionar mais agendas.`
        });
        return;
      }

      const { nome, especialidade, corHex = '#0284C7', whatsapp, bio } = req.body || {};
      if (!nome || !String(nome).trim()) {
        res.status(400).json({ sucesso: false, mensagem: 'Informe o nome do profissional.' });
        return;
      }

      const profissional = await dominioRepo.criarProfissional({
        idProprietario: prop.id,
        nome: String(nome).trim(),
        especialidade: especialidade ? String(especialidade).trim() : null,
        corHex: String(corHex || '#0284C7').trim(),
        whatsapp: whatsapp ? String(whatsapp).replace(/\D/g, '') : null,
        bio: bio ? String(bio).trim() : null,
        padrao: ativos === 0,
        ativo: true
      });

      res.status(201).json({ sucesso: true, profissional });
    } catch (err) {
      console.error('❌ Erro ao criar profissional:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao adicionar profissional.' });
    }
  }

  public static async atualizarProfissional(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const prop = await resolverProprietario(req);
      if (!prop) {
        res.status(404).json({ sucesso: false, mensagem: 'Agenda não encontrada.' });
        return;
      }
      const { id } = req.params;
      const existente = await dominioRepo.buscarProfissionalPorId(id, prop.id);
      if (!existente) {
        res.status(404).json({ sucesso: false, mensagem: 'Profissional não encontrado.' });
        return;
      }

      // Se estiver reativando um profissional inativo, valida capacidade do plano
      if (req.body.ativo === true && !existente.ativo) {
        const [ativos, acesso] = await Promise.all([
          dominioRepo.contarProfissionaisAtivos(prop.id),
          AssinaturaMiddleware.verificarAcesso(req.user)
        ]);
        const limitePlano = prop.tipoPessoa === 'PF' ? 1 : Math.max(1, acesso.limiteProfissionais || 1);
        if (ativos >= limitePlano) {
          res.status(403).json({
            sucesso: false,
            codigo: 'LIMITE_PROFISSIONAIS_ATINGIDO',
            mensagem: `Limite de ${limitePlano} profissional(is) ativos atingido no plano atual.`
          });
          return;
        }
      }

      const atualizado = await dominioRepo.atualizarProfissional(id, prop.id, {
        ...(req.body.nome !== undefined ? { nome: String(req.body.nome).trim() } : {}),
        ...(req.body.especialidade !== undefined
          ? { especialidade: req.body.especialidade ? String(req.body.especialidade).trim() : null }
          : {}),
        ...(req.body.corHex !== undefined ? { corHex: String(req.body.corHex).trim() } : {}),
        ...(req.body.whatsapp !== undefined
          ? { whatsapp: req.body.whatsapp ? String(req.body.whatsapp).replace(/\D/g, '') : null }
          : {}),
        ...(req.body.bio !== undefined ? { bio: req.body.bio ? String(req.body.bio).trim() : null } : {}),
        ...(req.body.ativo !== undefined ? { ativo: Boolean(req.body.ativo) } : {})
      });

      res.json({ sucesso: true, profissional: atualizado });
    } catch (err) {
      console.error('❌ Erro ao atualizar profissional:', err);
      res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao atualizar profissional.' });
    }
  }
}
