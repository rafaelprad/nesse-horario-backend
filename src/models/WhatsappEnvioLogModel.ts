import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('whatsapp_envio_log')
export class WhatsappEnvioLogModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_proprietario', type: 'uuid' })
  idProprietario: string;

  @Column({ name: 'id_agendamento', type: 'uuid', nullable: true })
  idAgendamento: string | null;

  @Column({ type: 'varchar', length: 20 })
  canal: 'manual' | 'oficial_meta';

  @Column({ name: 'telefone_destino', type: 'varchar', length: 30 })
  telefoneDestino: string;

  @Column({ name: 'tipo_mensagem', type: 'varchar', length: 30, default: 'lembrete' })
  tipoMensagem: string;

  @Column({ name: 'template_nome', type: 'varchar', length: 120, nullable: true })
  templateNome: string | null;

  @Column({ name: 'status_envio', type: 'varchar', length: 30, default: 'enviado' })
  statusEnvio: string;

  @Column({ name: 'meta_message_id', type: 'varchar', length: 180, nullable: true })
  metaMessageId: string | null;

  @Column({ name: 'erro_detalhe', type: 'text', nullable: true })
  erroDetalhe: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
