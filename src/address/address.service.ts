import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Address } from './entities/address.entity';
import { CreateAddressDto } from './dto/create-address.dto';
import { User } from '../users/entities/user.entity';
import { GeoService } from '../geo/geo.service';

@Injectable()
export class AddressService {
  constructor(
    @InjectRepository(Address)
    private addressRepository: Repository<Address>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private geoService: GeoService,
  ) {}

  async create(
    userId: string,
    createAddressDto: CreateAddressDto,
  ): Promise<Address> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['addresses'],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isFirstAddress = !user.addresses || user.addresses.length === 0;
    const shouldBePrimary = isFirstAddress || createAddressDto.isPrimary;

    if (shouldBePrimary && user.addresses) {
      await this.addressRepository.update(
        { user: { id: userId }, isPrimary: true },
        { isPrimary: false },
      );
    }

    let latitude: number | undefined;
    let longitude: number | undefined;

    try {
      const fullAddress = `${createAddressDto.street}, ${createAddressDto.number}, ${createAddressDto.neighborhood}, ${createAddressDto.city}, ${createAddressDto.state}, ${createAddressDto.zipCode}`;

      const coords = await this.geoService.getCoordsFromAddress(fullAddress);

      latitude = coords.lat ? parseFloat(coords.lat) : undefined;
      longitude = coords.lon ? parseFloat(coords.lon) : undefined;
    } catch (error) {
      console.error('Erro ao geocodificar endereço:', error);
    }

    const address = this.addressRepository.create({
      ...createAddressDto,
      isPrimary: shouldBePrimary,
      latitude,
      longitude,
      user,
    });

    return this.addressRepository.save(address);
  }

  async findAll(userId: string): Promise<Address[]> {
    return this.addressRepository.find({
      where: { user: { id: userId } },
      order: { isPrimary: 'DESC', createdAt: 'DESC' },
    });
  }

  async findOne(userId: string, addressId: string): Promise<Address> {
    const address = await this.addressRepository.findOne({
      where: { id: addressId, user: { id: userId } },
    });

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    return address;
  }

  async update(
    userId: string,
    addressId: string,
    updateAddressDto: CreateAddressDto,
  ): Promise<Address> {
    const address = await this.addressRepository.findOne({
      where: { id: addressId, user: { id: userId } },
    });

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    if (updateAddressDto.isPrimary && !address.isPrimary) {
      await this.addressRepository.update(
        { user: { id: userId }, isPrimary: true },
        { isPrimary: false },
      );
    }

    const addressChanged =
      updateAddressDto.street !== address.street ||
      updateAddressDto.number !== address.number ||
      updateAddressDto.neighborhood !== address.neighborhood ||
      updateAddressDto.city !== address.city ||
      updateAddressDto.state !== address.state ||
      updateAddressDto.zipCode !== address.zipCode;

    if (addressChanged) {
      try {
        const fullAddress = `${updateAddressDto.street}, ${updateAddressDto.number}, ${updateAddressDto.neighborhood}, ${updateAddressDto.city}, ${updateAddressDto.state}, ${updateAddressDto.zipCode}`;

        const coords = await this.geoService.getCoordsFromAddress(fullAddress);

        updateAddressDto['latitude'] = coords.lat
          ? parseFloat(coords.lat)
          : undefined;
        updateAddressDto['longitude'] = coords.lon
          ? parseFloat(coords.lon)
          : undefined;
      } catch (error) {
        console.error('Erro ao geocodificar endereço:', error);
      }
    }

    Object.assign(address, updateAddressDto);
    return this.addressRepository.save(address);
  }

  async setPrimary(userId: string, addressId: string): Promise<void> {
    const address = await this.addressRepository.findOne({
      where: { id: addressId, user: { id: userId } },
    });

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    await this.addressRepository.update(
      { user: { id: userId }, isPrimary: true },
      { isPrimary: false },
    );

    await this.addressRepository.update({ id: addressId }, { isPrimary: true });
  }

  async remove(userId: string, addressId: string): Promise<void> {
    const address = await this.addressRepository.findOne({
      where: { id: addressId, user: { id: userId } },
    });

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    await this.addressRepository.remove(address);

    if (address.isPrimary) {
      const firstAddress = await this.addressRepository.findOne({
        where: { user: { id: userId } },
        order: { createdAt: 'ASC' },
      });

      if (firstAddress) {
        await this.addressRepository.update(
          { id: firstAddress.id },
          { isPrimary: true },
        );
      }
    }
  }
}
