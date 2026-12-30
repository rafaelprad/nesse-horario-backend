import crypto from 'crypto';
import { FindOptionsWhere } from 'typeorm';
import { DatabaseClient } from '../config/DatabaseClient';
import { ServicoModel } from '../models/ServicoModel';
import { ClienteAgendaModel } from '../models/ClienteAgendaModel';
import { PacoteClienteModel } from '../models/PacoteClienteModel';
import { AgendamentoModel } from '../models/AgendamentoModel';
import { BloqueioAgendaModel } from '../models/BloqueioAgendaModel';
import { ProfissionalAgendaModel } from '../models/ProfissionalAgendaModel';
import { ListaEsperaModel } from '../models/ListaEsperaModel';
import { WhatsappEnvioLogModel } from '../models/WhatsappEnvioLogModel';

export class AgendaDominioRepository {
  private get servicoRepo() {
    return DatabaseClient.getRepository(ServicoModel);
  }

  private get clienteRepo() {
    return DatabaseClient.getRepository(ClienteAgendaModel);
  }

  private get pacoteRepo() {
    return DatabaseClient.getRepository(PacoteClienteModel);
  }

  private get agendamentoRepo() {
    return DatabaseClient.getRepository(AgendamentoModel);
  }

  private get bloqueioRepo() {
    return DatabaseClient.getRepository(BloqueioAgendaModel);
  }

  private get profissionalRepo() {
    return DatabaseClient.getRepository(ProfissionalAgendaModel);
  }

  private get listaEsperaRepo() {
    return DatabaseClient.getRepository(ListaEsperaModel);
  }

  private get whatsappLogRepo() {
    return DatabaseClient.getRepository(WhatsappEnvioLogModel);
  }

  // --- PROFISSIONAIS / AGENDAS DISTINTAS ---
  async listarProfissionais(idProprietario: string, apenasAtivos = true): Promise<ProfissionalAgendaModel[]> {
    const where: FindOptionsWhere<ProfissionalAgendaModel> = { idProprietario };
    if (apenasAtivos) where.ativo = true;
    return this.profissionalRepo.find({
      where,
      order: { padrao: 'DESC', nome: 'ASC' }
    });
  }

  async buscarProfissionalPorId(id: string, idProprietario: string): Promise<ProfissionalAgendaModel | null> {
    return this.profissionalRepo.findOne({ where: { id, idProprietario } });
  }

  async buscarOuGarantirProfissionalPadrao(
    idProprietario: string,
    nomeFallback: string,
    categoriaFallback?: string | null,
    whatsappFallback?: string | null
  ): Promise<ProfissionalAgendaModel> {
    const lista = await this.listarProfissionais(idProprietario, true);
    if (lista.length > 0) return lista[0];

    const novo = this.profissionalRepo.create({
      idProprietario,
      nome: nomeFallback,
      especialidade: categoriaFallback || null,
      corHex: '#0F766E',
      whatsapp: whatsappFallback || null,
      padrao: true,
      ativo: true
    });
    return this.profissionalRepo.save(novo);
  }

  async criarProfissional(dados: Partial<ProfissionalAgendaModel>): Promise<ProfissionalAgendaModel> {
    const entity = this.profissionalRepo.create(dados);
    return this.profissionalRepo.save(entity);
  }

  async atualizarProfissional(
    id: string,
    idProprietario: string,
    dados: Partial<ProfissionalAgendaModel>
  ): Promise<ProfissionalAgendaModel | null> {
    const existente = await this.buscarProfissionalPorId(id, idProprietario);
    if (!existente) return null;
    Object.assign(existente, dados);
    return this.profissionalRepo.save(existente);
  }

  async contarProfissionaisAtivos(idProprietario: string): Promise<number> {
    return this.profissionalRepo.count({ where: { idProprietario, ativo: true } });
  }

  // --- SERVIÇOS ---
  async listarServicos(idProprietario: string, apenasAtivos = false): Promise<ServicoModel[]> {
    const where: FindOptionsWhere<ServicoModel> = { idProprietario };
    if (apenasAtivos) where.ativo = true;
    return this.servicoRepo.find({ where, order: { nome: 'ASC' } });
  }

