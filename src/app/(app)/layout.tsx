import { requirePageSession } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await requirePageSession();
  return children;
}
