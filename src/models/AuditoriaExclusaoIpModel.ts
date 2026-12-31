import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('auditoria_exclusao_ip')
export class AuditoriaExclusaoIpModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'ip_hash', type: 'varchar', length: 64, unique: true })
  ipHash: string;

  @Column({ name: 'ip_mascarado', type: 'varchar', length: 64 })
  ipMascarado: string;

  @Column({ type: 'varchar', length: 120, default: 'Minha estrutura / escritório' })
  rotulo: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
