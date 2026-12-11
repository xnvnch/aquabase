import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Clock, Database, Droplets, Gauge, RefreshCw, Ruler, TriangleAlert, Wifi, WifiOff } from 'lucide-react';
import { supabase, isConfigured, TABLE } from './supabase.js';

const LIMIT = 36;
const KNOWN_LEVELS = ['PENUH', 'RENDAH', 'NORMAL', 'ERR'];

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalize(row) {
  return {
    id: row.id,
    createdAt: row.created_at ? new Date(row.created_at) : null,
    distance: toNumber(row.distance_cm),
    raw: toNumber(row.water_raw),
    percent: toNumber(row.water_percent),
    level: typeof row.level === 'string' ? row.level.trim().toUpperCase() : null,
    buzzer: row.buzzer,
  };
}

function statusOf(reading) {
  if (!reading) return null;
  if (reading.level && KNOWN_LEVELS.includes(reading.level)) return reading.level;
  if (reading.percent === null) return null;
  if (reading.percent <= 20) return 'RENDAH';
  if (reading.percent >= 90) return 'PENUH';
  return 'NORMAL';
}

const STATUS_LABEL = {
  PENUH: 'Penuh',
  RENDAH: 'Rendah',
  NORMAL: 'Normal',
  ERR: 'Sensor error',
};

function sortDesc(rows) {
  return [...rows].sort((a, b) => {
    const ta = a.createdAt ? a.createdAt.getTime() : 0;
    const tb = b.createdAt ? b.createdAt.getTime() : 0;
    if (tb !== ta) return tb - ta;
    return String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
  });
}

const timeFmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'medium' });

function fmt(value, digits = 1) {
  return value === null ? '—' : value.toLocaleString('id-ID', { maximumFractionDigits: digits });
}

