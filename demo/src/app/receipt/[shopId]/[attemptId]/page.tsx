import { Suspense } from 'react';
import { Receipt } from './Receipt';

type Params = Promise<{ shopId: string; attemptId: string }>;

// The ids come from the URL, so the page renders on request: wait for them inside a Suspense boundary.
export default function ReceiptPage({ params }: { params: Params }) {
  return (
    <Suspense>
      <ReceiptFor params={params} />
    </Suspense>
  );
}

async function ReceiptFor({ params }: { params: Params }) {
  const { shopId, attemptId } = await params;
  return <Receipt shopId={shopId} attemptId={attemptId} />;
}
