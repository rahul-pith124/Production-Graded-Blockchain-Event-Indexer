import * as Joi from 'joi';

const blockNumberPattern = /^\d+$/;

export const envValidationSchema = Joi.object({
    NODE_ENV: Joi.string()
        .valid('development', 'test', 'production')
        .default('development'),

    APP_PORT: Joi.number().port().default(3000),

    DATABASE_HOST: Joi.string().required(),

    DATABASE_PORT: Joi.number().port().default(5432),

    DATABASE_NAME: Joi.string().required(),

    DATABASE_USER: Joi.string().required(),

    DATABASE_PASSWORD: Joi.string().required(),

    REDIS_HOST: Joi.string().required(),

    REDIS_PORT: Joi.number().port().default(6379),

    ETHEREUM_RPC_URL: Joi.string().uri().optional(),
    SEPOLIA_RPC_URL: Joi.string().uri().optional(),
    BASE_RPC_URL: Joi.string().uri().optional(),
    ARBITRUM_RPC_URL: Joi.string().uri().optional(),
    POLYGON_RPC_URL: Joi.string().uri().optional(),
    OPTIMISM_RPC_URL: Joi.string().uri().optional(),

    INDEXER_START_BLOCK: Joi.string().pattern(blockNumberPattern).optional(),
    ETHEREUM_START_BLOCK: Joi.string().pattern(blockNumberPattern).optional(),
    SEPOLIA_START_BLOCK: Joi.string().pattern(blockNumberPattern).optional(),
    BASE_START_BLOCK: Joi.string().pattern(blockNumberPattern).optional(),
    ARBITRUM_START_BLOCK: Joi.string().pattern(blockNumberPattern).optional(),
    POLYGON_START_BLOCK: Joi.string().pattern(blockNumberPattern).optional(),
    OPTIMISM_START_BLOCK: Joi.string().pattern(blockNumberPattern).optional(),

    INDEXER_ENABLED: Joi.boolean().default(true),

    INDEXER_POLL_INTERVAL_MS: Joi.number().integer().min(100).default(12000),

    INDEXER_BATCH_SIZE: Joi.number().integer().min(1).max( 50000 ).default(25),
}).or(
    'ETHEREUM_RPC_URL',
    'SEPOLIA_RPC_URL',
    'BASE_RPC_URL',
    'ARBITRUM_RPC_URL',
    'POLYGON_RPC_URL',
    'OPTIMISM_RPC_URL',
);
