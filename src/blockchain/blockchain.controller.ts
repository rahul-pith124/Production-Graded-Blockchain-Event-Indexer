import { Controller, Get, Header, Query } from '@nestjs/common';
import { stringify } from 'viem';
import { ChainIdQueryDto } from '../common/dto/pagination-query.dto';
import { BlockchainService } from './blockchain.service';

@Controller('blockchain')
export class BlockchainController {
    constructor(private readonly blockchainService: BlockchainService) {}

    @Get('chains')
    getConfiguredChains() {
        return this.blockchainService.getConfiguredChains();
    }

    @Get('latest-block')
    async getLatestBlock(@Query() query?: ChainIdQueryDto) {
        const chainId = query?.chainId ? BigInt(query.chainId) : undefined;
        const blockNumber =
            await this.blockchainService.getLatestBlock(chainId);

        return {
            ...(query?.chainId ? { chainId: query.chainId } : {}),
            blockNumber: blockNumber.toString(),
        };
    }

    @Get('latest-block-details')
    @Header('Content-Type', 'application/json')
    async indexLatestBlock(@Query() query?: ChainIdQueryDto): Promise<string> {
        const chainId = query?.chainId ? BigInt(query.chainId) : undefined;
        const blockDetails =
            await this.blockchainService.indexLatestBlock(chainId);
        return stringify(blockDetails);
    }

    @Get('checkpoint')
    async getCheckpointStatus(@Query() query?: ChainIdQueryDto) {
        const chainId = query?.chainId ? BigInt(query.chainId) : undefined;
        return this.blockchainService.getCheckpointStatus(chainId);
    }

    @Get('checkpoints')
    async getAllCheckpointStatuses() {
        return this.blockchainService.getAllCheckpointStatuses();
    }
}
