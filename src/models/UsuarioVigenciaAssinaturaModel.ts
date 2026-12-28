import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('usuario_vigencia_assinatura')
export class UsuarioVigenciaAssinaturaModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_usuario_assinatura', type: 'uuid' })
  idUsuarioAssinatura: string;

  @Column({ name: 'stripe_session_id', type: 'varchar', length: 150, unique: true, nullable: true })
  stripeSessionId: string | null;

  @Column({ name: 'evento_origem', type: 'varchar', length: 80 })
  eventoOrigem: string;

  @Column({ name: 'valor_pago', type: 'numeric', precision: 10, scale: 2, nullable: true })
  valorPago: string | null;

  @Column({ type: 'varchar', length: 10, default: 'BRL' })
  moeda: string;

  @Column({ name: 'data_inicio', type: 'timestamptz' })
  dataInicio: Date;

  @Column({ name: 'data_fim', type: 'timestamptz' })
  dataFim: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
