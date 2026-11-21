/**
 * Saytga birinchi kirishdagi yuklagich (splash).
 *
 * Server komponent — HTML bilan birga keladi va JS yuklanmasdan OLDIN
 * ko'rinadi. Animatsiya to'liq CSS'da (globals.css → .site-loader):
 *   1. atrofdagi nuqtalar markazga yig'iladi,
 *   2. kitob muqovasi chiziq bo'lib chiziladi, keyin rang bilan to'ladi,
 *   3. sahifalar ochiladi, uchqun chaqnaydi, "Sifat Library" yozuvi chiqadi,
 *   4. progress chiziq to'ladi va yuklagich silliq yo'qoladi.
 *
 * Yo'qolish: sahifa yuklangach (min. ~2.5 s) <html> ga `loader-done` klassi
 * qo'yiladi; JS ishlamasa ham CSS o'zi 3.4 s da yashiradi. Bir seansda faqat
 * BIRINCHI ochilishda ko'rsatiladi (sessionStorage) — keyingi yangilashlarda
 * kitobxonni kuttirmaydi.
 */

// Nuqtalar joylashuvi — deterministik (SSR va klient bir xil chizadi).
const DOTS = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.35;
  const r = 26 + ((i * 37) % 24); // 26–49 vmin
  return {
    x: (Math.cos(angle) * r).toFixed(1),
    y: (Math.sin(angle) * r).toFixed(1),
    d: ((i * 0.137) % 0.55).toFixed(2),
    accent: i % 7 === 0,
  };
});

export const SITE_LOADER_HEAD_SCRIPT = `(function(){try{var h=document.documentElement;if(sessionStorage.getItem('sl-loaded')){h.setAttribute('data-loaded','');return}sessionStorage.setItem('sl-loaded','1');var t0=Date.now();function done(){var w=Math.max(0,2500-(Date.now()-t0));setTimeout(function(){h.classList.add('loader-done');setTimeout(function(){h.setAttribute('data-loaded','')},700)},w)}if(document.readyState==='complete')done();else window.addEventListener('load',done)}catch(e){}})();`;

export function SiteLoader() {
  return (
    <div className="site-loader" aria-hidden="true">
      <div className="site-loader-dots">
        {DOTS.map((p, i) => (
          <i
            key={i}
            className={p.accent ? "is-accent" : undefined}
            style={{ ["--x" as string]: `${p.x}vmin`, ["--y" as string]: `${p.y}vmin`, animationDelay: `${p.d}s` }}
          />
        ))}
      </div>

      <svg className="site-loader-logo" viewBox="0 0 64 64" focusable="false">
        <defs>
          <linearGradient id="sl-ld-cover" x1="7" y1="16" x2="57" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#1E40AF" />
            <stop offset="0.45" stopColor="#2563EB" />
            <stop offset="1" stopColor="#60A5FA" />
          </linearGradient>
          <linearGradient id="sl-ld-page" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#E0E7FF" />
          </linearGradient>
        </defs>
        {/* Muqova — avval kontur chiziladi, keyin to'ladi */}
        <g className="sl-ld-cover" stroke="url(#sl-ld-cover)" strokeWidth="2" strokeLinejoin="round">
          <path pathLength={1} d="M7 15.5 C14.5 12.5 23 13.5 29.5 19.5 L29.5 53 C23 47.5 14.5 46.5 7 49.5 Z" />
          <path pathLength={1} d="M57 15.5 C49.5 12.5 41 13.5 34.5 19.5 L34.5 53 C41 47.5 49.5 46.5 57 49.5 Z" />
        </g>
        {/* Sahifalar — o'rtadan tashqariga ochiladi */}
        <g fill="url(#sl-ld-page)">
          <path className="sl-ld-page sl-ld-page-l" d="M13 20 C18.5 18.3 23.5 19.2 27.5 22.6 L27.5 48.6 C23.5 45.2 18.5 44.4 13 45.6 Z" />
          <path className="sl-ld-page sl-ld-page-r" d="M51 20 C45.5 18.3 40.5 19.2 36.5 22.6 L36.5 48.6 C40.5 45.2 45.5 44.4 51 45.6 Z" />
        </g>
        {/* Uchqun */}
        <g fill="#2563EB">
          <path className="sl-ld-spark" d="M32 2.5 C32.9 7.2 34.8 9.1 39.5 10 C34.8 10.9 32.9 12.8 32 17.5 C31.1 12.8 29.2 10.9 24.5 10 C29.2 9.1 31.1 7.2 32 2.5 Z" />
          <path className="sl-ld-spark sl-ld-spark-2" d="M44.5 3.6 C44.8 5.2 45.3 5.7 46.9 6 C45.3 6.3 44.8 6.8 44.5 8.4 C44.2 6.8 43.7 6.3 42.1 6 C43.7 5.7 44.2 5.2 44.5 3.6 Z" />
        </g>
      </svg>

      <p className="site-loader-word">
        <span className="sl-ld-w1">Sifat</span> <span className="sl-ld-w2">Library</span>
      </p>

      <div className="site-loader-bar">
        <span />
      </div>
    </div>
  );
}
