import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn
} from 'typeorm';

export interface HorarioDiaConfig {
  ativo: boolean;
  inicio: string;
  fim: string;
}

export type HorarioFuncionamentoMap = Record<string, HorarioDiaConfig>;

@Entity('proprietario_agenda')
export class ProprietarioAgendaModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_usuario', type: 'uuid', unique: true })
  idUsuario: string;

  @Column({ name: 'tipo_pessoa', type: 'varchar', length: 2, default: 'PF' })
  tipoPessoa: 'PF' | 'PJ';

  @Column({ type: 'varchar', length: 20, nullable: true })
  documento: string | null;

  @Column({ name: 'nome_negocio', type: 'varchar', length: 160 })
  nomeNegocio: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  categoria: string | null;

  @Column({ name: 'slug_publico', type: 'varchar', length: 100, unique: true })
  slugPublico: string;

  @Column({ type: 'varchar', length: 30 })
  whatsapp: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  endereco: string | null;

  @Column({ name: 'fuso_horario', type: 'varchar', length: 60, default: 'America/Sao_Paulo' })
  fusoHorario: string;

  @Column({ name: 'duracao_padrao_min', type: 'int', default: 60 })
  duracaoPadraoMin: number;

  @Column({ name: 'valor_atendimento_padrao', type: 'numeric', precision: 10, scale: 2, default: 100 })
  valorAtendimentoPadrao: string;

  @Column({ name: 'intervalo_entre_sessoes_min', type: 'int', default: 0 })
  intervaloEntreSessoesMin: number;

  @Column({ name: 'antecedencia_cancelamento_horas', type: 'int', default: 2 })
  antecedenciaCancelamentoHoras: number;

  @Column({ name: 'horario_funcionamento', type: 'jsonb' })
  horarioFuncionamento: HorarioFuncionamentoMap;

  @Column({ name: 'mensagem_personalizada', type: 'text', nullable: true })
  mensagemPersonalizada: string | null;

  @Column({ name: 'permitir_agendamento_publico', type: 'boolean', default: true })
  permitirAgendamentoPublico: boolean;

  @Column({ name: 'exibir_servicos_no_publico', type: 'boolean', default: false })
  exibirServicosNoPublico: boolean;

  @Column({ name: 'exibir_valores_servicos_no_publico', type: 'boolean', default: false })
  exibirValoresServicosNoPublico: boolean;

  @Column({ name: 'sobre_titulo', type: 'varchar', length: 180, nullable: true })
  sobreTitulo: string | null;

  @Column({ name: 'sobre_bio', type: 'text', nullable: true })
  sobreBio: string | null;

  @Column({ name: 'sobre_especialidades', type: 'text', nullable: true })
  sobreEspecialidades: string | null;

  @Column({ name: 'sobre_foto_url', type: 'varchar', length: 500, nullable: true })
  sobreFotoUrl: string | null;

  @Column({ name: 'sobre_instagram', type: 'varchar', length: 120, nullable: true })
  sobreInstagram: string | null;

  @Column({ name: 'sobre_site', type: 'varchar', length: 255, nullable: true })
  sobreSite: string | null;

  @Column({ name: 'banner_url', type: 'text', nullable: true })
  bannerUrl: string | null;

  @Column({ name: 'cor_primaria', type: 'varchar', length: 16, nullable: true })
  corPrimaria: string | null;

  @Column({ name: 'link_reuniao_padrao', type: 'varchar', length: 500, nullable: true })
  linkReuniaoPadrao: string | null;

  @Column({ name: 'tipo_comunicador_padrao', type: 'varchar', length: 40, nullable: true })
  tipoComunicadorPadrao: string | null;

  @Column({ name: 'whatsapp_modo_envio', type: 'varchar', length: 20, default: 'manual' })
  whatsappModoEnvio: 'manual' | 'oficial_meta';

  @Column({ name: 'whatsapp_envio_automatico_lembrete', type: 'boolean', default: false })
  whatsappEnvioAutomaticoLembrete: boolean;

  @Column({ name: 'whatsapp_antecedencia_lembrete_horas', type: 'int', default: 24 })
  whatsappAntecedenciaLembreteHoras: number;

  @Column({ name: 'calendario_ical_ativo', type: 'boolean', default: false })
  calendarioIcalAtivo: boolean;

  @Column({ name: 'calendario_ical_token', type: 'varchar', length: 64, nullable: true })
  calendarioIcalToken: string | null;

  @Column({ name: 'calendario_ical_incluir_bloqueios', type: 'boolean', default: true })
  calendarioIcalIncluirBloqueios: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
