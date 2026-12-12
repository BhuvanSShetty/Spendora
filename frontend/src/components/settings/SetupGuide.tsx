import { ArrowRight, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { readSetup, saveSetup } from '../../lib/setup';
import type { SetupStage } from '../../lib/setup';
import { useWorkspace } from '../../store/WorkspaceProvider';
import type { Page } from '../../types';
import { SetupProgress } from './SetupProgress';
import { Modal } from '../ui/Shared';
import { DisplayNameEditor } from './PersonalWorkspace';
import { ListEditor } from './WorkspaceLists';

export function SetupGuide({ page, navigate }: { page: Page; navigate: (page: Page) => void }) {
  const { data } = useWorkspace();
  const email = data.profile.email ?? '';
  const [stage, setStage] = useState(() => email ? readSetup(email) : null);
  const [open, setOpen] = useState(stage === 'welcome');

  function move(next: SetupStage | null) {
    if (email) saveSetup(email, next);
    setStage(next);
  }

  function start() {
    move(stage && stage !== 'welcome' ? stage : 'name');
    navigate('settings');
    setOpen(true);
  }

  function pause() {
    if (stage === 'welcome') move('name');
    setOpen(false);
  }

  function finish() {
    move(null);
    setOpen(false);
    navigate('overview');
  }

  if (!open || (stage !== 'welcome' && page !== 'settings')) {
    return page === 'settings' ? (
      <div className="setup-entry-wrap">
        <section className="setup-entry" aria-label="Guided setup">
          <span className="setup-entry-icon"><Sparkles size={19} aria-hidden="true" /></span>
          <div className="setup-entry-copy">
            <strong>{stage ? 'Continue setting up Spendora' : 'Set up your workspace'}</strong>
            <p>{stage ? 'Pick up where you left off.' : 'Get help with your name, categories and accounts.'}</p>
          </div>
          <button className="button button-secondary" onClick={start}>
            {stage ? 'Resume setup' : 'Start setup'} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>
      </div>
    ) : null;
  }

  if (stage === 'welcome') return (
    <Modal className="setup-modal setup-welcome" title="Let’s make Spendora yours" description="Want help setting up your name, categories and bank accounts? You can skip any step." onClose={pause}>
      <div className="setup-intro">
        <span className="setup-mark"><img src="/spendora-mark.svg" alt="" /></span>
        <p>We’ll guide you through a few quick steps. Everything is optional, and you can return whenever you like.</p>
      </div>
      <div className="setup-steps-preview"><span>Your name</span><span>Categories</span><span>Bank accounts</span></div>
      <div className="modal-actions">
        <button className="button button-secondary" onClick={pause}>Maybe later</button>
        <button className="button button-primary" onClick={start}>Start setup</button>
      </div>
    </Modal>
  );

  if (stage === 'name') return (
    <DisplayNameEditor initialName={data.profile.name} onClose={pause} guide={{
      step: 1,
      description: 'Choose the name you want to see in your workspace.',
      submitLabel: 'Save & continue',
      onSkip: () => move('category'),
      onSaved: () => move('category'),
    }} />
  );

  if (stage === 'category-added') return (
    <Modal className="setup-modal" title="Category added" description="Add another category or continue to your bank accounts." onClose={pause}>
      <SetupProgress step={2} />
      <div className="modal-actions">
        <button className="text-button" onClick={pause}>Finish later</button>
        <button className="button button-secondary" onClick={() => move('category')}>Add another</button>
        <button className="button button-primary" onClick={() => move('account')}>Continue</button>
      </div>
    </Modal>
  );

  const bank = stage === 'account';
  return (
    <ListEditor key={stage} editor={{ kind: bank ? 'account' : 'category' }} onClose={pause} guide={{
      step: bank ? 3 : 2,
      description: bank
        ? 'Give your bank account a label to use on transactions.'
        : 'Add a category you’ll use to organise transactions.',
      submitLabel: bank ? 'Save & finish setup' : 'Add category',
      onSkip: bank ? finish : () => move('account'),
      onSaved: bank ? finish : () => move('category-added'),
    }} />
  );
}
