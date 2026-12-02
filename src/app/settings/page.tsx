import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { SettingsClient } from "@/features/settings/SettingsClient";

export const metadata = { title: "Settings" };

export default async function SettingsRoute() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin?callbackUrl=/settings");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, image: true, createdAt: true, emailVerified: true },
  });

  if (!user) redirect("/auth/signin?callbackUrl=/settings");

  return <SettingsClient user={user} />;
}
