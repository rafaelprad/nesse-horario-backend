import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('usuario_token')
export class UsuarioTokenModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'id_usuario', type: 'uuid' })
  idUsuario: string;

  @Column({ type: 'text' })
  token: string;

  @Column({ type: 'boolean', default: true })
  ativo: boolean;

  @Column({ name: 'data_expiracao', type: 'timestamptz' })
  dataExpiracao: Date;

  @Column({ name: 'ip_origem', type: 'varchar', length: 80, nullable: true })
  ipOrigem: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
