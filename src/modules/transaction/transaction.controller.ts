import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from '@modules/auth/guard/auth.guard';
import { CurrentUser } from '@shared/decorator/user.decorator';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { FilterTransactionDto } from './dto/filter-transaction.dto';
import { SummaryTransactionDto } from './dto/summary-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import {
  PaginatedTransactionsResponse,
  TransactionResponse,
  TransactionService,
  TransactionSummaryResponse,
} from './transaction.service';

const IdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new BadRequestException('TXN-ID'),
});

@ApiBearerAuth('token')
@UseGuards(AuthGuard)
@Controller('v1/transactions')
export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    tags: ['transaction'],
    operationId: 'createTransaction',
    summary: 'Create transaction (type is derived from the category)',
  })
  @ApiResponse({ status: HttpStatus.CREATED })
  create(
    @CurrentUser('userId') userId: number,
    @Body() data: CreateTransactionDto,
  ): Promise<TransactionResponse> {
    return this.transactionService.create(userId, data);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    tags: ['transaction'],
    operationId: 'getTransactions',
    summary: 'Get transactions with filters and pagination',
  })
  findMany(
    @CurrentUser('userId') userId: number,
    @Query() filter: FilterTransactionDto,
  ): Promise<PaginatedTransactionsResponse> {
    return this.transactionService.findAll(userId, filter);
  }

  // must be declared before ':id' so ParseUUIDPipe does not swallow 'summary'
  @Get('summary')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    tags: ['transaction'],
    operationId: 'getTransactionSummary',
    summary: 'Get income, expense, balance and totals per category',
  })
  getSummary(
    @CurrentUser('userId') userId: number,
    @Query() query: SummaryTransactionDto,
  ): Promise<TransactionSummaryResponse> {
    return this.transactionService.getSummary(userId, query);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    tags: ['transaction'],
    operationId: 'getTransaction',
    summary: 'Get transaction by ID',
  })
  findOne(
    @CurrentUser('userId') userId: number,
    @Param('id', IdPipe) id: string,
  ): Promise<TransactionResponse> {
    return this.transactionService.findOne(userId, id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    tags: ['transaction'],
    operationId: 'updateTransaction',
    summary: 'Update transaction',
  })
  update(
    @CurrentUser('userId') userId: number,
    @Param('id', IdPipe) id: string,
    @Body() data: UpdateTransactionDto,
  ): Promise<TransactionResponse> {
    return this.transactionService.update(userId, id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    tags: ['transaction'],
    operationId: 'deleteTransaction',
    summary: 'Delete transaction',
  })
  remove(
    @CurrentUser('userId') userId: number,
    @Param('id', IdPipe) id: string,
  ): Promise<void> {
    return this.transactionService.remove(userId, id);
  }
}
