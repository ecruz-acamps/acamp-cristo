import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/600.css";
import "@fontsource/spectral/600.css";
import "./estilo.css";

export const metadata = { title: "Acamp Cristo", icons: { icon: "/logo.png" } };
export const viewport = { themeColor: "#24405e" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (<html lang="pt-BR"><body>{children}</body></html>);
}
