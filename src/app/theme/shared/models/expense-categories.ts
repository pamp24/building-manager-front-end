// Shared by statement issuance, draft editing and treasury movements.
export const EXPENSE_CATEGORIES = [
  { value: 'COMMON', label: 'Common Expenses' },
  { value: 'HEATING', label: 'HEATING' },
  { value: 'ELEVATOR', label: 'ELEVATOR' },
  { value: 'AUTONOMY', label: 'AUTONOMY' },
  { value: 'BOILER', label: 'BOILER' },
  { value: 'SPECIAL', label: 'SPECIAL EXPENSES' },
  { value: 'OWNERS', label: 'OWNERS' },
  { value: 'EQUAL', label: 'EXPENDITURE IN EQUAL PARTS' },
  { value: 'OTHER', label: 'OTHER EXPENSES' }
] as const;
export function expenseCategoryLabel(value: string): string | undefined {
  return EXPENSE_CATEGORIES.find((category) => category.value === value)?.label;
}
