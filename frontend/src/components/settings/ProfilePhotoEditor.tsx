import { useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { prepareProfilePhoto } from '../../lib/profilePhoto';
import { AvatarContent } from '../ui/ProfileAvatar';
import { Modal } from '../ui/Shared';

export function ProfilePhotoEditor({ onClose }: { onClose: () => void }) {
  const { data, photoUrl, setProfilePhoto } = useWorkspace();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState('');
  const selection = useRef(0);

  useEffect(() => {
    if (!photo) { setPreview(''); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function choose(file: File | undefined) {
    if (!file) return;
    const current = ++selection.current;
    setError('');
    setPhoto(null);
    setConfirmRemove(false);
    setPreparing(true);
    try {
      const prepared = await prepareProfilePhoto(file);
      if (current === selection.current) setPhoto(prepared);
    } catch (err) {
      if (current === selection.current) setError((err as Error).message);
    } finally {
      if (current === selection.current) setPreparing(false);
    }
  }

  async function save(remove = false) {
    if (saving || (!remove && !photo)) return;
    setSaving(true);
    setError('');
    try {
      await setProfilePhoto(remove ? null : photo);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Profile photo" description="Choose a photo for your Spendora workspace." onClose={() => { if (!saving) onClose(); }}>
      <div className="form-stack" aria-busy={saving || preparing}>
        <div className="photo-editor-preview photo-avatar" aria-hidden="true">
          <AvatarContent name={data.profile.name} photoUrl={preview || photoUrl} />
        </div>
        {confirmRemove ? (
          <p>Remove your current profile photo?</p>
        ) : (
          <label className="profile-photo-picker">
            Choose an image
            <input type="file" accept="image/*" disabled={saving} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              void choose(file);
            }} />
            <small>Your photo will be cropped to a square.</small>
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          {confirmRemove ? (
            <>
              <button type="button" className="button button-secondary" disabled={saving} onClick={() => setConfirmRemove(false)}>Cancel</button>
              <button type="button" className="button button-danger" disabled={saving} onClick={() => void save(true)}>{saving ? 'Removing…' : 'Remove photo'}</button>
            </>
          ) : (
            <>
              {data.profile.photoVersion > 0 && <button type="button" className="text-button" disabled={saving || preparing} onClick={() => setConfirmRemove(true)}>Remove photo</button>}
              <button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>Cancel</button>
              <button type="button" className="button button-primary" disabled={!photo || saving || preparing} onClick={() => void save()}>{saving ? 'Saving…' : preparing ? 'Preparing…' : 'Save photo'}</button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
