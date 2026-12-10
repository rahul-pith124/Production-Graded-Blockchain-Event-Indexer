import { Module } from '@nestjs/common';
import { BlockchainService } from './blockchain.service';
import { BlockchainController } from './blockchain.controller';
import { BlockModule } from 'src/block/block.module';

@Module({
  providers: [BlockchainService],
  controllers: [BlockchainController],
  imports: [BlockModule]
})
export class BlockchainModule {}
