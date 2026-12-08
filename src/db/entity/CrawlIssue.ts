import {
  Column,
  Entity,
  ManyToOne,
  JoinColumn,
  Relation,
  PrimaryGeneratedColumn,
  VersionColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';
import { Url } from './Url';

@Entity()
export class CrawlIssue {
  @PrimaryGeneratedColumn()
  id?: number;

  @CreateDateColumn({ type: 'timestamp' })
  public createdAt?: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  public updatedAt?: Date;

  @DeleteDateColumn({ type: 'timestamp' })
  public deletedAt?: Date;

  @VersionColumn()
  version?: number;

  @Column({ nullable: true, unique: false })
  name!: string;
  @Column({ nullable: true, type: 'text' })
  description?: string;

  @ManyToOne(() => Url, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn()
  url!: Relation<Url>;
}
