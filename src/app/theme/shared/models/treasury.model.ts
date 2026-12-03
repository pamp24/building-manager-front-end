export type TreasuryAccount = 'BANK' | 'CASH';
export type TreasuryKind = 'OPENING' | 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'REVERSAL';

export interface FinanceBuildingOption {
  id: number;
  name: string;
  buildingCode: string;
}

export interface TreasuryEntry {
  id: number;
  kind: TreasuryKind;
  account: TreasuryAccount;
  amount: number;
  bankDelta: number;
  cashDelta: number;
  category: string;
  description: string;
  reference: string | null;
  occurredOn: string;
  createdAt: string;
  createdByName: string;
  reversalOfId: number | null;
  reversed: boolean;
  debtId: number | null;
  paymentId?: number | null;
  allocations?: { debtId: number; category: string; description: string; amount: number }[];
  receiptId?: string | null;
  receiptName?: string | null;
  expenseStatementId?: number | null;
}

export interface TreasurySnapshot {
  buildingId: number;
  buildingName: string;
  buildingCode: string;
  canManage: boolean;
  initialized: boolean;
  version: number;
  openingDate: string | null;
  bankName: string | null;
  beneficiary: string | null;
  iban: string | null;
  bankBalance: number;
  cashBalance: number;
  totalBalance: number;
  monthIncome: number;
  monthExpenses: number;
  lastRecordedAt: string | null;
  transactions: TreasuryEntry[];
  page: number;
  totalPages: number;
  totalElements: number;
}

export interface TreasurySettings {
  bankName: string;
  beneficiary: string;
  iban: string;
}

export interface TreasurySetup extends TreasurySettings {
  requestKey: string;
  openingDate: string;
  bankBalance: number;
  cashBalance: number;
}

export interface TreasuryEntryRequest {
  requestKey: string;
  kind: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  account: TreasuryAccount;
  amount: number;
  occurredOn: string;
  category: string;
  description: string;
  reference: string;
}

export interface TreasuryFilters {
  page: number;
  size: number;
  search?: string;
  kind?: TreasuryKind | '';
  account?: TreasuryAccount | '';
  from?: string;
  to?: string;
}

export interface TreasuryDebt {
  id: number;
  apartment: string;
  bill: string;
  amountDue: number;
  amountPaid: number;
  remaining: number;
}
export interface TreasuryReceipt {
  requestKey: string;
  debtId: number;
  account: TreasuryAccount;
  amount: number;
  occurredOn: string;
  reference: string;
}

export interface UnrecordedCash {
  id: number;
  apartment: string;
  bill: string;
  amount: number;
  paymentDate: string;
}
