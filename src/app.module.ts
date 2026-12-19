import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { envValidationSchema } from './config/env.validation';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';
import { BlockModule } from './block/block.module';
import { BlockchainModule } from './blockchain/blockchain.module';
import { TransactionModule } from './transaction/transaction.module';
import { EventLogModule } from './event-log/event-log.module';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            validationSchema: envValidationSchema,
        }),
        BullModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => ({
                connection: {
                    host: configService.getOrThrow<string>('REDIS_HOST'),
                    port: configService.getOrThrow<number>('REDIS_PORT'),
                },
            }),
        }),
        InfrastructureModule,
        BlockModule,
        DatabaseModule,
        HealthModule,
        BlockchainModule,
        TransactionModule,
        EventLogModule,
    ],
    controllers: [AppController],
    providers: [AppService],
})
export class AppModule {}
