import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { IsIsoDate, IsYearMonth } from '../date-validation.util';

export class SummaryTransactionDto {
  @ApiPropertyOptional({ type: String, example: '2026-12' })
  @IsOptional()
  @IsYearMonth('TXN-FIELD-0005')
  month?: string;

  @ApiPropertyOptional({ type: String, example: '2026-12-01' })
  @IsOptional()
  @IsIsoDate('TXN-FIELD-0005')
  from?: string;

  @ApiPropertyOptional({ type: String, example: '2026-12-31' })
  @IsOptional()
  @IsIsoDate('TXN-FIELD-0005')
  to?: string;
}
