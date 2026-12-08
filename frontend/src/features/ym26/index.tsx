import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { isAxiosError } from 'axios';
import api from '../../services/api';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { ContentCard } from '../../components/ContentCard';
import { SelectField } from '../../components/SelectField';
import { Table, TableRow } from '../../components/Table';
import '../ym29/ym29.css';

interface Operations {
  orders: { id: string; destination: string; destination_district: string; delivery_date: string; status: string; buyer_name: string; driver_name: string | null; load_kg: string }[];
  vehicles: { id: string; driver_name: string; capacity_kg: string; registration: string }[];
  incidents: { id: string; description: string; status: string; created_at: string }[];
  disputes: { id: string; reason: string; status: string; disputed_kg: string; held_cents: string }[];
}

const blank = { value: '', label: 'Select an option', disabled: true };

export default function YM26() {
  const { pathname } = useLocation();
  const dispatch = pathname.startsWith('/admin/dispatch');
  const incidents = pathname.startsWith('/admin/incidents');
  const disputes = pathname.startsWith('/admin/disputes');
  const [data, setData] = useState<Operations>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [revision, setRevision] = useState(0);
  const [disputeId, setDisputeId] = useState('');
  const [incidentId, setIncidentId] = useState('');
  const disputed = data?.disputes.find(({ id }) => id === disputeId);

  useEffect(() => {
    const controller = new AbortController();
    api.get<Operations>('/ym26/operations', { signal: controller.signal })
      .then(({ data: result }) => setData(result))
      .catch(() => { if (!controller.signal.aborted) setError('Order operations could not be loaded.'); });
    return () => controller.abort();
  }, [revision]);

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.post(`/ym26/orders/${orderId}/dispatch`, {
        vehicleId,
        scheduledStart: new Date(start).toISOString(),
        scheduledEnd: new Date(end).toISOString(),
      });
      setNotice('Trip assigned. The driver can now see the pickup stops.');
      setOrderId('');
      setVehicleId('');
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(isAxiosError(cause) ? cause.response?.data?.error || 'Could not assign the trip.' : 'Enter a valid dispatch time window.');
    } finally {
      setBusy(false);
    }
  }

  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!disputed) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const settlementCents = String(form.get('settlement'));
      const refundCents = (BigInt(disputed.held_cents) - BigInt(settlementCents)).toString();
      await api.post(`/ym19/disputes/${disputed.id}/resolve`, {
        resolvedKg: form.get('quantity'), settlementCents, refundCents, resolution: form.get('resolution'),
      });
      setNotice('Dispute resolved and remaining escrow distributed.');
      setDisputeId('');
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(isAxiosError(cause) ? cause.response?.data?.error || 'Could not resolve the dispute.' : 'Enter a valid settlement amount.');
    } finally {
      setBusy(false);
    }
  }

  async function finishIncident(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.post(`/ym26/incidents/${incidentId}/resolve`, { resolution: form.get('resolution') });
      setNotice('Incident resolved.');
      setIncidentId('');
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(isAxiosError(cause) ? cause.response?.data?.error || 'Could not resolve the incident.' : 'Could not resolve the incident.');
    } finally { setBusy(false); }
  }

  const queue = data?.orders.filter(({ status }) => status === 'confirmed') ?? [];
  const order = queue.find(({ id }) => id === orderId);
  return <div className="ym29-stack">
    <div className="ym29-header-actions" aria-label="Operations pages">
      <Link to="/admin/orders">Orders</Link>
      <Link to="/admin/dispatch">Dispatch</Link>
      <Link to="/admin/incidents">Incidents</Link>
      <Link to="/admin/disputes">Disputes</Link>
    </div>
    {error && <Alert type="error">{error}</Alert>}
    {notice && <Alert type="success">{notice}</Alert>}
    {!data && !error && <p role="status">Loading operations…</p>}
    {data && dispatch && <ContentCard title="Assign a delivery" subtitle="Choose a confirmed order and an available vehicle for its pickup route.">
      {queue.length === 0 ? <p>There are no confirmed orders waiting for dispatch.</p> :
        <form className="ym29-stack" onSubmit={(event) => void assign(event)}>
          <SelectField label="Confirmed order" required value={orderId} onChange={(event) => { setOrderId(event.target.value); setVehicleId(''); }}
            options={[blank, ...queue.map((item) => ({ value: item.id, label: `${item.buyer_name} · ${item.destination} · ${Number(item.load_kg)} kg` }))]} />
          <SelectField label="Driver and vehicle" required value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}
            options={[blank, ...data.vehicles.map((item) => ({ value: item.id, label: `${item.driver_name} · ${item.registration} · ${Number(item.capacity_kg)} kg`, disabled: !!order && Number(item.capacity_kg) < Number(order.load_kg) }))]} />
          <div className="ym29-two-col">
            <label className="ym-field">Scheduled start<input type="datetime-local" required value={start} onChange={(event) => setStart(event.target.value)} /></label>
            <label className="ym-field">Scheduled end<input type="datetime-local" required value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          </div>
          <Button type="submit" disabled={busy || !orderId || !vehicleId}>{busy ? 'Assigning…' : 'Assign delivery'}</Button>
        </form>}
    </ContentCard>}
    {data && (disputes ? <ContentCard title="Delivery disputes">
      {data.disputes.length ? <Table headers={['Reason', 'Disputed quantity', 'Status', 'Action']}>{data.disputes.map((item) =>
        <TableRow key={item.id}><td>{item.reason}</td><td>{Number(item.disputed_kg)} kg</td><td>{item.status.replaceAll('_', ' ')}</td><td>{item.status !== 'resolved' && <Button variant="secondary" onClick={() => setDisputeId(item.id)}>Review</Button>}</td></TableRow>)}</Table> : <p>No delivery disputes have been filed.</p>}
      {disputed && <form className="ym29-stack" key={disputeId} onSubmit={(event) => void resolve(event)}>
        <p>{disputed.held_cents} cents in escrow. Any amount left after settlement is refunded to the buyer.</p>
        <label className="ym-field">Accepted quantity (kg)<input name="quantity" type="number" min="0" max={disputed.disputed_kg} step="0.001" required defaultValue="0" /></label>
        <label className="ym-field">Settlement to farmer (cents)<input name="settlement" type="number" min="0" max={disputed.held_cents} step="1" required defaultValue="0" /></label>
        <label className="ym-field">Resolution<textarea name="resolution" required maxLength={1000} /></label>
        <Button type="submit" disabled={busy}>{busy ? 'Resolving…' : 'Resolve dispute'}</Button>
      </form>}
    </ContentCard> : incidents ? <ContentCard title="Reported incidents">
      {data.incidents.length ? <Table headers={['Reported', 'Description', 'Status', 'Action']}>{data.incidents.map((item) =>
        <TableRow key={item.id}><td>{new Date(item.created_at).toLocaleString()}</td><td>{item.description}</td><td>{item.status.replaceAll('_', ' ')}</td><td>{item.status !== 'resolved' && <Button variant="secondary" onClick={() => setIncidentId(item.id)}>Review</Button>}</td></TableRow>)}</Table> : <p>No incidents have been reported.</p>}
      {incidentId && <form className="ym29-stack" key={incidentId} onSubmit={(event) => void finishIncident(event)}>
        <label className="ym-field">Resolution<textarea name="resolution" required minLength={3} maxLength={1000} /></label>
        <Button type="submit" disabled={busy}>{busy ? 'Resolving…' : 'Resolve incident'}</Button>
      </form>}
    </ContentCard> : <ContentCard title="Order operations">
      {data.orders.length ? <Table headers={['Buyer', 'Destination', 'Delivery date', 'Load', 'Status', 'Driver']}>{data.orders.map((item) =>
        <TableRow key={item.id}><td>{item.buyer_name}</td><td>{item.destination}</td><td>{item.delivery_date}</td><td>{Number(item.load_kg)} kg</td><td>{item.status.replaceAll('_', ' ')}</td><td>{item.driver_name ?? 'Unassigned'}</td></TableRow>)}</Table> : <p>No active order records found.</p>}
    </ContentCard>)}
  </div>;
}
