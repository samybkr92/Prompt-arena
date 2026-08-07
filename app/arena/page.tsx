'use client';

import * as React from 'react';

import { ApiKeyModal } from '@/components/ApiKeyModal';
import { ModelGrid } from '@/components/ModelGrid';
import { Navbar } from '@/components/Navbar';
import { PromptDock } from '@/components/PromptDock';
import { PromptHistoryDrawer } from '@/components/PromptHistoryDrawer';
import { useApiKeyStore } from '@/hooks/useApiKeyStore';
import { useModelCatalog } from '@/hooks/useModelCatalog';
import { usePromptStream } from '@/hooks/usePromptStream';
import { PROVIDER_KEYS, PROVIDERS, type ProviderKey, type StoredSession } from '@/types';

const defaultModels = () =>
  PROVIDER_KEYS.reduce(
    (acc, key) => {
      acc[key] = PROVIDERS[key].defaultModel;
      return acc;
    },
    {} as Record<ProviderKey, string>,
  );

export default function Page() {
  const [selectedProviders, setSelectedProviders] = React.useState<ProviderKey[]>([
    ...PROVIDER_KEYS,
  ]);
  const [selectedModels, setSelectedModels] =
    React.useState<Record<ProviderKey, string>>(defaultModels);

  const [prompt, setPrompt] = React.useState('');
  const [systemPrompt, setSystemPrompt] = React.useState('');
  const [temperature, setTemperature] = React.useState(0.7);

  const [apiKeysOpen, setApiKeysOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);

  const [isRefining, setIsRefining] = React.useState(false);
  const [refineError, setRefineError] = React.useState<string | null>(null);

  const { keys, endpoints } = useApiKeyStore();
  const catalog = useModelCatalog(keys, endpoints);
  const { streams, isRunning, startStream, stopStream, resetStreams, loadSession } =
    usePromptStream();

  const providersWithUserKey = React.useMemo(
    () => PROVIDER_KEYS.filter((p) => Boolean(keys[p])),
    [keys],
  );

  const handleToggleProvider = React.useCallback((provider: ProviderKey) => {
    setSelectedProviders((prev) =>
      prev.includes(provider)
        ? prev.filter((p) => p !== provider)
        : // Keep panes in canonical order regardless of toggle sequence.
          PROVIDER_KEYS.filter((p) => p === provider || prev.includes(p)),
    );
  }, []);

  const handleModelChange = React.useCallback((provider: ProviderKey, modelId: string) => {
    setSelectedModels((prev) => ({ ...prev, [provider]: modelId }));
  }, []);

  const handleRun = React.useCallback(() => {
    void startStream({
      prompt,
      systemPrompt,
      temperature,
      selectedProviders,
      selectedModels,
      customApiKeys: keys,
      customEndpoints: endpoints,
    });
  }, [
    endpoints,
    keys,
    prompt,
    selectedModels,
    selectedProviders,
    startStream,
    systemPrompt,
    temperature,
  ]);

  const handleClear = React.useCallback(() => {
    setPrompt('');
    setSystemPrompt('');
    setRefineError(null);
    resetStreams();
  }, [resetStreams]);

  const handleRefine = React.useCallback(async () => {
    if (!prompt.trim() || isRefining) return;

    setIsRefining(true);
    setRefineError(null);

    try {
      const res = await fetch('/api/refine-prompt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(keys.google ? { 'x-google-api-key': keys.google } : {}),
        },
        body: JSON.stringify({ rawPrompt: prompt }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? `Refine failed (${res.status})`);
      if (data.refinedPrompt) setPrompt(data.refinedPrompt);
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : 'Prompt refinement failed.');
    } finally {
      setIsRefining(false);
    }
  }, [isRefining, keys.google, prompt]);

  const handleLoadSession = React.useCallback(
    (session: StoredSession) => {
      setPrompt(session.userPrompt);
      setSystemPrompt(session.systemInstruction ?? '');
      setTemperature(session.temperature);

      const stored = session.responses
        .map((r) => r.provider as ProviderKey)
        .filter((p) => PROVIDER_KEYS.includes(p));

      if (stored.length > 0) {
        setSelectedProviders(PROVIDER_KEYS.filter((p) => stored.includes(p)));
        setSelectedModels((prev) => {
          const next = { ...prev };
          for (const response of session.responses) {
            const provider = response.provider as ProviderKey;
            const known = PROVIDERS[provider]?.models.some((m) => m.id === response.modelName);
            if (known) next[provider] = response.modelName;
          }
          return next;
        });
      }

      loadSession(session);
    },
    [loadSession],
  );

  return (
    // Phones scroll the whole page; md+ pins the shell and scrolls inside panes.
    <div className="app-shell">
      <Navbar
        selectedProviders={selectedProviders}
        onToggleProvider={handleToggleProvider}
        providersWithUserKey={providersWithUserKey}
        onOpenApiKeys={() => setApiKeysOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        disabled={isRunning}
      />

      <main className="app-main safe-x p-3">
        <ModelGrid
          providers={selectedProviders}
          streams={streams}
          selectedModels={selectedModels}
          onModelChange={handleModelChange}
          catalog={catalog}
          disabled={isRunning}
        />
      </main>

      <PromptDock
        prompt={prompt}
        onPromptChange={setPrompt}
        systemPrompt={systemPrompt}
        onSystemPromptChange={setSystemPrompt}
        temperature={temperature}
        onTemperatureChange={setTemperature}
        isRunning={isRunning}
        onRun={handleRun}
        onStop={stopStream}
        onClear={handleClear}
        onRefine={handleRefine}
        isRefining={isRefining}
        refineError={refineError}
        selectedCount={selectedProviders.length}
      />

      <ApiKeyModal open={apiKeysOpen} onOpenChange={setApiKeysOpen} />
      <PromptHistoryDrawer
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        onLoad={handleLoadSession}
      />
    </div>
  );
}
