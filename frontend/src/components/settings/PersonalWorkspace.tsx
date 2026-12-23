import { SetupProgress } from './SetupProgress';
import type { GuidedEditor } from '../../lib/setup';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Camera, LogOut, Pencil } from 'lucide-react';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { Badge, CardHeading, Modal } from '../ui/Shared';
import { AvatarContent } from '../ui/ProfileAvatar';
import { ProfilePhotoEditor } from './ProfilePhotoEditor';

export function PersonalWorkspace() {
  const { data, photoUrl, disconnect, connectedAt } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState(false);
  const displayName = data.profile.name || 'Your workspace';

  return (
    <section className="card settings-card">
      <CardHeading
        title="Personal workspace"
        description="Your profile and account connection."
        action={
          <button
            type="button"
            className="button button-secondary small-button"
            onClick={() => setEditing(true)}
          >
            <Pencil size={15} aria-hidden="true" />
            Edit name
          </button>
        }
      />
      <div className="settings-profile">
        <span className="large-avatar photo-avatar" aria-hidden="true">
          <AvatarContent name={displayName} photoUrl={photoUrl} />
        </span>
        <div>
          <h3>{displayName}</h3>
          <p>Connected personal account</p>
        </div>
        <Badge tone="green">Connected</Badge>
      </div>
      <div className="profile-photo-controls">
        <button type="button" className="button button-secondary small-button" disabled={!data.profile.photoStorageEnabled} onClick={() => setEditingPhoto(true)}>
          <Camera size={15} aria-hidden="true" /> {data.profile.photoVersion ? 'Change photo' : 'Add photo'}
        </button>
        {!data.profile.photoStorageEnabled && <small>Profile photo storage is not configured yet.</small>}
      </div>
      <dl className="settings-details">
        <div>
          <dt>Currency</dt>
          <dd>Indian rupee · INR</dd>
        </div>
        <div>
          <dt>Timezone</dt>
          <dd>{data.profile.timezone}</dd>
        </div>
        <div>
          <dt>Capture access</dt>
          <dd>{data.profile.captureEnabled ? 'Enabled' : 'Not enabled'}</dd>
        </div>
        <div>
          <dt>Last refresh</dt>
          <dd>{connectedAt ? new Date(connectedAt).toLocaleString('en-IN') : '—'}</dd>
        </div>
      </dl>
      <button type="button" className="button button-secondary" onClick={disconnect}>
        <LogOut size={16} />
        Sign out
      </button>
      {editing && (
        <DisplayNameEditor initialName={data.profile.name} onClose={() => setEditing(false)} />
      )}
      {editingPhoto && <ProfilePhotoEditor onClose={() => setEditingPhoto(false)} />}
    </section>
  );
}

export function DisplayNameEditor({ initialName, onClose, guide }: {
  initialName: string;
  onClose: () => void;
  guide?: GuidedEditor;
}) {
  const { setDisplayName } = useWorkspace();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed || Array.from(trimmed).length > 80) {
      setError('Enter a display name between 1 and 80 characters.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await setDisplayName(trimmed);
      if (guide) guide.onSaved();
      else onClose();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={guide ? 'Your display name' : 'Edit display name'}
      className={guide ? 'setup-modal' : ''}
      description={guide?.description}
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form className="form-stack" onSubmit={submit} aria-busy={saving}>
        {guide && <SetupProgress step={guide.step} />}
        <label>
          Display name
          <input
            autoFocus={!!guide}
            autoComplete="nickname"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          {guide && (
            <button type="button" className="text-button" disabled={saving} onClick={guide.onSkip}>
              Skip this step
            </button>
          )}
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={saving}
          >
            {guide ? 'Finish later' : 'Cancel'}
          </button>
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? 'Saving…' : (guide?.submitLabel ?? 'Save name')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
