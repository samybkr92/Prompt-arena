'use client';

import { useVaultSync } from '@/hooks/useVaultSync';

/**
 * Runs the vault sync for the whole app.
 *
 * It used to be mounted only on the arena, so a key added from the dialog on
 * the landing page — or removed there — never reached the account. Mounted at
 * the root it follows the keys wherever they are edited. Renders nothing.
 */
export function VaultSyncProvider() {
  useVaultSync();
  return null;
}
