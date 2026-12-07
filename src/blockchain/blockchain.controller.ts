import { Controller, Get, Header } from '@nestjs/common';
import { stringify } from 'viem';
import { BlockchainService } from './blockchain.service';

@Controller('blockchain')
export class BlockchainController {
  constructor(private readonly blockchainService: BlockchainService) {}

  @Get('latest-block')
  async getLatestBlock() {
    const blockNumber = await this.blockchainService.getLatestBlock();

    return {
      blockNumber: blockNumber.toString(),
    };
  }

  @Get('latest-block-details')
  @Header('Content-Type', 'application/json')
  async getLatestBlockDetails(): Promise<string> {
    const blockDetails = await this.blockchainService.getLatestBlockDetails();
    return stringify(blockDetails);
  }
}
