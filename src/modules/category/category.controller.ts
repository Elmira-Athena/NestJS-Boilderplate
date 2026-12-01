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
import { CategoryResponse, CategoryService } from './category.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { FilterCategoryDto } from './dto/filter-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

const IdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new BadRequestException('CAT-ID'),
});

@ApiBearerAuth('token')
@UseGuards(AuthGuard)
@Controller('v1/categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    tags: ['category'],
    operationId: 'createCategory',
    summary: 'Create category',
  })
  @ApiResponse({ status: HttpStatus.CREATED })
  create(
    @CurrentUser('userId') userId: number,
    @Body() data: CreateCategoryDto,
  ): Promise<CategoryResponse> {
    return this.categoryService.create(userId, data);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    tags: ['category'],
    operationId: 'getCategories',
    summary: 'Get categories',
  })
  findMany(
    @CurrentUser('userId') userId: number,
    @Query() filter: FilterCategoryDto,
  ): Promise<CategoryResponse[]> {
    return this.categoryService.findAll(userId, filter);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    tags: ['category'],
    operationId: 'getCategory',
    summary: 'Get category by ID',
  })
  findOne(
    @CurrentUser('userId') userId: number,
    @Param('id', IdPipe) id: string,
  ): Promise<CategoryResponse> {
    return this.categoryService.findOne(userId, id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    tags: ['category'],
    operationId: 'updateCategory',
    summary: 'Update category',
  })
  update(
    @CurrentUser('userId') userId: number,
    @Param('id', IdPipe) id: string,
    @Body() data: UpdateCategoryDto,
  ): Promise<CategoryResponse> {
    return this.categoryService.update(userId, id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    tags: ['category'],
    operationId: 'deleteCategory',
    summary: 'Delete category',
  })
  remove(
    @CurrentUser('userId') userId: number,
    @Param('id', IdPipe) id: string,
  ): Promise<void> {
    return this.categoryService.remove(userId, id);
  }
}
