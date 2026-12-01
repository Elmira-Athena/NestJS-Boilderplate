import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsIsoDate } from '../date-validation.util';

export const MAX_AMOUNT = 999_999_999_999;

export class CreateTransactionDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID('all', { message: 'TXN-FIELD-0001' })
  categoryId: string;

  @ApiProperty({
    type: Number,
    example: 55000,
    minimum: 1,
    maximum: MAX_AMOUNT,
  })
  @IsInt({ message: 'TXN-FIELD-0002' })
  @Min(1, { message: 'TXN-FIELD-0002' })
  @Max(MAX_AMOUNT, { message: 'TXN-FIELD-0002' })
  amount: number;

  @ApiPropertyOptional({ type: String, example: 'Cơm trưa', nullable: true })
  @IsOptional()
  @IsString({ message: 'TXN-FIELD-0003' })
  @MaxLength(255, { message: 'TXN-FIELD-0003' })
  note?: string | null;

  @ApiPropertyOptional({ type: String, example: '2026-12-01' })
  @IsOptional()
  @IsIsoDate('TXN-FIELD-0004')
  occurredAt?: string;
}
