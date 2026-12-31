import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('auditoria_acesso')
export class AuditoriaAcessoModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'visitante_hash', type: 'varchar', length: 64 })
  visitanteHash: string;

  @Column({ name: 'sessao_id', type: 'varchar', length: 64, nullable: true })
  sessaoId: string | null;

  @Column({ name: 'id_usuario', type: 'uuid', nullable: true })
  idUsuario: string | null;

  @Column({ type: 'varchar', length: 255 })
  rota: string;

  @Column({ name: 'tipo_evento', type: 'varchar', length: 40, default: 'pageview' })
  tipoEvento: string;

  @Column({ name: 'slug_agenda', type: 'varchar', length: 120, nullable: true })
  slugAgenda: string | null;

  @Column({ name: 'origem_canal', type: 'varchar', length: 60, default: 'direto' })
  origemCanal: string;

  @Column({ name: 'utm_source', type: 'varchar', length: 100, nullable: true })
  utmSource: string | null;

  @Column({ name: 'utm_medium', type: 'varchar', length: 100, nullable: true })
  utmMedium: string | null;

  @Column({ name: 'utm_campaign', type: 'varchar', length: 120, nullable: true })
  utmCampaign: string | null;

  @Column({ name: 'utm_content', type: 'varchar', length: 120, nullable: true })
  utmContent: string | null;

  @Column({ name: 'referrer_host', type: 'varchar', length: 180, nullable: true })
  referrerHost: string | null;

  @Column({ type: 'varchar', length: 20, default: 'desktop' })
  dispositivo: 'mobile' | 'tablet' | 'desktop' | 'bot';

  @Column({ type: 'varchar', length: 50, nullable: true })
  navegador: string | null;

  @Column({ type: 'varchar', length: 8, nullable: true })
  pais: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  cidade: string | null;

  @Column({ name: 'is_bot', type: 'boolean', default: false })
  isBot: boolean;

  @Column({ name: 'ip_hash', type: 'varchar', length: 64, nullable: true })
  ipHash: string | null;

  @Column({ name: 'is_interno', type: 'boolean', default: false })
  isInterno: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
