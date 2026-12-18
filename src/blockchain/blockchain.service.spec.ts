import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Block } from 'viem';
import { BlockchainService } from './blockchain.service';

describe('BlockchainService', () => {
    let service: BlockchainService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                BlockchainService,
                {
                    provide: ConfigService,
                    useValue: {
                        getOrThrow: jest
                            .fn()
                            .mockReturnValue('http://127.0.0.1:8545'),
                    },
                },
            ],
        }).compile();

        service = module.get<BlockchainService>(BlockchainService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('returns the latest block details from viem client', async () => {
        const mockBlock: Block<bigint, false, 'latest'> = {
            baseFeePerGas: 1000000000n,
            blobGasUsed: 0n,
            difficulty: 0n,
            excessBlobGas: 0n,
            extraData: '0x',
            gasLimit: 30000000n,
            gasUsed: 15000000n,
            hash: `0x${'a'.repeat(64)}`,
            logsBloom: `0x${'0'.repeat(512)}`,
            miner: `0x${'1'.repeat(40)}`,
            mixHash: `0x${'2'.repeat(64)}`,
            nonce: '0x0000000000000000',
            number: 21000000n,
            parentHash: `0x${'b'.repeat(64)}`,
            receiptsRoot: `0x${'c'.repeat(64)}`,
            sealFields: [],
            sha3Uncles: `0x${'d'.repeat(64)}`,
            size: 1024n,
            stateRoot: `0x${'e'.repeat(64)}`,
            timestamp: 1756470002n,
            totalDifficulty: null,
            transactions: [],
            transactionsRoot: `0x${'f'.repeat(64)}`,
            uncles: [],
        };

        jest.spyOn(service.client, 'getBlockNumber').mockResolvedValue(
            21000000n,
        );
        jest.spyOn(service.client, 'getBlock').mockResolvedValue(mockBlock);

        const result = await service.indexLatestBlock();

        expect(result).toBe(mockBlock);
    });
});
