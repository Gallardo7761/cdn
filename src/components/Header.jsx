export default function Header({ count }) {
  return (
    <kb-header site="cdn" tag={`archivos públicos · ${count} elementos aquí`}>
      <a className="kb-btn kb-btn--sm kb-btn--ghost" href="https://www.killobyte.es">er çentro ↗</a>
    </kb-header>
  );
}
