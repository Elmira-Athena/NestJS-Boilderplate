import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { TransactionType } from '@shared/enum/transaction-type.enum';

export class UpdateCategoryDto {
  @ApiPropertyOptional({ type: String, example: 'Đi chợ' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'CAT-FIELD-0001' })
  @Length(1, 100, { message: 'CAT-FIELD-0001' })
  name?: string;

  @ApiPropertyOptional({ enum: TransactionType })
  @IsOptional()
  @IsEnum(TransactionType, { message: 'CAT-FIELD-0002' })
  type?: TransactionType;
}
