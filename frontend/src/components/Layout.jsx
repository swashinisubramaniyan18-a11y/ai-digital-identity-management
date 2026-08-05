import Navbar from './Navbar';

export default function Layout({ children }) {
  return (
    <div className="app-shell">
      <Navbar />
      <main className="page-content">{children}</main>
      <footer className="app-footer">
        AI Digital Identity Management System · PERN + Rule-Based AI Risk Engine
      </footer>
    </div>
  );
}
