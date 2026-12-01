import { Category } from '@database/typeorm/entities/category.entity';
import { Transaction } from '@database/typeorm/entities/transaction.entity';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { TransactionType } from '@shared/enum/transaction-type.enum';
import { Raw, Repository } from 'typeorm';
import { CreateCategoryDto } from './dto/create-category.dto';
import { FilterCategoryDto } from './dto/filter-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

export interface CategoryResponse {
  id: string;
  name: string;
  type: TransactionType;
  createdAt: Date;
  updatedAt: Date;
}

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

const toResponse = (c: Category): CategoryResponse => ({
  id: c.id,
  name: c.name,
  type: c.type,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

@Injectable()
export class CategoryService {
  constructor(
    @InjectRepository(Category)
    private categoryRepository: Repository<Category>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
  ) {}

  async create(
    userId: number,
    dto: CreateCategoryDto,
  ): Promise<CategoryResponse> {
    await this.assertNoDuplicate(userId, dto.name, dto.type);
    const category = this.categoryRepository.create({ userId, ...dto });
    return toResponse(await this.save(category));
  }

  async findAll(
    userId: number,
    filter: FilterCategoryDto,
  ): Promise<CategoryResponse[]> {
    const categories = await this.categoryRepository.find({
      where: { userId, ...(filter.type && { type: filter.type }) },
      order: { type: 'ASC', name: 'ASC' },
    });
    return categories.map(toResponse);
  }

  async findOne(userId: number, id: string): Promise<CategoryResponse> {
    return toResponse(await this.findOwned(userId, id));
  }

  async update(
    userId: number,
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<CategoryResponse> {
    const category = await this.findOwned(userId, id);
    const name = dto.name ?? category.name;
    const type = dto.type ?? category.type;

    if (type !== category.type && (await this.hasTransactions(userId, id))) {
      throw new ConflictException('CAT-0004');
    }
    await this.assertNoDuplicate(userId, name, type, id);

    return toResponse(await this.save(Object.assign(category, { name, type })));
  }

  async remove(userId: number, id: string): Promise<void> {
    await this.findOwned(userId, id);
    if (await this.hasTransactions(userId, id)) {
      throw new ConflictException('CAT-0003');
    }
    try {
      await this.categoryRepository.delete({ id, userId });
    } catch (error) {
      // a transaction was created between the check and the delete
      if (error?.code === PG_FOREIGN_KEY_VIOLATION) {
        throw new ConflictException('CAT-0003');
      }
      throw error;
    }
  }

  private async findOwned(userId: number, id: string): Promise<Category> {
    const category = await this.categoryRepository.findOne({
      where: { id, userId },
    });
    if (!category) throw new NotFoundException('CAT-0001');
    return category;
  }

  private hasTransactions(userId: number, categoryId: string) {
    return this.transactionRepository
      .count({ where: { categoryId, userId } })
      .then((count) => count > 0);
  }

  private async assertNoDuplicate(
    userId: number,
    name: string,
    type: TransactionType,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.categoryRepository.findOne({
      where: {
        userId,
        type,
        name: Raw((alias) => `LOWER(${alias}) = LOWER(:name)`, { name }),
      },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException('CAT-0002');
    }
  }

  private async save(category: Category): Promise<Category> {
    try {
      return await this.categoryRepository.save(category);
    } catch (error) {
      // lost a race against the unique index uq_categories_user_name_type
      if (error?.code === PG_UNIQUE_VIOLATION) {
        throw new ConflictException('CAT-0002');
      }
      throw error;
    }
  }
}
