import { Chain } from 'viem';
import { arbitrum, base, mainnet } from 'viem/chains';

export interface SupportedChainDefinition {
    chain: Chain;
    rpcEnvKey: string;
    startBlockEnvKeys: string[];
}

export const SUPPORTED_CHAINS: SupportedChainDefinition[] = [
    {
        chain: mainnet,
        rpcEnvKey: 'ETHEREUM_RPC_URL',
        startBlockEnvKeys: ['ETHEREUM_START_BLOCK', 'INDEXER_START_BLOCK'],
    },
    {
        chain: base,
        rpcEnvKey: 'BASE_RPC_URL',
        startBlockEnvKeys: ['BASE_START_BLOCK'],
    },
    {
        chain: arbitrum,
        rpcEnvKey: 'ARBITRUM_RPC_URL',
        startBlockEnvKeys: ['ARBITRUM_START_BLOCK'],
    },
];
