import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn
} from 'typeorm';
import { ClienteAgendaModel } from './ClienteAgendaModel';
import { ServicoModel } from './ServicoModel';

@Entity('pacote_cliente')
export class PacoteClienteModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_proprietario', type: 'uuid' })
  idProprietario: string;

  @Column({ name: 'id_cliente', type: 'uuid' })
  idCliente: string;

  @ManyToOne(() => ClienteAgendaModel, { eager: true })
  @JoinColumn({ name: 'id_cliente' })
  cliente: ClienteAgendaModel;

  @Column({ name: 'id_servico', type: 'uuid', nullable: true })
  idServico: string | null;

  @ManyToOne(() => ServicoModel, { eager: true, nullable: true })
  @JoinColumn({ name: 'id_servico' })
  servico: ServicoModel | null;

  @Column({ type: 'varchar', length: 160 })
  titulo: string;

  @Column({ name: 'total_sessoes', type: 'int' })
  totalSessoes: number;

  @Column({ name: 'sessoes_utilizadas', type: 'int', default: 0 })
  sessoesUtilizadas: number;

  @Column({ name: 'valor_total', type: 'numeric', precision: 10, scale: 2, default: 0 })
  valorTotal: string;

  @Column({ type: 'boolean', default: false })
  pago: boolean;

  @Column({ type: 'varchar', length: 24, default: 'ativo' })
  status: 'ativo' | 'concluido' | 'expirado' | 'cancelado';

  @Column({ name: 'data_validade', type: 'date', nullable: true })
  dataValidade: string | null;

  @Column({ type: 'text', nullable: true })
  observacoes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
