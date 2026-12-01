import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsIsoDate } from '../date-validation.util';
import { MAX_AMOUNT } from './create-transaction.dto';

// null is rejected for required columns; only note may be cleared with null
export class UpdateTransactionDto {
  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID('all', { message: 'TXN-FIELD-0001' })
  categoryId?: string;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: MAX_AMOUNT })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt({ message: 'TXN-FIELD-0002' })
  @Min(1, { message: 'TXN-FIELD-0002' })
  @Max(MAX_AMOUNT, { message: 'TXN-FIELD-0002' })
  amount?: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString({ message: 'TXN-FIELD-0003' })
  @MaxLength(255, { message: 'TXN-FIELD-0003' })
  note?: string | null;

  @ApiPropertyOptional({ type: String, example: '2026-12-01' })
  @ValidateIf((_, value) => value !== undefined)
  @IsIsoDate('TXN-FIELD-0004')
  occurredAt?: string;
}
