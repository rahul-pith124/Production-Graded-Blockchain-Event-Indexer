import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createPublicClient,
  http,
  PublicClient,
  Block,
  Transaction,
} from 'viem';
import { BlockService } from 'src/block/block.service';
import { mainnet } from 'viem/chains';
import { TransactionDetail } from 'src/common/common.types';

@Injectable()
export class BlockchainService {
  private readonly client: PublicClient;
  private readonly logger = new Logger(BlockchainService.name);

  private mapBlockAndTransactions(
    blockDetails: Block,
    transactionDetails: Transaction[],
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

    return {
      blockDetails: blockMappedData,
      transactionDetails: transactionMappedData,
    };
  }

  constructor(
    private readonly configService: ConfigService,
    private readonly blockService: BlockService,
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

  async indexLatestBlock() {
    try {
      const latestBlockNumber = await this.getLatestBlock();
      const latestBlockDetailds = await this.client.getBlock({
        blockNumber: latestBlockNumber,
        includeTransactions: true,
      });
      const { blockDetails, transactionDetails } = this.mapBlockAndTransactions(
        latestBlockDetailds,
        latestBlockDetailds.transactions,
        mainnet.id,
      );

      const result = await this.blockService.saveBlockWithTransactions(
        blockDetails,
        transactionDetails,
      );

      return result;
    } catch (error: unknown) {
      this.logger.error(error instanceof Error ? error.message : String(error));

      throw error;
    }
  }
}
