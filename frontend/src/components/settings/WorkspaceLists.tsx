import { useState } from 'react';
import type { FormEvent } from 'react';
import { Landmark, Plus } from 'lucide-react';
import type { Account, Category } from '../../types';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { demoCategories } from '../../data/demo';
import { CategoryIcon } from '../ui/CategoryIcon';
import { Badge, CardHeading, Modal } from '../ui/Shared';

export function WorkspaceLists() {
  const { data, createCategory, createAccount, notify } = useWorkspace();
  const [editor, setEditor] = useState<'category' | 'account' | null>(null);
  const [addingDefaults, setAddingDefaults] = useState(false);
  const missing = demoCategories.filter((preset) => !data.categories.some((item) => item.kind === preset.kind && item.name.toLowerCase() === preset.name.toLowerCase()));

  async function addDefaults() {
    setAddingDefaults(true);
    try {
      for (const category of missing) await createCategory({ name: category.name, kind: category.kind, color: category.color });
    } catch (error) {
      notify('Some categories could not be added', `${(error as Error).message} Refresh before trying again.`, 'error');
    } finally { setAddingDefaults(false); }
  }

  return <>
    <section className="card settings-card">
      <CardHeading title="Your categories" description="Organise expenses and income in a way that works for you." action={<button className="icon-button" aria-label="Add category" onClick={() => setEditor('category')} disabled={addingDefaults}><Plus size={19} /></button>} />
      <div className="workspace-list">
        {data.categories.map((category) => <div key={category.id}><CategoryIcon category={category} small /><strong>{category.name}</strong><Badge>{category.kind}</Badge></div>)}
        {!data.categories.length && <p className="form-note">Start with the categories from your expense workbook, or add your own.</p>}
      </div>
      {missing.length > 0 && <button className="button button-secondary" onClick={addDefaults} disabled={addingDefaults}>{addingDefaults ? 'Adding categories…' : `Add ${missing.length} starter categories`}</button>}
      <p className="form-note">Starter categories use your workbook’s 17 expense categories, plus Income. Your existing categories are kept.</p>
    </section>
    <section className="card settings-card">
      <CardHeading title="Your accounts" description="Track where you spend without storing full account numbers." action={<button className="button button-secondary small-button" onClick={() => setEditor('account')}><Plus size={16} />Add account</button>} />
      <div className="workspace-list">
        {data.accounts.map((account) => <div key={account.id}><Landmark size={19} /><span><strong>{account.name}</strong><small>{account.kind.replace('_', ' ')}{account.maskedReference ? ` · ${account.maskedReference}` : ''}</small></span></div>)}
        {!data.accounts.length && <p className="form-note">Add a bank, card, or cash account. You can also record expenses without an account.</p>}
      </div>
      <p className="form-note">These are labels for organising records. No bank connection is created.</p>
    </section>
    {editor && <ListEditor kind={editor} onClose={() => setEditor(null)} onCategory={createCategory} onAccount={createAccount} />}
  </>;
}

function ListEditor({ kind, onClose, onCategory, onAccount }: {
  kind: 'category' | 'account';
  onClose: () => void;
  onCategory: (input: Omit<Category, 'id'>) => Promise<void>;
  onAccount: (input: Omit<Account, 'id'>) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState(kind === 'category' ? 'expense' : 'bank');
  const [color, setColor] = useState('#7462e8');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    if (!name.trim()) { setError('Enter a name.'); return; }
    setSaving(true);
    try {
      if (kind === 'category') await onCategory({ name: name.trim(), kind: type as Category['kind'], color });
      else await onAccount({ name: name.trim(), kind: type as Account['kind'], maskedReference: reference.trim() });
      onClose();
    } catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }
  }
  return <Modal title={kind === 'category' ? 'Add a category' : 'Add an account'} onClose={() => { if (!saving) onClose(); }}>
    <form className="form-stack" onSubmit={submit}>
      <label>Name<input required maxLength={kind === 'category' ? 80 : 100} value={name} onChange={(event) => setName(event.target.value)} placeholder={kind === 'category' ? 'e.g. Food' : 'e.g. Everyday bank'} /></label>
      <label>Type<select value={type} onChange={(event) => setType(event.target.value)}>{kind === 'category' ? <><option value="expense">Expense</option><option value="income">Income</option></> : <><option value="bank">Bank</option><option value="credit_card">Credit card</option><option value="cash">Cash</option><option value="unknown">Other</option></>}</select></label>
      {kind === 'category' ? <label>Category colour<input type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label> : <label>Masked reference · optional<input maxLength={32} placeholder="e.g. •• 4821" value={reference} onChange={(event) => setReference(event.target.value)} /></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={saving}>{saving ? 'Saving…' : `Add ${kind}`}</button></div>
    </form>
  </Modal>;
}
