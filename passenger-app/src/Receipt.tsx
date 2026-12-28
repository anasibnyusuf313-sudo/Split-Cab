import { useEffect, useState } from 'react';
import { api, rupee, type RideType } from './lib';

interface ReceiptRider {
  you: boolean; name: string; pickup?: string; drop?: string;
  soloFare: number; share: number; paid: boolean;
  paidAt?: string; paymentId?: string; // only on your own row
}
interface ReceiptData {
  id: string; type: RideType; womenOnly?: boolean; time: string; completedAt?: string;
  driver: { name: string; model?: string; plate?: string } | null;
  distanceKm: number; totalFare: number; riders: ReceiptRider[];
}

const when = (t: string) => new Date(t).toLocaleString([], { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Receipt({ rideId, back }: { rideId: string; back: () => void }) {
  const [r, setR] = useState<ReceiptData | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    window.scrollTo(0, 0);
    api<ReceiptData>(`/rides/${rideId}/receipt`).then(setR).catch(x => setErr((x as Error).message));
  }, [rideId]);

  const no = 'SC-' + rideId.slice(-8).toUpperCase();
  // The page title becomes the file name when the receipt is saved as a PDF
  useEffect(() => {
    const old = document.title;
    document.title = 'Split-Cab receipt ' + no;
    return () => { document.title = old; };
  }, [no]);

  const bar = (
    <div className="receipt-bar">
      <button className="btn line" onClick={back}>Back to my rides</button>
      {r && <button className="btn" onClick={() => window.print()}>Print or save as PDF</button>}
    </div>
  );
  const me = r?.riders.find(x => x.you);
  if (!r || !me) return <>{bar}{err ? <p className="err">{err}</p> : <p className="muted">Loading the receipt…</p>}</>;

  const shared = r.riders.length > 1;
  const solo = r.riders.reduce((a, x) => a + x.soloFare, 0);
  const shares = r.riders.reduce((a, x) => a + x.share, 0);
  const rounding = r.totalFare - shares; // only rides booked before shares were made to add up exactly
  const saved = me.soloFare - me.share;

  return (
    <>
      {bar}
      <article className="receipt">
        <div className="row spread">
          <div><h2>Split-Cab</h2><p className="soft">Ride receipt</p></div>
          <div className="num"><p><b>{no}</b></p><p className="soft">{when(r.completedAt || r.time)}</p></div>
        </div>

        <dl>
          <dt>Passenger</dt><dd>{me.name}</dd>
          <dt>Route</dt><dd>{me.pickup} to {me.drop}</dd>
          <dt>Ride type</dt><dd>{r.type === 'shared' ? (r.womenOnly ? 'Shared, women only' : 'Shared') : 'Normal'}</dd>
          <dt>Pickup time</dt><dd>{when(r.time)}</dd>
          {r.completedAt && <><dt>Completed</dt><dd>{when(r.completedAt)}</dd></>}
          {r.driver && <><dt>Driver</dt><dd>{[r.driver.name, r.driver.model, r.driver.plate].filter(Boolean).join(' · ')}</dd></>}
          <dt>Distance charged</dt><dd>{r.distanceKm} km</dd>
        </dl>

        <h4>{shared ? 'How the fare was split' : 'Fare'}</h4>
        <div className="scroll">
          <table>
            <thead><tr><th>Rider</th><th className="num">Fare alone</th><th className="num">Share</th><th>Payment</th></tr></thead>
            <tbody>
              {r.riders.map((x, i) => (
                <tr key={i}>
                  <td><b>{x.name}{x.you && ' (you)'}</b><div className="soft">{x.pickup} to {x.drop}</div></td>
                  <td className="num">{rupee(x.soloFare)}</td><td className="num">{rupee(x.share)}</td><td>{x.paid ? 'Paid' : 'Not paid yet'}</td>
                </tr>))}
              {rounding !== 0 && <tr><td colSpan={2}>Rounding</td><td className="num">{rounding < 0 ? '−' : ''}{rupee(Math.abs(rounding))}</td><td /></tr>}
              <tr className="total"><td>Cab total</td><td className="num">{rupee(solo)}</td><td className="num">{rupee(r.totalFare)}</td><td /></tr>
            </tbody>
          </table>
        </div>
        {shared && <p className="soft">Your share = cab total × your fare alone ÷ everyone’s fares alone = {rupee(r.totalFare)} × {rupee(me.soloFare)} ÷ {rupee(solo)} = {rupee(me.share)}, in whole rupees.</p>}

        <div className="due">
          <div>
            <p><b>{me.paid ? 'You paid' : 'You still have to pay'}</b></p>
            {saved > 0 && shared && <p className="soft">You saved {rupee(saved)} by sharing.</p>}
            {me.paid && me.paidAt && <p className="soft">Paid on {when(me.paidAt)}</p>}
            {me.paid && me.paymentId && <p className="soft">Razorpay payment ID: {me.paymentId}</p>}
          </div>
          <strong>{rupee(me.share)}</strong>
        </div>
      </article>
    </>
  );
}