  async buscarServicoPorId(id: string, idProprietario: string): Promise<ServicoModel | null> {
    return this.servicoRepo.findOne({ where: { id, idProprietario } });
  }

  async salvarServico(dados: Partial<ServicoModel>): Promise<ServicoModel> {
    const entity = this.servicoRepo.create(dados);
    return this.servicoRepo.save(entity);
  }

  async atualizarServico(
    id: string,
    idProprietario: string,
    dados: Partial<ServicoModel>
  ): Promise<ServicoModel | null> {
    const existente = await this.buscarServicoPorId(id, idProprietario);
    if (!existente) return null;
    Object.assign(existente, dados);
    return this.servicoRepo.save(existente);
  }

  // --- CLIENTES DA AGENDA ---
  async listarClientes(idProprietario: string): Promise<ClienteAgendaModel[]> {
    return this.clienteRepo.find({
      where: { idProprietario, ativo: true },
      order: { nome: 'ASC' }
    });
  }

  async buscarClientePorId(id: string, idProprietario: string): Promise<ClienteAgendaModel | null> {
    return this.clienteRepo.findOne({ where: { id, idProprietario } });
  }

  async buscarOuCriarClientePorWhatsapp(
    idProprietario: string,
    nome: string,
    whatsapp: string,
    email?: string | null,
    responsavel?: string | null
  ): Promise<ClienteAgendaModel> {
    const digitos = whatsapp.replace(/\D/g, '');
    const existentes = await this.clienteRepo.find({ where: { idProprietario, ativo: true } });
    const encontrado = existentes.find(
      (c) => c.whatsapp.replace(/\D/g, '') === digitos && c.nome.trim().toLowerCase() === nome.trim().toLowerCase()
    );
    if (encontrado) {
      let alterado = false;
      if (email && encontrado.email !== email.trim().toLowerCase()) {
        encontrado.email = email.trim().toLowerCase();
        alterado = true;
      }
      if (responsavel && encontrado.responsavel !== responsavel.trim()) {
        encontrado.responsavel = responsavel.trim();
        alterado = true;
      }
      return alterado ? this.clienteRepo.save(encontrado) : encontrado;
    }

    const novo = this.clienteRepo.create({
      idProprietario,
      nome: nome.trim(),
      responsavel: responsavel ? responsavel.trim() : null,
      whatsapp: digitos,
      email: email ? email.trim().toLowerCase() : null,
      ativo: true
    });
    return this.clienteRepo.save(novo);
  }

  async salvarCliente(dados: Partial<ClienteAgendaModel>): Promise<ClienteAgendaModel> {
    const entity = this.clienteRepo.create(dados);
    return this.clienteRepo.save(entity);
  }

  async atualizarCliente(
    id: string,
    idProprietario: string,
    dados: Partial<ClienteAgendaModel>
  ): Promise<ClienteAgendaModel | null> {
    const existente = await this.buscarClientePorId(id, idProprietario);
    if (!existente) return null;
    Object.assign(existente, dados);
    return this.clienteRepo.save(existente);
  }

  // --- PACOTES DE SESSÕES ---
  async listarPacotes(idProprietario: string, idCliente?: string): Promise<PacoteClienteModel[]> {
    const where: FindOptionsWhere<PacoteClienteModel> = { idProprietario };
    if (idCliente) where.idCliente = idCliente;
    return this.pacoteRepo.find({
      where,
      relations: ['cliente', 'servico'],
      order: { createdAt: 'DESC' }
    });
  }

  async buscarPacotePorId(id: string, idProprietario: string): Promise<PacoteClienteModel | null> {
    return this.pacoteRepo.findOne({
      where: { id, idProprietario },
      relations: ['cliente', 'servico']
    });
  }

  async criarPacote(dados: Partial<PacoteClienteModel>): Promise<PacoteClienteModel> {
    const entity = this.pacoteRepo.create(dados);
    const saved = await this.pacoteRepo.save(entity);
    return (await this.buscarPacotePorId(saved.id, saved.idProprietario)) || saved;
  }

