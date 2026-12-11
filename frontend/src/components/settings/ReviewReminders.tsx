import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Bell, Check, Mail } from 'lucide-react';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { CardHeading } from '../ui/Shared';

type Reminder = {
  enabled: boolean;
  time: string;
  timezone: string;
  email: string;
  email_verified: boolean;
};

function displayReminderTime(time: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return time;
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

function describeReminder(reminder: Reminder) {
  if (!reminder.enabled) {
    return {
      active: false,
      title: 'Daily reminder is off',
      detail: 'Turn it on and save to set a time.',
      label: 'Off',
    };
  }

  if (!reminder.email_verified) {
    return {
      active: false,
      title: 'Email verification needed',
      detail: 'Verify your email to receive reminders.',
      label: 'Action needed',
    };
  }

  return {
    active: true,
    title: 'Daily reminder is on',
    detail: `Scheduled for ${displayReminderTime(reminder.time)} · ${reminder.timezone}`,
    label: 'On',
  };
}

export function ReviewReminders() {
  const { reminderApi, sessionId } = useWorkspace();
  const queryClient = useQueryClient();
  const reminderKey = ['reminders', sessionId] as const;

  const reminder = useQuery({
    queryKey: reminderKey,
    queryFn: () => reminderApi!.getReminder(),
    enabled: !!reminderApi,
  });

  const [draftReminder, setDraftReminder] = useState<Reminder | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const currentReminder = draftReminder ?? reminder.data ?? null;
  const savedReminder = reminder.data;
  const reminderSummary = savedReminder ? describeReminder(savedReminder) : null;
  const hasUnsavedChanges =
    !!currentReminder &&
    !!savedReminder &&
    (currentReminder.enabled !== savedReminder.enabled ||
      currentReminder.time !== savedReminder.time ||
      currentReminder.timezone !== savedReminder.timezone);

  function updateReminderDraft(changes: Partial<Reminder>) {
    if (currentReminder) {
      setDraftReminder({ ...currentReminder, ...changes });
      setStatusMessage('');
    }
  }

  async function runReminderAction(
    action: (api: NonNullable<typeof reminderApi>) => Promise<void>,
  ) {
    if (!reminderApi || isBusy) return;
    setIsBusy(true);
    setStatusMessage('');
    try {
      await action(reminderApi);
    } catch (error) {
      setStatusMessage((error as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  async function updateSavedReminder(updatedReminder: Reminder) {
    // Avoid replacing a successful save with an older in-flight request.
    await queryClient.cancelQueries({ queryKey: reminderKey });
    queryClient.setQueryData(reminderKey, updatedReminder);
    setDraftReminder(null);
  }

  async function sendVerificationCode() {
    await runReminderAction(async (api) => {
      await api.sendReminderVerification();
      setStatusMessage('Verification code sent. Check your email.');
    });
  }

  async function sendTestEmail() {
    await runReminderAction(async (api) => {
      await api.sendTestReminder();
      setStatusMessage('Test email accepted for delivery. Check your inbox and spam folder.');
    });
  }

  async function verifyEmail(event: FormEvent) {
    event.preventDefault();
    await runReminderAction(async (api) => {
      const updatedReminder = await api.confirmReminderVerification(verificationCode);
      await updateSavedReminder(updatedReminder);
      setVerificationCode('');
      setStatusMessage('Email verified. You can now enable reminders.');
    });
  }

  async function saveReminderSettings(event: FormEvent) {
    event.preventDefault();
    if (!currentReminder) return;
    await runReminderAction(async (api) => {
      const updatedReminder = await api.saveReminder({
        enabled: currentReminder.enabled,
        time: currentReminder.time,
        timezone: currentReminder.timezone,
      });
      await updateSavedReminder(updatedReminder);
      setStatusMessage('Reminder settings saved.');
    });
  }
  return (
    <section className="card settings-card reminder-card">
      <CardHeading
        title="Review reminders"
        description="Get an email when transactions still need review."
      />
      {!currentReminder && (
        <p className="reminder-loading" role="status">
          {statusMessage || reminder.error?.message || 'Loading reminder settings…'}
        </p>
      )}
      {currentReminder && (
        <>
          {reminderSummary && (
            <div className={`reminder-summary ${reminderSummary.active ? 'is-enabled' : ''}`}>
              <span className="reminder-summary-icon" aria-hidden="true">
                <Bell size={17} />
              </span>
              <div className="reminder-summary-copy">
                <strong>{reminderSummary.title}</strong>
                <span>{reminderSummary.detail}</span>
              </div>
              <span className="reminder-summary-label">{reminderSummary.label}</span>
            </div>
          )}
          <div className="reminder-recipient">
            <span className="reminder-icon" aria-hidden="true">
              <Mail size={18} />
            </span>
            <div>
              <span>Sending to</span>
              <strong>{currentReminder.email || 'Your account email'}</strong>
            </div>
            {currentReminder.email_verified && (
              <span className="reminder-verified">
                <Check size={13} aria-hidden="true" /> Verified
              </span>
            )}
          </div>
          {!currentReminder.email_verified && (
            <div className="reminder-verification form-stack">
              <p>Verify your email before enabling reminders.</p>
              <button
                type="button"
                className="button button-secondary"
                onClick={sendVerificationCode}
                disabled={isBusy || !currentReminder.email}
              >
                Send verification code
              </button>
              <form onSubmit={verifyEmail} className="form-stack">
                <label>
                  Verification code
                  <input
                    value={verificationCode}
                    onChange={(event) => setVerificationCode(event.target.value)}
                    inputMode="numeric"
                    maxLength={8}
                    placeholder="8-digit code"
                  />
                </label>
                <button
                  className="button button-secondary"
                  disabled={isBusy || verificationCode.length !== 8}
                >
                  Verify email
                </button>
              </form>
            </div>
          )}
          <form
            onSubmit={saveReminderSettings}
            className="form-stack reminder-form"
            aria-busy={isBusy}
          >
            <label className="reminder-toggle">
              <span className="reminder-toggle-copy">
                <Bell size={17} aria-hidden="true" />
                <span>
                  <strong>Daily reminders</strong>
                  <small>Email me about items waiting for review</small>
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={currentReminder.enabled}
                disabled={!currentReminder.email_verified || isBusy}
                onChange={(event) => updateReminderDraft({ enabled: event.target.checked })}
              />
            </label>
            <div className="reminder-fields">
              <label>
                Reminder time
                <input
                  type="time"
                  value={currentReminder.time}
                  required
                  onChange={(event) => updateReminderDraft({ time: event.target.value })}
                />
              </label>
              <label>
                Timezone
                <input
                  value={currentReminder.timezone}
                  required
                  onChange={(event) => updateReminderDraft({ timezone: event.target.value })}
                />
              </label>
            </div>
            {hasUnsavedChanges && (
              <p className="reminder-unsaved" role="status">
                You have unsaved changes.
              </p>
            )}
            <div className="reminder-actions">
              <button className="button button-primary" disabled={isBusy || !hasUnsavedChanges}>
                {isBusy
                  ? 'Please wait…'
                  : hasUnsavedChanges
                    ? 'Save changes'
                    : 'No changes to save'}
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={sendTestEmail}
                disabled={isBusy || !currentReminder.email_verified}
              >
                <Mail size={15} aria-hidden="true" /> Send test email
              </button>
            </div>
          </form>
          {statusMessage && (
            <p role="status" className="reminder-status">
              {statusMessage}
            </p>
          )}
        </>
      )}
    </section>
  );
}
