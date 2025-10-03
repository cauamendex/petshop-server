import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminNotice, AdminNoticeStatus, AdminNoticeAudience } from './entities/admin-notice.entity';
import { BusinessNotice } from './entities/business-notice.entity';
import { ClientNotice } from './entities/client-notice.entity';
import { Business } from '../businesses/entities/business.entity';
import { User } from '../users/entities/user.entity';
import { CreateAdminNoticeDto } from './dto/create-admin-notice.dto';
import { UpdateAdminNoticeDto } from './dto/update-admin-notice.dto';

@Injectable()
export class AdminNoticesService {
  constructor(
    @InjectRepository(AdminNotice)
    private adminNoticeRepository: Repository<AdminNotice>,
    @InjectRepository(BusinessNotice)
    private businessNoticeRepository: Repository<BusinessNotice>,
    @InjectRepository(ClientNotice)
    private clientNoticeRepository: Repository<ClientNotice>,
    @InjectRepository(Business)
    private businessRepository: Repository<Business>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  async create(createAdminNoticeDto: CreateAdminNoticeDto): Promise<AdminNotice> {
    const notice = this.adminNoticeRepository.create(createAdminNoticeDto);
    return this.adminNoticeRepository.save(notice);
  }

  async findAll(): Promise<AdminNotice[]> {
    return this.adminNoticeRepository.find({
      order: { createdAt: 'DESC' }
    });
  }

  async findOne(id: string): Promise<AdminNotice> {
    const notice = await this.adminNoticeRepository.findOne({ where: { id } });
    if (!notice) {
      throw new NotFoundException('Notificação não encontrada');
    }
    return notice;
  }

  async update(id: string, updateAdminNoticeDto: UpdateAdminNoticeDto): Promise<AdminNotice> {
    const notice = await this.findOne(id);
    
    // Só permite editar se for rascunho
    if (notice.status === AdminNoticeStatus.SENT) {
      throw new Error('Não é possível editar notificações já enviadas');
    }

    Object.assign(notice, updateAdminNoticeDto);
    return this.adminNoticeRepository.save(notice);
  }

  async remove(id: string): Promise<void> {
    const notice = await this.findOne(id);
    await this.adminNoticeRepository.remove(notice);
  }

  async sendNotice(id: string): Promise<AdminNotice> {
    const notice = await this.findOne(id);
    
    if (notice.status === AdminNoticeStatus.SENT) {
      throw new Error('Notificação já foi enviada');
    }

    // Buscar empresas ativas baseado no público alvo
    let businesses: Business[] = [];
    
    if (notice.audience === AdminNoticeAudience.BUSINESSES || notice.audience === AdminNoticeAudience.ALL_USERS) {
      businesses = await this.businessRepository.find({
        where: { isActive: true }
      });
    }

    // Criar registros BusinessNotice para cada empresa
    for (const business of businesses) {
      const existingBusinessNotice = await this.businessNoticeRepository.findOne({
        where: { businessId: business.id, noticeId: notice.id }
      });

      if (!existingBusinessNotice) {
        const businessNotice = this.businessNoticeRepository.create({
          businessId: business.id,
          noticeId: notice.id,
        });
        await this.businessNoticeRepository.save(businessNotice);
      }
    }

    // Buscar clientes ativos baseado no público alvo
    let clients: User[] = [];
    
    if (notice.audience === AdminNoticeAudience.CLIENTS || notice.audience === AdminNoticeAudience.ALL_USERS) {
      clients = await this.userRepository.find({
        // Assumindo que não há campo isActive em User, buscar todos
        // ou adicionar critério específico se existir
      });
    }

    // Criar registros ClientNotice para cada cliente
    for (const client of clients) {
      const existingClientNotice = await this.clientNoticeRepository.findOne({
        where: { clientId: client.id, noticeId: notice.id }
      });

      if (!existingClientNotice) {
        const clientNotice = this.clientNoticeRepository.create({
          clientId: client.id,
          noticeId: notice.id,
        });
        await this.clientNoticeRepository.save(clientNotice);
      }
    }

    // Atualizar status da notificação
    notice.status = AdminNoticeStatus.SENT;
    notice.sentAt = new Date();
    
    return this.adminNoticeRepository.save(notice);
  }

  async getBusinessNotices(businessId: string): Promise<BusinessNotice[]> {
    return this.businessNoticeRepository.find({
      where: { businessId },
      relations: ['notice'],
      order: { createdAt: 'DESC' }
    });
  }

  async getUnreadCount(businessId: string): Promise<number> {
    return this.businessNoticeRepository.count({
      where: { businessId, isRead: false }
    });
  }

  async markAsRead(businessId: string, noticeId: string): Promise<void> {
    const businessNotice = await this.businessNoticeRepository.findOne({
      where: { businessId, noticeId }
    });

    if (businessNotice && !businessNotice.isRead) {
      businessNotice.isRead = true;
      businessNotice.readAt = new Date();
      await this.businessNoticeRepository.save(businessNotice);
    }
  }

  // Métodos para clientes
  async getClientNotices(clientId: string): Promise<ClientNotice[]> {
    return this.clientNoticeRepository.find({
      where: { clientId },
      relations: ['notice'],
      order: { createdAt: 'DESC' }
    });
  }

  async getClientUnreadCount(clientId: string): Promise<number> {
    return this.clientNoticeRepository.count({
      where: { clientId, isRead: false }
    });
  }

  async markClientNoticeAsRead(clientId: string, clientNoticeId: string): Promise<void> {
    const clientNotice = await this.clientNoticeRepository.findOne({
      where: { id: clientNoticeId, clientId }
    });

    if (clientNotice && !clientNotice.isRead) {
      clientNotice.isRead = true;
      clientNotice.readAt = new Date();
      await this.clientNoticeRepository.save(clientNotice);
    }
  }
} 