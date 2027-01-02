import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn
} from 'typeorm';

@Entity('servico')
export class ServicoModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_proprietario', type: 'uuid' })
  idProprietario: string;

  @Column({ type: 'varchar', length: 140 })
  nome: string;

  @Column({ type: 'text', nullable: true })
  descricao: string | null;

  @Column({ name: 'duracao_min', type: 'int', default: 60 })
  duracaoMin: number;

  @Column({ name: 'valor_individual', type: 'numeric', precision: 10, scale: 2, default: 0 })
  valorIndividual: string;

  @Column({ name: 'cor_hex', type: 'varchar', length: 16, default: '#0F766E' })
  corHex: string;

  @Column({ name: 'formato_padrao', type: 'varchar', length: 20, default: 'presencial' })
  formatoPadrao: 'presencial' | 'online' | 'ambos';

  @Column({ name: 'exibir_no_publico', type: 'boolean', default: true })
  exibirNoPublico: boolean;

  @Column({ name: 'janela_restrita_ativa', type: 'boolean', default: false })
  janelaRestritaAtiva: boolean;

  @Column({ name: 'janela_dias_semana', type: 'jsonb', default: () => "'[]'::jsonb" })
  janelaDiasSemana: string[];

  @Column({ name: 'janela_hora_inicio', type: 'varchar', length: 5, nullable: true })
  janelaHoraInicio: string | null;

  @Column({ name: 'janela_hora_fim', type: 'varchar', length: 5, nullable: true })
  janelaHoraFim: string | null;

  @Column({ name: 'ids_profissionais', type: 'jsonb', default: () => "'[]'::jsonb" })
  idsProfissionais: string[];

  @Column({ type: 'boolean', default: true })
  ativo: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
