import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "MR Reporting | Medjura Lifecare",
  description: "Medjura Lifecare MR Reporting & Stock/Sales Portal",
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-[#f3f6fb] text-[#1f2a4d] dark:bg-[#0f1426] dark:text-[#e8ecf8]">
      {children}
    </div>
  );
}
