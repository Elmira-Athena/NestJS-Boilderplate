import {
  BadRequestException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { TransactionType } from '@shared/enum/transaction-type.enum';
import {
  isValidIsoDate,
  isValidYearMonth,
  monthToDateRange,
  todayUtcIsoDate,
} from './date-validation.util';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { FilterTransactionDto } from './dto/filter-transaction.dto';
import { SummaryTransactionDto } from './dto/summary-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { TransactionService } from './transaction.service';

// user.entity imports argon2, whose native binding is not built in every environment
jest.mock('argon2', () => ({}));

// Same options as main.ts
const pipe = new ValidationPipe({
  whitelist: true,
  stopAtFirstError: true,
  transform: true,
});
const run = (value: object, metatype: any, type: 'body' | 'query' = 'body') =>
  pipe.transform(value, { type, metatype });
const rejectsWith = (promise: Promise<unknown>, key: string) =>
  expect(promise).rejects.toMatchObject({ response: { message: [key] } });

const CATEGORY_ID = '0b9d5c1e-8f55-4c0e-9f7e-3f1f6a2b7c10';
const OTHER_CATEGORY_ID = '5d2a4b6c-1e3f-4a5b-8c7d-9e0f1a2b3c4d';

describe('date-validation.util', () => {
  it('accepts only real calendar dates', () => {
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-1-01')).toBe(false);
    expect(isValidIsoDate('0000-01-01')).toBe(false);
    expect(isValidIsoDate(20261201)).toBe(false);
    expect(isValidIsoDate(null)).toBe(false);
  });

  it('accepts only YYYY-MM with a month from 01 to 12', () => {
    expect(isValidYearMonth('2026-12')).toBe(true);
    expect(isValidYearMonth('2026-13')).toBe(false);
    expect(isValidYearMonth('2026-00')).toBe(false);
    expect(isValidYearMonth('2026-1')).toBe(false);
    expect(isValidYearMonth(undefined)).toBe(false);
  });

  it('expands a month to its first and last day including leap years', () => {
    expect(monthToDateRange('2024-02')).toEqual({
      from: '2024-02-01',
      to: '2024-02-29',
    });
    expect(monthToDateRange('2026-02')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(monthToDateRange('2026-12')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('returns today as a UTC date', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T20:00:00Z'));
    expect(todayUtcIsoDate()).toBe('2026-12-01');
    jest.useRealTimers();
  });
});

describe('Transaction DTOs', () => {
  it('accepts a valid create body and strips type', async () => {
    const dto = await run(
      { categoryId: CATEGORY_ID, amount: 55000, type: 'income' },
      CreateTransactionDto,
    );
    expect(dto).toMatchObject({ categoryId: CATEGORY_ID, amount: 55000 });
    expect(dto).not.toHaveProperty('type');
    expect(
      await run(
        { categoryId: CATEGORY_ID, amount: 1, note: null },
        CreateTransactionDto,
      ),
    ).toMatchObject({ note: null });
    expect(
      await run(
        { categoryId: CATEGORY_ID, amount: 999_999_999_999 },
        CreateTransactionDto,
      ),
    ).toMatchObject({ amount: 999_999_999_999 });
  });

  it('rejects boundary and non-integer amounts with TXN-FIELD-0002', async () => {
    for (const amount of [0, -1, 10.5, 1_000_000_000_000, '100', null]) {
      await rejectsWith(
        run({ categoryId: CATEGORY_ID, amount }, CreateTransactionDto),
        'TXN-FIELD-0002',
      );
    }
    await rejectsWith(
      run({ categoryId: CATEGORY_ID }, CreateTransactionDto),
      'TXN-FIELD-0002',
    );
  });

  it('rejects missing or non-UUID categoryId with TXN-FIELD-0001', async () => {
    await rejectsWith(
      run({ amount: 1000 }, CreateTransactionDto),
      'TXN-FIELD-0001',
    );
    await rejectsWith(
      run({ categoryId: 'abc', amount: 1000 }, CreateTransactionDto),
      'TXN-FIELD-0001',
    );
  });

  it('rejects a long note and an impossible date', async () => {
    await rejectsWith(
      run(
        { categoryId: CATEGORY_ID, amount: 1, note: 'a'.repeat(256) },
        CreateTransactionDto,
      ),
      'TXN-FIELD-0003',
    );
    await rejectsWith(
      run(
        { categoryId: CATEGORY_ID, amount: 1, occurredAt: '2026-02-30' },
        CreateTransactionDto,
      ),
      'TXN-FIELD-0004',
    );
  });

  it('keeps note null on update but rejects null for required fields', async () => {
    expect(await run({}, UpdateTransactionDto)).toEqual({});
    expect(await run({ note: null }, UpdateTransactionDto)).toMatchObject({
      note: null,
    });
    await rejectsWith(
      run({ amount: null }, UpdateTransactionDto),
      'TXN-FIELD-0002',
    );
    await rejectsWith(
      run({ categoryId: null }, UpdateTransactionDto),
      'TXN-FIELD-0001',
    );
    await rejectsWith(
      run({ occurredAt: null }, UpdateTransactionDto),
      'TXN-FIELD-0004',
    );
    await rejectsWith(
      run({ occurredAt: '2026-02-30' }, UpdateTransactionDto),
      'TXN-FIELD-0004',
    );
  });

  it('coerces and bounds page and limit', async () => {
    expect(await run({}, FilterTransactionDto, 'query')).toMatchObject({
      page: 1,
      limit: 20,
    });
    expect(
      await run({ page: '2', limit: '50' }, FilterTransactionDto, 'query'),
    ).toMatchObject({ page: 2, limit: 50 });
    for (const query of [
      { page: '0' },
      { page: 'abc' },
      { limit: '0' },
      { limit: '101' },
    ]) {
      await rejectsWith(
        run(query, FilterTransactionDto, 'query'),
        'TXN-FIELD-0006',
      );
    }
  });

  it('validates filter and summary dates and month', async () => {
    await rejectsWith(
      run({ from: '2026-02-30' }, FilterTransactionDto, 'query'),
      'TXN-FIELD-0005',
    );
    await rejectsWith(
      run({ categoryId: 'abc' }, FilterTransactionDto, 'query'),
      'TXN-FIELD-0001',
    );
    await rejectsWith(
      run({ month: '2026-13' }, SummaryTransactionDto, 'query'),
      'TXN-FIELD-0005',
    );
    await rejectsWith(
      run({ to: '2026-13-01' }, SummaryTransactionDto, 'query'),
      'TXN-FIELD-0005',
    );
    expect(
      await run({ month: '2026-12' }, SummaryTransactionDto, 'query'),
    ).toMatchObject({ month: '2026-12' });
  });
});

describe('TransactionService', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const expenseCategory = {
    id: CATEGORY_ID,
    userId: 1,
    name: 'Ăn uống',
    type: TransactionType.EXPENSE,
  };
  const incomeCategory = {
    id: OTHER_CATEGORY_ID,
    userId: 1,
    name: 'Lương',
    type: TransactionType.INCOME,
  };
  const stored = () => ({
    id: 't1',
    userId: 1,
    categoryId: CATEGORY_ID,
    type: TransactionType.EXPENSE,
    amount: 55000,
    note: 'Cơm trưa',
    occurredAt: '2026-12-01',
    createdAt: now,
    updatedAt: now,
    category: { ...expenseCategory },
  });

  let txRepo: any;
  let categoryRepo: any;
  let qb: any;
  let service: TransactionService;

  beforeEach(() => {
    qb = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    };
    txRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
      create: jest.fn((v) => ({ ...v })),
      save: jest.fn(async (v) => ({
        id: 't1',
        createdAt: now,
        updatedAt: now,
        ...v,
      })),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn(() => qb),
    };
    categoryRepo = { findOne: jest.fn().mockResolvedValue(null) };
    service = new TransactionService(txRepo, categoryRepo);
  });

  describe('create', () => {
    it('derives type from the category and defaults the date to today (UTC)', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-01T20:00:00Z'));
      categoryRepo.findOne.mockResolvedValue(expenseCategory);
      const result = await service.create(1, {
        categoryId: CATEGORY_ID,
        amount: 55000,
      });
      jest.useRealTimers();
      expect(categoryRepo.findOne).toHaveBeenCalledWith({
        where: { id: CATEGORY_ID, userId: 1 },
      });
      expect(txRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 1,
          type: 'expense',
          amount: 55000,
          note: null,
          occurredAt: '2026-12-01',
        }),
      );
      expect(result).toMatchObject({
        id: 't1',
        type: 'expense',
        amount: 55000,
        categoryId: CATEGORY_ID,
        category: { id: CATEGORY_ID, name: 'Ăn uống', type: 'expense' },
      });
      expect(result).not.toHaveProperty('userId');
      expect(result).not.toHaveProperty('user');
    });

    it('throws CAT-0001 for a category of another user or unknown', async () => {
      await expect(
        service.create(1, { categoryId: CATEGORY_ID, amount: 1 }),
      ).rejects.toThrow(new NotFoundException('CAT-0001'));
      expect(txRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('filters by user, orders and returns pagination meta', async () => {
      txRepo.findAndCount.mockResolvedValue([[stored()], 45]);
      const result = await service.findAll(1, {
        type: TransactionType.EXPENSE,
        categoryId: CATEGORY_ID,
        from: '2026-12-01',
        to: '2026-12-31',
        page: 2,
        limit: 20,
      });
      const args = txRepo.findAndCount.mock.calls[0][0];
      expect(args.where).toMatchObject({
        userId: 1,
        type: 'expense',
        categoryId: CATEGORY_ID,
      });
      expect(args.where.occurredAt.type).toBe('between');
      expect(args.where.occurredAt.value).toEqual(['2026-12-01', '2026-12-31']);
      expect(args.order).toEqual({ occurredAt: 'DESC', createdAt: 'DESC' });
      expect(args.relations).toEqual({ category: true });
      expect(args.skip).toBe(20);
      expect(args.take).toBe(20);
      expect(result.meta).toEqual({
        page: 2,
        limit: 20,
        total: 45,
        totalPages: 3,
      });
      expect(result.data[0]).toMatchObject({ id: 't1', amount: 55000 });
    });

    it('supports open-ended date ranges and no filters', async () => {
      await service.findAll(1, { from: '2026-12-01', page: 1, limit: 20 });
      expect(txRepo.findAndCount.mock.calls[0][0].where.occurredAt.type).toBe(
        'moreThanOrEqual',
      );
      await service.findAll(1, { to: '2026-12-31', page: 1, limit: 20 });
      expect(txRepo.findAndCount.mock.calls[1][0].where.occurredAt.type).toBe(
        'lessThanOrEqual',
      );
      await service.findAll(1, { page: 1, limit: 20 });
      expect(txRepo.findAndCount.mock.calls[2][0].where).toEqual({ userId: 1 });
    });

    it('returns totalPages 0 when empty', async () => {
      const result = await service.findAll(1, { page: 1, limit: 20 });
      expect(result.meta).toEqual({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
    });

    it('rejects from > to with TXN-FIELD-0005', async () => {
      await expect(
        service.findAll(1, {
          from: '2026-12-31',
          to: '2026-12-01',
          page: 1,
          limit: 20,
        }),
      ).rejects.toThrow(new BadRequestException('TXN-FIELD-0005'));
    });
  });

  describe('getSummary', () => {
    it('aggregates in SQL, converts strings to numbers and sorts by total DESC', async () => {
      qb.getRawMany.mockResolvedValue([
        {
          categoryId: 'c-food',
          categoryName: 'Ăn uống',
          type: 'expense',
          total: '2000000',
          count: '28',
        },
        {
          categoryId: 'c-salary',
          categoryName: 'Lương',
          type: 'income',
          total: '15000000',
          count: '1',
        },
        {
          categoryId: 'c-rent',
          categoryName: 'Thuê nhà',
          type: 'expense',
          total: '1250000',
          count: '1',
        },
      ]);
      const result = await service.getSummary(1, {});
      expect(result).toEqual({
        totalIncome: 15000000,
        totalExpense: 3250000,
        balance: 11750000,
        byCategory: [
          {
            categoryId: 'c-salary',
            categoryName: 'Lương',
            type: 'income',
            total: 15000000,
            count: 1,
          },
          {
            categoryId: 'c-food',
            categoryName: 'Ăn uống',
            type: 'expense',
            total: 2000000,
            count: 28,
          },
          {
            categoryId: 'c-rent',
            categoryName: 'Thuê nhà',
            type: 'expense',
            total: 1250000,
            count: 1,
          },
        ],
      });
      expect(qb.where).toHaveBeenCalledWith('t.userId = :userId', {
        userId: 1,
      });
    });

    it('expands month into an inclusive date range', async () => {
      await service.getSummary(1, { month: '2024-02' });
      expect(qb.andWhere).toHaveBeenCalledWith('t.occurredAt >= :from', {
        from: '2024-02-01',
      });
      expect(qb.andWhere).toHaveBeenCalledWith('t.occurredAt <= :to', {
        to: '2024-02-29',
      });
    });

    it('returns zeros and an empty list when there are no transactions', async () => {
      expect(await service.getSummary(1, {})).toEqual({
        totalIncome: 0,
        totalExpense: 0,
        balance: 0,
        byCategory: [],
      });
      expect(qb.andWhere).not.toHaveBeenCalled();
    });

    it('returns a negative balance when expenses exceed income', async () => {
      qb.getRawMany.mockResolvedValue([
        {
          categoryId: 'c-food',
          categoryName: 'Ăn uống',
          type: 'expense',
          total: '500000',
          count: '3',
        },
      ]);
      expect(await service.getSummary(1, {})).toMatchObject({
        totalIncome: 0,
        totalExpense: 500000,
        balance: -500000,
      });
    });

    it('rejects month combined with from/to and from > to', async () => {
      await expect(
        service.getSummary(1, { month: '2026-12', from: '2026-12-01' }),
      ).rejects.toThrow(new BadRequestException('TXN-FIELD-0005'));
      await expect(
        service.getSummary(1, { month: '2026-12', to: '2026-12-31' }),
      ).rejects.toThrow(new BadRequestException('TXN-FIELD-0005'));
      await expect(
        service.getSummary(1, { from: '2026-12-31', to: '2026-12-01' }),
      ).rejects.toThrow(new BadRequestException('TXN-FIELD-0005'));
    });
  });

  describe('findOne', () => {
    it('returns an owned transaction', async () => {
      txRepo.findOne.mockResolvedValue(stored());
      expect(await service.findOne(1, 't1')).toMatchObject({ id: 't1' });
      expect(txRepo.findOne).toHaveBeenCalledWith({
        where: { id: 't1', userId: 1 },
        relations: { category: true },
      });
    });

    it('throws TXN-0001 when missing or owned by someone else', async () => {
      await expect(service.findOne(2, 't1')).rejects.toThrow(
        new NotFoundException('TXN-0001'),
      );
    });
  });

  describe('update', () => {
    it('refreshes type when the category changes', async () => {
      txRepo.findOne.mockResolvedValue(stored());
      categoryRepo.findOne.mockResolvedValue(incomeCategory);
      const result = await service.update(1, 't1', {
        categoryId: OTHER_CATEGORY_ID,
      });
      expect(categoryRepo.findOne).toHaveBeenCalledWith({
        where: { id: OTHER_CATEGORY_ID, userId: 1 },
      });
      expect(txRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          categoryId: OTHER_CATEGORY_ID,
          type: 'income',
          category: expect.objectContaining({ id: OTHER_CATEGORY_ID }),
        }),
      );
      expect(result).toMatchObject({
        type: 'income',
        categoryId: OTHER_CATEGORY_ID,
        category: { id: OTHER_CATEGORY_ID, name: 'Lương', type: 'income' },
      });
    });

    it('throws CAT-0001 when the new category belongs to another user', async () => {
      txRepo.findOne.mockResolvedValue(stored());
      await expect(
        service.update(1, 't1', { categoryId: OTHER_CATEGORY_ID }),
      ).rejects.toThrow(new NotFoundException('CAT-0001'));
      expect(txRepo.save).not.toHaveBeenCalled();
    });

    it('does not look up the category when it is unchanged', async () => {
      txRepo.findOne.mockResolvedValue(stored());
      await service.update(1, 't1', { categoryId: CATEGORY_ID, amount: 70000 });
      expect(categoryRepo.findOne).not.toHaveBeenCalled();
      expect(txRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 70000 }),
      );
    });

    it('clears the note with null and keeps it when omitted', async () => {
      txRepo.findOne.mockResolvedValue(stored());
      expect(await service.update(1, 't1', { note: null })).toMatchObject({
        note: null,
      });
      txRepo.findOne.mockResolvedValue(stored());
      expect(await service.update(1, 't1', { amount: 1 })).toMatchObject({
        note: 'Cơm trưa',
      });
    });

    it('throws TXN-0001 when missing or owned by someone else', async () => {
      await expect(service.update(2, 't1', { amount: 1 })).rejects.toThrow(
        new NotFoundException('TXN-0001'),
      );
    });
  });

  describe('remove', () => {
    it('deletes an owned transaction', async () => {
      await service.remove(1, 't1');
      expect(txRepo.delete).toHaveBeenCalledWith({ id: 't1', userId: 1 });
    });

    it('throws TXN-0001 when nothing was deleted', async () => {
      txRepo.delete.mockResolvedValue({ affected: 0 });
      await expect(service.remove(2, 't1')).rejects.toThrow(
        new NotFoundException('TXN-0001'),
      );
    });
  });
});
