import { MERCHANT, PRODUCTS, formatEur } from '@/lib/products';

// Demo store. Agents use the API (/api/products, /api/checkout); this page is for people.
export default function StorePage() {
  return (
    <>
      <h1>{MERCHANT}</h1>
      <ul>
        {PRODUCTS.map((p) => (
          <li key={p.id}>
            {p.name} — {formatEur(p.price)}
          </li>
        ))}
      </ul>
    </>
  );
}
