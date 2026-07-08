import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Lupe AI — Panel',
  description: 'Panel de administración del vendedor inteligente de Tiendas Lupe',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
