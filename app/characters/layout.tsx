import Link from "next/link";

export default function CharactersLayout({ children }: { children: React.ReactNode }) {
  const tab = "rounded-full border border-cream/15 px-4 py-1.5 text-sm text-mauve transition hover:text-cream";
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-5 py-16 sm:py-24">
      <Link href="/" className="text-sm text-mauve transition hover:text-rose">← Back to our world</Link>
      <header className="mb-8 mt-8 text-center">
        <h1 className="font-serif text-4xl text-cream sm:text-5xl">Our Little Characters</h1>
        <p className="mt-3 font-serif italic text-blush">Two little versions of us, living in our little world.</p>
        <nav aria-label="Characters" className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/characters" className={tab}>Our bears</Link>
          <Link href="/characters/collection" className={tab}>Keepsakes</Link>
          <Link href="/characters/room" className={tab}>Our little room</Link>
        </nav>
      </header>
      {children}
    </main>
  );
}
