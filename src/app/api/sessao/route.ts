import { criarSessao } from "@/lib/servidor/sessao";
import { esquemas, json, lerCorpo, lidar, limitar } from "@/lib/servidor/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return lidar(async (db) => {
    await limitar(db, req, "criar");
    const corpo = await lerCorpo(req, esquemas.criar);
    return json(await criarSessao(db, corpo), 201);
  });
}
