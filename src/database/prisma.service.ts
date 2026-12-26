import {
    Injectable,
    Logger,
    OnModuleDestroy,
    OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from 'src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

@Injectable()
export class PrismaService
    extends PrismaClient
    implements OnModuleInit, OnModuleDestroy
{
    private readonly logger = new Logger(PrismaService.name);

    constructor() {
        const adapter = new PrismaPg({
            connectionString: process.env.DATABASE_URL,
            max: 20,
            idleTimeoutMillis: 30_000,
        });

        super({ adapter });
    }

    async onModuleInit(): Promise<void> {
        await this.$connect();

        await this.$queryRaw`SELECT 1`;

        this.logger.log('Prisma PostgreSQL connection verified');
    }

    async onModuleDestroy(): Promise<void> {
        await this.$disconnect();
    }
}
