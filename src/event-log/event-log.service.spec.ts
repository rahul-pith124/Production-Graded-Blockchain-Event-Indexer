import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { GetLogsDto } from './dto/get-logs.dto';
import { EventLogService } from './event-log.service';

describe('EventLogService', () => {
    let service: EventLogService;
    let prismaMock: {
        eventLog: {
            findMany: jest.Mock;
            count: jest.Mock;
        };
    };

    beforeEach(async () => {
        prismaMock = {
            eventLog: {
                findMany: jest.fn(),
                count: jest.fn(),
            },
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                EventLogService,
                {
                    provide: PrismaService,
                    useValue: prismaMock,
                },
            ],
        }).compile();

        service = module.get<EventLogService>(EventLogService);
    });

    it('returns paginated serialized event logs filtered by address, topic0, and blockNumber', async () => {
        const now = new Date('2026-01-01T00:00:00.000Z');
        prismaMock.eventLog.findMany.mockResolvedValue([
            {
                id: 'log-1',
                chainId: 1n,
                blockId: 'block-1',
                transactionId: 'tx-1',
                blockNumber: 100n,
                blockHash: '0xaaa',
                transactionHash: '0xtx1',
                transactionIndex: 0,
                logIndex: 3,
                address: '0xContract',
                topic0: '0xTopic0',
                topic1: null,
                topic2: null,
                topic3: null,
                data: '0x',
                removed: false,
                createdAt: now,
                updatedAt: now,
            },
        ]);
        prismaMock.eventLog.count.mockResolvedValue(1);

        const query = Object.assign(new GetLogsDto(), {
            offset: 0,
            limit: 10,
            address: '0xcontract',
            topic0: '0xtopic0',
            blockNumber: '100',
        });

        const result = await service.findAll(query);

        expect(result.pagination).toEqual({ offset: 0, limit: 10, total: 1 });
        expect(result.data[0].chainId).toBe('1');
        expect(result.data[0].blockNumber).toBe('100');
        expect(prismaMock.eventLog.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    block: { isCanonical: true },
                    address: { equals: '0xcontract', mode: 'insensitive' },
                    topic0: { equals: '0xtopic0', mode: 'insensitive' },
                    blockNumber: 100n,
                },
            }),
        );
    });
});
