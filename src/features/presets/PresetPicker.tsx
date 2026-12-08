import React, { useRef } from 'react';
import { Copy, Edit3, Pin, Plus, Sparkles, Upload } from 'lucide-react';
import type { Preset } from '../../lib/types';
import { migratePreset } from './defaults';

interface PresetPickerProps {
  presets: Preset[];
  activePresetId: string;
  onSelect: (id: string) => void;
  onEdit: (preset: Preset) => void;
  onDuplicate: (id: string) => void;
  onTogglePin: (preset: Preset) => void;
  onImport: (preset: Preset) => void;
  onStartBooth?: () => void;
  compact?: boolean;
}

export const PresetPicker: React.FC<PresetPickerProps> = ({
  presets,
  activePresetId,
  onSelect,
  onEdit,
  onDuplicate,
  onTogglePin,
  onImport,
  onStartBooth,
  compact = false,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = React.useState<'all' | 'holiday' | 'duet' | 'classic'>('all');

  const filtered = presets.filter((p) => {
    if (category === 'all') return true;
    if (category === 'holiday') return p.id.startsWith('holiday-');
    if (category === 'duet') return p.layout.kind === 'duet';
    return !p.id.startsWith('holiday-') && p.layout.kind !== 'duet';
  });

  const sorted = [...filtered].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    if (a.builtIn !== b.builtIn) return a.builtIn ? 1 : -1;
    return 0;
  });

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = migratePreset(JSON.parse(text));
      if (parsed) {
        onImport(parsed);
      } else {
        alert('Invalid preset JSON file.');
      }
    } catch {
      alert('Could not parse preset JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h2
          style={{
            margin: 0,
            fontFamily: 'var(--font-display)',
            fontSize: compact ? '1rem' : '1.25rem',
            fontWeight: 800,
          }}
        >
          Vibe Presets
        </h2>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <button
            type="button"
            className="btn"
            style={{ minHeight: 36, padding: '4px 10px', fontSize: '0.8rem' }}
            onClick={() => fileRef.current?.click()}
            title="Import preset JSON"
          >
            <Upload size={14} />
            Import
          </button>
          <button
            type="button"
            className="btn btn-lime"
            style={{ minHeight: 36, padding: '4px 10px', fontSize: '0.8rem' }}
            onClick={() => onDuplicate(activePresetId)}
            title="Create new custom preset from active"
          >
            <Plus size={14} />
            New
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
        {(
          [
            ['all', `All (${presets.length})`],
            ['holiday', 'Holidays'],
            ['duet', 'Duet'],
            ['classic', 'Classic'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`btn ${category === id ? 'btn-dark' : ''}`}
            style={{ minHeight: 28, padding: '2px 9px', fontSize: '0.74rem' }}
            onClick={() => setCategory(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: 10,
          overflowY: 'auto',
          padding: 2,
        }}
      >
        {sorted.map((preset) => {
          const active = preset.id === activePresetId;
          return (
            <div
              key={preset.id}
              className="card-retro"
              style={{
                padding: 12,
                background: active ? '#f5f3ef' : '#ffffff',
                borderColor: 'var(--ink)',
                borderWidth: active ? 2.5 : 1.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => onSelect(preset.id)}
                  style={{ textAlign: 'left', flex: 1 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.94rem' }}>
                      {preset.name}
                    </span>
                    {!preset.builtIn ? (
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: '#ffffff',
                          border: '1px solid var(--ink)',
                        }}
                      >
                        CUSTOM
                      </span>
                    ) : null}
                    {preset.layout.kind === 'duet' ? (
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: '#111111',
                          color: '#ffffff',
                        }}
                      >
                        DUET
                      </span>
                    ) : null}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-soft)', marginTop: 2 }}>
                    {preset.tagline || `${preset.layout.shots} shots · ${preset.layout.kind}`}
                  </div>
                </button>

                <button
                  type="button"
                  aria-label={preset.pinned ? 'Unpin preset' : 'Pin preset to top'}
                  onClick={() => onTogglePin(preset)}
                  style={{
                    padding: 4,
                    color: preset.pinned ? '#111111' : '#999',
                  }}
                >
                  <Pin size={15} fill={preset.pinned ? 'currentColor' : 'none'} />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--ink-soft)' }}>
                  {preset.layout.shots}× {preset.layout.kind} · {preset.look.filterId.toUpperCase()}
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    aria-label={`Duplicate ${preset.name}`}
                    title="Duplicate"
                    onClick={() => onDuplicate(preset.id)}
                    style={{ padding: 5, borderRadius: 8, border: '1.5px solid var(--ink)', background: '#fff' }}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${preset.name}`}
                    title="Edit preset"
                    onClick={() => onEdit(preset)}
                    style={{ padding: 5, borderRadius: 8, border: '1.5px solid var(--ink)', background: '#111111', color: '#fff' }}
                  >
                    <Edit3 size={13} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {onStartBooth ? (
        <button type="button" className="btn btn-primary kiosk-target" onClick={onStartBooth}>
          <Sparkles size={18} />
          Start Camera with Selected Vibe
        </button>
      ) : null}
    </div>
  );
};
