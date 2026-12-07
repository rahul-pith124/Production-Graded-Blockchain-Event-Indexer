import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateBlockDto } from './dto/create-block.dto';
import { Block, Prisma } from '../generated/prisma/client';
import { GetBlocksDto } from './dto/get-blocks.dto';

export type SerializedBlock = Omit<
  Block,
  'chainId' | 'blockNumber' | 'blockTimestamp'
> & {
  chainId: string;
  blockNumber: string;
  blockTimestamp: string;
};

export interface CreateBlocksResponse {
  count: number;
  blocks: SerializedBlock[];
}

@Injectable()
export class BlockService {
  constructor(private readonly prisma: PrismaService) {}

  private toCreateInput(
    createBlockDto: CreateBlockDto,
  ): Prisma.BlockCreateManyInput {
    return {
      chainId: BigInt(createBlockDto.chainId),
      blockNumber: BigInt(createBlockDto.blockNumber),
      blockHash: createBlockDto.blockHash,
      parentHash: createBlockDto.parentHash,
      blockTimestamp: BigInt(createBlockDto.blockTimestamp),
    };
  }

  private serializeBlock(block: Block): SerializedBlock {
    return {
      ...block,
      chainId: block.chainId.toString(),
      blockNumber: block.blockNumber.toString(),
      blockTimestamp: block.blockTimestamp.toString(),
    };
  }

  private handlePrismaError(error: unknown, conflictMessage: string): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(conflictMessage);
    }

    throw error;
  }

  async findAll(query: GetBlocksDto): Promise<SerializedBlock[]> {

    const chainFilter = query.chainId ? {chainId: BigInt(query.chainId) }: {}
    const blocks = await this.prisma.block.findMany({
      orderBy: {
        blockNumber: 'desc',
      },
      where:chainFilter,
      skip: query.offset,
      take: query.limit,
    });

    return blocks.map((block) => this.serializeBlock(block));
  }

  async create(createBlockDto: CreateBlockDto): Promise<SerializedBlock> {
    try {
      const block = await this.prisma.block.create({
        data: this.toCreateInput(createBlockDto),
      });

      return this.serializeBlock(block);
    } catch (error: unknown) {
      this.handlePrismaError(
        error,
        'A block with this chainId and blockHash already exists',
      );
    }
  }

  async createMany(
    createBlockDtos: CreateBlockDto[],
  ): Promise<CreateBlocksResponse> {
    try {
      const blocks = await this.prisma.block.createManyAndReturn({
        data: createBlockDtos.map((dto) => this.toCreateInput(dto)),
      });

      return {
        count: blocks.length,
        blocks: blocks.map((block) => this.serializeBlock(block)),
      };
    } catch (error: unknown) {
      this.handlePrismaError(
        error,
        'One or more blocks with the given chainId and blockHash already exist',
      );
    }
  }
}
