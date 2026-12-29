import { Entity, PrimaryGeneratedColumn, Column, OneToMany, CreateDateColumn } from 'typeorm';
import { ValorAssinaturaModel } from './ValorAssinaturaModel';

@Entity('tipo_assinatura')
export class TipoAssinaturaModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  codigo: string;

  @Column({ type: 'varchar', length: 120 })
  nome: string;

  @Column({ type: 'text', nullable: true })
  descricao: string | null;

  @Column({ name: 'perfil_alvo', type: 'varchar', length: 20, default: 'PF' })
  perfilAlvo: string;

  @Column({ type: 'boolean', default: false })
  destaque: boolean;

  @Column({ name: 'limite_profissionais', type: 'int', default: 1 })
  limiteProfissionais: number;

  @Column({ name: 'cota_mensal_whatsapp_oficial', type: 'int', default: 0 })
  cotaMensalWhatsappOficial: number;

  @Column({ name: 'recursos_json', type: 'jsonb', default: [] })
  recursos: string[];

  @Column({ type: 'boolean', default: true })
  ativo: boolean;

  @OneToMany(() => ValorAssinaturaModel, (valor) => valor.tipoAssinatura, { eager: true })
  valores: ValorAssinaturaModel[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
