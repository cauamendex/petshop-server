import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany, OneToOne } from 'typeorm';
import { Address } from '../../address/entities/address.entity';
import { Pet } from '../../pets/entities/pet.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column()
  password: string;

  @Column()
  phone: string;

  @Column({ nullable: true })
  document: string;

  @Column({ nullable: true })
  birthDate: string;

  @Column({ nullable: true })
  profilePicture: string;

  @Column({ default: false })
  isEmailVerified: boolean;

  @OneToMany(() => Address, address => address.user)
  addresses: Address[];

  @OneToMany(() => Pet, pet => pet.owner)
  pets: Pet[];

  @OneToOne('Staff', 'user')
  staffProfile: any;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
} 