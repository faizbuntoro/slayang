import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kanvas Presentasi — presentasi yang bergerak",
  description:
    "Buat presentasi di kanvas tak terbatas: tata ide, rancang jalur kamera, presentasikan dengan transisi sinematik, dan rekam sebagai video.",
};

// Terapkan tema tersimpan sebelum paint pertama agar tidak berkedip
const themeInit = `try{if(localStorage.getItem('prezi-kanvas-theme')==='light')document.documentElement.setAttribute('data-theme','light')}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Nama family harus persis seperti di desain karena juga dipakai
            oleh canvas 2D (thumbnail langkah) — jangan diganti next/font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Lora:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&family=Caveat:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
