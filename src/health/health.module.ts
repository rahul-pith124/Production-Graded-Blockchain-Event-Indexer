import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { InfrastructureModule } from 'src/infrastructure/infrastructure.module';

@Module({
    controllers: [HealthController],
    providers: [HealthService],
    imports: [InfrastructureModule],
})
export class HealthModule {}
