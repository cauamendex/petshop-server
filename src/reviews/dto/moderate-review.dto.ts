import { IsBoolean, IsNotEmpty } from 'class-validator';

export class ModerateReviewDto {
  @IsBoolean()
  @IsNotEmpty()
  accepted: boolean; // true = accept report (remove review), false = reject report (keep review)
} 