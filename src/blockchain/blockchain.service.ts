import {
    BadRequestException,
    Injectable,
    Logger,
    OnModuleDestroy,
    OnModuleInit,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import {
    Block,
    Chain,
    createPublicClient,
    http,
    Log,
    PublicClient,
    Transaction,
} from 'viem';
import { BlockService } from 'src/block/block.service';
import {
    EventLogDetail,
    IndexBlockJobData,
    TransactionDetail,
} from 'src/common/common.types';
import { BLOCK_INDEXING_QUEUE } from 'src/common/constant.global';
import { SUPPORTED_CHAINS } from 'src/config/chains.config';

const LATEST_BLOCK_CACHE_TTL_MS = 4_000;

interface ChainContext {
    chain: Chain;
    client: PublicClient;
    startBlock?: bigint;
    queue?: Queue<IndexBlockJobData>;
    worker?: Worker<IndexBlockJobData>;
    cachedLatestBlock?: { blockNumber: bigint; fetchedAt: number };
    inFlightLatestBlock?: Promise<bigint>;
}

export interface ConfiguredChainInfo {
    chainId: string;
    name: string;
    nativeSymbol: string;
    explorerUrl: string | null;
}

@Injectable()
export class BlockchainService implements OnModuleInit, OnModuleDestroy {
    private readonly chainContexts = new Map<bigint, ChainContext>();
    private readonly logger = new Logger(BlockchainService.name);
    private readonly syncingChains = new Set<bigint>();
    private pollTimer: NodeJS.Timeout | null = null;
    private isShuttingDown = false;

    private getRedisConnection() {
        return {
            host: this.configService.getOrThrow<string>('REDIS_HOST'),
            port: this.configService.getOrThrow<number>('REDIS_PORT'),
        };
    }

    private getOrCreateQueue(chainId: bigint): Queue<IndexBlockJobData> {
        const context = this.getChainContext(chainId);
        if (!context.queue) {
            context.queue = new Queue<IndexBlockJobData>(
                `${BLOCK_INDEXING_QUEUE}-${chainId}`,
                {
                    connection: this.getRedisConnection(),
                },
            );
        }

        return context.queue;
    }

    private getChainContext(chainId: bigint): ChainContext {
        const context = this.chainContexts.get(chainId);
        if (!context) {
            throw new BadRequestException(
                `Unsupported or unconfigured chainId: ${chainId.toString()}`,
            );
        }

        return context;
    }

    private getDefaultChainId(): bigint {
        if (this.chainContexts.has(1n)) {
            return 1n;
        }

        for (const chainId of this.chainContexts.keys()) {
            return chainId;
        }

        throw new Error('No configured blockchain networks available');
    }

    private mapBlockAndTransactions(
        blockDetails: Block,
        transactionDetails: Transaction[],
        logDetails: Log[],
        chainId: bigint,
    ) {
        const blockMappedData = {
            chainId,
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
                chainId,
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
            ) {
                throw new Error('Log contains null finalized fields');
            }

            eventLogMappedData.push({
                chainId,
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

    /** Fetches block header+transactions and logs concurrently, falling back to blockHash logs on tip mismatch. */
    private async fetchBlockWithLogs(
        client: PublicClient,
        blockNumber: bigint,
    ): Promise<{ blockDetails: Block<bigint, true>; logs: Log[] }> {
        const [blockDetails, rangeLogs] = await Promise.all([
            client.getBlock({
                blockNumber,
                includeTransactions: true,
            }),
            client.getLogs({
                fromBlock: blockNumber,
                toBlock: blockNumber,
            }),
        ]);

        if (blockDetails.hash === null) {
            throw new Error('Block hash is null');
        }

        const expectedHash = blockDetails.hash.toLowerCase();
        const hasMismatchedLog = rangeLogs.some(
            (log) => log.blockHash?.toLowerCase() !== expectedHash,
        );

        const logs = hasMismatchedLog
            ? await client.getLogs({ blockHash: blockDetails.hash })
            : rangeLogs;

        return { blockDetails, logs };
    }

    private async persistFetchedBlock(
        blockDetails: Block<bigint, true>,
        chainId: bigint,
        prefetchedLogs?: Log[],
        includeDetails = true,
    ) {
        if (blockDetails.hash === null) {
            throw new Error('Block hash is null');
        }

        const { client } = this.getChainContext(chainId);
        const logs =
            prefetchedLogs ??
            (await client.getLogs({
                blockHash: blockDetails.hash,
            }));

        const {
            blockDetails: mappedBlock,
            transactionDetails,
            eventLogDetails,
        } = this.mapBlockAndTransactions(
            blockDetails,
            blockDetails.transactions,
            logs,
            chainId,
        );

        return includeDetails
            ? this.blockService.saveBlockWithTransactions(
                  mappedBlock,
                  transactionDetails,
                  eventLogDetails,
              )
            : this.blockService.saveBlockWithTransactions(
                  mappedBlock,
                  transactionDetails,
                  eventLogDetails,
                  false,
              );
    }

    private async handleReorg(
        chainId: bigint,
        lastProcessedBlock: bigint,
        newBlockNumber: bigint,
    ): Promise<void> {
        const { client } = this.getChainContext(chainId);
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

            const rpcBlock = await client.getBlock({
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
            const { blockDetails, logs } = await this.fetchBlockWithLogs(
                client,
                blockNum,
            );
            await this.persistFetchedBlock(blockDetails, chainId, logs, false);
            this.logger.log(
                `[Chain ${chainId}] Re-indexed block ${blockNum} after reorg`,
            );
        }
    }

    constructor(
        private readonly configService: ConfigService,
        private readonly blockService: BlockService,
    ) {
        for (const definition of SUPPORTED_CHAINS) {
            const rpcUrl = this.configService.get<string>(definition.rpcEnvKey);
            if (!rpcUrl) {
                continue;
            }

            const startBlockRaw = definition.startBlockEnvKeys
                .map((key) => this.configService.get<string>(key))
                .find((value) => Boolean(value));

            const chainId = BigInt(definition.chain.id);
            const client = createPublicClient({
                chain: definition.chain,
                transport: http(rpcUrl, { timeout: 15_000 }),
            });

            this.chainContexts.set(chainId, {
                chain: definition.chain,
                client,
                startBlock: startBlockRaw ? BigInt(startBlockRaw) : undefined,
            });
        }

        if (this.chainContexts.size === 0) {
            throw new Error(
                'At least one chain RPC URL must be configured (e.g. ETHEREUM_RPC_URL, SEPOLIA_RPC_URL, BASE_RPC_URL)',
            );
        }
    }

    getConfiguredChains(): ConfiguredChainInfo[] {
        return [...this.chainContexts.values()].map(({ chain }) => ({
            chainId: chain.id.toString(),
            name: chain.name,
            nativeSymbol: chain.nativeCurrency.symbol,
            explorerUrl: chain.blockExplorers?.default?.url ?? null,
        }));
    }

    async getLatestBlock(
        chainId: bigint = this.getDefaultChainId(),
        bypassCache = false,
    ): Promise<bigint> {
        const context = this.getChainContext(chainId);

        if (
            !bypassCache &&
            context.cachedLatestBlock &&
            Date.now() - context.cachedLatestBlock.fetchedAt <
                LATEST_BLOCK_CACHE_TTL_MS
        ) {
            return context.cachedLatestBlock.blockNumber;
        }

        if (!context.inFlightLatestBlock) {
            context.inFlightLatestBlock = context.client
                .getBlockNumber()
                .then((blockNumber) => {
                    context.cachedLatestBlock = {
                        blockNumber,
                        fetchedAt: Date.now(),
                    };
                    return blockNumber;
                })
                .finally(() => {
                    context.inFlightLatestBlock = undefined;
                });
        }

        return context.inFlightLatestBlock;
    }

    async indexBlockByNumber(
        blockNumber: bigint,
        chainId: bigint = this.getDefaultChainId(),
        includeDetails = true,
    ) {
        try {
            const { client } = this.getChainContext(chainId);
            const { blockDetails: latestBlockDetails, logs } =
                await this.fetchBlockWithLogs(client, blockNumber);

            const { data: currentCheckPoint } =
                await this.blockService.getCheckPoint(chainId);

            if (
                currentCheckPoint !== null &&
                blockNumber === currentCheckPoint.lastProcessedBlock + 1n &&
                latestBlockDetails.parentHash.toLowerCase() !==
                    currentCheckPoint.lastProcessedBlockHash.toLowerCase()
            ) {
                await this.handleReorg(
                    chainId,
                    currentCheckPoint.lastProcessedBlock,
                    blockNumber,
                );
            }

            return await this.persistFetchedBlock(
                latestBlockDetails,
                chainId,
                logs,
                includeDetails,
            );
        } catch (error: unknown) {
            this.logger.error(
                `[Chain ${chainId}] ${error instanceof Error ? error.message : String(error)}`,
            );

            throw error;
        }
    }

    async indexLatestBlock(chainId: bigint = this.getDefaultChainId()) {
        const latestBlockNumber = await this.getLatestBlock(chainId, true);

        return this.indexBlockByNumber(latestBlockNumber, chainId, true);
    }

    async getNextBlocktoIndex(chainId: bigint): Promise<bigint> {
        try {
            const context = this.getChainContext(chainId);
            const { data: checkPoint } =
                await this.blockService.getCheckPoint(chainId);

            if (checkPoint) {
                return checkPoint.lastProcessedBlock + 1n;
            }

            if (context.startBlock !== undefined) {
                return context.startBlock;
            }

            return this.getLatestBlock(chainId);
        } catch (error) {
            this.logger.error(
                `[Chain ${chainId}] ${error instanceof Error ? error.message : String(error)}`,
            );
            throw error;
        }
    }

    async getCheckpointStatus(chainId: bigint = this.getDefaultChainId()) {
        const context = this.getChainContext(chainId);
        const [{ data: checkPoint }, latestBlock] = await Promise.all([
            this.blockService.getCheckPoint(chainId),
            this.getLatestBlock(chainId),
        ]);
        const nextBlockToIndex = checkPoint
            ? checkPoint.lastProcessedBlock + 1n
            : (context.startBlock ?? latestBlock);

        const blocksBehind = checkPoint
            ? latestBlock > checkPoint.lastProcessedBlock
                ? latestBlock - checkPoint.lastProcessedBlock
                : 0n
            : null;

        return {
            chainId: chainId.toString(),
            chainName: context.chain.name,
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

    async getAllCheckpointStatuses() {
        const chainIds = [...this.chainContexts.keys()];
        return Promise.all(
            chainIds.map((chainId) => this.getCheckpointStatus(chainId)),
        );
    }

    private async syncChain(chainId: bigint): Promise<void> {
        if (this.syncingChains.has(chainId)) {
            return;
        }

        this.syncingChains.add(chainId);
        try {
            const { chain } = this.getChainContext(chainId);
            const queue = this.getOrCreateQueue(chainId);
            const [nextBlock, latestBlock] = await Promise.all([
                this.getNextBlocktoIndex(chainId),
                this.getLatestBlock(chainId, true),
            ]);
            if (nextBlock > latestBlock) {
                return;
            }

            const batchSize = BigInt(
                this.configService.get<number>('INDEXER_BATCH_SIZE', 25),
            );
            const maxEndBlock = nextBlock + batchSize - 1n;
            const endBlock =
                latestBlock < maxEndBlock ? latestBlock : maxEndBlock;

            const jobs: Array<{
                name: string;
                data: IndexBlockJobData;
                opts: {
                    jobId: string;
                    attempts: number;
                    backoff: { type: string; delay: number };
                    removeOnComplete: boolean;
                    removeOnFail: boolean;
                };
            }> = [];

            for (let blocknum = nextBlock; blocknum <= endBlock; blocknum++) {
                if (this.isShuttingDown) {
                    break;
                }

                jobs.push({
                    name: 'index-job',
                    data: {
                        blockNumber: blocknum.toString(),
                        chainId: chainId.toString(),
                    },
                    opts: {
                        jobId: `block-${chainId}-${blocknum}`,
                        attempts: 5,
                        backoff: { type: 'exponential', delay: 2000 },
                        removeOnComplete: true,
                        removeOnFail: false,
                    },
                });
            }

            if (jobs.length > 0) {
                await queue.addBulk(jobs);
                this.logger.log(
                    `[${chain.name} (${chainId})] Queued Blocks: ${nextBlock}..${nextBlock + BigInt(jobs.length - 1)} (${jobs.length})`,
                );
            }
        } catch (error) {
            this.logger.error(
                `[Chain ${chainId}] ${error instanceof Error ? error.message : String(error)}`,
            );
        } finally {
            this.syncingChains.delete(chainId);
        }
    }

    async syncBlocks(): Promise<void> {
        const chainIds = [...this.chainContexts.keys()];
        await Promise.allSettled(
            chainIds.map((chainId) => this.syncChain(chainId)),
        );
    }

    onModuleInit() {
        const isEnabled = this.configService.get<boolean>(
            'INDEXER_ENABLED',
            true,
        );

        if (!isEnabled) {
            this.logger.log('Indexer polling is disabled');
            return;
        }

        const connection = this.getRedisConnection();
        for (const [chainId, context] of this.chainContexts) {
            this.getOrCreateQueue(chainId);

            const worker = new Worker<IndexBlockJobData>(
                `${BLOCK_INDEXING_QUEUE}-${chainId}`,
                async (job) => {
                    const blockNumber = BigInt(job.data.blockNumber);
                    await this.indexBlockByNumber(blockNumber, chainId, false);
                    this.logger.log(
                        `[${context.chain.name} (${chainId})] Processed block ${blockNumber} (attempt ${job.attemptsMade + 1})`,
                    );
                },
                {
                    connection,
                    concurrency: 3,
                },
            );

            worker.on('failed', (job, error) => {
                const maxAttempts = job?.opts.attempts ?? 1;
                const currentAttempt = job?.attemptsMade ?? 1;

                this.logger.error(
                    `[${context.chain.name} (${chainId})] Block ${job?.data.blockNumber ?? 'unknown'} failed on attempt ${currentAttempt}/${maxAttempts}: ${error.message}`,
                );
            });

            context.worker = worker;
        }

        const activeChains = [...this.chainContexts.values()]
            .map(({ chain }) => `${chain.name} (${chain.id})`)
            .join(', ');
        this.logger.log(`Indexer polling started for chains: ${activeChains}`);

        this.scheduleNextPoll();
    }

    async onModuleDestroy() {
        this.isShuttingDown = true;
        if (this.pollTimer) {
            clearTimeout(this.pollTimer);
            this.pollTimer = null;
        }

        const closeTasks: Promise<void>[] = [];
        for (const context of this.chainContexts.values()) {
            if (context.worker) {
                closeTasks.push(context.worker.close());
            }
            if (context.queue) {
                closeTasks.push(context.queue.close());
            }
        }
        if (closeTasks.length === 0) {
            return;
        }

        let timeoutHandle: NodeJS.Timeout | undefined;
        const timeoutPromise = new Promise<void>((resolve) => {
            timeoutHandle = setTimeout(() => {
                this.logger.warn(
                    'Timed out waiting for BullMQ workers/queues to close',
                );
                resolve();
            }, 5000);
        });

        await Promise.race([Promise.allSettled(closeTasks), timeoutPromise]);
        if (timeoutHandle) {
            clearTimeout(timeoutHandle);
        }
    }

    private scheduleNextPoll(delayMs?: number) {
        if (this.isShuttingDown) return;

        const interval =
            delayMs ??
            this.configService.get<number>('INDEXER_POLL_INTERVAL_MS', 12000);

        this.pollTimer = setTimeout(() => {
            void this.syncBlocks().finally(() => {
                if (!this.isShuttingDown) {
                    this.scheduleNextPoll();
                }
            });
        }, interval);
    }
}
