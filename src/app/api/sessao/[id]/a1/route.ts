import { enviarA1 } from "@/lib/servidor/sessao";
import { esquemas, json, lerCorpo, lidar, sessaoAutenticada } from "@/lib/servidor/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return lidar(async (db) => {
    const { papel, meta } = await sessaoAutenticada(db, req, id, "escrever");
    const corpo = await lerCorpo(req, esquemas.a1);
    await enviarA1(db, id, papel, meta, corpo);
    return json({ ok: true });
  });
}
