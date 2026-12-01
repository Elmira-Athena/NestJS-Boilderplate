import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { TransactionType } from '@shared/enum/transaction-type.enum';
import { IsIsoDate } from '../date-validation.util';

export class FilterTransactionDto {
  @ApiPropertyOptional({ enum: TransactionType })
  @IsOptional()
  @IsEnum(TransactionType, { message: 'CAT-FIELD-0002' })
  type?: TransactionType;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'TXN-FIELD-0001' })
  categoryId?: string;

  @ApiPropertyOptional({ type: String, example: '2026-12-01' })
  @IsOptional()
  @IsIsoDate('TXN-FIELD-0005')
  from?: string;

  @ApiPropertyOptional({ type: String, example: '2026-12-31' })
  @IsOptional()
  @IsIsoDate('TXN-FIELD-0005')
  to?: string;

  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt({ message: 'TXN-FIELD-0006' })
  @Min(1, { message: 'TXN-FIELD-0006' })
  page = 1;

  @ApiPropertyOptional({ type: Number, default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt({ message: 'TXN-FIELD-0006' })
  @Min(1, { message: 'TXN-FIELD-0006' })
  @Max(100, { message: 'TXN-FIELD-0006' })
  limit = 20;
}
