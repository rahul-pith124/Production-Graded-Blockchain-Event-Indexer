import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
    BlockService,
    CreateBlocksResponse,
    SerializedBlock,
} from './block.service';
import { CreateBlockDto } from './dto/create-block.dto';
import { GetBlocksDto } from './dto/get-blocks.dto';

@Controller('blocks')
export class BlockController {
    constructor(private readonly blockService: BlockService) {}

    @Get()
    async findAll(@Query() query: GetBlocksDto): Promise<SerializedBlock[]> {
        return this.blockService.findAll(query);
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
