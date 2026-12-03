import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

// Clean rounded font, like the design
const font = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-main' });

export const metadata: Metadata = {
  title: 'SafeMate Admin',
  description: 'Admin portal for SafeMate Trip',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}