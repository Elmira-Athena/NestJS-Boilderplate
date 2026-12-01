import { ConflictException, NotFoundException } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { TransactionType } from '@shared/enum/transaction-type.enum';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { FilterCategoryDto } from './dto/filter-category.dto';
import { CategoryService } from './category.service';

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

describe('Category DTOs', () => {
  it('trims name and strips unknown fields', async () => {
    const dto = await run(
      { name: '  Ăn uống  ', type: 'expense', userId: 99 },
      CreateCategoryDto,
    );
    expect(dto.name).toBe('Ăn uống');
    expect(dto).not.toHaveProperty('userId');
  });

  it('rejects whitespace-only and too long names with CAT-FIELD-0001', async () => {
    for (const name of ['   ', '', 'a'.repeat(101)]) {
      await expect(
        run({ name, type: 'expense' }, CreateCategoryDto),
      ).rejects.toMatchObject({ response: { message: ['CAT-FIELD-0001'] } });
    }
  });

  it('rejects invalid type with CAT-FIELD-0002', async () => {
    await expect(
      run({ name: 'Ăn uống', type: 'other' }, CreateCategoryDto),
    ).rejects.toMatchObject({ response: { message: ['CAT-FIELD-0002'] } });
    await expect(
      run({ type: 'other' }, UpdateCategoryDto),
    ).rejects.toMatchObject({ response: { message: ['CAT-FIELD-0002'] } });
    await expect(
      run({ type: 'other' }, FilterCategoryDto, 'query'),
    ).rejects.toMatchObject({ response: { message: ['CAT-FIELD-0002'] } });
  });

  it('accepts partial update and trims name', async () => {
    expect(await run({ name: ' Lương ' }, UpdateCategoryDto)).toMatchObject({
      name: 'Lương',
    });
    expect(await run({}, UpdateCategoryDto)).toEqual({});
    await expect(run({ name: '   ' }, UpdateCategoryDto)).rejects.toMatchObject(
      { response: { message: ['CAT-FIELD-0001'] } },
    );
  });
});

