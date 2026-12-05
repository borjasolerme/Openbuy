// /bank page on the person's phone: the bank asks for the OK above the threshold.
export default function BankPage() {
  return (
    <>
      <h1>Bank</h1>
      <p>«Pay €340 to Demo store?»</p>
      <p>
        <button disabled>Yes</button> <button disabled>No</button>
      </p>
      <p className="muted">TODO: show real pending payments and ask for the code (sandbox: 123).</p>
    </>
  );
}
