import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const chats = await prisma.chat.findMany({
    where: { userId: session.user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, model: true, updatedAt: true, _count: { select: { messages: true } } },
  });

  return NextResponse.json(chats);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const chat = await prisma.chat.create({
    data: {
      userId: session.user.id,
      title: body.title || "New Chat",
      model: body.model || "openrouter/auto",
    },
  });

  return NextResponse.json(chat);
}