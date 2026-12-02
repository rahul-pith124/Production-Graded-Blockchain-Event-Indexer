import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateBlockDto } from './dto/create-block.dto';
import { Prisma } from '../generated/prisma/client'

@Injectable()
export class BlockService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const blocks = await this.prisma.block.findMany({
      orderBy: {
        blockNumber: 'desc',
      },
    });

    return blocks.map((block) => ({
      ...block,
      chainId: block.chainId.toString(),
      blockNumber: block.blockNumber.toString(),
      blockTimestamp: block.blockTimestamp.toString(),
    }));
  }

  async create(createBlockDto: CreateBlockDto) {
    try {
      const block = await this.prisma.block.create({
        data: {
          chainId: BigInt(createBlockDto.chainId),
          blockNumber: BigInt(createBlockDto.blockNumber),
          blockHash: createBlockDto.blockHash,
          parentHash: createBlockDto.parentHash,
          blockTimestamp: BigInt(createBlockDto.blockTimestamp),
        },
      });

      return {
        ...block,
        chainId: block.chainId.toString(),
        blockNumber: block.blockNumber.toString(),
        blockTimestamp: block.blockTimestamp.toString(),
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A block with this chainId and blockHash already exists',
        );
      }

      throw error;
    }
  }
}