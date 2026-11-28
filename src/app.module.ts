import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth.module';
import { HealthModule } from './modules/health.module';
import { LeaderboardModule } from './modules/leaderboard.module';
import { LevelsModule } from './modules/levels.module';
import { ProgressModule } from './modules/progress.module';

@Module({
  imports: [
    AuthModule,
    ProgressModule,
    LeaderboardModule,
    LevelsModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
