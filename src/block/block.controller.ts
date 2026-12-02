import { Body, Controller, Get, Post } from '@nestjs/common';
import { BlockService } from './block.service';
import { CreateBlockDto } from './dto/create-block.dto';

@Controller('blocks')
export class BlockController {
  constructor(private readonly blockService: BlockService) {}

  @Get()
  async findAll() {
    return this.blockService.findAll();
  }

  @Post()
async create(@Body() createBlockDto: CreateBlockDto) {
  const block = await this.blockService.create(createBlockDto);

  return {
    ...block,
    chainId: block.chainId.toString(),
    blockNumber: block.blockNumber.toString(),
    blockTimestamp: block.blockTimestamp.toString(),
  };
}
}