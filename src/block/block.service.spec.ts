import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { BlockService } from './block.service';
import { GetBlocksDto } from './dto/get-blocks.dto';

describe('BlockService', () => {
    let service: BlockService;
    let txMock: {
        block: { findMany: jest.Mock; updateMany: jest.Mock };
        transaction: { deleteMany: jest.Mock };
        eventLog: { deleteMany: jest.Mock };
        indexCheckPoint: { upsert: jest.Mock };
    };
    let prismaMock: {
        $transaction: jest.Mock;
        block: { findMany: jest.Mock; findFirst: jest.Mock };
    };

    beforeEach(async () => {
        txMock = {
            block: {
                findMany: jest.fn(),
                updateMany: jest.fn(),
            },
            transaction: {
                deleteMany: jest.fn(),
            },
            eventLog: {
                deleteMany: jest.fn(),
            },
            indexCheckPoint: {
                upsert: jest.fn(),
            },
        };

        prismaMock = {
            $transaction: jest.fn((cb: (tx: typeof txMock) => unknown) =>
                Promise.resolve(cb(txMock)),
            ),
            block: {
                findMany: jest.fn(),
                findFirst: jest.fn(),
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

    describe('findAll', () => {
        it('queries only canonical blocks and serializes BigInt fields', async () => {
            prismaMock.block.findMany.mockResolvedValue([
                {
                    id: 'block-1',
                    chainId: 1n,
                    blockNumber: 100n,
                    blockHash: '0xaaa',
                    parentHash: '0x999',
                    blockTimestamp: 1700000000n,
                    isCanonical: true,
                    feeRecipient: '0x111',
                    gasLimit: 30000000n,
                    gasUsed: 12000000n,
                    baseFeePerGas: 1000000000n,
                    stateRoot: '0x1',
                    transactionsRoot: '0x2',
                    receiptsRoot: '0x3',
                    logsBloom: '0x0',
                    extraData: '0x',
                    createdAt: new Date('2026-01-01T00:00:00.000Z'),
                    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
                },
            ]);

            const query = Object.assign(new GetBlocksDto(), {
                offset: 0,
                limit: 10,
                chainId: '1',
            });
            const result = await service.findAll(query);

            expect(prismaMock.block.findMany).toHaveBeenCalledWith({
                orderBy: { blockNumber: 'desc' },
                where: { isCanonical: true, chainId: 1n },
                skip: 0,
                take: 10,
            });
            expect(result[0].blockNumber).toBe('100');
            expect(result[0].gasLimit).toBe('30000000');
        });
    });

    describe('findByBlockNumber', () => {
        it('returns serialized block, transactions, and eventLogs for canonical block', async () => {
            const now = new Date('2026-01-01T00:00:00.000Z');
            prismaMock.block.findFirst.mockResolvedValue({
                id: 'block-1',
                chainId: 1n,
                blockNumber: 100n,
                blockHash: '0xaaa',
                parentHash: '0x999',
                blockTimestamp: 1700000000n,
                isCanonical: true,
                feeRecipient: null,
                gasLimit: null,
                gasUsed: null,
                baseFeePerGas: null,
                stateRoot: null,
                transactionsRoot: null,
                receiptsRoot: null,
                logsBloom: null,
                extraData: null,
                createdAt: now,
                updatedAt: now,
                transactions: [
                    {
                        id: 'tx-1',
                        chainId: 1n,
                        blockId: 'block-1',
                        transactionHash: '0xtx1',
                        transactionIndex: 0,
                        from: '0xfrom',
                        to: '0xto',
                        value: '1000',
                        nonce: 5n,
                        gas: 21000n,
                        gasPrice: 100n,
                        input: '0x',
                        transactionType: 2,
                        maxFeePerGas: 200n,
                        maxPriorityFeePerGas: 10n,
                        createdAt: now,
                        updatedAt: now,
                    },
                ],
                eventLogs: [
                    {
                        id: 'log-1',
                        chainId: 1n,
                        blockId: 'block-1',
                        transactionId: 'tx-1',
                        blockNumber: 100n,
                        blockHash: '0xaaa',
                        transactionHash: '0xtx1',
                        transactionIndex: 0,
                        logIndex: 0,
                        address: '0xcontract',
                        topic0: '0xtopic0',
                        topic1: null,
                        topic2: null,
                        topic3: null,
                        data: '0x',
                        removed: false,
                        createdAt: now,
                        updatedAt: now,
                    },
                ],
            });

            const result = await service.findByBlockNumber('100');

            expect(result.block.blockNumber).toBe('100');
            expect(result.transactions[0].nonce).toBe('5');
            expect(result.transactions[0].gas).toBe('21000');
            expect(result.eventLogs[0].blockNumber).toBe('100');
        });

        it('throws NotFoundException when canonical block does not exist', async () => {
            prismaMock.block.findFirst.mockResolvedValue(null);

            await expect(service.findByBlockNumber('999')).rejects.toThrow(
                NotFoundException,
            );
        });
    });

    describe('rollBackToBlock', () => {
        it('deletes orphaned logs and transactions, marks blocks non-canonical, and rewinds checkpoint', async () => {
            txMock.block.findMany.mockResolvedValue([
                { id: 'block-uuid-99' },
                { id: 'block-uuid-100' },
            ]);

            const count = await service.rollBackToBlock(1n, 98n, '0xancestor');

            expect(count).toBe(2);
            expect(txMock.eventLog.deleteMany).toHaveBeenCalledWith({
                where: {
                    blockId: { in: ['block-uuid-99', 'block-uuid-100'] },
                },
            });
            expect(txMock.transaction.deleteMany).toHaveBeenCalledWith({
                where: {
                    blockId: { in: ['block-uuid-99', 'block-uuid-100'] },
                },
            });
            expect(txMock.block.updateMany).toHaveBeenCalledWith({
                where: {
                    id: { in: ['block-uuid-99', 'block-uuid-100'] },
                },
                data: { isCanonical: false },
            });
            expect(txMock.indexCheckPoint.upsert).toHaveBeenCalledWith({
                where: { chainId: 1n },
                create: {
                    chainId: 1n,
                    lastProcessedBlock: 98n,
                    lastProcessedBlockHash: '0xancestor',
                },
                update: {
                    lastProcessedBlock: 98n,
                    lastProcessedBlockHash: '0xancestor',
                },
            });
        });

        it('rewinds checkpoint cleanly when no orphaned blocks exist', async () => {
            txMock.block.findMany.mockResolvedValue([]);

            const count = await service.rollBackToBlock(1n, 98n, '0xancestor');

            expect(count).toBe(0);
            expect(txMock.eventLog.deleteMany).not.toHaveBeenCalled();
            expect(txMock.transaction.deleteMany).not.toHaveBeenCalled();
            expect(txMock.block.updateMany).not.toHaveBeenCalled();
            expect(txMock.indexCheckPoint.upsert).toHaveBeenCalledTimes(1);
        });
    });
});
