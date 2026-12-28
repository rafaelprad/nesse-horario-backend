import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { TipoAssinaturaModel } from './TipoAssinaturaModel';

@Entity('valor_assinatura')
export class ValorAssinaturaModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_tipo_assinatura', type: 'uuid' })
  idTipoAssinatura: string;

  @ManyToOne(() => TipoAssinaturaModel, (tipo) => tipo.valores)
  @JoinColumn({ name: 'id_tipo_assinatura' })
  tipoAssinatura: TipoAssinaturaModel;

  @Column({ type: 'varchar', length: 20 })
  periodicidade: 'mensal' | 'anual';

  @Column({ type: 'varchar', length: 10, default: 'BRL' })
  moeda: string;

  @Column({ type: 'numeric', precision: 10, scale: 2 })
  valor: string;

  @Column({ name: 'stripe_price_id', type: 'varchar', length: 120, nullable: true })
  stripePriceId: string | null;

  @Column({ type: 'boolean', default: true })
  ativo: boolean;
}
