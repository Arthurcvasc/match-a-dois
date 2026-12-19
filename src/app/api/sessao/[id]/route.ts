import { apagar, estado } from "@/lib/servidor/sessao";
import { json, lidar, sessaoAutenticada } from "@/lib/servidor/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return lidar(async (db) => {
    const { papel, meta } = await sessaoAutenticada(db, req, id, "ler");
    return json(await estado(db, id, papel, meta));
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  return lidar(async (db) => {
    const { meta } = await sessaoAutenticada(db, req, id, "escrever");
    await apagar(db, id, meta);
    return json({ ok: true });
  });
}
