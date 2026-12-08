import { Module } from '@nestjs/common';
import { AuthModule } from './modules/auth.module';
import { HealthModule } from './modules/health.module';
import { LeaderboardModule } from './modules/leaderboard.module';
import { LevelsModule } from './modules/levels.module';
import { ProgressModule } from './modules/progress.module';
import { RootModule } from './modules/root.module';

@Module({
  imports: [
    AuthModule,
    ProgressModule,
    LeaderboardModule,
    LevelsModule,
    HealthModule,
    RootModule,
  ],
})
export class AppModule {}
