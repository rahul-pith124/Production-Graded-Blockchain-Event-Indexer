import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPublicClient, http, PublicClient } from 'viem';
import { mainnet } from 'viem/chains';

@Injectable()
export class BlockchainService {
  private readonly client: PublicClient;
  constructor(private readonly configService: ConfigService) {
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

  async getLatestBlockDetails() {
    const latestBlockNumber = await this.getLatestBlock();
    return this.client.getBlock({
      blockNumber: latestBlockNumber,
      includeTransactions: true,
    });
  }
}