  async atualizarPacote(
    id: string,
    idProprietario: string,
    dados: Partial<PacoteClienteModel>
  ): Promise<PacoteClienteModel | null> {
    const existente = await this.buscarPacotePorId(id, idProprietario);
    if (!existente) return null;
    Object.assign(existente, dados);
    if (existente.sessoesUtilizadas >= existente.totalSessoes && existente.status === 'ativo') {
      existente.status = 'concluido';
    }
    return this.pacoteRepo.save(existente);
  }

  async consumirCreditoPacote(idPacote: string, idProprietario: string): Promise<PacoteClienteModel> {
    const pacote = await this.buscarPacotePorId(idPacote, idProprietario);
    if (!pacote) {
      throw new Error('Pacote não encontrado.');
    }
    if (pacote.status !== 'ativo') {
      throw new Error('Este pacote não está ativo para novos agendamentos.');
    }
    if (pacote.sessoesUtilizadas >= pacote.totalSessoes) {
      throw new Error('Todas as sessões deste pacote já foram utilizadas.');
    }
    if (pacote.dataValidade) {
      const hojeIso = new Date().toISOString().slice(0, 10);
      if (pacote.dataValidade < hojeIso) {
        pacote.status = 'expirado';
        await this.pacoteRepo.save(pacote);
        throw new Error('Este pacote está expirado.');
      }
    }

    pacote.sessoesUtilizadas += 1;
    if (pacote.sessoesUtilizadas >= pacote.totalSessoes) {
      pacote.status = 'concluido';
    }
    return this.pacoteRepo.save(pacote);
  }

  async estornarCreditoPacote(idPacote: string, idProprietario: string): Promise<PacoteClienteModel | null> {
    const pacote = await this.buscarPacotePorId(idPacote, idProprietario);
    if (!pacote) return null;

    if (pacote.sessoesUtilizadas > 0) {
      pacote.sessoesUtilizadas -= 1;
    }
    if (pacote.status === 'concluido' && pacote.sessoesUtilizadas < pacote.totalSessoes) {
      pacote.status = 'ativo';
    }
    return this.pacoteRepo.save(pacote);
  }

  // --- AGENDAMENTOS ---
  async listarAgendamentos(
    idProprietario: string,
    inicio?: Date,
    fim?: Date,
    idProfissional?: string
  ): Promise<AgendamentoModel[]> {
    const qb = this.agendamentoRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.cliente', 'c')
      .leftJoinAndSelect('a.servico', 's')
      .leftJoinAndSelect('a.pacote', 'p')
      .leftJoinAndSelect('a.profissional', 'prof')
      .where('a.id_proprietario = :idProprietario', { idProprietario })
      .orderBy('a.data_hora_inicio', 'ASC');

    if (idProfissional) {
      qb.andWhere('a.id_profissional = :idProfissional', { idProfissional });
    }
    if (inicio) {
      qb.andWhere('a.data_hora_inicio >= :inicio', { inicio: inicio.toISOString() });
    }
    if (fim) {
      qb.andWhere('a.data_hora_inicio <= :fim', { fim: fim.toISOString() });
    }

    return qb.getMany();
  }

  async existeConflitoHorario(
    idProprietario: string,
    inicio: Date,
    fim: Date,
    ignorarAgendamentoId?: string,
    idProfissional?: string | null
  ): Promise<boolean> {
    const qb = this.agendamentoRepo
      .createQueryBuilder('a')
      .where('a.id_proprietario = :idProprietario', { idProprietario })
      .andWhere("a.status IN ('confirmado', 'concluido')")
      .andWhere('a.data_hora_inicio < :fim AND a.data_hora_fim > :inicio', {
        inicio: inicio.toISOString(),
        fim: fim.toISOString()
      });

    if (idProfissional) {
      qb.andWhere('a.id_profissional = :idProfissional', { idProfissional });
    }

    if (ignorarAgendamentoId) {
      qb.andWhere('a.id != :ignorar', { ignorar: ignorarAgendamentoId });
    }

    const count = await qb.getCount();
    return count > 0;
  }

