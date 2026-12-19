import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { enquiries } from "@/db/schema";

const enquiry = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254).toLowerCase(),
  business: z.string().trim().min(1).max(180),
  tools: z.string().trim().max(250),
  workflow: z.string().trim().min(1).max(2000),
  fax: z.literal(""),
}).strict();

const respond = (status: number) =>
  Response.json({ ok: status === 201 }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return respond(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return respond(415);
  if (Number(request.headers.get("content-length")) > 16384) return respond(413);

  const body = await request.text();
  if (body.length > 16384) return respond(413);
  let data;
  try {
    data = enquiry.safeParse(JSON.parse(body));
  } catch {
    return respond(400);
  }
  if (!data.success) return respond(400);

  const { id, name, email, business, tools, workflow } = data.data;
  try {
    const db = getDb();
    // Reuse the same id on retries, including when the first response was lost.
    const [existing] = await db.select({ id: enquiries.id }).from(enquiries)
      .where(sql`${enquiries.id} = ${id}`).limit(1);
    if (existing) return respond(201);

    const [recent] = await db.select({
      total: sql<number>`count(*)`,
      fromEmail: sql<number>`count(case when ${enquiries.email} = ${email} then 1 end)`,
    }).from(enquiries).where(sql`${enquiries.createdAt} > datetime('now', '-10 minutes')`);
    if (recent.total >= 100 || recent.fromEmail >= 5) return respond(429);

    await db.insert(enquiries).values({ id, name, email, business, tools, workflow })
      .onConflictDoNothing();
    return respond(201);
  } catch {
    return respond(503);
  }
}
