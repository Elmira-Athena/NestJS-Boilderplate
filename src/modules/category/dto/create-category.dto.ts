import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsString, Length } from 'class-validator';
import { TransactionType } from '@shared/enum/transaction-type.enum';

export class CreateCategoryDto {
  @ApiProperty({ type: String, example: 'Ăn uống' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'CAT-FIELD-0001' })
  @Length(1, 100, { message: 'CAT-FIELD-0001' })
  name: string;

  @ApiProperty({ enum: TransactionType, example: TransactionType.EXPENSE })
  @IsEnum(TransactionType, { message: 'CAT-FIELD-0002' })
  type: TransactionType;
}
