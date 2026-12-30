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
import { PacoteClienteModel } from './PacoteClienteModel';
import { ProfissionalAgendaModel } from './ProfissionalAgendaModel';

@Entity('agendamento')
export class AgendamentoModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_proprietario', type: 'uuid' })
  idProprietario: string;

  @Column({ name: 'id_profissional', type: 'uuid', nullable: true })
  idProfissional: string | null;

  @ManyToOne(() => ProfissionalAgendaModel, { eager: true, nullable: true })
  @JoinColumn({ name: 'id_profissional' })
  profissional: ProfissionalAgendaModel | null;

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

  @Column({ name: 'id_pacote_cliente', type: 'uuid', nullable: true })
  idPacoteCliente: string | null;

  @ManyToOne(() => PacoteClienteModel, { eager: true, nullable: true })
  @JoinColumn({ name: 'id_pacote_cliente' })
  pacote: PacoteClienteModel | null;

  @Column({ name: 'tipo_atendimento', type: 'varchar', length: 20, default: 'individual' })
  tipoAtendimento: 'individual' | 'pacote' | 'retorno';

  @Column({ name: 'formato_atendimento', type: 'varchar', length: 20, default: 'presencial' })
  formatoAtendimento: 'presencial' | 'online';

  @Column({ name: 'link_reuniao', type: 'varchar', length: 500, nullable: true })
  linkReuniao: string | null;

  @Column({ name: 'tipo_comunicador', type: 'varchar', length: 40, nullable: true })
  tipoComunicador: string | null;

  @Column({ name: 'id_agendamento_origem', type: 'uuid', nullable: true })
  idAgendamentoOrigem: string | null;

  @Column({ name: 'data_hora_inicio', type: 'timestamptz' })
  dataHoraInicio: Date;

  @Column({ name: 'data_hora_fim', type: 'timestamptz' })
  dataHoraFim: Date;

  @Column({ type: 'varchar', length: 30, default: 'confirmado' })
  status: 'confirmado' | 'concluido' | 'cancelado_cliente' | 'cancelado_proprietario' | 'falta';

  @Column({ name: 'token_publico', type: 'varchar', length: 64, unique: true })
  tokenPublico: string;

  @Column({ name: 'valor_cobrado', type: 'numeric', precision: 10, scale: 2, default: 0 })
  valorCobrado: string;

  @Column({ type: 'boolean', default: false })
  pago: boolean;

  @Column({ name: 'credito_pacote_consumido', type: 'boolean', default: false })
  creditoPacoteConsumido: boolean;

  @Column({ name: 'cor_hex', type: 'varchar', length: 16, nullable: true })
  corHex: string | null;

  @Column({ name: 'grupo_recorrencia_id', type: 'uuid', nullable: true })
  grupoRecorrenciaId: string | null;

  @Column({ name: 'regra_recorrencia', type: 'varchar', length: 40, nullable: true })
  regraRecorrencia: string | null;

  @Column({ name: 'recorrencia_indice', type: 'int', nullable: true })
  recorrenciaIndice: number | null;

  @Column({ name: 'recorrencia_total', type: 'int', nullable: true })
  recorrenciaTotal: number | null;

  @Column({ name: 'lembrete_enviado_em', type: 'timestamptz', nullable: true })
  lembreteEnviadoEm: Date | null;

  @Column({ name: 'confirmado_cliente_em', type: 'timestamptz', nullable: true })
  confirmadoClienteEm: Date | null;

  @Column({ name: 'motivo_cancelamento', type: 'text', nullable: true })
  motivoCancelamento: string | null;

  @Column({ name: 'cancelado_em', type: 'timestamptz', nullable: true })
  canceladoEm: Date | null;

  @Column({ type: 'text', nullable: true })
  observacoes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
