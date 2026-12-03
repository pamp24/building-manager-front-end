import { CommonExpenseAllocation } from './CommonExpenseAllocation';

export interface CommonExpenseStatement {
  id?: number;
  code: string;
  expenseAccount?: 'BANK' | 'CASH';
  issueRequestKey?: string;
  type: string;
  month: string;
  startDate: string;
  endDate: string;
  discountPercent: number;
  taxPercent: number;
  subTotal?: number;
  total?: number;
  description: string;
  sequenceNumber?: number;
  items: CommonExpenseItem[];
  buildingId?: number;
  isPaid?: boolean;
  hasPayments?: boolean;

  status?: 'PAID' | 'EXPIRED' | 'DRAFT' | 'ISSUED' | 'CLOSED';
  createdAt?: string;
  allocations?: CommonExpenseAllocation[];
  active?: boolean;
}

export interface CommonExpenseItem {
  id?: number;
  category: string;
  expenseAccount?: 'BANK' | 'CASH';
  descriptionItem: string;
  receiptId?: string | null;
  receiptName?: string;
  quantity: number;
  price: number;
  selectedApartmentIds?: number[] | null;
  amount?: number;
  distributionType?: 'COMMON' | 'ELEVATOR' | 'HEATING' | 'EQUAL';
}