describe('CategoryService', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const mine = {
    id: 'c1',
    userId: 1,
    name: 'Ăn uống',
    type: TransactionType.EXPENSE,
    createdAt: now,
    updatedAt: now,
  };
  let categoryRepo: any;
  let txRepo: any;
  let service: CategoryService;

  beforeEach(() => {
    categoryRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((v) => ({ ...v })),
      save: jest.fn(async (v) => ({
        id: 'c1',
        createdAt: now,
        updatedAt: now,
        ...v,
      })),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    txRepo = { count: jest.fn().mockResolvedValue(0) };
    service = new CategoryService(categoryRepo, txRepo);
  });

  // findOne is used both for ownership (where.id) and duplicate lookup (where.name)
  const stubExisting = (owned: any, duplicate: any = null) =>
    categoryRepo.findOne.mockImplementation(async ({ where }) =>
      where.id ? owned : duplicate,
    );

  describe('create', () => {
    it('saves and returns a response without userId', async () => {
      const result = await service.create(1, {
        name: 'Ăn uống',
        type: TransactionType.EXPENSE,
      });
      expect(categoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 1, name: 'Ăn uống' }),
      );
      expect(result).toEqual({
        id: 'c1',
        name: 'Ăn uống',
        type: 'expense',
        createdAt: now,
        updatedAt: now,
      });
      expect(result).not.toHaveProperty('userId');
    });

    it('rejects a case-insensitive duplicate in the same type', async () => {
      categoryRepo.findOne.mockResolvedValue({ ...mine, name: 'ăn uống' });
      await expect(
        service.create(1, { name: 'Ăn Uống', type: TransactionType.EXPENSE }),
      ).rejects.toThrow(new ConflictException('CAT-0002'));
      expect(categoryRepo.save).not.toHaveBeenCalled();
    });

    it('scopes the duplicate lookup to user and type', async () => {
      await service.create(1, { name: 'Khác', type: TransactionType.INCOME });
      expect(categoryRepo.findOne).toHaveBeenCalledWith({
        where: expect.objectContaining({ userId: 1, type: 'income' }),
      });
    });

    it('maps a Postgres unique violation (race) to CAT-0002', async () => {
      categoryRepo.save.mockRejectedValue({ code: '23505' });
      await expect(
        service.create(1, { name: 'Ăn uống', type: TransactionType.EXPENSE }),
      ).rejects.toThrow(new ConflictException('CAT-0002'));
    });
  });

  describe('findAll', () => {
    it('filters by user and optional type, ordered by type then name', async () => {
      categoryRepo.find.mockResolvedValue([mine]);
      const result = await service.findAll(1, {
        type: TransactionType.EXPENSE,
      });
      expect(categoryRepo.find).toHaveBeenCalledWith({
        where: { userId: 1, type: 'expense' },
        order: { type: 'ASC', name: 'ASC' },
      });
      expect(result).toHaveLength(1);
      await service.findAll(1, {});
      expect(categoryRepo.find).toHaveBeenLastCalledWith({
        where: { userId: 1 },
        order: { type: 'ASC', name: 'ASC' },
      });
    });
  });

  describe('findOne', () => {
    it('returns the owned category', async () => {
      categoryRepo.findOne.mockResolvedValue(mine);
      expect(await service.findOne(1, 'c1')).toMatchObject({ id: 'c1' });
      expect(categoryRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'c1', userId: 1 },
      });
    });

    it('throws CAT-0001 when missing or owned by someone else', async () => {
      await expect(service.findOne(2, 'c1')).rejects.toThrow(
        new NotFoundException('CAT-0001'),
      );
    });
  });

  describe('update', () => {
    it('renames when there is no duplicate', async () => {
      stubExisting({ ...mine });
      const result = await service.update(1, 'c1', { name: 'Đi chợ' });
      expect(result.name).toBe('Đi chợ');
    });

    it('rejects renaming to another category name with CAT-0002', async () => {
      stubExisting({ ...mine }, { ...mine, id: 'c2', name: 'Đi chợ' });
      await expect(service.update(1, 'c1', { name: 'Đi chợ' })).rejects.toThrow(
        new ConflictException('CAT-0002'),
      );
    });

    it('allows keeping the same name (the duplicate is itself)', async () => {
      stubExisting({ ...mine }, { ...mine });
      await expect(
        service.update(1, 'c1', { name: 'ĂN UỐNG' }),
      ).resolves.toBeDefined();
    });

    it('allows changing type when the category has no transactions', async () => {
      stubExisting({ ...mine });
      const result = await service.update(1, 'c1', {
        type: TransactionType.INCOME,
      });
      expect(result.type).toBe('income');
    });

    it('rejects changing type when transactions exist with CAT-0004', async () => {
      stubExisting({ ...mine });
      txRepo.count.mockResolvedValue(3);
      await expect(
        service.update(1, 'c1', { type: TransactionType.INCOME }),
      ).rejects.toThrow(new ConflictException('CAT-0004'));
      expect(categoryRepo.save).not.toHaveBeenCalled();
    });

    it('allows sending the unchanged type even when transactions exist', async () => {
      stubExisting({ ...mine });
      txRepo.count.mockResolvedValue(3);
      await expect(
        service.update(1, 'c1', { type: TransactionType.EXPENSE }),
      ).resolves.toBeDefined();
    });

    it('throws CAT-0001 for a category of another user', async () => {
      await expect(service.update(2, 'c1', { name: 'x' })).rejects.toThrow(
        new NotFoundException('CAT-0001'),
      );
    });
  });

  describe('remove', () => {
    it('deletes an unused category', async () => {
      categoryRepo.findOne.mockResolvedValue(mine);
      await service.remove(1, 'c1');
      expect(categoryRepo.delete).toHaveBeenCalledWith({ id: 'c1', userId: 1 });
    });

    it('throws CAT-0001 when missing or owned by someone else', async () => {
      await expect(service.remove(2, 'c1')).rejects.toThrow(
        new NotFoundException('CAT-0001'),
      );
    });

    it('throws CAT-0003 when transactions exist', async () => {
      categoryRepo.findOne.mockResolvedValue(mine);
      txRepo.count.mockResolvedValue(1);
      await expect(service.remove(1, 'c1')).rejects.toThrow(
        new ConflictException('CAT-0003'),
      );
      expect(categoryRepo.delete).not.toHaveBeenCalled();
    });

    it('maps a Postgres foreign key violation to CAT-0003', async () => {
      categoryRepo.findOne.mockResolvedValue(mine);
      categoryRepo.delete.mockRejectedValue({ code: '23503' });
      await expect(service.remove(1, 'c1')).rejects.toThrow(
        new ConflictException('CAT-0003'),
      );
    });
  });
});
