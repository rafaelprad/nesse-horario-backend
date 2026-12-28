import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn
} from 'typeorm';
import { TipoUsuarioModel } from './TipoUsuarioModel';

@Entity('usuario_cliente')
export class UsuarioClienteModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 160 })
  nome: string;

  @Column({ type: 'varchar', length: 180, unique: true })
  email: string;

  @Column({ name: 'senha_hash', type: 'varchar', length: 255 })
  senhaHash: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  telefone: string | null;

  @Column({ name: 'id_tipo_usuario', type: 'uuid' })
  idTipoUsuario: string;

  @ManyToOne(() => TipoUsuarioModel, { eager: true })
  @JoinColumn({ name: 'id_tipo_usuario' })
  tipoUsuario: TipoUsuarioModel;

  @Column({ type: 'boolean', default: true })
  ativo: boolean;

  @Column({ name: 'trial_utilizado', type: 'boolean', default: false })
  trialUtilizado: boolean;

  @Column({ name: 'ultimo_acesso', type: 'timestamptz', nullable: true })
  ultimoAcesso: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