export default function App() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(isConfigured);
  const [error, setError] = useState(null);
  const [live, setLive] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isConfigured) return undefined;
    let cancelled = false;

    async function load() {
      setLoading(true);
      const { data, error: err } = await supabase
        .from(TABLE)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(LIMIT);
      if (cancelled) return;
      if (err) {
        setError(err.message);
      } else {
        setError(null);
        setRows(sortDesc((data || []).map(normalize)));
      }
      setLoading(false);
    }

    load();

    const channel = supabase
      .channel(`realtime:${TABLE}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, (payload) => {
        setRows((current) => {
          if (payload.eventType === 'DELETE') {
            return current.filter((r) => r.id !== payload.old?.id);
          }
          const next = normalize(payload.new);
          const others = current.filter((r) => r.id !== next.id);
          return sortDesc([next, ...others]).slice(0, LIMIT);
        });
      })
      .subscribe((status) => {
        if (!cancelled) setLive(status === 'SUBSCRIBED');
      });

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [reloadKey]);

  const latest = rows[0] || null;
  const status = statusOf(latest);

  const chartData = useMemo(
    () =>
      [...rows]
        .reverse()
        .map((r) => ({
          time: r.createdAt ? timeFmt.format(r.createdAt) : String(r.id),
          percent: r.percent,
          distance: r.distance,
        })),
    [rows]
  );

  if (!isConfigured) {
    return (
      <main className="shell">
        <Header live={false} />
        <section className="panel notice">
          <TriangleAlert size={22} />
          <div>
            <h2>Konfigurasi Supabase belum diatur</h2>
            <p>
              Tambahkan <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>, dan{' '}
              <code>VITE_SUPABASE_TABLE</code> sebagai environment variables, lalu deploy ulang.
            </p>
          </div>
        </section>
      </main>
    );
  }

  const fill = Math.max(0, Math.min(100, latest?.percent ?? 0));

  return (
    <main className="shell">
      <Header live={live} onReload={() => setReloadKey((k) => k + 1)} loading={loading} />

      {error && (
        <section className="panel notice error">
          <TriangleAlert size={22} />
          <div>
            <h2>Gagal membaca tabel <code>{TABLE}</code></h2>
            <p>{error}</p>
            <p className="muted">Pastikan isi <code>supabase/schema.sql</code> sudah dijalankan di Supabase.</p>
          </div>
        </section>
      )}

      <section className="hero">
        <div className="panel tank-panel">
          <div className="tank" aria-label={`Level air ${fmt(latest?.percent ?? null)} persen`}>
            <div className={`water status-${(status || 'none').toLowerCase()}`} style={{ height: `${fill}%` }} />
            <div className="tank-label">
              <span className="tank-value">{fmt(latest?.percent ?? null, 0)}</span>
              <span className="tank-unit">%</span>
            </div>
          </div>
          <div className="tank-meta">
            <span className={`badge status-${(status || 'none').toLowerCase()}`}>
              {status ? STATUS_LABEL[status] : 'Belum ada data'}
            </span>
            <span className="muted small">
              <Clock size={14} /> {latest?.createdAt ? dateTimeFmt.format(latest.createdAt) : '—'}
            </span>
          </div>
        </div>

        <div className="cards">
          <Metric icon={Droplets} label="Level air" value={fmt(latest?.percent ?? null)} unit="%" />
          <Metric icon={Ruler} label="Jarak sensor" value={fmt(latest?.distance ?? null)} unit="cm" />
          <Metric icon={Gauge} label="Nilai mentah" value={fmt(latest?.raw ?? null, 0)} />
          <Metric icon={Database} label="Pembacaan dimuat" value={rows.length} unit={`/ ${LIMIT}`} />
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2><Activity size={18} /> Riwayat level air</h2>
          <span className="muted small">{rows.length} pembacaan terbaru</span>
        </div>
        <div className="chart">
          {rows.length === 0 ? (
            <p className="muted empty">{loading ? 'Memuat data…' : 'Belum ada pembacaan.'}</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="waterFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#16314a" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" stroke="#6b8aa6" tick={{ fontSize: 11 }} minTickGap={24} />
                <YAxis domain={[0, 100]} stroke="#6b8aa6" tick={{ fontSize: 11 }} unit="%" />
                <Tooltip
                  contentStyle={{ background: '#0b2236', border: '1px solid #1d3d5a', borderRadius: 8 }}
                  labelStyle={{ color: '#9fb7cc' }}
                  formatter={(v, name) => [v === null ? '—' : `${fmt(v)}${name === 'percent' ? '%' : ' cm'}`, name === 'percent' ? 'Level air' : 'Jarak']}
                />
                <Area type="monotone" dataKey="percent" stroke="#38bdf8" strokeWidth={2} fill="url(#waterFill)" connectNulls isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Pembacaan terbaru</h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Waktu</th>
                <th>Jarak (cm)</th>
                <th>Nilai mentah</th>
                <th>Level (%)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 12).map((r) => {
                const s = statusOf(r);
                return (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{r.createdAt ? dateTimeFmt.format(r.createdAt) : '—'}</td>
                    <td>{fmt(r.distance)}</td>
                    <td>{fmt(r.raw, 0)}</td>
                    <td>{fmt(r.percent)}</td>
                    <td><span className={`badge small status-${(s || 'none').toLowerCase()}`}>{s ? STATUS_LABEL[s] : '—'}</span></td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={6} className="muted empty">{loading ? 'Memuat data…' : 'Belum ada pembacaan.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function Header({ live, onReload, loading }) {
  return (
    <header className="header">
      <div className="brand">
        <Droplets size={28} />
        <div>
          <h1>AquaWatch</h1>
          <p className="muted small">Monitor level air realtime</p>
        </div>
      </div>
      <div className="header-actions">
        <span className={`live ${live ? 'on' : 'off'}`}>
          {live ? <Wifi size={14} /> : <WifiOff size={14} />} {live ? 'Realtime aktif' : 'Tidak terhubung'}
        </span>
        {onReload && (
          <button type="button" onClick={onReload} disabled={loading} aria-label="Muat ulang data">
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
        )}
      </div>
    </header>
  );
}

function Metric({ icon: Icon, label, value, unit }) {
  return (
    <div className="panel metric">
      <span className="metric-label"><Icon size={16} /> {label}</span>
      <span className="metric-value">
        {value}
        {unit && <small> {unit}</small>}
      </span>
    </div>
  );
}
