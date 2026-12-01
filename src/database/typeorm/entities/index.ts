export * from './user.entity';
export * from './role.entity';
export * from './category.entity';
export * from './transaction.entity';

const entities = [__dirname + '/*.entity{.ts,.js}'];
export default entities;
