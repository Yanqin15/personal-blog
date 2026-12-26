import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-revalidate-secret');
  if (!secret || secret !== process.env.REVALIDATE_SECRET) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let body: { tags?: string[] };
  try {
    body = (await req.json()) as { tags?: string[] };
  } catch {
    return NextResponse.json({ ok: false, message: '请求体不是合法 JSON' }, { status: 400 });
  }
  const tags = body.tags || [];
  for (const tag of tags) {
    revalidateTag(tag);
  }
  if (tags.some((tag) => tag === 'posts' || tag === 'settings' || tag.startsWith('post:'))) {
    revalidatePath('/rss.xml');
    revalidatePath('/archives');
  }
  return NextResponse.json({ ok: true });
}
