import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { DashboardClient } from "@/features/dashboard/DashboardClient";

export const metadata = { title: "Dashboard" };

export default async function DashboardRoute() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin?callbackUrl=/dashboard");

  const [user, chatsCount, messagesCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true, email: true, image: true, createdAt: true },
    }),
    prisma.chat.count({ where: { userId: session.user.id } }),
    prisma.message.count({ where: { chat: { userId: session.user.id } } }),
  ]);

  if (!user) redirect("/auth/signin?callbackUrl=/dashboard");

  return <DashboardClient user={user} stats={{ chats: chatsCount, messages: messagesCount }} />;
}
