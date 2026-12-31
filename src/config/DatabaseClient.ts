import 'reflect-metadata';
import { DataSource, EntityTarget, ObjectLiteral, Repository } from 'typeorm';
import { TipoUsuarioModel } from '../models/TipoUsuarioModel';
import { UsuarioClienteModel } from '../models/UsuarioClienteModel';
import { UsuarioTokenModel } from '../models/UsuarioTokenModel';
import { ProprietarioAgendaModel } from '../models/ProprietarioAgendaModel';
import { ServicoModel } from '../models/ServicoModel';
import { ClienteAgendaModel } from '../models/ClienteAgendaModel';
import { PacoteClienteModel } from '../models/PacoteClienteModel';
import { AgendamentoModel } from '../models/AgendamentoModel';
import { BloqueioAgendaModel } from '../models/BloqueioAgendaModel';
import { ProfissionalAgendaModel } from '../models/ProfissionalAgendaModel';
import { ListaEsperaModel } from '../models/ListaEsperaModel';
import { WhatsappEnvioLogModel } from '../models/WhatsappEnvioLogModel';
import { TipoAssinaturaModel } from '../models/TipoAssinaturaModel';
import { ValorAssinaturaModel } from '../models/ValorAssinaturaModel';
import { UsuarioAssinaturaModel } from '../models/UsuarioAssinaturaModel';
import { UsuarioVigenciaAssinaturaModel } from '../models/UsuarioVigenciaAssinaturaModel';
import { SyncItemModel } from '../models/SyncItemModel';
import { AuditoriaAcessoModel } from '../models/AuditoriaAcessoModel';
import { AuditoriaExclusaoIpModel } from '../models/AuditoriaExclusaoIpModel';

const isSslEnabled =
  process.env.DB_SSL === 'true' ||
  process.env.NODE_ENV === 'production' ||
  Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.includes('neon.tech')) ||
  Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.includes('sslmode=require'));

const entities = [
  TipoUsuarioModel,
  UsuarioClienteModel,
  UsuarioTokenModel,
  ProprietarioAgendaModel,
  ServicoModel,
  ClienteAgendaModel,
  PacoteClienteModel,
  AgendamentoModel,
  BloqueioAgendaModel,
  ProfissionalAgendaModel,
  ListaEsperaModel,
  WhatsappEnvioLogModel,
  TipoAssinaturaModel,
  ValorAssinaturaModel,
  UsuarioAssinaturaModel,
  UsuarioVigenciaAssinaturaModel,
  SyncItemModel,
  AuditoriaAcessoModel,
  AuditoriaExclusaoIpModel
];

const dataSourceConfig = process.env.DATABASE_URL
  ? {
      type: 'postgres' as const,
      url: process.env.DATABASE_URL,
      ssl: isSslEnabled ? { rejectUnauthorized: false } : false,
      synchronize: false,
      logging: false,
      entities,
      extra: {
        max: parseInt(process.env.DB_POOL_MAX || '10', 10),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000
      }
    }
  : {
      type: 'postgres' as const,
      host: process.env.DB_HOST || '127.0.0.1',
      port: parseInt(process.env.DB_PORT || '5434', 10),
      username: process.env.DB_USERNAME || 'nessehorario_user',
      password: process.env.DB_PASSWORD || 'nessehorario_password',
      database: process.env.DB_NAME || 'nessehorario',
      ssl: isSslEnabled ? { rejectUnauthorized: false } : false,
      synchronize: false,
      logging: false,
      entities,
      extra: {
        max: parseInt(process.env.DB_POOL_MAX || '10', 10),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000
      }
    };

export const AppDataSource = new DataSource(dataSourceConfig);

export class DatabaseClient {
  public static async initialize(): Promise<DataSource> {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    return AppDataSource;
  }

  public static isInitialized(): boolean {
    return AppDataSource.isInitialized;
  }

  public static getRepository<T extends ObjectLiteral>(entity: EntityTarget<T>): Repository<T> {
    return AppDataSource.getRepository(entity);
  }
}
