import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { BLOCK_INDEXING_QUEUE } from 'src/common/constant.global';
import { IndexBlockJobData } from 'src/common/common.types';
import { BlockchainService } from './blockchain.service';

@Processor(BLOCK_INDEXING_QUEUE, { concurrency: 1 })
export class BlockIndexingProcessor extends WorkerHost {
    private readonly logger = new Logger(BlockIndexingProcessor.name);

    constructor(private readonly blockchainService: BlockchainService) {
        super();
    }

    async process(job: Job<IndexBlockJobData>): Promise<void> {
        const blockNumber = BigInt(job.data.blockNumber);

        await this.blockchainService.indexBlockByNumber(blockNumber);

        this.logger.log(
            `Processed block ${blockNumber} (attempt ${job.attemptsMade + 1})`,
        );
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job<IndexBlockJobData> | undefined, error: Error) {
        const maxAttempts = job?.opts.attempts ?? 1;
        const currentAttempt = job?.attemptsMade ?? 1;

        this.logger.error(
            `Block ${job?.data.blockNumber ?? 'unknown'} failed on attempt ${currentAttempt}/${maxAttempts}: ${error.message}`,
        );
    }
}
