import { AxonClient } from '@axonfi/sdk';
import { buildTools } from './tools';

export interface AxonToolsConfig {
  /** Axon relayer URL. Defaults to https://relay.axonfi.xyz */
  relayerUrl?: string;
  /** Bot private key (0x-prefixed hex). Used to sign EIP-712 payment intents. */
  botPrivateKey: `0x${string}`;
  /** Vault contract address (0x-prefixed). */
  vaultAddress: `0x${string}`;
  /** Chain ID (e.g. 8453 for Base, 42161 for Arbitrum). */
  chainId: number;
}

/**
 * Create Axon tools for use with the Vercel AI SDK.
 *
 * Returns an object of tools compatible with `generateText()`, `streamText()`,
 * and `generateObject()` from the `ai` package.
 *
 * @example
 * ```ts
 * import { generateText } from 'ai';
 * import { openai } from '@ai-sdk/openai';
 * import { createAxonTools } from '@axonfi/plugin-vercel-ai';
 *
 * const axonTools = createAxonTools({
 *   botPrivateKey: '0x...',
 *   vaultAddress: '0x...',
 *   chainId: 8453,
 * });
 *
 * const { text } = await generateText({
 *   model: openai('gpt-4o'),
 *   tools: axonTools,
 *   prompt: 'Send 5 USDC to 0x...',
 * });
 * ```
 */
export function createAxonTools(config: AxonToolsConfig) {
  const client = new AxonClient({
    relayerUrl: config.relayerUrl,
    botPrivateKey: config.botPrivateKey,
    vaultAddress: config.vaultAddress,
    chainId: config.chainId,
  });

  return buildTools(client);
}

export type { AxonToolsConfig as CreateAxonToolsConfig };
export { buildTools } from './tools';
