import { Module } from '@nestjs/common';
import { RootController } from '../interfaces/http/root/root.controller';

@Module({
  controllers: [RootController],
})
export class RootModule {}
