import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn
} from 'typeorm';
import { ProfissionalAgendaModel } from './ProfissionalAgendaModel';
import { ServicoModel } from './ServicoModel';
import { ClienteAgendaModel } from './ClienteAgendaModel';

@Entity('lista_espera')
export class ListaEsperaModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_proprietario', type: 'uuid' })
  idProprietario: string;

  @Column({ name: 'id_profissional', type: 'uuid', nullable: true })
  idProfissional: string | null;

  @ManyToOne(() => ProfissionalAgendaModel, { eager: true, nullable: true })
  @JoinColumn({ name: 'id_profissional' })
  profissional: ProfissionalAgendaModel | null;

  @Column({ name: 'id_cliente', type: 'uuid', nullable: true })
  idCliente: string | null;

  @ManyToOne(() => ClienteAgendaModel, { eager: true, nullable: true })
  @JoinColumn({ name: 'id_cliente' })
  cliente: ClienteAgendaModel | null;

  @Column({ name: 'id_servico', type: 'uuid', nullable: true })
  idServico: string | null;

  @ManyToOne(() => ServicoModel, { eager: true, nullable: true })
  @JoinColumn({ name: 'id_servico' })
  servico: ServicoModel | null;

  @Column({ name: 'nome_cliente', type: 'varchar', length: 160 })
  nomeCliente: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  responsavel: string | null;

  @Column({ type: 'varchar', length: 30 })
  whatsapp: string;

  @Column({ name: 'dias_preferencia', type: 'jsonb', default: [] })
  diasPreferencia: string[];

  @Column({ name: 'periodo_preferencia', type: 'varchar', length: 30, default: 'qualquer' })
  periodoPreferencia: 'manha' | 'tarde' | 'noite' | 'qualquer';

  @Column({ name: 'horario_preferencia_inicio', type: 'varchar', length: 10, nullable: true })
  horarioPreferenciaInicio: string | null;

  @Column({ name: 'horario_preferencia_fim', type: 'varchar', length: 10, nullable: true })
  horarioPreferenciaFim: string | null;

  @Column({ name: 'data_desejada', type: 'date', nullable: true })
  dataDesejada: string | null;

  @Column({ name: 'formato_preferencia', type: 'varchar', length: 20, default: 'qualquer' })
  formatoPreferencia: 'presencial' | 'online' | 'qualquer';

  @Column({ type: 'varchar', length: 24, default: 'aguardando' })
  status: 'aguardando' | 'contatado' | 'agendado' | 'desistiu';

  @Column({ type: 'int', default: 0 })
  prioridade: number;

  @Column({ type: 'text', nullable: true })
  observacoes: string | null;

  @Column({ name: 'contatado_em', type: 'timestamptz', nullable: true })
  contatadoEm: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
