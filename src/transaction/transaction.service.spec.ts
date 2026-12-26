import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { GetTransactionsDto } from './dto/get-transactions.dto';
import { TransactionService } from './transaction.service';

describe('TransactionService', () => {
    let service: TransactionService;
    let prismaMock: {
        transaction: {
            findMany: jest.Mock;
            count: jest.Mock;
            findFirst: jest.Mock;
        };
    };

    beforeEach(async () => {
        prismaMock = {
            transaction: {
                findMany: jest.fn(),
                count: jest.fn(),
                findFirst: jest.fn(),
            },
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TransactionService,
                {
                    provide: PrismaService,
                    useValue: prismaMock,
                },
            ],
        }).compile();

        service = module.get<TransactionService>(TransactionService);
    });

    it('returns paginated serialized transactions with case-insensitive address filters', async () => {
        const now = new Date('2026-01-01T00:00:00.000Z');
        prismaMock.transaction.findMany.mockResolvedValue([
            {
                id: 'tx-1',
                chainId: 1n,
                blockId: 'block-1',
                transactionHash: '0xtx1',
                transactionIndex: 0,
                from: '0xabc',
                to: '0xdef',
                value: '500',
                nonce: 2n,
                gas: 21000n,
                gasPrice: 100n,
                input: '0x',
                transactionType: 2,
                maxFeePerGas: 150n,
                maxPriorityFeePerGas: 5n,
                createdAt: now,
                updatedAt: now,
            },
        ]);
        prismaMock.transaction.count.mockResolvedValue(1);

        const query = Object.assign(new GetTransactionsDto(), {
            offset: 0,
            limit: 10,
            from: '0xABC',
            blockNumber: '100',
        });

        const result = await service.findAll(query);

        expect(result.pagination).toEqual({ offset: 0, limit: 10, total: 1 });
        expect(result.data[0].nonce).toBe('2');
        expect(result.data[0].gas).toBe('21000');
        expect(prismaMock.transaction.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    block: { isCanonical: true, blockNumber: 100n },
                    from: { equals: '0xABC', mode: 'insensitive' },
                },
            }),
        );
    });

    it('returns transaction details with block metadata and serialized event logs', async () => {
        const now = new Date('2026-01-01T00:00:00.000Z');
        prismaMock.transaction.findFirst.mockResolvedValue({
            id: 'tx-1',
            chainId: 1n,
            blockId: 'block-1',
            transactionHash: '0xtx1',
            transactionIndex: 0,
            from: '0xabc',
            to: '0xdef',
            value: '500',
            nonce: 2n,
            gas: 21000n,
            gasPrice: null,
            input: '0x',
            transactionType: 2,
            maxFeePerGas: null,
            maxPriorityFeePerGas: null,
            createdAt: now,
            updatedAt: now,
            block: {
                blockNumber: 100n,
                blockHash: '0xaaa',
                blockTimestamp: 1700000000n,
            },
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

        const result = await service.findByHash('0xtx1');

        expect(result.blockNumber).toBe('100');
        expect(result.blockTimestamp).toBe('1700000000');
        expect(result.transaction.nonce).toBe('2');
        expect(result.eventLogs[0].blockNumber).toBe('100');
    });

    it('throws NotFoundException when transaction hash does not exist', async () => {
        prismaMock.transaction.findFirst.mockResolvedValue(null);

        await expect(service.findByHash('0xmissing')).rejects.toThrow(
            NotFoundException,
        );
    });
});
