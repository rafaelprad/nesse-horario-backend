import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn
} from 'typeorm';
import { TipoAssinaturaModel } from './TipoAssinaturaModel';

@Entity('usuario_assinatura')
export class UsuarioAssinaturaModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_usuario', type: 'uuid' })
  idUsuario: string;

  @Column({ name: 'id_tipo_assinatura', type: 'uuid' })
  idTipoAssinatura: string;

  @ManyToOne(() => TipoAssinaturaModel, { eager: true })
  @JoinColumn({ name: 'id_tipo_assinatura' })
  tipoAssinatura: TipoAssinaturaModel;

  @Column({ type: 'varchar', length: 30, default: 'pendente' })
  status: 'ativa' | 'trial' | 'pendente' | 'cancelada' | 'expirada';

  @Column({ name: 'is_trial', type: 'boolean', default: false })
  isTrial: boolean;

  @Column({ type: 'varchar', length: 20, default: 'mensal' })
  periodicidade: 'mensal' | 'anual';

  @Column({ type: 'varchar', length: 10, default: 'BRL' })
  moeda: string;

  @Column({ name: 'stripe_customer_id', type: 'varchar', length: 120, nullable: true })
  stripeCustomerId: string | null;

  @Column({ name: 'stripe_subscription_id', type: 'varchar', length: 120, nullable: true })
  stripeSubscriptionId: string | null;

  @Column({ name: 'data_inicio', type: 'timestamptz' })
  dataInicio: Date;

  @Column({ name: 'data_fim', type: 'timestamptz', nullable: true })
  dataFim: Date | null;

  @Column({ name: 'cancelar_ao_fim_periodo', type: 'boolean', default: false })
  cancelarAoFimPeriodo: boolean;

  @Column({ name: 'cancelada_em', type: 'timestamptz', nullable: true })
  canceladaEm: Date | null;

  @Column({ name: 'motivo_cancelamento', type: 'text', nullable: true })
  motivoCancelamento: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
