import { Category } from '@database/typeorm/entities/category.entity';
import { Transaction } from '@database/typeorm/entities/transaction.entity';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { TransactionType } from '@shared/enum/transaction-type.enum';
import {
  Between,
  FindOperator,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { monthToDateRange, todayUtcIsoDate } from './date-validation.util';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { FilterTransactionDto } from './dto/filter-transaction.dto';
import { SummaryTransactionDto } from './dto/summary-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

export interface TransactionResponse {
  id: string;
  type: TransactionType;
  amount: number;
  note: string | null;
  occurredAt: string;
  categoryId: string;
  category: { id: string; name: string; type: TransactionType };
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedTransactionsResponse {
  data: TransactionResponse[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface TransactionSummaryResponse {
  totalIncome: number;
  totalExpense: number;
  balance: number;
  byCategory: Array<{
    categoryId: string;
    categoryName: string;
    type: TransactionType;
    total: number;
    count: number;
  }>;
}

const toResponse = (t: Transaction): TransactionResponse => ({
  id: t.id,
  type: t.type,
  amount: t.amount,
  note: t.note,
  occurredAt: t.occurredAt,
  categoryId: t.categoryId,
  category: { id: t.category.id, name: t.category.name, type: t.category.type },
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

@Injectable()
export class TransactionService {
  constructor(
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(Category)
    private categoryRepository: Repository<Category>,
  ) {}

  async create(
    userId: number,
    dto: CreateTransactionDto,
  ): Promise<TransactionResponse> {
    const category = await this.findOwnedCategory(userId, dto.categoryId);
    const saved = await this.transactionRepository.save(
      this.transactionRepository.create({
        userId,
        categoryId: category.id,
        type: category.type,
        amount: dto.amount,
        note: dto.note ?? null,
        occurredAt: dto.occurredAt ?? todayUtcIsoDate(),
      }),
    );
    return toResponse(Object.assign(saved, { category }));
  }

  async findAll(
    userId: number,
    filter: FilterTransactionDto,
  ): Promise<PaginatedTransactionsResponse> {
    const { page, limit } = filter;
    const { from, to } = this.resolveRange(filter);
    const [rows, total] = await this.transactionRepository.findAndCount({
      where: {
        userId,
        ...(filter.type && { type: filter.type }),
        ...(filter.categoryId && { categoryId: filter.categoryId }),
        ...this.dateWhere(from, to),
      },
      relations: { category: true },
      order: { occurredAt: 'DESC', createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      data: rows.map(toResponse),
      meta: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  async getSummary(
    userId: number,
    query: SummaryTransactionDto,
  ): Promise<TransactionSummaryResponse> {
    const { from, to } = this.resolveRange(query);
    const qb = this.transactionRepository
      .createQueryBuilder('t')
      .innerJoin('t.category', 'c')
      .select('c.id', 'categoryId')
      .addSelect('c.name', 'categoryName')
      .addSelect('t.type', 'type')
      .addSelect('SUM(t.amount)', 'total')
      .addSelect('COUNT(t.id)', 'count')
      .where('t.userId = :userId', { userId });
    if (from) qb.andWhere('t.occurredAt >= :from', { from });
    if (to) qb.andWhere('t.occurredAt <= :to', { to });
    const rows = await qb
      .groupBy('c.id')
      .addGroupBy('c.name')
      .addGroupBy('t.type')
      .getRawMany();

    // pg returns SUM/COUNT as strings
    const byCategory = rows
      .map((row) => ({
        categoryId: row.categoryId,
        categoryName: row.categoryName,
        type: row.type as TransactionType,
        total: Number(row.total),
        count: Number(row.count),
      }))
      .sort((a, b) => b.total - a.total);
    const sumOf = (type: TransactionType) =>
      byCategory
        .filter((row) => row.type === type)
        .reduce((sum, row) => sum + row.total, 0);
    const totalIncome = sumOf(TransactionType.INCOME);
    const totalExpense = sumOf(TransactionType.EXPENSE);
    return {
      totalIncome,
      totalExpense,
      balance: totalIncome - totalExpense,
      byCategory,
    };
  }

  async findOne(userId: number, id: string): Promise<TransactionResponse> {
    return toResponse(await this.findOwned(userId, id));
  }

  async update(
    userId: number,
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<TransactionResponse> {
    const transaction = await this.findOwned(userId, id);
    if (dto.categoryId && dto.categoryId !== transaction.categoryId) {
      const category = await this.findOwnedCategory(userId, dto.categoryId);
      // set the relation too, otherwise TypeORM keeps the stale loaded one
      Object.assign(transaction, {
        category,
        categoryId: category.id,
        type: category.type,
      });
    }
    if (dto.amount !== undefined) transaction.amount = dto.amount;
    if (dto.occurredAt !== undefined) transaction.occurredAt = dto.occurredAt;
    if (dto.note !== undefined) transaction.note = dto.note;
    return toResponse(await this.transactionRepository.save(transaction));
  }

  async remove(userId: number, id: string): Promise<void> {
    const { affected } = await this.transactionRepository.delete({
      id,
      userId,
    });
    if (!affected) throw new NotFoundException('TXN-0001');
  }

  private async findOwned(userId: number, id: string): Promise<Transaction> {
    const transaction = await this.transactionRepository.findOne({
      where: { id, userId },
      relations: { category: true },
    });
    if (!transaction) throw new NotFoundException('TXN-0001');
    return transaction;
  }

  private async findOwnedCategory(
    userId: number,
    id: string,
  ): Promise<Category> {
    const category = await this.categoryRepository.findOne({
      where: { id, userId },
    });
    if (!category) throw new NotFoundException('CAT-0001');
    return category;
  }

  private resolveRange(query: { month?: string; from?: string; to?: string }): {
    from?: string;
    to?: string;
  } {
    const { month, from, to } = query;
    if (month && (from || to)) throw new BadRequestException('TXN-FIELD-0005');
    if (month) return monthToDateRange(month);
    if (from && to && from > to)
      throw new BadRequestException('TXN-FIELD-0005');
    return { from, to };
  }

  private dateWhere(
    from?: string,
    to?: string,
  ): { occurredAt?: FindOperator<string> } {
    if (from && to) return { occurredAt: Between(from, to) };
    if (from) return { occurredAt: MoreThanOrEqual(from) };
    if (to) return { occurredAt: LessThanOrEqual(to) };
    return {};
  }
}
