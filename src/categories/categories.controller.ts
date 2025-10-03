import { Controller, Get } from '@nestjs/common';
import { ServiceCategory, SERVICE_CATEGORY_LABELS } from '../common/enums/service-category.enum';

interface CategoryWithIcon {
  id: ServiceCategory;
  name: string;
  value: ServiceCategory;
  icon: string;
  color: string;
}

@Controller('categories')
export class CategoriesController {
  @Get()
  findAll(): CategoryWithIcon[] {
    const categoryIcons: Record<ServiceCategory, { icon: string; color: string }> = {
      [ServiceCategory.BANHO]: { icon: 'Droplets', color: '#3b82f6' }, // Blue
      [ServiceCategory.TOSA]: { icon: 'Scissors', color: '#ef4444' }, // Red
      [ServiceCategory.CONSULTAS]: { icon: 'Stethoscope', color: '#10b981' }, // Green
      [ServiceCategory.EXAMES]: { icon: 'Search', color: '#6366f1' }, // Indigo
      [ServiceCategory.VACINAÇÃO]: { icon: 'Syringe', color: '#06b6d4' }, // Cyan
      [ServiceCategory.CIRURGIA]: { icon: 'BriefcaseMedical', color: '#ec4899' }, // Pink
      [ServiceCategory.HOTELARIA]: { icon: 'Home', color: '#8b5cf6' }, // Purple
      [ServiceCategory.PASSEIO]: { icon: 'Dog', color: '#f59e0b' }, // Orange
      [ServiceCategory.TAXI_PET]: { icon: 'Car', color: '#84cc16' }, // Lime
      [ServiceCategory.ADESTRAMENTO]: { icon: 'Sparkles', color: '#f97316' }, // Orange
      [ServiceCategory.CRECHE]: { icon: 'Sparkles', color: '#f97316' }, // Orange
      [ServiceCategory.BANHO_TOSA]: { icon: 'Sparkles', color: '#f97316' }, // Orange
      [ServiceCategory.OUTROS]: { icon: 'Sparkles', color: '#f97316' }, // Orange
    };

    return Object.values(ServiceCategory).map(category => ({
      id: category,
      name: SERVICE_CATEGORY_LABELS[category],
      value: category,
      icon: categoryIcons[category].icon,
      color: categoryIcons[category].color
    }));
  }
} 