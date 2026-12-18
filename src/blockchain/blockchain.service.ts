import {
    Injectable,
    Logger,
    OnModuleInit,
    OnModuleDestroy,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import {
    createPublicClient,
    http,
    PublicClient,
    Block,
    Transaction,
    Log,
} from 'viem';
import { BlockService } from 'src/block/block.service';
import { mainnet } from 'viem/chains';
import {
    TransactionDetail,
    IndexBlockJobData,
    EventLogDetail,
} from 'src/common/common.types';
import { BLOCK_INDEXING_QUEUE } from 'src/common/constant.global';

@Injectable()
export class BlockchainService implements OnModuleInit, OnModuleDestroy {
    private readonly client: PublicClient;
    private readonly logger = new Logger(BlockchainService.name);
    private isSyncing = false;
    private pollTimer: NodeJS.Timeout | null = null;
    private isShuttingDown = false;

    private mapBlockAndTransactions(
        blockDetails: Block,
        transactionDetails: Transaction[],
        logDetails: Log[],
        chainId: number,
    ) {
        const blockMappedData = {
            chainId: BigInt(chainId),
            blockNumber: blockDetails.number,
            blockHash: blockDetails.hash,
            parentHash: blockDetails.parentHash,
            blockTimestamp: blockDetails.timestamp,
            feeRecipient: blockDetails.miner,
            gasLimit: blockDetails.gasLimit,
            gasUsed: blockDetails.gasUsed,
            baseFeePerGas: blockDetails.baseFeePerGas,
            stateRoot: blockDetails.stateRoot,
            transactionsRoot: blockDetails.transactionsRoot,
            receiptsRoot: blockDetails.receiptsRoot,
            logBloom: blockDetails.logsBloom,
            extraData: blockDetails.extraData,
        };

        const transactionMappedData: TransactionDetail[] = [];

        for (const transaction of transactionDetails) {
            transactionMappedData.push({
                chainId: BigInt(chainId),
                transactionHash: transaction.hash,
                transactionIndex: transaction.transactionIndex,
                from: transaction.from,
                to: transaction.to,
                value: transaction.value,
                nonce: transaction.nonce,
                gas: transaction.gas,
                gasPrice: transaction.gasPrice,
                input: transaction.input,
                transactionType: transaction.type,
                maxFeePerGas: transaction.maxFeePerGas,
                maxPriorityFeePerGas: transaction.maxPriorityFeePerGas,
            });
        }

        const eventLogMappedData: EventLogDetail[] = [];

        for (const log of logDetails) {
            if (
                log.blockNumber === null ||
                log.transactionHash === null ||
                log.blockHash === null ||
                log.transactionIndex === null ||
                log.logIndex === null
            )
                throw new Error('Log is null ');

            eventLogMappedData.push({
                chainId: BigInt(chainId),
                blockNumber: log.blockNumber,
                blockHash: log.blockHash,
                transactionHash: log.transactionHash,
                transactionIndex: log.transactionIndex,
                logIndex: log.logIndex,
                address: log.address,
                data: log.data,
                topic0: log.topics[0] ?? null,
                topic1: log.topics[1] ?? null,
                topic2: log.topics[2] ?? null,
                topic3: log.topics[3] ?? null,
                removed: log.removed,
            });
        }

        return {
            blockDetails: blockMappedData,
            transactionDetails: transactionMappedData,
            eventLogDetails: eventLogMappedData,
        };
    }

    private async persistFetchedBlock(blockDetails: Block<bigint, true>) {
        if (blockDetails.hash === null) {
            throw new Error('Block hash is null');
        }

        const logs = await this.client.getLogs({
            blockHash: blockDetails.hash,
        });

        const {
            blockDetails: mappedBlock,
            transactionDetails,
            eventLogDetails,
        } = this.mapBlockAndTransactions(
            blockDetails,
            blockDetails.transactions,
            logs,
            mainnet.id,
        );

        return this.blockService.saveBlockWithTransactions(
            mappedBlock,
            transactionDetails,
            eventLogDetails,
        );
    }

    private async handleReorg(
        chainId: bigint,
        lastProcessedBlock: bigint,
        newBlockNumber: bigint,
    ): Promise<void> {
        this.logger.warn(
            `Reorg detected on chain ${chainId} at block ${newBlockNumber}. Searching for common ancestor from block ${lastProcessedBlock}...`,
        );

        let cursor = lastProcessedBlock;
        let steps = 0;
        const MAX_REORG_DEPTH = 64;
        let ancestorBlock: { blockNumber: bigint; blockHash: string } | null =
            null;

        while (cursor >= 0n && steps < MAX_REORG_DEPTH) {
            const { data: dbBlock } =
                await this.blockService.getCanonicalBlockByNumber(
                    chainId,
                    cursor,
                );

            if (!dbBlock) {
                break;
            }

            const rpcBlock = await this.client.getBlock({
                blockNumber: cursor,
                includeTransactions: false,
            });

            if (
                rpcBlock.hash &&
                rpcBlock.hash.toLowerCase() === dbBlock.blockHash.toLowerCase()
            ) {
                ancestorBlock = {
                    blockNumber: dbBlock.blockNumber,
                    blockHash: dbBlock.blockHash,
                };
                break;
            }

            cursor--;
            steps++;
        }

        if (!ancestorBlock) {
            throw new Error(
                `Reorg walkback failed on chain ${chainId}: no common ancestor found within ${MAX_REORG_DEPTH} blocks`,
            );
        }

        const rolledBackCount = await this.blockService.rollBackToBlock(
            chainId,
            ancestorBlock.blockNumber,
            ancestorBlock.blockHash,
        );

        this.logger.warn(
            `Rolled back ${rolledBackCount} orphaned block(s) to common ancestor ${ancestorBlock.blockNumber} (${ancestorBlock.blockHash})`,
        );

        for (
            let blockNum = ancestorBlock.blockNumber + 1n;
            blockNum < newBlockNumber;
            blockNum++
        ) {
            const block = await this.client.getBlock({
                blockNumber: blockNum,
                includeTransactions: true,
            });
            await this.persistFetchedBlock(block);
            this.logger.log(`Re-indexed block ${blockNum} after reorg`);
        }
    }

    constructor(
        private readonly configService: ConfigService,
        private readonly blockService: BlockService,
        @InjectQueue(BLOCK_INDEXING_QUEUE)
        private readonly blockIndexingQueue: Queue<IndexBlockJobData>,
    ) {
        this.client = createPublicClient({
            chain: mainnet,
            transport: http(
                this.configService.getOrThrow<string>('ETHEREUM_RPC_URL'),
            ),
        });
    }

    async getLatestBlock(): Promise<bigint> {
        return this.client.getBlockNumber();
    }

    async indexBlockByNumber(blockNumber: bigint) {
        try {
            const latestBlockDetailds = await this.client.getBlock({
                blockNumber: blockNumber,
                includeTransactions: true,
            });

            if (latestBlockDetailds.hash === null)
                throw new Error('Block hash is null');

            const chainId = BigInt(mainnet.id);
            const { data: currentCheckPoint } =
                await this.blockService.getCheckPoint(chainId);

            if (
                currentCheckPoint !== null &&
                blockNumber === currentCheckPoint.lastProcessedBlock + 1n &&
                latestBlockDetailds.parentHash.toLowerCase() !==
                    currentCheckPoint.lastProcessedBlockHash.toLowerCase()
            ) {
                await this.handleReorg(
                    chainId,
                    currentCheckPoint.lastProcessedBlock,
                    blockNumber,
                );
            }

            return await this.persistFetchedBlock(latestBlockDetailds);
        } catch (error: unknown) {
            this.logger.error(
                error instanceof Error ? error.message : String(error),
            );

            throw error;
        }
    }
    async indexLatestBlock() {
        const latestBlockNumber = await this.getLatestBlock();

        return this.indexBlockByNumber(latestBlockNumber);
    }

    async getNextBlocktoIndex(chainId: bigint): Promise<bigint> {
        try {
            const { data: checkPoint } =
                await this.blockService.getCheckPoint(chainId);

            if (checkPoint) {
                return checkPoint.lastProcessedBlock + 1n;
            }

            const startBlock = this.configService.get<string>(
                'INDEXER_START_BLOCK',
            );
            if (startBlock) {
                return BigInt(startBlock);
            }

            return this.getLatestBlock();
        } catch (error) {
            this.logger.error(
                error instanceof Error ? error.message : String(error),
            );
            throw error;
        }
    }

    async getCheckpointStatus(chainId: bigint = BigInt(mainnet.id)) {
        const [{ data: checkPoint }, nextBlockToIndex, latestBlock] =
            await Promise.all([
                this.blockService.getCheckPoint(chainId),
                this.getNextBlocktoIndex(chainId),
                this.getLatestBlock(),
            ]);

        const blocksBehind = checkPoint
            ? latestBlock > checkPoint.lastProcessedBlock
                ? latestBlock - checkPoint.lastProcessedBlock
                : 0n
            : null;

        return {
            chainId: chainId.toString(),
            lastProcessedBlock: checkPoint
                ? checkPoint.lastProcessedBlock.toString()
                : null,
            lastProcessedBlockHash: checkPoint
                ? checkPoint.lastProcessedBlockHash
                : null,
            nextBlockToIndex: nextBlockToIndex.toString(),
            latestBlock: latestBlock.toString(),
            blocksBehind:
                blocksBehind !== null ? blocksBehind.toString() : null,
        };
    }

    async syncBlocks() {
        if (this.isSyncing) return;
        this.isSyncing = true;
        try {
            const chainid = BigInt(mainnet.id);

            const nextBlock = await this.getNextBlocktoIndex(chainid);
            const latestBlock = await this.getLatestBlock();
            if (nextBlock > latestBlock) return;

            const maxEndBlock = nextBlock + 9n;
            const endBlock =
                latestBlock < maxEndBlock ? latestBlock : maxEndBlock;

            for (let blocknum = nextBlock; blocknum <= endBlock; blocknum++) {
                if (this.isShuttingDown) break;

                await this.blockIndexingQueue.add(
                    'index-job',
                    {
                        blockNumber: blocknum.toString(),
                        chainId: chainid.toString(),
                    },
                    {
                        jobId: `block-${chainid}-${blocknum}`,
                        attempts: 5,
                        backoff: { type: 'exponential', delay: 2000 },
                        removeOnComplete: true,
                        removeOnFail: false,
                    },
                );
                this.logger.log(`Queued Block: ${blocknum}`);
            }
        } catch (error) {
            this.logger.error(
                error instanceof Error ? error.message : String(error),
            );
        } finally {
            this.isSyncing = false;
        }
    }

    onModuleInit() {
        const isEnabled =
            this.configService.getOrThrow<boolean>('INDEXER_ENABLED');

        if (!isEnabled) {
            this.logger.log('Indexer polling is disabled');
            return;
        }

        this.logger.log('Indexer polling is started');

        this.scheduleNextPoll();
    }

    onModuleDestroy() {
        this.isShuttingDown = true;
        if (this.pollTimer) {
            clearTimeout(this.pollTimer);
            this.pollTimer = null;
        }
    }

    private scheduleNextPoll(delayMs?: number) {
        if (this.isShuttingDown) return;

        const interval =
            delayMs ??
            this.configService.getOrThrow<number>(
                'INDEXER_POLL_INTERVAL_MS',
                12000,
            );

        this.pollTimer = setTimeout(() => {
            void this.syncBlocks().finally(() => {
                if (!this.isShuttingDown) {
                    this.scheduleNextPoll();
                }
            });
        }, interval);
    }
}
