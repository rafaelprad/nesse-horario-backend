import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn
} from 'typeorm';

@Entity('bloqueio_agenda')
export class BloqueioAgendaModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_proprietario', type: 'uuid' })
  idProprietario: string;

  @Column({ name: 'id_profissional', type: 'uuid', nullable: true })
  idProfissional: string | null;

  @Column({ type: 'varchar', length: 160, default: 'Horário Bloqueado' })
  titulo: string;

  @Column({ name: 'dia_inteiro', type: 'boolean', default: false })
  diaInteiro: boolean;

  @Column({ name: 'data_hora_inicio', type: 'timestamptz' })
  dataHoraInicio: Date;

  @Column({ name: 'data_hora_fim', type: 'timestamptz' })
  dataHoraFim: Date;

  @Column({ name: 'cor_hex', type: 'varchar', length: 16, default: '#64748B' })
  corHex: string;

  @Column({ type: 'text', nullable: true })
  observacoes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
