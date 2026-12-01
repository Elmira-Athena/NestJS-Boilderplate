import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuthGuard } from '@modules/auth/guard/auth.guard';
import { TransactionController } from './transaction.controller';
import { TransactionService } from './transaction.service';

// user.entity imports argon2, whose native binding is not built in every environment
jest.mock('argon2', () => ({}));

describe('TransactionController routes', () => {
  let app: INestApplication;
  let url: string;
  const service = {
    getSummary: jest.fn().mockResolvedValue({ totalIncome: 0 }),
    findOne: jest.fn().mockResolvedValue({ id: 'x' }),
  };
  const fakeGuard: CanActivate = {
    canActivate: (context: ExecutionContext) => {
      context.switchToHttp().getRequest().user = { userId: 7 };
      return true;
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [TransactionController],
      providers: [{ provide: TransactionService, useValue: service }],
    })
      .overrideGuard(AuthGuard)
      .useValue(fakeGuard)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('/api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        stopAtFirstError: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });

  afterAll(() => app.close());

  it('routes /summary to getSummary instead of /:id', async () => {
    const response = await fetch(
      `${url}/api/v1/transactions/summary?month=2026-12`,
    );
    expect(response.status).toBe(200);
    expect(service.getSummary).toHaveBeenCalledWith(7, { month: '2026-12' });
    expect(service.findOne).not.toHaveBeenCalled();
  });

  it('rejects a non-UUID id with 400', async () => {
    const response = await fetch(`${url}/api/v1/transactions/not-a-uuid`);
    expect(response.status).toBe(400);
    expect(service.findOne).not.toHaveBeenCalled();
  });
});
