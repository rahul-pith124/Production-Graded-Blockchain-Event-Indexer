import { Test, TestingModule } from '@nestjs/testing';
import { Block } from 'viem';
import { BlockchainController } from './blockchain.controller';
import { BlockchainService } from './blockchain.service';

describe('BlockchainController', () => {
    let controller: BlockchainController;
    let indexLatestBlockMock: jest.Mock<
        Promise<Block<bigint, false, 'latest'>>,
        []
    >;

    beforeEach(async () => {
        indexLatestBlockMock = jest.fn<
            Promise<Block<bigint, false, 'latest'>>,
            []
        >();

        const module: TestingModule = await Test.createTestingModule({
            controllers: [BlockchainController],
            providers: [
                {
                    provide: BlockchainService,
                    useValue: {
                        getLatestBlock: jest.fn(),
                        indexLatestBlock: indexLatestBlockMock,
                    },
                },
            ],
        }).compile();

        controller = module.get<BlockchainController>(BlockchainController);
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    it('serializes BigInt block details with viem stringify', async () => {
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

        indexLatestBlockMock.mockResolvedValue(mockBlock);

        const json = await controller.indexLatestBlock();
        const parsed = JSON.parse(json) as {
            number: string;
            timestamp: string;
            gasUsed: string;
            baseFeePerGas: string;
        };

        expect(parsed.number).toBe('21000000');
        expect(parsed.timestamp).toBe('1756470002');
        expect(parsed.gasUsed).toBe('15000000');
        expect(parsed.baseFeePerGas).toBe('1000000000');
    });
});
