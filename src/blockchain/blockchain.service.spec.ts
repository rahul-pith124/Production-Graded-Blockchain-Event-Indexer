import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { Block, PublicClient } from 'viem';
import { BlockService } from '../block/block.service';
import { IndexBlockJobData } from '../common/common.types';
import { BlockchainService } from './blockchain.service';

const makeHex = (char: string): `0x${string}` => `0x${char.repeat(64)}`;

function makeMockBlock(
    blockNumber: bigint,
    hashChar: string,
    parentHashChar: string,
): Block<bigint, true> {
    return {
        baseFeePerGas: 1000000000n,
        blobGasUsed: 0n,
        difficulty: 0n,
        excessBlobGas: 0n,
        extraData: '0x',
        gasLimit: 30000000n,
        gasUsed: 15000000n,
        hash: makeHex(hashChar),
        logsBloom: `0x${'0'.repeat(512)}`,
        miner: `0x${'1'.repeat(40)}`,
        mixHash: makeHex('2'),
        nonce: '0x0000000000000000',
        number: blockNumber,
        parentHash: makeHex(parentHashChar),
        receiptsRoot: makeHex('c'),
        sealFields: [],
        sha3Uncles: makeHex('d'),
        size: 1024n,
        stateRoot: makeHex('e'),
        timestamp: 1756470000n + blockNumber,
        totalDifficulty: null,
        transactions: [],
        transactionsRoot: makeHex('f'),
        uncles: [],
    };
}

