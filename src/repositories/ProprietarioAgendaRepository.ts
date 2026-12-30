import { DatabaseClient } from '../config/DatabaseClient';
import { ProprietarioAgendaModel } from '../models/ProprietarioAgendaModel';

export class ProprietarioAgendaRepository {
  private get repo() {
    return DatabaseClient.getRepository(ProprietarioAgendaModel);
  }

  async buscarPorUsuarioId(idUsuario: string): Promise<ProprietarioAgendaModel | null> {
    return this.repo.findOne({ where: { idUsuario } });
  }

  async buscarPorId(id: string): Promise<ProprietarioAgendaModel | null> {
    return this.repo.findOne({ where: { id } });
  }

  async buscarPorSlug(slug: string): Promise<ProprietarioAgendaModel | null> {
    const slugNorm = slug.trim().toLowerCase();
    return this.repo
      .createQueryBuilder('p')
      .where('LOWER(p.slug_publico) = :slug', { slug: slugNorm })
      .getOne();
  }

  async buscarPorCalendarioIcalToken(token: string): Promise<ProprietarioAgendaModel | null> {
    const tokenLimpo = token.trim();
    if (!tokenLimpo) return null;
    return this.repo.findOne({ where: { calendarioIcalToken: tokenLimpo } });
  }

  async criar(dados: Partial<ProprietarioAgendaModel>): Promise<ProprietarioAgendaModel> {
    const entity = this.repo.create(dados);
    return this.repo.save(entity);
  }

  async atualizar(id: string, dados: Partial<ProprietarioAgendaModel>): Promise<ProprietarioAgendaModel | null> {
    await this.repo.update({ id }, dados);
    return this.buscarPorId(id);
  }

  async listarTodos(): Promise<ProprietarioAgendaModel[]> {
    return this.repo.find({ order: { createdAt: 'DESC' } });
  }

  async contarPorTipoPessoa(): Promise<{ pf: number; pj: number; total: number }> {
    const pf = await this.repo.count({ where: { tipoPessoa: 'PF' } });
    const pj = await this.repo.count({ where: { tipoPessoa: 'PJ' } });
    return { pf, pj, total: pf + pj };
  }
}
