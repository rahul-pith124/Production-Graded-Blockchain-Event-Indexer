import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ChainIdQueryDto } from '../common/dto/pagination-query.dto';
import {
    BlockService,
    BlockWithDetailsResponse,
    CreateBlocksResponse,
    SerializedBlock,
} from './block.service';
import { BlockNumberParamDto } from './dto/block-number-param.dto';
import { CreateBlockDto } from './dto/create-block.dto';
import { GetBlocksDto } from './dto/get-blocks.dto';

@Controller('blocks')
export class BlockController {
    constructor(private readonly blockService: BlockService) {}

    @Get()
    async findAll(@Query() query: GetBlocksDto): Promise<SerializedBlock[]> {
        return this.blockService.findAll(query);
    }

    @Get(':blockNumber')
    async findByBlockNumber(
        @Param() params: BlockNumberParamDto,
        @Query() query: ChainIdQueryDto,
    ): Promise<BlockWithDetailsResponse> {
        return this.blockService.findByBlockNumber(
            params.blockNumber,
            query.chainId,
        );
    }

    @Post()
    async create(
        @Body() createBlockDto: CreateBlockDto,
    ): Promise<SerializedBlock> {
        return this.blockService.create(createBlockDto);
    }

    @Post('bulk')
    async createMany(
        @Body() blocks: CreateBlockDto[],
    ): Promise<CreateBlocksResponse> {
        return this.blockService.createMany(blocks);
    }
}
