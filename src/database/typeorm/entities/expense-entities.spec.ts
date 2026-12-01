/* eslint-disable @typescript-eslint/naming-convention */
import * as fs from 'fs';
import * as path from 'path';
import { TransactionType } from '@shared/enum/transaction-type.enum';
import { amountTransformer } from './transaction.entity';

// user.entity imports argon2, whose native binding is not built in every environment
jest.mock('argon2', () => ({}));

describe('Expense entities & i18n error keys', () => {
  it('defines TransactionType enum values', () => {
    expect(TransactionType.INCOME).toBe('income');
    expect(TransactionType.EXPENSE).toBe('expense');
  });

  it('converts bigint strings to numbers safely', () => {
    expect(amountTransformer.to(55000)).toBe(55000);
    expect(amountTransformer.from('15000000')).toBe(15000000);
    expect(amountTransformer.from(3250000)).toBe(3250000);
    expect(amountTransformer.from(null)).toBeNull();
  });

  it('declares all CAT-* and TXN-* error keys in both en and vi i18n files', () => {
    const expected: Record<string, number> = {
      'CAT-FIELD-0001': 104,
      'CAT-FIELD-0002': 104,
      'CAT-ID': 104,
      'CAT-0001': 115,
      'CAT-0002': 108,
      'CAT-0003': 109,
      'CAT-0004': 109,
      'TXN-FIELD-0001': 104,
      'TXN-FIELD-0002': 104,
      'TXN-FIELD-0003': 104,
      'TXN-FIELD-0004': 104,
      'TXN-FIELD-0005': 104,
      'TXN-FIELD-0006': 104,
      'TXN-ID': 104,
      'TXN-0001': 115,
    };
    for (const lang of ['en', 'vi']) {
      const file = path.resolve(__dirname, `../../../i18n/${lang}/errors.json`);
      const json = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const [key, code] of Object.entries(expected)) {
        expect(json[key]).toBeDefined();
        expect(json[key].error_code).toBe(code);
        expect(typeof json[key].message).toBe('string');
        expect(json[key].message.length).toBeGreaterThan(0);
      }
    }
  });
});
