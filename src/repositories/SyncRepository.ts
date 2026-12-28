import { DatabaseClient } from '../config/DatabaseClient';
import { SyncItemModel } from '../models/SyncItemModel';

export interface SyncPushPayload {
  entidade: string;
  chaveExterna: string;
  payload: Record<string, unknown>;
  clientUpdatedAt: string;
  deletedAt?: string | null;
}

export class SyncRepository {
  private get repo() {
    return DatabaseClient.getRepository(SyncItemModel);
  }

  async pull(idUsuario: string, since?: string): Promise<SyncItemModel[]> {
    const qb = this.repo
      .createQueryBuilder('s')
      .where('s.id_usuario = :idUsuario', { idUsuario })
      .orderBy('s.updated_at', 'ASC');

    if (since) {
      qb.andWhere('s.updated_at >= :since', { since });
    }

    return qb.getMany();
  }

  async pushLww(idUsuario: string, items: SyncPushPayload[]): Promise<{ aplicados: number; ignorados: number }> {
    let aplicados = 0;
    let ignorados = 0;

    for (const item of items) {
      if (!item.entidade || !item.chaveExterna) {
        ignorados++;
        continue;
      }

      const clientDate = new Date(item.clientUpdatedAt || Date.now());
      const existente = await this.repo.findOne({
        where: {
          idUsuario,
          entidade: item.entidade,
          chaveExterna: item.chaveExterna
        }
      });

      if (existente) {
        if (clientDate.getTime() < existente.clientUpdatedAt.getTime()) {
          ignorados++;
          continue;
        }
        existente.payload = item.payload || {};
        existente.clientUpdatedAt = clientDate;
        existente.deletedAt = item.deletedAt ? new Date(item.deletedAt) : null;
        await this.repo.save(existente);
        aplicados++;
      } else {
        const novo = this.repo.create({
          idUsuario,
          entidade: item.entidade,
          chaveExterna: item.chaveExterna,
          payload: item.payload || {},
          clientUpdatedAt: clientDate,
          deletedAt: item.deletedAt ? new Date(item.deletedAt) : null
        });
        await this.repo.save(novo);
        aplicados++;
      }
    }

    return { aplicados, ignorados };
  }
}
