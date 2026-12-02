import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { PlaygroundClient } from "./PlaygroundClient";

export default async function PlaygroundPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin?callbackUrl=/playground");

  const chats = await prisma.chat.findMany({
    where: { userId: session.user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, model: true, updatedAt: true, _count: { select: { messages: true } } },
  });

  return <PlaygroundClient initialChats={chats.map((c) => ({ ...c, updatedAt: c.updatedAt.toISOString() }))} userId={session.user.id} />;
}