  async criarAgendamento(dados: Partial<AgendamentoModel>): Promise<AgendamentoModel> {
    const alfabeto = 'abcdefghjkmnpqrstuvwxyz23456789';
    const gerarTokenCurto = () => {
      const bytes = crypto.randomBytes(8);
      let out = '';
      for (let i = 0; i < 8; i++) {
        out += alfabeto[bytes[i] % alfabeto.length];
      }
      return out;
    };
    const tokenPublico = dados.tokenPublico || gerarTokenCurto();
    const entity = this.agendamentoRepo.create({
      ...dados,
      tokenPublico
    });
    const saved = await this.agendamentoRepo.save(entity);
    return (await this.buscarAgendamentoPorId(saved.id, saved.idProprietario)) || saved;
  }

  async buscarAgendamentoPorId(id: string, idProprietario: string): Promise<AgendamentoModel | null> {
    return this.agendamentoRepo.findOne({
      where: { id, idProprietario },
      relations: ['cliente', 'servico', 'pacote', 'profissional']
    });
  }

  async buscarAgendamentoPorToken(tokenPublico: string): Promise<AgendamentoModel | null> {
    return this.agendamentoRepo.findOne({
      where: { tokenPublico },
      relations: ['cliente', 'servico', 'pacote', 'profissional']
    });
  }

  async salvarAgendamento(entity: AgendamentoModel): Promise<AgendamentoModel> {
    return this.agendamentoRepo.save(entity);
  }

  async listarFuturosPorGrupoRecorrencia(
    idProprietario: string,
    grupoRecorrenciaId: string
  ): Promise<AgendamentoModel[]> {
    return this.agendamentoRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.pacote', 'p')
      .where('a.id_proprietario = :idProprietario', { idProprietario })
      .andWhere('a.grupo_recorrencia_id = :grupoRecorrenciaId', { grupoRecorrenciaId })
      .andWhere("a.status = 'confirmado'")
      .andWhere('a.data_hora_inicio >= NOW()')
      .orderBy('a.data_hora_inicio', 'ASC')
      .getMany();
  }

  async contarAgendamentosTotais(): Promise<number> {
    return this.agendamentoRepo.count();
  }

  // --- BLOQUEIOS DE AGENDA (DIA INTEIRO OU FAIXA HORÁRIA) ---
  async listarBloqueios(
    idProprietario: string,
    inicio?: Date,
    fim?: Date,
    idProfissional?: string
  ): Promise<BloqueioAgendaModel[]> {
    const qb = this.bloqueioRepo
      .createQueryBuilder('b')
      .where('b.id_proprietario = :idProprietario', { idProprietario })
      .orderBy('b.data_hora_inicio', 'ASC');

    if (idProfissional) {
      qb.andWhere('(b.id_profissional IS NULL OR b.id_profissional = :idProfissional)', {
        idProfissional
      });
    }
    if (inicio) {
      qb.andWhere('b.data_hora_fim >= :inicio', { inicio: inicio.toISOString() });
    }
    if (fim) {
      qb.andWhere('b.data_hora_inicio <= :fim', { fim: fim.toISOString() });
    }

    return qb.getMany();
  }

  async criarBloqueio(dados: Partial<BloqueioAgendaModel>): Promise<BloqueioAgendaModel> {
    const entity = this.bloqueioRepo.create(dados);
    return this.bloqueioRepo.save(entity);
  }

  async removerBloqueio(id: string, idProprietario: string): Promise<boolean> {
    const res = await this.bloqueioRepo.delete({ id, idProprietario });
    return Boolean(res.affected && res.affected > 0);
  }

  async existeBloqueioHorario(
    idProprietario: string,
    inicio: Date,
    fim: Date,
    idProfissional?: string | null
  ): Promise<BloqueioAgendaModel | null> {
    const qb = this.bloqueioRepo
      .createQueryBuilder('b')
      .where('b.id_proprietario = :idProprietario', { idProprietario })
      .andWhere('b.data_hora_inicio < :fim AND b.data_hora_fim > :inicio', {
        inicio: inicio.toISOString(),
        fim: fim.toISOString()
      });

    if (idProfissional) {
      qb.andWhere('(b.id_profissional IS NULL OR b.id_profissional = :idProfissional)', {
        idProfissional
      });
    }

    return qb.getOne();
  }

