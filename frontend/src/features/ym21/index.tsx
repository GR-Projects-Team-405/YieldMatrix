import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { isAxiosError } from 'axios';
import api from '../../services/api';
import { Button } from '../../components/Button';
import { Alert } from '../../components/Alert';
import { ContentCard } from '../../components/ContentCard';
import { SelectField } from '../../components/SelectField';
import '../ym29/ym29.css';

interface Vehicle { id: string; registration: string; vehicle_type: string; capacity_kg: string; availability: 'available' | 'unavailable' | 'on_trip' }
interface Overview { vehicles: Vehicle[]; trips: { id: string; destination: string; scheduled_start: string; status: string }[] }

export default function YM21() {
  const { pathname } = useLocation();
  const editing = pathname.startsWith('/driver/vehicle');
  const [data, setData] = useState<Overview>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.get<Overview>('/ym21/overview', { signal: controller.signal })
      .then(({ data: overview }) => setData(overview))
      .catch(() => { if (!controller.signal.aborted) setError('Could not load driver information.'); });
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data: result } = await api.patch<{ vehicle: Vehicle }>(`/ym21/vehicles/${id}`, {
        capacityKg: form.get('capacity'), availability: form.get('availability'),
      });
      setData((current) => current && { ...current, vehicles: current.vehicles.map((vehicle) => vehicle.id === id ? result.vehicle : vehicle) });
      setNotice('Vehicle details saved.');
    } catch (cause) {
      setError(isAxiosError(cause) ? cause.response?.data?.error || 'Could not save vehicle details.' : 'Could not save vehicle details.');
    } finally { setBusy(false); }
  }

  return <div className="ym29-stack">
    {error && <Alert type="error">{error}</Alert>}
    {notice && <Alert type="success">{notice}</Alert>}
    {!data && !error && <p role="status">Loading driver workspace…</p>}
    {data && !editing && <ContentCard title="Assigned trips">
      {data.trips.length ? <ul>{data.trips.map((trip) => <li key={trip.id}><Link to={`/driver/trips?trip=${trip.id}&view=details`}>{trip.destination}</Link> · {new Date(trip.scheduled_start).toLocaleString()} · {trip.status.replaceAll('_', ' ')}</li>)}</ul> : <p>You have no active trips.</p>}
      <Link to="/driver/vehicle">Manage vehicle availability</Link>
    </ContentCard>}
    {data && editing && <ContentCard title="My vehicles">
      {!data.vehicles.length && <p>No vehicle is registered for this driver.</p>}
      {data.vehicles.map((vehicle) => <form className="ym29-stack" key={vehicle.id} onSubmit={(event) => void save(event, vehicle.id)}>
        <h3>{vehicle.registration} · {vehicle.vehicle_type.replaceAll('_', ' ')}</h3>
        {vehicle.availability === 'on_trip' ? <p>On trip · {Number(vehicle.capacity_kg)} kg capacity</p> : <>
          <label className="ym-field">Capacity (kg)<input name="capacity" type="number" min="0.001" max="999999999.999" step="0.001" required defaultValue={vehicle.capacity_kg} /></label>
          <SelectField label="Availability" name="availability" defaultValue={vehicle.availability} options={[{ value: 'available', label: 'Available' }, { value: 'unavailable', label: 'Unavailable' }]} />
          <Button type="submit" disabled={busy}>Save vehicle</Button>
        </>}
      </form>)}
    </ContentCard>}
  </div>;
}
