import { SetupProgress } from './SetupProgress';
import type { GuidedEditor } from '../../lib/setup';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Check, Landmark, Palette, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Account, Category } from '../../types';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { CategoryIcon, safeColor } from '../ui/CategoryIcon';
import { Badge, CardHeading, Modal } from '../ui/Shared';

const categoryColors = [
  { name: 'Mint', value: '#8bd4ba' },
  { name: 'Blue', value: '#9ab8f4' },
  { name: 'Gold', value: '#efc383' },
  { name: 'Rose', value: '#e9a1b4' },
  { name: 'Lilac', value: '#c9b1f0' },
  { name: 'Coral', value: '#ed9c87' },
  { name: 'Teal', value: '#86c8d5' },
  { name: 'Lime', value: '#b9d589' },
];

type Editor =
  | { kind: 'category'; category?: Category; mode?: 'name' | 'color' }
  | { kind: 'account'; account?: Account };

export function WorkspaceLists({ section }: { section: 'categories' | 'accounts' }) {
  const { data, deleteCategory } = useWorkspace();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);


  return (
    <>
      {section === 'categories' && (
        <section className="card settings-card">
          <CardHeading
            title="Your categories"
            description="Organise expenses and income in a way that works for you."
            action={
              <button
                className="icon-button"
                aria-label="Add category"
                onClick={() => setEditor({ kind: 'category' })}
              >
                <Plus size={19} />
              </button>
            }
          />
          <div className="workspace-list">
            {data.categories.map((category) => (
              <div className="workspace-category-row" key={category.id}>
                <CategoryIcon category={category} small />
                <strong>{category.name}</strong>
                <Badge>{category.kind === 'expense' ? 'Expense' : 'Income'}</Badge>
                <div className="workspace-category-actions">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Edit name for ${category.name}`}
                    onClick={() => setEditor({ kind: 'category', category, mode: 'name' })}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Change colour for ${category.name}`}
                    onClick={() => setEditor({ kind: 'category', category, mode: 'color' })}
                  >
                    <Palette size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete ${category.name} category`}
                    onClick={() => setDeleting(category)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
            {!data.categories.length && (
              <p className="form-note">Add a category to organise your transactions.</p>
            )}
          </div>
        </section>
      )}
      {section === 'accounts' && (
        <section className="card settings-card">
          <CardHeading
            title="Your accounts"
            description="Track where you spend without storing full account numbers."
            action={
              <button
                className="button button-secondary small-button"
                onClick={() => setEditor({ kind: 'account' })}
              >
                <Plus size={16} />
                Add account
              </button>
            }
          />
          <div className="workspace-list">
            {data.accounts.map((account) => (
              <div key={account.id}>
                <Landmark size={19} />
                <span>
                  <strong>{account.name}</strong>
                  <small>
                    {account.kind.replace('_', ' ')}
                    {account.maskedReference ? ` · ${account.maskedReference}` : ''}
                  </small>
                </span>
                <button type="button" className="icon-button" aria-label={`Edit last four digits for ${account.name}`} onClick={() => setEditor({ kind: 'account', account })}>
                  <Pencil size={16} />
                </button>
              </div>
            ))}
            {!data.accounts.length && (
              <p className="form-note">
                Add a bank, card, or cash account. You can also record expenses without an account.
              </p>
            )}
          </div>
          <p className="form-note">
            These are labels for organising records. No bank connection is created.
          </p>
        </section>
      )}
      {deleting && (
        <DeleteCategoryDialog
          category={deleting}
          onDelete={deleteCategory}
          onClose={() => setDeleting(null)}
        />
      )}
      {editor && (
        <ListEditor
          editor={editor}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}

function DeleteCategoryDialog({
  category,
  onDelete,
  onClose,
}: {
  category: Category;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onDelete(category.id);
      onClose();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      title={`Delete ${category.name}?`}
      description="This cannot be undone."
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <div className="form-stack">
        <p className="category-delete-explanation">
          Transactions will be kept and become uncategorised. This changes category reports. All
          budgets for this category, across every month, will be permanently deleted.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="button button-secondary"
            disabled={saving}
            onClick={onClose}
          >
            Keep category
          </button>
          <button type="button" className="button button-danger" disabled={saving} onClick={remove}>
            {saving ? 'Deleting…' : 'Delete category'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function ListEditor({ editor, onClose, guide }: {
  editor: Editor;
  onClose: () => void;
  guide?: GuidedEditor;
}) {
  const { data, createCategory, renameCategory, setCategoryColor, createAccount, setAccountReference } = useWorkspace();
  const usedColors = new Set(data.categories.map((category) => category.color.toLowerCase()));
  const nextColor = (
    categoryColors.find((color) => !usedColors.has(color.value)) ??
    categoryColors[data.categories.length % categoryColors.length]
  ).value;
  const { kind } = editor;
  const existing = kind === 'category' ? editor.category : undefined;
  const editingName = kind === 'category' && !!existing && editor.mode === 'name';
  const editingColor = kind === 'category' && !!existing && editor.mode === 'color';
  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState(kind === 'category' ? 'expense' : 'bank');
  const [color, setColor] = useState(
    existing ? safeColor(existing.color).toLowerCase() : nextColor,
  );
  const account = kind === 'account' ? editor.account : undefined;
  const [reference, setReference] = useState(account?.maskedReference.match(/[0-9]{4}$/)?.[0] ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (kind === 'account' && reference && !/^[0-9]{4}$/.test(reference)) {
      setError('Enter exactly four digits.');
      return;
    }
    if (!account && (!existing || editingName) && !name.trim()) {
      setError('Enter a name.');
      return;
    }
    setSaving(true);
    try {
      if (editingName && existing) await renameCategory(existing.id, name.trim());
      else if (editingColor && existing) await setCategoryColor(existing.id, color);
      else if (kind === 'category')
        await createCategory({ name: name.trim(), kind: type as Category['kind'], color });
      else if (account) await setAccountReference(account.id, reference);
      else
        await createAccount({
          name: name.trim(),
          kind: type as Account['kind'],
          maskedReference: reference.trim(),
        });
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
      className={guide ? 'setup-modal' : ''}
      description={guide?.description}
      title={
        account ? 'Edit account digits' : editingName
          ? 'Edit category name'
          : existing
            ? `Colour for ${existing.name}`
            : kind === 'category'
              ? 'Add a category'
              : 'Add an account'
      }
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form className="form-stack" onSubmit={submit}>
        {guide && <SetupProgress step={guide.step} />}
        {!account && (!existing || editingName) && (
          <label>
            Name
            <input
              autoFocus={!!guide}
              required
              maxLength={kind === 'category' ? 80 : 100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={kind === 'category' ? 'e.g. Food' : 'e.g. Everyday bank'}
            />
          </label>
        )}
        {!existing && !account && (
          <>
            <label>
              Type
              <select value={type} onChange={(event) => setType(event.target.value)}>
                {kind === 'category' ? (
                  <>
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </>
                ) : (
                  <>
                    <option value="bank">Bank</option>
                    <option value="credit_card">Credit card</option>
                    <option value="cash">Cash</option>
                    <option value="unknown">Other</option>
                  </>
                )}
              </select>
            </label>
          </>
        )}
        {kind === 'category' && (!existing || editingColor) ? (
          <CategoryColorPicker value={color} onChange={setColor} />
        ) : kind === 'account' ? (
          <label>
            Last 4 digits · optional
            <input
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              placeholder="e.g. 4821"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
        ) : null}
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
            disabled={saving}
            onClick={onClose}
          >
            {guide ? 'Finish later' : 'Cancel'}
          </button>
          <button className="button button-primary" disabled={saving}>
            {saving
              ? 'Saving…'
              : editingName
                ? 'Save name'
                : existing
                  ? 'Save colour'
                  : (guide?.submitLabel ?? (account ? 'Save digits' : `Add ${kind}`))}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CategoryColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="category-colors">
      <legend>Category colour</legend>
      <div className="category-swatch-list">
        {categoryColors.map((color) => (
          <label key={color.value} title={color.name}>
            <input
              className="sr-only"
              type="radio"
              name="category-color"
              aria-label={color.name}
              checked={value === color.value}
              onChange={() => onChange(color.value)}
            />
            <span aria-hidden="true" style={{ backgroundColor: color.value }}>
              {value === color.value && <Check size={16} strokeWidth={2.4} />}
            </span>
          </label>
        ))}
      </div>
      <label className="category-custom-color">
        Custom colour
        <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
      </label>
    </fieldset>
  );
}
