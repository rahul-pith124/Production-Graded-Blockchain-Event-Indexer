import { getQueueToken } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Block, PublicClient } from 'viem';
import { BlockService } from '../block/block.service';
import { BLOCK_INDEXING_QUEUE } from '../common/constant.global';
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
    let client: PublicClient;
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

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                BlockchainService,
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn(),
                        getOrThrow: jest
                            .fn()
                            .mockReturnValue('http://127.0.0.1:8545'),
                    },
                },
                {
                    provide: BlockService,
                    useValue: blockServiceMock,
                },
                {
                    provide: getQueueToken(BLOCK_INDEXING_QUEUE),
                    useValue: {
                        add: jest.fn(),
                    },
                },
            ],
        }).compile();

        service = module.get<BlockchainService>(BlockchainService);
        client = (service as unknown as { client: PublicClient }).client;
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('indexes the latest block with logs via BlockService', async () => {
        const mockBlock = makeMockBlock(21000000n, 'a', 'b');
        const savedResult = {
            block: { blockNumber: '21000000', blockHash: makeHex('a') },
            transactions: [],
            eventLogs: [],
        };

        jest.spyOn(client, 'getBlockNumber').mockResolvedValue(21000000n);
        jest.spyOn(client, 'getBlock').mockResolvedValue(mockBlock);
        jest.spyOn(client, 'getLogs').mockResolvedValue([]);
        blockServiceMock.getCheckPoint.mockResolvedValue({ data: null });
        blockServiceMock.saveBlockWithTransactions.mockResolvedValue(
            savedResult,
        );

        const result = await service.indexLatestBlock();

        expect(result).toEqual(savedResult);
        expect(blockServiceMock.rollBackToBlock).not.toHaveBeenCalled();
        expect(
            blockServiceMock.saveBlockWithTransactions,
        ).toHaveBeenCalledTimes(1);
    });

    it('handles a 1-block reorg by rolling back orphaned block and re-indexing canonical branch', async () => {
        // DB has: #99 (0x999...), #100 (0xaaa... orphaned). Checkpoint at #100 (0xaaa...)
        // New #101 arrives with parentHash = 0xbbb... (new #100!)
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

        jest.spyOn(client, 'getBlock').mockImplementation(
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

        jest.spyOn(client, 'getLogs').mockResolvedValue([]);
        blockServiceMock.rollBackToBlock.mockResolvedValue(1);
        blockServiceMock.saveBlockWithTransactions.mockResolvedValue({
            block: {},
            transactions: [],
            eventLogs: [],
        });

        await service.indexBlockByNumber(101n);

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
        // DB has: #98 (0x888...), #99 (0x111...), #100 (0x222...). Checkpoint at #100 (0x222...)
        // Canonical chain forks at #98: #99 -> 0x444..., #100 -> 0x555..., #101 -> 0x666...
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

        jest.spyOn(client, 'getBlock').mockImplementation(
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

        jest.spyOn(client, 'getLogs').mockResolvedValue([]);
        blockServiceMock.rollBackToBlock.mockResolvedValue(2);
        blockServiceMock.saveBlockWithTransactions.mockResolvedValue({
            block: {},
            transactions: [],
            eventLogs: [],
        });

        await service.indexBlockByNumber(101n);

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
        jest.spyOn(client, 'getBlock').mockResolvedValue(block101);

        await expect(service.indexBlockByNumber(101n)).rejects.toThrow(
            'no common ancestor found',
        );
        expect(blockServiceMock.rollBackToBlock).not.toHaveBeenCalled();
        expect(
            blockServiceMock.saveBlockWithTransactions,
        ).not.toHaveBeenCalled();
    });
});
