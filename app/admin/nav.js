// Nagłówek panelu organizatora: tytuł po lewej, nawigacja po prawej.
export default function AdminHeader({ title }) {
  return (
    <header className="admin-head">
      <div>
        <h1>WAWERSKI KILLER</h1>
        <p className="sub">{title}</p>
      </div>
      <nav className="admin-nav">
        <a href="/tv" target="_blank" rel="noreferrer">
          Ekran TV
        </a>
      </nav>
    </header>
  );
}
