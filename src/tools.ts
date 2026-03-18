import { tool } from 'ai';
import { z } from 'zod';
import { AxonClient } from '@axonfi/sdk';

/**
 * Creates all Axon tools bound to a configured AxonClient instance.
 * Each tool handles EIP-712 signing and relayer communication automatically.
 */
export function buildTools(client: AxonClient) {
  // --------------------------------------------------------------------------
  // pay — send a payment from the vault
  // --------------------------------------------------------------------------
  const pay = tool({
    description:
      'Send a payment from the Axon vault to a recipient address. ' +
      'Amounts are human-readable (e.g. "5.00" for 5 USDC). ' +
      'The payment goes through policy checks and AI verification if configured.',
    parameters: z.object({
      to: z
        .string()
        .regex(/^0x[a-fA-F0-9]{40}$/)
        .describe('Recipient wallet address (0x...)'),
      amount: z.string().describe('Payment amount in human-readable form (e.g. "10.50" for 10.50 tokens)'),
      token: z
        .string()
        .optional()
        .describe('Token symbol (e.g. "USDC", "WETH") or address. Defaults to USDC if omitted.'),
      memo: z.string().optional().describe('Human-readable payment description (e.g. "API call #1234 — weather data")'),
    }),
    execute: async ({ to, amount, token, memo }) => {
      const result = await client.pay({
        to: to as `0x${string}`,
        amount,
        token: (token ?? 'USDC') as any,
        ...(memo !== undefined && { memo }),
      });

      return {
        requestId: result.requestId,
        status: result.status,
        ...(result.txHash && { txHash: result.txHash }),
        ...(result.reason && { reason: result.reason }),
      };
    },
  });

  // --------------------------------------------------------------------------
  // swap — in-vault token rebalancing
  // --------------------------------------------------------------------------
  const swap = tool({
    description:
      'Swap tokens within the Axon vault (rebalancing). Tokens stay in the vault — ' +
      'no external recipient. Amounts are human-readable (e.g. "100.00").',
    parameters: z.object({
      fromToken: z.string().describe('Source token symbol (e.g. "USDC") or address'),
      toToken: z.string().describe('Destination token symbol (e.g. "WETH") or address'),
      amount: z.string().describe('Maximum amount of fromToken to spend in human-readable form (e.g. "100.00")'),
    }),
    execute: async ({ fromToken, toToken, amount }) => {
      const result = await client.swap({
        fromToken: fromToken as any,
        toToken: toToken as any,
        maxFromAmount: amount,
        // Set minToAmount to 0 — the relayer's slippage guard protects against bad fills
        minToAmount: '0',
      });

      return {
        requestId: result.requestId,
        status: result.status,
        ...(result.txHash && { txHash: result.txHash }),
        ...(result.reason && { reason: result.reason }),
      };
    },
  });

  // --------------------------------------------------------------------------
  // executeProtocol — DeFi protocol interaction
  // --------------------------------------------------------------------------
  const executeProtocol = tool({
    description:
      'Execute a DeFi protocol call from the Axon vault. The vault approves tokens ' +
      'to the target protocol, calls it with the provided calldata, then revokes approvals. ' +
      'The target protocol must be approved on the vault first.',
    parameters: z.object({
      target: z
        .string()
        .regex(/^0x[a-fA-F0-9]{40}$/)
        .describe('Target protocol contract address (0x...)'),
      calldata: z
        .string()
        .regex(/^0x[a-fA-F0-9]*$/)
        .describe('Hex-encoded calldata to send to the protocol (0x...)'),
      tokens: z
        .array(z.string())
        .optional()
        .describe('Token symbols or addresses to approve to the protocol (e.g. ["USDC"])'),
      amounts: z
        .array(z.string())
        .optional()
        .describe('Approval amounts for each token in human-readable form (e.g. ["100.00"])'),
      memo: z.string().optional().describe('Human-readable description of the protocol interaction'),
      protocolName: z
        .string()
        .optional()
        .describe('Human-readable protocol name (e.g. "Uniswap Swap", "Aave Deposit")'),
    }),
    execute: async ({ target, calldata, tokens, amounts, memo, protocolName }) => {
      const result = await client.execute({
        protocol: target as `0x${string}`,
        callData: calldata as `0x${string}`,
        ...(tokens && { tokens: tokens as any[] }),
        ...(amounts && { amounts }),
        ...(memo !== undefined && { memo }),
        ...(protocolName !== undefined && { protocolName }),
      });

      return {
        requestId: result.requestId,
        status: result.status,
        ...(result.txHash && { txHash: result.txHash }),
        ...(result.reason && { reason: result.reason }),
      };
    },
  });

  // --------------------------------------------------------------------------
  // getBalance — check vault token balance
  // --------------------------------------------------------------------------
  const getBalance = tool({
    description:
      'Check the vault balance for a specific token. Returns the balance in both ' +
      'raw base units and a human-readable formatted string.',
    parameters: z.object({
      token: z
        .string()
        .optional()
        .describe('Token symbol (e.g. "USDC", "WETH") or address. Defaults to USDC if omitted.'),
    }),
    execute: async ({ token }) => {
      const symbol = token ?? 'USDC';
      let tokenAddress: `0x${string}`;
      let decimals: number;

      try {
        tokenAddress = client.tokenAddress(symbol);
        decimals = client.tokenDecimals(symbol);
      } catch {
        // If not a known symbol, treat as raw address and fetch via vault value for context
        tokenAddress = symbol as `0x${string}`;
        decimals = 18; // default assumption for unknown tokens
      }

      const balance = await client.getBalance(tokenAddress);
      const divisor = 10 ** decimals;
      const humanReadable = (Number(balance) / divisor).toFixed(decimals <= 6 ? decimals : 6);

      return {
        token: symbol,
        address: tokenAddress,
        balance: balance.toString(),
        formatted: humanReadable,
        decimals,
      };
    },
  });

  // --------------------------------------------------------------------------
  // getVaultValue — total vault USD value
  // --------------------------------------------------------------------------
  const getVaultValue = tool({
    description:
      'Get the total USD value of the Axon vault with a per-token breakdown. ' +
      'Returns the aggregate value and each token holding with its USD price and balance.',
    parameters: z.object({}),
    execute: async () => {
      const value = await client.getVaultValue();

      return {
        totalValueUsd: value.totalValueUsd,
        tokens: value.tokens.map((t) => ({
          symbol: t.symbol,
          balance: t.balance,
          decimals: t.decimals,
          priceUsd: t.priceUsd,
          valueUsd: t.valueUsd,
        })),
      };
    },
  });

  return { pay, swap, executeProtocol, getBalance, getVaultValue };
}
