import { Module } from '@nestjs/common';
import { BlockModule } from 'src/block/block.module';
import { BlockchainController } from './blockchain.controller';
import { BlockchainService } from './blockchain.service';

@Module({
    providers: [BlockchainService],
    controllers: [BlockchainController],
    imports: [BlockModule],
})
export class BlockchainModule {}
