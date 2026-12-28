import { DatabaseClient } from '../config/DatabaseClient';
import { UsuarioClienteModel } from '../models/UsuarioClienteModel';
import { TipoUsuarioModel } from '../models/TipoUsuarioModel';
import { UsuarioTokenModel } from '../models/UsuarioTokenModel';

export class UsuarioRepository {
  private get usuarioRepo() {
    return DatabaseClient.getRepository(UsuarioClienteModel);
  }

  private get tipoRepo() {
    return DatabaseClient.getRepository(TipoUsuarioModel);
  }

  private get tokenRepo() {
    return DatabaseClient.getRepository(UsuarioTokenModel);
  }

  async buscarPorEmail(email: string): Promise<UsuarioClienteModel | null> {
    const emailNorm = email.trim().toLowerCase();
    return this.usuarioRepo
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.tipoUsuario', 't')
      .where('LOWER(TRIM(u.email)) = :email', { email: emailNorm })
      .getOne();
  }

  async buscarPorId(id: string): Promise<UsuarioClienteModel | null> {
    return this.usuarioRepo.findOne({ where: { id }, relations: ['tipoUsuario'] });
  }

  async buscarTipoPorNome(nome: string): Promise<TipoUsuarioModel | null> {
    return this.tipoRepo.findOne({ where: { nome: nome.trim().toLowerCase() } });
  }

  async criarUsuario(dados: Partial<UsuarioClienteModel>): Promise<UsuarioClienteModel> {
    const entity = this.usuarioRepo.create({
      ...dados,
      email: dados.email ? dados.email.trim().toLowerCase() : dados.email
    });
    const saved = await this.usuarioRepo.save(entity);
    return (await this.buscarPorId(saved.id)) || saved;
  }

  async atualizarUltimoAcesso(id: string): Promise<void> {
    await this.usuarioRepo.update({ id }, { ultimoAcesso: new Date() });
  }

  async atualizarSenha(id: string, senhaHash: string): Promise<void> {
    await this.usuarioRepo.update({ id }, { senhaHash });
  }

  async salvarToken(
    idUsuario: string,
    token: string,
    dataExpiracao: Date,
    ipOrigem?: string,
    userAgent?: string
  ): Promise<UsuarioTokenModel> {
    const entity = this.tokenRepo.create({
      idUsuario,
      token,
      ativo: true,
      dataExpiracao,
      ipOrigem: ipOrigem || null,
      userAgent: userAgent ? userAgent.slice(0, 250) : null
    });
    return this.tokenRepo.save(entity);
  }

  async tokenEstaAtivo(idUsuario: string, token: string): Promise<boolean> {
    const found = await this.tokenRepo.findOne({
      where: { idUsuario, token, ativo: true }
    });
    if (!found) return false;
    return found.dataExpiracao.getTime() > Date.now();
  }

  async revogarToken(token: string): Promise<void> {
    await this.tokenRepo.update({ token }, { ativo: false });
  }

  async revogarTodosTokens(idUsuario: string): Promise<void> {
    await this.tokenRepo.update({ idUsuario, ativo: true }, { ativo: false });
  }

  async contarUsuarios(): Promise<number> {
    return this.usuarioRepo.count();
  }
}
