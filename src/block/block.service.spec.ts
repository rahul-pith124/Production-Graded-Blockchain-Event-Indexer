import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { BlockService } from './block.service';

describe('BlockService - rollBackToBlock', () => {
    let service: BlockService;
    let txMock: {
        block: { findMany: jest.Mock; updateMany: jest.Mock };
        transaction: { deleteMany: jest.Mock };
        eventLog: { deleteMany: jest.Mock };
        indexCheckPoint: { upsert: jest.Mock };
    };
    let prismaMock: { $transaction: jest.Mock };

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