describe('BlockchainService', () => {
    let service: BlockchainService;
    let ethClient: PublicClient;
    let baseClient: PublicClient;
    let ethQueueMock: { addBulk: jest.Mock };
    let baseQueueMock: { addBulk: jest.Mock };
    let blockServiceMock: {
        getCheckPoint: jest.Mock;
        getCanonicalBlockByNumber: jest.Mock;
        rollBackToBlock: jest.Mock;
        saveBlockWithTransactions: jest.Mock;
    };

    beforeEach(async () => {
        blockServiceMock = {
            getCheckPoint: jest.fn(),
            getCanonicalBlockByNumber: jest.fn(),
            rollBackToBlock: jest.fn(),
            saveBlockWithTransactions: jest.fn(),
        };

        ethQueueMock = { addBulk: jest.fn() };
        baseQueueMock = { addBulk: jest.fn() };

        const envMap: Record<string, string> = {
            ETHEREUM_RPC_URL: 'http://127.0.0.1:8545',
            BASE_RPC_URL: 'http://127.0.0.1:8546',
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                BlockchainService,
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn(
                            (key: string, defaultValue?: unknown) =>
                                envMap[key] ?? defaultValue,
                        ),
                        getOrThrow: jest.fn((key: string) => envMap[key]),
                    },
                },
                {
                    provide: BlockService,
                    useValue: blockServiceMock,
                },
            ],
        }).compile();

        service = module.get<BlockchainService>(BlockchainService);
        const chainContexts = (
            service as unknown as {
                chainContexts: Map<
                    bigint,
                    {
                        client: PublicClient;
                        queue?: Queue<IndexBlockJobData>;
                    }
                >;
            }
        ).chainContexts;
        const ethCtx = chainContexts.get(1n)!;
        const baseCtx = chainContexts.get(8453n)!;
        ethCtx.queue = ethQueueMock as unknown as Queue<IndexBlockJobData>;
        baseCtx.queue = baseQueueMock as unknown as Queue<IndexBlockJobData>;
        ethClient = ethCtx.client;
        baseClient = baseCtx.client;
    });

    it('should be defined and expose configured chains', () => {
        expect(service).toBeDefined();
        expect(service.getConfiguredChains()).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ chainId: '1', name: 'Ethereum' }),
                expect.objectContaining({ chainId: '8453', name: 'Base' }),
            ]),
        );
    });

    it('throws BadRequestException for an unconfigured chainId', async () => {
        await expect(service.getLatestBlock(999999n)).rejects.toThrow(
            BadRequestException,
        );
    });

    it('indexes the latest block with logs for the requested chainId', async () => {
        const mockBlock = makeMockBlock(5000n, 'a', 'b');
        const savedResult = {
            block: {
                chainId: '8453',
                blockNumber: '5000',
                blockHash: makeHex('a'),
            },
            transactions: [],
            eventLogs: [],
        };

        jest.spyOn(baseClient, 'getBlockNumber').mockResolvedValue(5000n);
        jest.spyOn(baseClient, 'getBlock').mockResolvedValue(mockBlock);
        jest.spyOn(baseClient, 'getLogs').mockResolvedValue([]);
        blockServiceMock.getCheckPoint.mockResolvedValue({ data: null });
        blockServiceMock.saveBlockWithTransactions.mockResolvedValue(
            savedResult,
        );

        const result = await service.indexLatestBlock(8453n);

        expect(result).toEqual(savedResult);
        expect(blockServiceMock.saveBlockWithTransactions).toHaveBeenCalledWith(
            expect.objectContaining({ chainId: 8453n, blockNumber: 5000n }),
            [],
            [],
        );
    });

    it('syncs and queues blocks into independent per-chain queues', async () => {
        blockServiceMock.getCheckPoint.mockImplementation((chainId: bigint) => {
            if (chainId === 1n) {
                return Promise.resolve({
                    data: {
                        chainId: 1n,
                        lastProcessedBlock: 100n,
                        lastProcessedBlockHash: makeHex('1'),
                    },
                });
            }
            return Promise.resolve({
                data: {
                    chainId: 8453n,
                    lastProcessedBlock: 500n,
                    lastProcessedBlockHash: makeHex('2'),
                },
            });
        });

        jest.spyOn(ethClient, 'getBlockNumber').mockResolvedValue(102n);
        jest.spyOn(baseClient, 'getBlockNumber').mockResolvedValue(501n);

        await service.syncBlocks();

        type QueuedJob = {
            name: string;
            data: IndexBlockJobData;
            opts: { jobId: string };
        };
        const ethBulkCalls = ethQueueMock.addBulk.mock.calls as [[QueuedJob[]]];
        const baseBulkCalls = baseQueueMock.addBulk.mock.calls as [
            [QueuedJob[]],
        ];
        const ethJobs = ethBulkCalls[0][0];
        const baseJobs = baseBulkCalls[0][0];

        expect(ethJobs).toHaveLength(2);
        expect(ethJobs[0]).toMatchObject({
            name: 'index-job',
            data: { blockNumber: '101', chainId: '1' },
            opts: { jobId: 'block-1-101' },
        });
        expect(ethJobs[1]).toMatchObject({
            name: 'index-job',
            data: { blockNumber: '102', chainId: '1' },
            opts: { jobId: 'block-1-102' },
        });
        expect(baseJobs).toHaveLength(1);
        expect(baseJobs[0]).toMatchObject({
            name: 'index-job',
            data: { blockNumber: '501', chainId: '8453' },
            opts: { jobId: 'block-8453-501' },
        });
    });

    it('handles a 1-block reorg by rolling back orphaned block and re-indexing canonical branch', async () => {
        const newBlock100 = makeMockBlock(100n, 'b', '9');
        const newBlock101 = makeMockBlock(101n, 'c', 'b');

        blockServiceMock.getCheckPoint.mockResolvedValue({
            data: {
                chainId: 1n,
                lastProcessedBlock: 100n,
                lastProcessedBlockHash: makeHex('a'),
            },
        });

        blockServiceMock.getCanonicalBlockByNumber.mockImplementation(
            (_chainId: bigint, blockNumber: bigint) => {
                if (blockNumber === 100n) {
                    return Promise.resolve({
                        data: { blockNumber: 100n, blockHash: makeHex('a') },
                    });
                }
                if (blockNumber === 99n) {
                    return Promise.resolve({
                        data: { blockNumber: 99n, blockHash: makeHex('9') },
                    });
                }
                return Promise.resolve({ data: null });
            },
        );

        jest.spyOn(ethClient, 'getBlock').mockImplementation(
            (params: { blockNumber: bigint }) => {
                if (params.blockNumber === 101n) {
                    return Promise.resolve(newBlock101);
                }
                if (params.blockNumber === 100n) {
                    return Promise.resolve(newBlock100);
                }
                if (params.blockNumber === 99n) {
                    return Promise.resolve(makeMockBlock(99n, '9', '8'));
                }
                throw new Error(`Unexpected block ${params.blockNumber}`);
            },
        );

        jest.spyOn(ethClient, 'getLogs').mockResolvedValue([]);
        blockServiceMock.rollBackToBlock.mockResolvedValue(1);
        blockServiceMock.saveBlockWithTransactions.mockResolvedValue({
            block: {},
            transactions: [],
            eventLogs: [],
        });

        await service.indexBlockByNumber(101n, 1n);

        expect(blockServiceMock.rollBackToBlock).toHaveBeenCalledWith(
            1n,
            99n,
            makeHex('9'),
        );

        const savedBlockNumbers =
            blockServiceMock.saveBlockWithTransactions.mock.calls.map(
                (call: [{ blockNumber: bigint }]) => call[0].blockNumber,
            );
        expect(savedBlockNumbers).toEqual([100n, 101n]);
    });

    it('handles a multi-block (2-block) reorg and sequentially re-indexes from ancestor + 1', async () => {
        const newBlock99 = makeMockBlock(99n, '4', '8');
        const newBlock100 = makeMockBlock(100n, '5', '4');
        const newBlock101 = makeMockBlock(101n, '6', '5');

        blockServiceMock.getCheckPoint.mockResolvedValue({
            data: {
                chainId: 1n,
                lastProcessedBlock: 100n,
                lastProcessedBlockHash: makeHex('2'),
            },
        });

        blockServiceMock.getCanonicalBlockByNumber.mockImplementation(
            (_chainId: bigint, blockNumber: bigint) => {
                if (blockNumber === 100n) {
                    return Promise.resolve({
                        data: { blockNumber: 100n, blockHash: makeHex('2') },
                    });
                }
                if (blockNumber === 99n) {
                    return Promise.resolve({
                        data: { blockNumber: 99n, blockHash: makeHex('1') },
                    });
                }
                if (blockNumber === 98n) {
                    return Promise.resolve({
                        data: { blockNumber: 98n, blockHash: makeHex('8') },
                    });
                }
                return Promise.resolve({ data: null });
            },
        );

        jest.spyOn(ethClient, 'getBlock').mockImplementation(
            (params: { blockNumber: bigint }) => {
                if (params.blockNumber === 101n) {
                    return Promise.resolve(newBlock101);
                }
                if (params.blockNumber === 100n) {
                    return Promise.resolve(newBlock100);
                }
                if (params.blockNumber === 99n) {
                    return Promise.resolve(newBlock99);
                }
                if (params.blockNumber === 98n) {
                    return Promise.resolve(makeMockBlock(98n, '8', '7'));
                }
                throw new Error(`Unexpected block ${params.blockNumber}`);
            },
        );

        jest.spyOn(ethClient, 'getLogs').mockResolvedValue([]);
        blockServiceMock.rollBackToBlock.mockResolvedValue(2);
        blockServiceMock.saveBlockWithTransactions.mockResolvedValue({
            block: {},
            transactions: [],
            eventLogs: [],
        });

        await service.indexBlockByNumber(101n, 1n);

        expect(blockServiceMock.rollBackToBlock).toHaveBeenCalledWith(
            1n,
            98n,
            makeHex('8'),
        );

        const savedBlockNumbers =
            blockServiceMock.saveBlockWithTransactions.mock.calls.map(
                (call: [{ blockNumber: bigint }]) => call[0].blockNumber,
            );
        expect(savedBlockNumbers).toEqual([99n, 100n, 101n]);
    });

    it('throws when no common ancestor is found during reorg walkback', async () => {
        const block101 = makeMockBlock(101n, 'c', 'b');

        blockServiceMock.getCheckPoint.mockResolvedValue({
            data: {
                chainId: 1n,
                lastProcessedBlock: 100n,
                lastProcessedBlockHash: makeHex('a'),
            },
        });
        blockServiceMock.getCanonicalBlockByNumber.mockResolvedValue({
            data: null,
        });
        jest.spyOn(ethClient, 'getBlock').mockResolvedValue(block101);
        jest.spyOn(ethClient, 'getLogs').mockResolvedValue([]);

        await expect(service.indexBlockByNumber(101n, 1n)).rejects.toThrow(
            'no common ancestor found',
        );
        expect(blockServiceMock.rollBackToBlock).not.toHaveBeenCalled();
        expect(
            blockServiceMock.saveBlockWithTransactions,
        ).not.toHaveBeenCalled();
    });

    it('caches latestBlock across repeated getLatestBlock and getCheckpointStatus calls', async () => {
        const blockNumberSpy = jest
            .spyOn(ethClient, 'getBlockNumber')
            .mockResolvedValue(250n);
        blockServiceMock.getCheckPoint.mockResolvedValue({
            data: {
                chainId: 1n,
                lastProcessedBlock: 245n,
                lastProcessedBlockHash: makeHex('a'),
            },
        });

        const first = await service.getLatestBlock(1n);
        const status = await service.getCheckpointStatus(1n);

        expect(first).toBe(250n);
        expect(status).toEqual(
            expect.objectContaining({
                chainId: '1',
                lastProcessedBlock: '245',
                nextBlockToIndex: '246',
                latestBlock: '250',
                blocksBehind: '5',
            }),
        );
        expect(blockNumberSpy).toHaveBeenCalledTimes(1);
        expect(blockServiceMock.getCheckPoint).toHaveBeenCalledTimes(1);
    });
});
