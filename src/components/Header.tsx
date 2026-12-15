const BARS = Array.from({ length: 60 }, (_, i) => Math.max(6, (0.18 + 0.82 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.17 + 1))) * 140));

export function Header() {
  return (
    <header className="hero">
      <div className="wrap">
        <div>
          <h1>Turn any recording into text</h1>
          <p>Drop in a voice note, call or video and get a timestamped transcript. It runs on your own device, so nothing you upload is sent anywhere.</p>
        </div>
        <svg className="wave" viewBox="0 0 600 150" preserveAspectRatio="none" aria-hidden="true">
          {BARS.map((h, i) => (
            <rect key={i} x={i * 10 + 2} y={75 - h / 2} width={6} height={h} rx={3} />
          ))}
        </svg>
      </div>
    </header>
  );
}
