import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { moneyInput, parseMoney } from '../../lib/money';
import { monthLabel } from '../../lib/dates';
import { Modal } from '../ui/Shared';

export function BudgetEditor({
  initialCategory,
  onClose,
  onSave,
}: {
  initialCategory: string;
  onClose: () => void;
  onSave: (id: string, amount: number) => Promise<void>;
}) {
  const { data, month } = useWorkspace();
  const initial = data.budgets.find(
    (item) => item.month === month && item.categoryId === initialCategory,
  );
  const [category, setCategory] = useState(initialCategory);
  const [amount, setAmount] = useState(initial ? moneyInput(initial.limitMinor) : '');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const categoryButtonRef = useRef<HTMLButtonElement>(null);
  const expenseCategories = data.categories.filter((item) => item.kind === 'expense');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      if (!category) throw new Error('Choose a category.');
      const value = /^0(?:\.0{1,2})?$/.test(amount.trim()) ? 0 : parseMoney(amount);
      setSaving(true);
      await onSave(category, value);
      onClose();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      title="Set a category budget"
      description={`A spending limit for ${monthLabel(month)}.`}
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form className="form-stack" onSubmit={submit}>
        <div className="budget-category-field">
          <span id="budget-category-label">Category</span>
          <button
            ref={categoryButtonRef}
            type="button"
            className="budget-category-trigger"
            aria-expanded={categoryPickerOpen}
            aria-controls="budget-category-options"
            aria-labelledby="budget-category-label budget-category-value"
            onClick={() => setCategoryPickerOpen((open) => !open)}
          >
            <span id="budget-category-value">
              {expenseCategories.find((item) => item.id === category)?.name ?? 'Choose a category'}
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          {categoryPickerOpen && (
            <div
              id="budget-category-options"
              className="budget-category-options"
              role="radiogroup"
              aria-labelledby="budget-category-label"
            >
              {expenseCategories.map((item) => (
                <label className="budget-category-option" key={item.id}>
                  <input
                    type="radio"
                    name="budget-category"
                    value={item.id}
                    checked={category === item.id}
                    onChange={() => {
                      setCategory(item.id);
                      const match = data.budgets.find(
                        (budgetItem) =>
                          budgetItem.month === month && budgetItem.categoryId === item.id,
                      );
                      setAmount(match ? moneyInput(match.limitMinor) : '');
                      setCategoryPickerOpen(false);
                      categoryButtonRef.current?.focus();
                    }}
                  />
                  <span>{item.name}</span>
                </label>
              ))}
            </div>
          )}
        </div>
        <label>
          Monthly limit (₹)
          <input
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="e.g. 6500"
            required
          />
        </label>
        <p className="form-note">This changes this category for {monthLabel(month)} only.</p>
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
            Cancel
          </button>
          <button className="button button-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save budget'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
