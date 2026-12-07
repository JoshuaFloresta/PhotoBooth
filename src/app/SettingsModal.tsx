import React, { useState } from 'react';
import { Lock, Save, X } from 'lucide-react';
import type { AppSettings } from '../lib/types';

interface SettingsModalProps {
  settings: AppSettings;
  onSave: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onSave,
  onClose,
}) => {
  const [unlocked, setUnlocked] = useState(!settings.kioskMode);
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinError, setPinError] = useState(false);

  const [draft, setDraft] = useState<AppSettings>(settings);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinAttempt === settings.adminPin) {
      setUnlocked(true);
      setPinError(false);
    } else {
      setPinError(true);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Booth Settings"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 70,
        background: 'rgba(20,18,26,0.72)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
    >
      <div className="card-retro" style={{ width: 'min(480px, 100%)', padding: 20, background: 'var(--paper)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.2rem' }}>
            Booth & Kiosk Settings
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        {!unlocked ? (
          <form onSubmit={handleUnlock} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <Lock size={18} />
              Enter Admin PIN to unlock Kiosk Settings
            </div>
            <input
              type="password"
              inputMode="numeric"
              value={pinAttempt}
              onChange={(e) => setPinAttempt(e.target.value)}
              placeholder="Default PIN: 1234"
              style={{ padding: 10, borderRadius: 10, border: '2px solid var(--ink)' }}
            />
            {pinError ? (
              <div style={{ color: 'var(--danger)', fontWeight: 700, fontSize: '0.85rem' }}>
                Incorrect PIN
              </div>
            ) : null}
            <button type="submit" className="btn btn-primary">
              Unlock
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 4 }}>
              Event / Booth Title
              <input
                type="text"
                value={draft.eventTitle}
                onChange={(e) => setDraft({ ...draft, eventTitle: e.target.value })}
                style={{ padding: 9, borderRadius: 10, border: '2px solid var(--ink)' }}
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={draft.muted}
                onChange={(e) => setDraft({ ...draft, muted: e.target.checked })}
              />
              Mute all booth sound effects
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={draft.recordMicAudio}
                onChange={(e) => setDraft({ ...draft, recordMicAudio: e.target.checked })}
              />
              Include microphone audio in video clips (asks mic permission)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={draft.kioskMode}
                onChange={(e) => setDraft({ ...draft, kioskMode: e.target.checked })}
              />
              Kiosk Mode (PIN-locked settings + inactivity auto-reset + auto-wipe)
            </label>

            {draft.kioskMode ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                  Auto-reset (seconds)
                  <input
                    type="number"
                    min={15}
                    max={600}
                    value={draft.kioskAutoResetSec}
                    onChange={(e) =>
                      setDraft({ ...draft, kioskAutoResetSec: Math.max(15, Number(e.target.value) || 60) })
                    }
                    style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 10, border: '2px solid var(--ink)' }}
                  />
                </label>
                <label style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                  Admin PIN
                  <input
                    type="text"
                    value={draft.adminPin}
                    onChange={(e) => setDraft({ ...draft, adminPin: e.target.value || '1234' })}
                    style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 10, border: '2px solid var(--ink)' }}
                  />
                </label>
              </div>
            ) : null}

            <label style={{ fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 4 }}>
              Share Backend URL (optional — leave blank for local-only mode)
              <input
                type="url"
                placeholder="https://your-worker.example.com"
                value={draft.shareApiBaseUrl}
                onChange={(e) => setDraft({ ...draft, shareApiBaseUrl: e.target.value.trim() })}
                style={{ padding: 9, borderRadius: 10, border: '2px solid var(--ink)' }}
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onSave(draft);
                  onClose();
                }}
              >
                <Save size={16} />
                Save Settings
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
