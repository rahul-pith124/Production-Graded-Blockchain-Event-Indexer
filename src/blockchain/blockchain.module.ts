import { Module } from '@nestjs/common';
import { BlockchainService } from './blockchain.service';
import { BlockchainController } from './blockchain.controller';
import { BlockModule } from 'src/block/block.module';
import { BullModule } from '@nestjs/bullmq';
import { BLOCK_INDEXING_QUEUE } from 'src/common/constant.global';
import { BlockIndexingProcessor } from './block-indexing.processor';

@Module({
    providers: [BlockchainService, BlockIndexingProcessor],
    controllers: [BlockchainController],
    imports: [
        BlockModule,
        BullModule.registerQueue({ name: BLOCK_INDEXING_QUEUE }),
    ],
})
export class BlockchainModule {}
