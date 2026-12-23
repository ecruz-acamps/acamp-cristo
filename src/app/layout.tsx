import "./estilo.css";
export const metadata = { title: "Acamp Cristo" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (<html lang="pt-BR"><body>{children}</body></html>);
}
