const checkpoints = [
  { label: "Foundation", state: "Ready" },
  { label: "Domain + mock", state: "Next" },
  { label: "Core demo", state: "Queued" },
] as const;

export default function Home() {
  return (
    <main className="foundation-shell">
      <header className="foundation-header">
        <a className="wordmark" href="#top" aria-label="Electronic Wardrobe home">EW—01</a>
        <p>Digital wardrobe / social closet</p>
        <p>Foundation checkpoint</p>
      </header>

      <section className="foundation-hero" id="top">
        <div className="foundation-rail" aria-hidden="true"><span>Archive in progress</span></div>

        <div className="foundation-copy">
          <p className="eyebrow">Prototype first. Architecture aware.</p>
          <h1>Your closet,<span>composed.</span></h1>
          <p className="lede">
            A working foundation for cataloguing garments, composing outfits,
            and eventually sharing personal style—built one verified checkpoint at a time.
          </p>
        </div>

        <div className="garment-index" aria-label="Current project checkpoints">
          <div className="hanger-line" aria-hidden="true" />
          {checkpoints.map((checkpoint, index) => (
            <article key={checkpoint.label} className="checkpoint">
              <span>{String(index + 1).padStart(2, "0")}</span>
              <h2>{checkpoint.label}</h2>
              <p data-state={checkpoint.state}>{checkpoint.state}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="foundation-footer">
        <p>Next: domain contracts and deterministic mock data</p>
        <span>v0.1 / pre-demo</span>
      </footer>
    </main>
  );
}