  // --- LISTA DE ESPERA POR PROFISSIONAL COM PREFERÊNCIAS DE HORÁRIO ---
  async listarListaEspera(
    idProprietario: string,
    idProfissional?: string,
    status?: string
  ): Promise<ListaEsperaModel[]> {
    const qb = this.listaEsperaRepo
      .createQueryBuilder('le')
      .leftJoinAndSelect('le.profissional', 'prof')
      .leftJoinAndSelect('le.servico', 'srv')
      .leftJoinAndSelect('le.cliente', 'cli')
      .where('le.id_proprietario = :idProprietario', { idProprietario })
      .orderBy('le.prioridade', 'DESC')
      .addOrderBy('le.created_at', 'ASC');

    if (idProfissional) {
      qb.andWhere('(le.id_profissional IS NULL OR le.id_profissional = :idProfissional)', {
        idProfissional
      });
    }
    if (status) {
      qb.andWhere('le.status = :status', { status });
    }

    return qb.getMany();
  }

  async criarListaEspera(dados: Partial<ListaEsperaModel>): Promise<ListaEsperaModel> {
    const entity = this.listaEsperaRepo.create(dados);
    const saved = await this.listaEsperaRepo.save(entity);
    return (
      (await this.listaEsperaRepo.findOne({
        where: { id: saved.id },
        relations: ['profissional', 'servico', 'cliente']
      })) || saved
    );
  }

  async atualizarListaEspera(
    id: string,
    idProprietario: string,
    dados: Partial<ListaEsperaModel>
  ): Promise<ListaEsperaModel | null> {
    const existente = await this.listaEsperaRepo.findOne({
      where: { id, idProprietario },
      relations: ['profissional', 'servico', 'cliente']
    });
    if (!existente) return null;
    Object.assign(existente, dados);
    return this.listaEsperaRepo.save(existente);
  }

  async removerListaEspera(id: string, idProprietario: string): Promise<boolean> {
    const res = await this.listaEsperaRepo.delete({ id, idProprietario });
    return Boolean(res.affected && res.affected > 0);
  }

  async buscarCompativeisListaEspera(
    idProprietario: string,
    dataVaga: Date,
    idProfissional?: string | null
  ): Promise<ListaEsperaModel[]> {
    const aguardando = await this.listarListaEspera(
      idProprietario,
      idProfissional || undefined,
      'aguardando'
    );
    const diasSemana = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
    const diaVaga = diasSemana[dataVaga.getDay()];
    const horaVagaNum = dataVaga.getHours();
    const horaVagaStr = `${String(horaVagaNum).padStart(2, '0')}:${String(dataVaga.getMinutes()).padStart(2, '0')}`;
    const periodoVaga = horaVagaNum < 12 ? 'manha' : horaVagaNum < 18 ? 'tarde' : 'noite';

    return aguardando.filter((item) => {
      const diasOk =
        !Array.isArray(item.diasPreferencia) ||
        item.diasPreferencia.length === 0 ||
        item.diasPreferencia.includes('qualquer') ||
        item.diasPreferencia.includes(diaVaga);

      const periodoOk =
        !item.periodoPreferencia ||
        item.periodoPreferencia === 'qualquer' ||
        item.periodoPreferencia === periodoVaga;

      const faixaOk =
        (!item.horarioPreferenciaInicio || horaVagaStr >= item.horarioPreferenciaInicio) &&
        (!item.horarioPreferenciaFim || horaVagaStr <= item.horarioPreferenciaFim);

      return diasOk && periodoOk && faixaOk;
    });
  }

  // --- LOG E COTA MENSAL DE WHATSAPP ---
  async registrarLogWhatsapp(dados: Partial<WhatsappEnvioLogModel>): Promise<WhatsappEnvioLogModel> {
    const entity = this.whatsappLogRepo.create(dados);
    return this.whatsappLogRepo.save(entity);
  }

  async contarEnviosWhatsappOficialNoMes(idProprietario: string): Promise<number> {
    const agora = new Date();
    const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1, 0, 0, 0);
    return this.whatsappLogRepo
      .createQueryBuilder('w')
      .where('w.id_proprietario = :idProprietario', { idProprietario })
      .andWhere("w.canal = 'oficial_meta'")
      .andWhere("w.status_envio = 'enviado'")
      .andWhere('w.created_at >= :inicioMes', { inicioMes: inicioMes.toISOString() })
      .getCount();
  }
}
