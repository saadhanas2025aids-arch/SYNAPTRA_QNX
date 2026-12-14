import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Play,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../api.js';

const SUB_TABS = [
  { id: 'overview', label: 'Fleet Overview' },
  { id: 'vehicles', label: 'Vehicle Monitoring' },
  { id: 'telemetry', label: 'Live Telemetry' },
  { id: 'anomalies', label: 'Anomaly Detection' },
  { id: 'runtime', label: 'QNX Runtime' },
  { id: 'agents', label: 'Multi-Agent Response' },
];

export default function QnxFleetIntelligenceView() {
  const [subTab, setSubTab] = useState('overview');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [simulating, setSimulating] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await apiFetch('/qnx/fleet/overview');
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load QNX Fleet Intelligence');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const sendSimulatedIncident = async (severityMode) => {
    const firstVehicle = data?.vehicles?.[0]?.vehicleId || 'VEH-001';
    const payload =
      severityMode === 'CRITICAL'
        ? {
            vehicleId: firstVehicle,
            engineTempC: 115.2,
            batteryVoltageV: 12.3,
            oilPressureKpa: 230,
            vibrationMms: 4.1,
            source: 'SIMULATED',
            provenance: 'Dev Simulator (Critical Overheat)',
          }
        : {
            vehicleId: firstVehicle,
            engineTempC: 86.0,
            batteryVoltageV: 12.7,
            oilPressureKpa: 280,
            vibrationMms: 2.3,
            source: 'SIMULATED',
            provenance: 'Dev Simulator (Normal)',
          };

    try {
      setSimulating(true);
      await apiFetch('/qnx/telemetry', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await loadOverview();
    } catch (err) {
      setError(err.message || 'Simulation failed');
    } finally {
      setSimulating(false);
    }
  };

  const handleApproval = async (incidentId, decision) => {
    try {
      await apiFetch(`/qnx/incidents/${incidentId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await loadOverview();
    } catch (err) {
      setError(err.message || 'Approval failed');
    }
  };

  const incidents = data?.incidents || [];
  const filteredIncidents =
    severityFilter === 'ALL' ? incidents : incidents.filter((i) => i.severity === severityFilter);

  const chartData = (data?.recentTelemetry || [])
    .slice(0, 15)
    .reverse()
    .map((t, idx) => ({
      idx: idx + 1,
      temp: t.engineTempC,
      voltage: t.batteryVoltageV,
      oil: t.oilPressureKpa,
      vib: t.vibrationMms,
    }));

  return (
    <section className="card" style={{ padding: '1.1rem', borderRadius: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.9rem' }}>
        <div>
          <div className="badge badge-info" style={{ marginBottom: 4 }}>QNX 8.0 EMBEDDED + SYNAPTRA</div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>QNX Fleet Intelligence</h2>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => sendSimulatedIncident('NORMAL')} disabled={simulating} style={{ fontSize: '0.75rem' }}>
            <Play size={12} style={{ marginRight: 4 }} /> Simulate Normal
          </button>
          <button type="button" className="btn btn-primary" onClick={() => sendSimulatedIncident('CRITICAL')} disabled={simulating} style={{ fontSize: '0.75rem' }}>
            <AlertTriangle size={12} style={{ marginRight: 4 }} /> Simulate Critical Overheat
          </button>
          <button type="button" className="btn btn-secondary" onClick={loadOverview} disabled={loading} style={{ fontSize: '0.75rem' }}>
            <RefreshCw size={12} style={{ marginRight: 4 }} /> Refresh
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.6rem' }}>
        {SUB_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`btn ${subTab === t.id ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.76rem', padding: '0.3rem 0.7rem' }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div style={{ color: '#b91c1c', fontSize: '0.82rem', marginBottom: '0.75rem' }}>{error}</div>}

      {/* A. FLEET OVERVIEW */}
      {subTab === 'overview' && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: 10 }}>
              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Total Vehicles</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{data?.totalVehicles ?? 0}</div>
            </div>
            <div style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: 10 }}>
              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Healthy</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#16a34a' }}>{data?.healthyVehicles ?? 0}</div>
            </div>
            <div style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: 10 }}>
              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Warnings</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#d97706' }}>{data?.warningVehicles ?? 0}</div>
            </div>
            <div style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: 10 }}>
              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Critical Alerts</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#dc2626' }}>{data?.criticalVehicles ?? 0}</div>
            </div>
          </div>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.5rem' }}>Recent Vehicle Incidents ({incidents.length})</h3>
          {incidents.slice(0, 5).map((inc) => (
            <div key={inc.incidentId} style={{ padding: '0.6rem', border: '1px solid #e2e8f0', borderRadius: 8, marginBottom: '0.45rem', fontSize: '0.8rem' }}>
              <strong>{inc.vehicleId}</strong> · <span className="badge badge-warning">{inc.severity}</span> · {inc.description} ·{' '}
              <span className="badge badge-info">{inc.source}</span>
            </div>
          ))}
        </div>
      )}

      {/* B. VEHICLE MONITORING */}
      {subTab === 'vehicles' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
          {(data?.vehicles || []).map((v) => (
            <div key={v.vehicleId} style={{ padding: '0.8rem', border: '1px solid #e2e8f0', borderRadius: 10, fontSize: '0.8rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <strong><Truck size={13} style={{ marginRight: 4 }} />{v.vehicleId}</strong>
                <span className={`badge ${v.healthStatus === 'CRITICAL' ? 'badge-danger' : v.healthStatus === 'WARNING' ? 'badge-warning' : 'badge-success'}`}>
                  {v.healthStatus}
                </span>
              </div>
              <div style={{ color: '#64748b', fontSize: '0.74rem' }}>{v.type || v.name || 'Fleet Vehicle'}</div>
              {v.latestTelemetry ? (
                <div style={{ marginTop: 6, fontSize: '0.75rem' }}>
                  Temp: {v.latestTelemetry.engineTempC}°C · Volt: {v.latestTelemetry.batteryVoltageV}V · Oil: {v.latestTelemetry.oilPressureKpa} kPa
                  <div style={{ color: '#64748b', marginTop: 2 }}>Source: {v.latestTelemetry.source}</div>
                </div>
              ) : (
                <div style={{ marginTop: 6, color: '#94a3b8', fontSize: '0.74rem' }}>No telemetry received yet.</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* C. LIVE TELEMETRY */}
      {subTab === 'telemetry' && (
        <div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '0.6rem' }}>
            Showing recorded/simulated telemetry history (clearly labeled by source).
          </div>
          {chartData.length > 0 ? (
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={chartData}>
                  <XAxis dataKey="idx" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="temp" name="Engine Temp (°C)" stroke="#dc2626" strokeWidth={2} />
                  <Line type="monotone" dataKey="voltage" name="Battery (V)" stroke="#2563eb" strokeWidth={2} />
                  <Line type="monotone" dataKey="vib" name="Vibration (mm/s)" stroke="#0d9488" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div style={{ fontSize: '0.82rem', color: '#64748b' }}>No telemetry points yet. Use "Simulate Normal" or "Simulate Critical Overheat" to test.</div>
          )}
        </div>
      )}

      {/* D. ANOMALY DETECTION */}
      {subTab === 'anomalies' && (
        <div>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
            {['ALL', 'WARNING', 'CRITICAL'].map((sev) => (
              <button key={sev} type="button" onClick={() => setSeverityFilter(sev)} className={`btn ${severityFilter === sev ? 'btn-primary' : 'btn-secondary'}`} style={{ fontSize: '0.72rem' }}>
                {sev}
              </button>
            ))}
          </div>
          {filteredIncidents.map((inc) => (
            <div key={inc.incidentId} style={{ padding: '0.65rem', border: '1px solid #e2e8f0', borderRadius: 8, marginBottom: '0.5rem', fontSize: '0.8rem' }}>
              <strong>{inc.incidentId}</strong> · {inc.vehicleId} · <span className="badge badge-warning">{inc.severity}</span> · {inc.abnormalParam} · {inc.description}
            </div>
          ))}
        </div>
      )}

      {/* E. QNX RUNTIME MONITORING */}
      {subTab === 'runtime' && (
        <div style={{ fontSize: '0.82rem', display: 'grid', gap: '0.5rem' }}>
          <div><Cpu size={14} style={{ marginRight: 5 }} /><strong>Target OS:</strong> {data?.qnxRuntime?.targetOs || 'QNX 8.0 (QNX Neutrino RTOS)'}</div>
          <div><strong>QNX C Monitor Source:</strong> <code>qnx-monitor/src/synaptra_qnx_monitor.c</code></div>
          <div><strong>QNX Build Status:</strong> Not compiled locally (QNX SDP 8.0 `qcc` not installed on this Windows host)</div>
          <div><strong>QEMU Execution:</strong> Not verified locally (`qemu-system-x86_64` not installed)</div>
          <div><strong>Backend Connectivity:</strong> <CheckCircle2 size={13} color="#16a34a" style={{ marginRight: 4 }} />Express `/api/qnx/telemetry` online</div>
        </div>
      )}

      {/* F. MULTI-AGENT INCIDENT RESPONSE */}
      {subTab === 'agents' && (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          {incidents.length === 0 && <div style={{ fontSize: '0.82rem', color: '#64748b' }}>No incidents yet. Trigger a Critical Overheat simulation to see all 6 agents respond.</div>}
          {incidents.map((inc) => (
            <div key={inc.incidentId} style={{ padding: '0.85rem', border: '1px solid #cbd5e1', borderRadius: 10, fontSize: '0.8rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong><Activity size={14} style={{ marginRight: 4 }} />{inc.incidentId} ({inc.vehicleId})</strong>
                <span className="badge badge-info">{inc.approvalStatus}</span>
              </div>
              <div style={{ marginBottom: 8 }}>{inc.description}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.5rem', marginBottom: 8 }}>
                <div><strong>Operations:</strong> {inc.agentResponses?.operations?.recommendation}</div>
                <div><strong>Inventory:</strong> {inc.agentResponses?.inventory?.summary}</div>
                <div><strong>Procurement:</strong> {inc.agentResponses?.procurement?.summary}</div>
                <div><strong>Transport:</strong> {inc.agentResponses?.transport?.summary}</div>
                <div><strong>Finance:</strong> {inc.agentResponses?.finance?.summary}</div>
                <div><strong>Orchestrator:</strong> {inc.agentResponses?.orchestrator?.coordinatedAction}</div>
              </div>
              {inc.approvalStatus === 'PENDING_APPROVAL' && (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className="btn btn-primary" onClick={() => handleApproval(inc.incidentId, 'APPROVE')} style={{ fontSize: '0.74rem' }}>
                    <ShieldCheck size={12} style={{ marginRight: 4 }} /> Approve Maintenance Action
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => handleApproval(inc.incidentId, 'REJECT')} style={{ fontSize: '0.74rem' }}>
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
