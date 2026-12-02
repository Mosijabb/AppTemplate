import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const chat = await prisma.chat.findFirst({ where: { id, userId: session.user.id } });
  if (!chat) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json();
  const messages = body.messages as Array<{
    role: "user" | "assistant";
    content: string;
    tokensIn?: number;
    tokensOut?: number;
  }>;

  await prisma.message.createMany({
    data: messages.map((m) => ({
      chatId: id,
      role: m.role,
      content: m.content,
      tokensIn: m.tokensIn,
      tokensOut: m.tokensOut,
    })),
  });

  await prisma.chat.update({ where: { id }, data: { updatedAt: new Date() } });

  return NextResponse.json({ success: true });
}