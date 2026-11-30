import type { Metadata } from "next";
import Link from "next/link";
import { UserSwitcher } from "@/components/UserSwitcher";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clarke's Control Testing Workbench",
  description: "Design and operating effectiveness testing of controls, with AI-assisted evidence matching and human confirmation.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <header className="flex items-center justify-between bg-slate-900 px-6 py-3 text-white">
          <Link href="/" className="font-semibold tracking-tight">
            Clarke&apos;s Control Testing Workbench
          </Link>
          <div className="flex items-center gap-5">
            <Link href="/settings" className="text-sm text-slate-300 hover:text-white">
              Settings
            </Link>
            <UserSwitcher />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-6">{children}</main>
        <footer className="border-t border-slate-200 px-6 py-3 text-xs text-slate-500">
          AI-assisted; all conclusions human-confirmed.
        </footer>
      </body>
    </html>
  );
}
