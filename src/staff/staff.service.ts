import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Staff, StaffRole, StaffStatus, StaffPermission } from './entities/staff.entity';
import { StaffInvite, InviteStatus } from './entities/staff-invite.entity';
import { User } from '../users/entities/user.entity';
import { Business } from '../businesses/entities/business.entity';
import { CreateStaffInviteDto } from './dto/create-staff-invite.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import { StaffLoginDto } from './dto/staff-login.dto';
import { EmailService } from '../email/email.service';
import { ConfigService } from '@nestjs/config';
import { getStaffInviteTemplate } from '../email/templates';

@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(Staff)
    private staffRepository: Repository<Staff>,
    @InjectRepository(StaffInvite)
    private staffInviteRepository: Repository<StaffInvite>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Business)
    private businessRepository: Repository<Business>,
    private jwtService: JwtService,
    private emailService: EmailService,
    private configService: ConfigService,
  ) {}

  async getStaff(businessId: string): Promise<Staff[]> {
    return this.staffRepository.find({
      where: { businessId },
      relations: ['business', 'user'],
      order: { createdAt: 'DESC' }
    });
  }

  async getStaffInvites(businessId: string): Promise<StaffInvite[]> {
    return this.staffInviteRepository.find({
      where: { businessId },
      relations: ['business'],
      order: { createdAt: 'DESC' }
    });
  }

  async createStaffInvite(businessId: string, invitedBy: string, createStaffInviteDto: CreateStaffInviteDto): Promise<StaffInvite> {
    const { name, email, role, permissions } = createStaffInviteDto;

    // Check if email is already invited or is a staff member
    const existingStaff = await this.staffRepository.findOne({
      where: { email, businessId }
    });

    if (existingStaff) {
      throw new ConflictException('Este email já está associado a um funcionário');
    }

    const existingInvite = await this.staffInviteRepository.findOne({
      where: { email, businessId, status: InviteStatus.PENDING }
    });

    if (existingInvite) {
      throw new ConflictException('Já existe um convite pendente para este email');
    }

    // Get business info for email
    const business = await this.businessRepository.findOne({
      where: { id: businessId }
    });

    if (!business) {
      throw new NotFoundException('Estabelecimento não encontrado');
    }

    // Generate invite token
    const token = crypto.randomBytes(32).toString('hex');

    // Set expiration date (7 days from now)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    // Get default permissions for role if not provided
    const staffPermissions = permissions || this.getDefaultPermissions(role);

    const invite = this.staffInviteRepository.create({
      name,
      email,
      role,
      token,
      businessId,
      invitedBy,
      expiresAt,
      status: InviteStatus.PENDING
    });

    const savedInvite = await this.staffInviteRepository.save(invite);

    // Create staff record with invited status
    const staff = this.staffRepository.create({
      name,
      email,
      role,
      status: StaffStatus.INVITED,
      businessId,
      inviteToken: token,
      invitedAt: new Date(),
      permissions: staffPermissions
    });

    await this.staffRepository.save(staff);

    // Send email invitation using new system
    try {
      const frontendUrl = this.configService.get<string>('FRONTEND_URL');
      const inviteUrl = `${frontendUrl}/accept-invite/${token}`;
      
      const template = getStaffInviteTemplate({
        inviteUrl,
        staffName: name,
        businessName: business.name,
        role
      });
      
      await this.emailService.sendEmail({
        to: email,
        toName: name,
        template
      });
    } catch (error) {
      console.error('Erro ao enviar email de convite:', error);
      // Não falhar o processo se o email não for enviado
    }

    const newInvite = await this.staffInviteRepository.findOne({
      where: { id: savedInvite.id },
      relations: ['business']
    });

    if (!newInvite) {
      throw new NotFoundException('Convite não encontrado');
    }

    return newInvite;
  }

  async updateStaff(staffId: string, businessId: string, updateStaffDto: UpdateStaffDto): Promise<Staff> {
    const staff = await this.staffRepository.findOne({
      where: { id: staffId, businessId }
    });

    if (!staff) {
      throw new NotFoundException('Funcionário não encontrado');
    }

    // Update staff
    Object.assign(staff, updateStaffDto);

    if (updateStaffDto.status === StaffStatus.ACTIVE && staff.status === StaffStatus.INVITED) {
      staff.joinedAt = new Date();
    }

    return this.staffRepository.save(staff);
  }

  async cancelStaffInvite(inviteId: string, businessId: string): Promise<void> {
    const invite = await this.staffInviteRepository.findOne({
      where: { id: inviteId, businessId }
    });

    if (!invite) {
      throw new NotFoundException('Convite não encontrado');
    }

    if (invite.status !== InviteStatus.PENDING) {
      throw new BadRequestException('Apenas convites pendentes podem ser cancelados');
    }

    // Update invite status
    invite.status = InviteStatus.CANCELLED;
    await this.staffInviteRepository.save(invite);

    // Remove staff record if still invited
    const staff = await this.staffRepository.findOne({
      where: { inviteToken: invite.token, businessId }
    });

    if (staff && staff.status === StaffStatus.INVITED) {
      await this.staffRepository.remove(staff);
    }
  }

  async resendStaffInvite(inviteId: string, businessId: string): Promise<StaffInvite> {
    const invite = await this.staffInviteRepository.findOne({
      where: { id: inviteId, businessId },
      relations: ['business']
    });

    if (!invite) {
      throw new NotFoundException('Convite não encontrado');
    }

    if (invite.status !== InviteStatus.PENDING) {
      throw new BadRequestException('Apenas convites pendentes podem ser reenviados');
    }

    // Generate new token and extend expiration
    const newToken = crypto.randomBytes(32).toString('hex');
    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + 7);

    invite.token = newToken;
    invite.expiresAt = newExpiresAt;

    // Update staff record token
    const staff = await this.staffRepository.findOne({
      where: { email: invite.email, businessId }
    });

    if (staff) {
      staff.inviteToken = newToken;
      await this.staffRepository.save(staff);
    }

    // Send email invitation using new system
    try {
      const frontendUrl = this.configService.get<string>('FRONTEND_URL');
      const inviteUrl = `${frontendUrl}/accept-invite/${newToken}`;
      
      const template = getStaffInviteTemplate({
        inviteUrl,
        staffName: invite.name,
        businessName: invite.business.name,
        role: invite.role
      });
      
      await this.emailService.sendEmail({
        to: invite.email,
        toName: invite.name,
        template
      });
    } catch (error) {
      console.error('Erro ao reenviar email de convite:', error);
      // Não falhar o processo se o email não for enviado
    }

    return this.staffInviteRepository.save(invite);
  }

  async getInviteDetails(token: string): Promise<StaffInvite> {
    const invite = await this.staffInviteRepository.findOne({
      where: { token },
      relations: ['business']
    });

    if (!invite) {
      throw new NotFoundException('Convite não encontrado');
    }

    if (invite.status !== InviteStatus.PENDING) {
      throw new BadRequestException('Este convite não está mais válido');
    }

    if (invite.expiresAt < new Date()) {
      invite.status = InviteStatus.EXPIRED;
      await this.staffInviteRepository.save(invite);
      throw new BadRequestException('Este convite expirou');
    }

    return invite;
  }

  async acceptStaffInvite(acceptInviteDto: AcceptInviteDto): Promise<{ staff: Staff; business: Business; token: string; permissions: StaffPermission[] }> {
    const { token, password, name } = acceptInviteDto;

    const invite = await this.getInviteDetails(token);

    // Check if user already exists
    let user = await this.userRepository.findOne({
      where: { email: invite.email }
    });

    if (!user) {
      // Create new user
      const hashedPassword = await bcrypt.hash(password, 10);
      user = this.userRepository.create({
        name: name || invite.name,
        email: invite.email,
        password: hashedPassword,
        isEmailVerified: true
      });
      user = await this.userRepository.save(user);
    }

    // Update staff record
    const staff = await this.staffRepository.findOne({
      where: { inviteToken: token }
    });

    if (!staff) {
      throw new NotFoundException('Registro de funcionário não encontrado');
    }

    staff.userId = user.id;
    staff.status = StaffStatus.ACTIVE;
    staff.joinedAt = new Date();
    staff.inviteToken = '';

    if (name) {
      staff.name = name;
    }

    const updatedStaff = await this.staffRepository.save(staff);

    // Update invite status
    invite.status = InviteStatus.ACCEPTED;
    invite.acceptedAt = new Date();
    await this.staffInviteRepository.save(invite);

    // Generate JWT token
    const payload = { 
      sub: user.id, 
      email: user.email, 
      staffId: staff.id,
      businessId: staff.businessId,
      role: staff.role,
      permissions: staff.permissions
    };
    const jwtToken = this.jwtService.sign(payload);

    const business = await this.businessRepository.findOne({
      where: { id: staff.businessId }
    });

    if (!business) {
      throw new NotFoundException('Estabelecimento não encontrado');
    }

    return {
      staff: updatedStaff,
      business,
      token: jwtToken,
      permissions: staff.permissions
    };
  }

  async staffLogin(staffLoginDto: StaffLoginDto): Promise<{ staff: Staff; business: Business; token: string; permissions: StaffPermission[] }> {
    const { email, password, businessId } = staffLoginDto;

    // Find user
    const user = await this.userRepository.findOne({
      where: { email }
    });

    if (!user) {
      throw new BadRequestException('Credenciais inválidas');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new BadRequestException('Credenciais inválidas');
    }

    // Find staff record
    let staff: Staff | null;
    
    if (businessId) {
      staff = await this.staffRepository.findOne({
        where: { userId: user.id, businessId, status: StaffStatus.ACTIVE }
      });
    } else {
      // Find any active staff record for this user
      staff = await this.staffRepository.findOne({
        where: { userId: user.id, status: StaffStatus.ACTIVE }
      });
    }

    if (!staff) {
      throw new BadRequestException('Funcionário não encontrado ou inativo');
    }

    const business = await this.businessRepository.findOne({
      where: { id: staff.businessId }
    });

    if (!business) {
      throw new NotFoundException('Estabelecimento não encontrado');
    }

    // Generate JWT token
    const payload = { 
      sub: user.id, 
      email: user.email, 
      staffId: staff.id,
      businessId: staff.businessId,
      role: staff.role,
      permissions: staff.permissions
    };
    const token = this.jwtService.sign(payload);

    return {
      staff,
      business,
      token,
      permissions: staff.permissions
    };
  }

  private getDefaultPermissions(role: StaffRole): StaffPermission[] {
    switch (role) {
      case StaffRole.DRIVER:
        return [StaffPermission.VIEW_APPOINTMENTS, StaffPermission.TRANSPORT_ACCESS];
      case StaffRole.GROOMER:
        return [StaffPermission.VIEW_APPOINTMENTS, StaffPermission.MANAGE_APPOINTMENTS, StaffPermission.VIEW_CLIENTS];
      case StaffRole.VETERINARIAN:
        return [StaffPermission.VIEW_APPOINTMENTS, StaffPermission.MANAGE_APPOINTMENTS, StaffPermission.VIEW_CLIENTS, StaffPermission.MANAGE_CLIENTS];
      case StaffRole.RECEPTIONIST:
        return [StaffPermission.VIEW_APPOINTMENTS, StaffPermission.MANAGE_APPOINTMENTS, StaffPermission.VIEW_CLIENTS, StaffPermission.MANAGE_CLIENTS, StaffPermission.VIEW_SERVICES];
      case StaffRole.MANAGER:
        return Object.values(StaffPermission);
      default:
        return [];
    }
  }

  async validateStaff(staffId: string): Promise<Staff | null> {
    return this.staffRepository.findOne({
      where: { id: staffId, status: StaffStatus.ACTIVE }
    });
  }
} 