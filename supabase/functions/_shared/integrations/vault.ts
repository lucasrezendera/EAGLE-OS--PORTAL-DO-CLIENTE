import type { TokenPersistenceAdapter } from './token.ts';
import type { IntegrationSecretBundle } from './types.ts';

export interface VaultSqlClient {
  rpc(
    fn: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
  from(table: string): {
    update(values: Record<string, unknown>): {
      eq(col: string, val: unknown): PromiseLike<{ error: { message: string } | null }>;
    };
  };
}

export async function storeVaultSecret(
  client: VaultSqlClient,
  integrationId: string,
  bundle: IntegrationSecretBundle,
): Promise<void> {
  const { error } = await client.rpc('portal_integration_store_secret', {
    p_integration_id: integrationId,
    p_secret: JSON.stringify(bundle),
  });
  if (error) {
    throw new Error(`portal_integration_store_secret failed: ${error.message}`);
  }
}

export async function readVaultSecret(
  client: VaultSqlClient,
  integrationId: string,
): Promise<IntegrationSecretBundle | null> {
  const { data, error } = await client.rpc('portal_integration_read_secret', {
    p_integration_id: integrationId,
  });
  if (error) {
    throw new Error(`portal_integration_read_secret failed: ${error.message}`);
  }
  if (typeof data !== 'string' || !data) return null;
  try {
    return JSON.parse(data) as IntegrationSecretBundle;
  } catch {
    return null;
  }
}

export async function deleteVaultSecret(
  client: VaultSqlClient,
  integrationId: string,
): Promise<void> {
  const { error } = await client.rpc('portal_integration_delete_secret', {
    p_integration_id: integrationId,
  });
  if (error) {
    throw new Error(`portal_integration_delete_secret failed: ${error.message}`);
  }
}

export function createVaultTokenPersistence(client: VaultSqlClient): TokenPersistenceAdapter {
  return {
    async storeSecret(integrationId, bundle) {
      await storeVaultSecret(client, integrationId, bundle);
    },
    async markExpired(integrationId, friendlyMessage) {
      await client
        .from('portal_integrations')
        .update({
          status: 'expired',
          last_error: friendlyMessage,
        })
        .eq('id', integrationId);
    },
    async updateExpiresAt(integrationId, expiresAt) {
      await client
        .from('portal_integrations')
        .update({ token_expires_at: expiresAt })
        .eq('id', integrationId);
    },
  };
}
