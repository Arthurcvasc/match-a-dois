import { troca } from "@/lib/servidor/sessao";
import { json, lidar, sessaoAutenticada } from "@/lib/servidor/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return lidar(async (db) => {
    const { papel } = await sessaoAutenticada(db, req, id, "ler");
    return json(await troca(db, id, papel));
  });
}
