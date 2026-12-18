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
    async indexLatestBlock(): Promise<string> {
        const blockDetails = await this.blockchainService.indexLatestBlock();
        return stringify(blockDetails);
    }

    @Get('checkpoint')
    async getCheckpointStatus() {
        return this.blockchainService.getCheckpointStatus();
    }
}
