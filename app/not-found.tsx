import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-[11px] tracking-widest text-muted-foreground">404</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-[-0.02em]">Nothing here</h1>
      <p className="mt-2 max-w-sm text-[13px] text-muted-foreground">
        That page doesn&apos;t exist. The arena is where the models are.
      </p>
      <Link
        href="/arena"
        className="mt-7 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
      >
        Open the arena
      </Link>
    </div>
  );
}
