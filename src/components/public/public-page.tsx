import Link from 'next/link';

/** Plain layout for the public pages (privacy policy, delete account): no sign-in, no sidebar. */
export function PublicPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/" className="font-syne text-lg font-bold text-white">HomeGenny</Link>
          <nav className="flex gap-4 text-sm text-slate-400">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/delete-account" className="hover:text-white">Delete account</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="font-syne text-2xl font-bold text-white sm:text-3xl">{title}</h1>
        {updated && <p className="mt-2 text-sm text-slate-400">Last updated {updated}</p>}
        <div className="mt-8 space-y-6 text-[15px] leading-7 text-slate-300 [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-white [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-6">
          {children}
        </div>
      </main>
    </div>
  );
}
