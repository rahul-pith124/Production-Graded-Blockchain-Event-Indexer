import {
    Injectable,
    Logger,
    OnModuleDestroy,
    OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { createClient, RedisClientType } from 'redis';

@Injectable()
export class InfrastructureService implements OnModuleInit, OnModuleDestroy {
    private readonly postgresPool: Pool;
    private readonly redisClient: RedisClientType;
    private readonly logger = new Logger(InfrastructureService.name);

    constructor(private readonly configService: ConfigService) {
        this.postgresPool = new Pool({
            host: this.configService.getOrThrow<string>('DATABASE_HOST'),
            port: this.configService.getOrThrow<number>('DATABASE_PORT'),
            database: this.configService.getOrThrow<string>('DATABASE_NAME'),
            user: this.configService.getOrThrow<string>('DATABASE_USER'),
            password:
                this.configService.getOrThrow<string>('DATABASE_PASSWORD'),
        });

        this.redisClient = createClient({
            socket: {
                host: this.configService.getOrThrow<string>('REDIS_HOST'),
                port: this.configService.getOrThrow<number>('REDIS_PORT'),
            },
        });
    }

    async onModuleInit(): Promise<void> {
        await this.postgresPool.query('SELECT 1');

        await this.redisClient.connect();
        await this.redisClient.ping();

        this.logger.log('PostgreSQL and Redis connections verified');
    }

    async checkDatabase(): Promise<boolean> {
        try {
            await this.postgresPool.query('SELECT 1');
            return true;
        } catch (error) {
            this.logger.error('PostgreSQL health check failed', error);
            return false;
        }
    }

    async checkRedis(): Promise<boolean> {
        try {
            await this.redisClient.ping();
            return true;
        } catch (error) {
            this.logger.error('Redis health check failed', error);
            return false;
        }
    }

    async onModuleDestroy(): Promise<void> {
        if (this.redisClient.isOpen) {
            await this.redisClient.quit();
        }

        await this.postgresPool.end();
    }
}
