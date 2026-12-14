import React, { useEffect, useState } from 'react';
import { Cpu, FileCode, Play, Terminal } from 'lucide-react';
import { apiFetch } from '../api.js';

export default function QnxAnalyzerPanel() {
  const [samples, setSamples] = useState({});
  const [artifactType, setArtifactType] = useState('slog2info');
  const [content, setContent] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/qnx/samples')
      .then((res) => {
        const loaded = res.samples || {};
        setSamples(loaded);
        if (loaded.slog2info?.content) {
          setContent(loaded.slog2info.content);
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectType = (type) => {
    setArtifactType(type);
    if (samples[type]?.content) {
      setContent(samples[type].content);
    }
    setAnalysis(null);
    setError('');
  };

  const runAnalysis = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await apiFetch('/qnx/analyze', {
        method: 'POST',
        body: JSON.stringify({ type: artifactType, content }),
      });
      setAnalysis(res.analysis);
    } catch (err) {
      setError(err.message || 'Analysis failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className="card"
      aria-label="QNX 8.0 Host Analyzer"
      style={{
        marginTop: '1rem',
        padding: '1rem 1.15rem',
        border: '1px solid #cbd5e1',
        borderRadius: 14,
        background: '#ffffff',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Cpu size={18} color="#0f172a" />
          <strong style={{ fontSize: '0.95rem' }}>QNX 8.0 Host-Based Artifact Analyzer</strong>
          <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>QNX SDP 8.0 / QEMU</span>
        </div>

        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          {['slog2info', 'pidin', 'buildfile', 'qcc'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleSelectType(t)}
              className={`btn ${artifactType === t ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '0.25rem 0.6rem', fontSize: '0.74rem' }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={6}
        placeholder="Paste QNX 8.0 slog2info, pidin, .build, or qcc output..."
        style={{
          width: '100%',
          fontFamily: 'monospace',
          fontSize: '0.78rem',
          padding: '0.65rem',
          borderRadius: 8,
          border: '1px solid #cbd5e1',
          background: '#f8fafc',
          marginBottom: '0.65rem',
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={runAnalysis}
          disabled={loading || !content.trim()}
          style={{ padding: '0.35rem 0.85rem', fontSize: '0.8rem' }}
        >
          <Play size={13} style={{ marginRight: 5 }} />
          {loading ? 'Analyzing...' : `Analyze ${artifactType}`}
        </button>
        {error && <span style={{ fontSize: '0.8rem', color: '#b91c1c' }}>{error}</span>}
      </div>

      {analysis && (
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.75rem', fontSize: '0.8rem' }}>
          {analysis.type === 'slog2info' && (
            <div>
              <strong><Terminal size={13} style={{ marginRight: 4 }} />slog2info Summary:</strong>{' '}
              {analysis.parsedEntries} entries · Critical: {analysis.severityCounts?.CRITICAL ?? 0}, Errors: {analysis.severityCounts?.ERROR ?? 0}, Warnings: {analysis.severityCounts?.WARN ?? 0}
              {analysis.anomalies?.length > 0 && (
                <ul style={{ marginTop: 6, paddingLeft: 18, color: '#b91c1c' }}>
                  {analysis.anomalies.map((a, i) => (
                    <li key={i}>[{a.severity}] {a.process}: {a.message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {analysis.type === 'pidin' && (
            <div>
              <strong>Process Snapshot:</strong> {analysis.uniqueProcesses} processes, {analysis.totalThreads} threads · States:{' '}
              {Object.entries(analysis.stateCounts || {}).map(([s, c]) => `${s}: ${c}`).join(', ')}
            </div>
          )}
          {analysis.type === 'buildfile' && (
            <div>
              <strong><FileCode size={13} style={{ marginRight: 4 }} />Buildfile Target:</strong> {analysis.targetArch} · {analysis.serviceCount} boot/script entries
            </div>
          )}
          {analysis.type === 'qcc' && (
            <div>
              <strong>qcc Build:</strong> Targets: {(analysis.targets || []).join(', ') || 'none'} · Libs: {(analysis.libraries || []).join(', ') || 'none'} · Warnings: {analysis.warningCount}, Errors: {analysis.errorCount}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
