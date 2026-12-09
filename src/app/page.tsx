import Link from "next/link";
import { ArrowRight, CalendarDays, Crown } from "lucide-react";

export default function Home() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  return (
    <main className="cinema-shell home-shell">
      <div className="curtain curtain-left" />
      <div className="curtain curtain-right" />
      <div className="spotlight" />
      <div className="gold-dust" />
      <nav className="topnav">
        <Link href="/" className="brand">TABERNAGRAM</Link>
        <div>
          <Link href="/results">Hall da Fama</Link>
          <Link href="/admin">Organização</Link>
        </div>
      </nav>
      <section className="hero">
        <div className="eyebrow"><span /> primeira edição <span /></div>
        <div className="laurel">✦</div>
        <h1>TABERNAGRAM</h1>
        <p className="hero-subtitle">A noite em que o grupo entra para a história</p>
        <div className="countdown-card">
          <CalendarDays size={18} />
          <div><small>Período oficial de votação</small><strong>Definido pela organização</strong></div>
        </div>
        <Link className="gold-button" href="/voting">Participar da votação <ArrowRight size={18} /></Link>
        {!configured && (
          <div className="setup-alert">Supabase ainda não configurado. Copie <code>.env.example</code>, adicione as variáveis e execute <code>supabase/schema.sql</code>.</div>
        )}
        <Link className="ceremony-link" href="/ceremony"><Crown size={16} /> Assistir à cerimônia</Link>
      </section>
      <footer>Uma noite privada · Uma edição inesquecível</footer>
    </main>
  );
}
