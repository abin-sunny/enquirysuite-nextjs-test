import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "EnquirySuite Next.js Test",
  description: "Test form for EnquirySuite Next.js integration",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "2rem", background: "#f7f7f8", color: "#111" }}>
        {children}
      </body>
    </html>
  );
}
