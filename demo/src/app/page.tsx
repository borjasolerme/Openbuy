// Dashboard (localhost:3000): log of every attempt + 3D globe with arcs.
export default function DashboardPage() {
  return (
    <>
      <h1>Dashboard</h1>
      <p className="muted">TODO: 3D globe with arcs (three.js).</p>
      <h2>Log of every attempt</h2>
      <table>
        <thead>
          <tr>
            <th>Agent</th>
            <th>Amount</th>
            <th>Result</th>
            <th>Reason</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={4} className="muted">
              No attempts yet.
            </td>
          </tr>
        </tbody>
      </table>
    </>
  );
}
