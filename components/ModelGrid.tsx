'use client';

import { ModelCard } from '@/components/ModelCard';
import type { Catalog } from '@/hooks/useModelCatalog';
import type { StreamMap } from '@/hooks/usePromptStream';
import { PROVIDERS, type ProviderKey } from '@/types';

interface ModelGridProps {
  providers: ProviderKey[];
  streams: StreamMap;
  selectedModels: Record<ProviderKey, string>;
  onModelChange: (provider: ProviderKey, modelId: string) => void;
  catalog: Catalog;
  disabled?: boolean;
}

export function ModelGrid({
  providers,
  streams,
  selectedModels,
  onModelChange,
  catalog,
  disabled,
}: ModelGridProps) {
  if (providers.length === 0) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6 md:h-full">
        <p className="max-w-xs text-center text-[13px] text-muted-foreground">
          No models selected. Pick one from the header to open a pane.
        </p>
      </div>
    );
  }

  return (
    // Column count drives the CSS grid via a data attribute — see .arena-grid.
    <div className="arena-grid min-h-0" data-count={Math.min(providers.length, 4)}>
      {providers.map((provider) => (
        <ModelCard
          key={provider}
          provider={provider}
          state={streams[provider]}
          catalog={catalog[provider]}
          selectedModel={selectedModels[provider] ?? PROVIDERS[provider].defaultModel}
          onModelChange={(modelId) => onModelChange(provider, modelId)}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
