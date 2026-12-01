import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { TransactionType } from '@shared/enum/transaction-type.enum';

export class FilterCategoryDto {
  @ApiPropertyOptional({ enum: TransactionType })
  @IsOptional()
  @IsEnum(TransactionType, { message: 'CAT-FIELD-0002' })
  type?: TransactionType;
}
