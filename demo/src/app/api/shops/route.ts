import { connection } from 'next/server';
import { getShopStore } from '@/lib/openbuy';
import { RAIL_LABEL, SHOPS } from '@/lib/shops';

// The agent's stores and whether their payments are set up (keys in demo/.env.local).
export async function GET(request: Request) {
  await connection();
  const origin = new URL(request.url).origin;
  const shops = await Promise.all(
    SHOPS.map(async ({ id, name, rail, sells }) => {
      const store = await getShopStore(id, origin)!;
      return { id, name, rail, sells, paysWith: RAIL_LABEL[rail], missingSetup: store.rail.missingSetup() };
    }),
  );
  return Response.json({ shops });
}
