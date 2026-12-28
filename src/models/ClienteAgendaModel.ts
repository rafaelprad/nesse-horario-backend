import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn
} from 'typeorm';

@Entity('cliente_agenda')
export class ClienteAgendaModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_proprietario', type: 'uuid' })
  idProprietario: string;

  @Column({ type: 'varchar', length: 160 })
  nome: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  responsavel: string | null;

  @Column({ type: 'varchar', length: 30 })
  whatsapp: string;

  @Column({ type: 'varchar', length: 180, nullable: true })
  email: string | null;

  @Column({ type: 'text', nullable: true })
  observacoes: string | null;

  @Column({ type: 'boolean', default: true })
  ativo: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
