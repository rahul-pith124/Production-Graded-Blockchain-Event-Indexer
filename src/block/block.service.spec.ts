import 'reflect-metadata';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BlockService } from './block.service';
import { PrismaService } from '../database/prisma.service';
import { CreateBlockDto } from './dto/create-block.dto';
import { ParseBlocksArrayPipe } from './dto/create-blocks.dto';
import { Block, Prisma } from '../generated/prisma/client';

jest.mock('../database/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

jest.mock('../generated/prisma/client', () => {
  const { PrismaClientKnownRequestError } = jest.requireActual<{
    PrismaClientKnownRequestError: typeof import('@prisma/client/runtime/client').PrismaClientKnownRequestError;
  }>('@prisma/client/runtime/client');

  return {
    Prisma: {
      PrismaClientKnownRequestError,
    },
  };
});

describe('BlockService & ParseBlocksArrayPipe', () => {
  let service: BlockService;
  let pipe: ParseBlocksArrayPipe;
  let createManyAndReturnMock: jest.Mock<
    Promise<Block[]>,
    [Prisma.BlockCreateManyAndReturnArgs]
  >;

  const validBlock: CreateBlockDto = {
    chainId: '1',
    blockNumber: '102',
    blockHash: `0x${'a'.repeat(64)}`,
    parentHash: `0x${'b'.repeat(64)}`,
    blockTimestamp: '1756470002',
  };

  beforeEach(async () => {
    pipe = new ParseBlocksArrayPipe();
    createManyAndReturnMock = jest.fn<
      Promise<Block[]>,
      [Prisma.BlockCreateManyAndReturnArgs]
    >();

    const prismaMock: {
      block: {
        createManyAndReturn: typeof createManyAndReturnMock;
      };
    } = {
      block: {
        createManyAndReturn: createManyAndReturnMock,
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BlockService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<BlockService>(BlockService);
  });

  it('validates a raw JSON array of blocks via ParseBlocksArrayPipe', async () => {
    const result = await pipe.transform([validBlock]);

    expect(result).toHaveLength(1);
    expect(result[0]).toBeInstanceOf(CreateBlockDto);
    expect(result[0]).toEqual(validBlock);
  });

  it('rejects non-arrays, empty arrays, >20 items, and invalid nested items', async () => {
    await expect(pipe.transform({ blocks: [validBlock] })).rejects.toThrow(
      BadRequestException,
    );
    await expect(pipe.transform([])).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform(Array.from({ length: 21 }, () => ({ ...validBlock }))),
    ).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform([
        {
          chainId: 'abc',
          blockNumber: '-1',
          blockHash: '0x123',
          parentHash: validBlock.parentHash,
          blockTimestamp: '1756470002',
        },
      ]),
    ).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform([{ ...validBlock, extraField: 'nope' }]),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates multiple blocks and serializes BigInt fields', async () => {
    const now = new Date();

    createManyAndReturnMock.mockResolvedValue([
      {
        id: 'uuid-1',
        chainId: BigInt(1),
        blockNumber: BigInt(102),
        blockHash: validBlock.blockHash,
        parentHash: validBlock.parentHash,
        blockTimestamp: BigInt(1756470002),
        isCanonical: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const result = await service.createMany([validBlock]);

    expect(createManyAndReturnMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      count: 1,
      blocks: [
        {
          id: 'uuid-1',
          chainId: '1',
          blockNumber: '102',
          blockHash: validBlock.blockHash,
          parentHash: validBlock.parentHash,
          blockTimestamp: '1756470002',
          isCanonical: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });
  });

  it('throws ConflictException on Prisma P2002 duplicate error', async () => {
    createManyAndReturnMock.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Duplicate block', {
        code: 'P2002',
        clientVersion: '7.10.0',
      }),
    );

    await expect(service.createMany([validBlock])).rejects.toThrow(
      ConflictException,
    );
  });
});
