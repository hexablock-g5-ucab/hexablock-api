import { Module } from '@nestjs/common';
import { PrismaService } from '../infrastructure/prisma/prisma.service';

/** One PrismaService (one connection pool) shared by the feature modules. */
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
