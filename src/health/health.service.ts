import { Injectable } from '@nestjs/common';
import { InfrastructureService } from '../infrastructure/infrastructure.service';

@Injectable()
export class HealthService {
    constructor(
        private readonly infrastructureService: InfrastructureService,
    ) {}

    async getHealth() {
        const [database, redis] = await Promise.all([
            this.infrastructureService.checkDatabase(),
            this.infrastructureService.checkRedis(),
        ]);

        const isHealthy = database && redis;

        return {
            status: isHealthy ? 'ok' : 'error',
            database: database ? 'up' : 'down',
            redis: redis ? 'up' : 'down',
        };
    }
}
