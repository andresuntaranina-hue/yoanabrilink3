
import { AccountType, AdminType, AlurSaldoConfig, AccountConfig } from './types';

// Helper to get Local Date String (YYYY-MM-DD) avoiding UTC issues
export const getCurrentDateString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

export const parseCurrency = (value: string): number => {
  return parseInt(value.replace(/[^0-9]/g, '') || '0', 10);
};

export const formatDate = (dateString: string): string => {
  if (!dateString) return '';
  const date = new Date(dateString);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

export const generateId = (): string => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

// Helper to generate database key for saldo (e.g. "BCA" -> "saldoBCA")
export const getSaldoKey = (accountLabel: string) => {
    // Remove spaces and special chars for safety, keep it simple
    const cleanLabel = accountLabel.replace(/[^a-zA-Z0-9]/g, '');
    return `saldo${cleanLabel}`;
};

// --- SYSTEM NOTIFICATION HELPER ---
export const sendSystemNotification = (title: string, body: string) => {
  if (!('Notification' in window)) return;

  if (Notification.permission === 'granted') {
    new Notification(title, {
      body: body,
      icon: 'https://cdn-icons-png.flaticon.com/512/1067/1067566.png', // Generic wallet/finance icon
      silent: false
    });
  }
};

export const requestNotificationPermission = async () => {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') {
    await Notification.requestPermission();
  }
};
// ----------------------------------

// SEED DATA: Default Accounts
export const DEFAULT_ACCOUNTS: AccountConfig[] = [
    { id: '1', label: 'Rekening' },
    { id: '2', label: 'Dana' },
    { id: '3', label: 'Mitra' },
    { id: '4', label: 'Seabank' },
    { id: '5', label: 'Cash' },
];

// SEED DATA: Default Alur Saldo Configs (Replaces previous hardcoded switch)
export const DEFAULT_ALUR_CONFIGS: AlurSaldoConfig[] = [
  { id: '1', label: 'Rekening Tambah', operations: [{ account: 'Rekening', action: 'add' }] },
  { id: '2', label: 'Rekening Tambah - Cash Kurang', operations: [{ account: 'Rekening', action: 'add' }, { account: 'Cash', action: 'subtract' }] },
  { id: '3', label: 'Rekening Kurang - Cash Tambah', operations: [{ account: 'Rekening', action: 'subtract' }, { account: 'Cash', action: 'add' }] },
  { id: '4', label: 'Rekening Kurang - Mitra Tambah', operations: [{ account: 'Rekening', action: 'subtract' }, { account: 'Mitra', action: 'add' }] },
  { id: '5', label: 'Rekening Kurang', operations: [{ account: 'Rekening', action: 'subtract' }] },
  { id: '6', label: 'Rekening Kurang - Dana Tambah', operations: [{ account: 'Rekening', action: 'subtract' }, { account: 'Dana', action: 'add' }] },
  { id: '7', label: 'Rekening Ke Dana - Dana Tambah - Dana Kurang - Cash Tambah', operations: [{ account: 'Rekening', action: 'subtract' }, { account: 'Cash', action: 'add' }] }, 
  { id: '8', label: 'Dana Kurang', operations: [{ account: 'Dana', action: 'subtract' }] },
  { id: '9', label: 'Dana Kurang - Cash Tambah', operations: [{ account: 'Dana', action: 'subtract' }, { account: 'Cash', action: 'add' }] },
  { id: '10', label: 'Dana Tambah - Cash Kurang', operations: [{ account: 'Dana', action: 'add' }, { account: 'Cash', action: 'subtract' }] },
  { id: '11', label: 'Mitra Kurang - Cash Tambah', operations: [{ account: 'Mitra', action: 'subtract' }, { account: 'Cash', action: 'add' }] },
  { id: '12', label: 'Mitra Tambah - Cash Kurang', operations: [{ account: 'Mitra', action: 'add' }, { account: 'Cash', action: 'subtract' }] },
  { id: '13', label: 'Mitra Kurang', operations: [{ account: 'Mitra', action: 'subtract' }] },
  { id: '14', label: 'Mitra Kurang - Seabank Tambah', operations: [{ account: 'Mitra', action: 'subtract' }, { account: 'Seabank', action: 'add' }] },
  { id: '15', label: 'Seabank Kurang', operations: [{ account: 'Seabank', action: 'subtract' }] },
  { id: '16', label: 'Seabank Kurang - Cash Tambah', operations: [{ account: 'Seabank', action: 'subtract' }, { account: 'Cash', action: 'add' }] },
  { id: '17', label: 'Seabank Tambah - Cash Kurang', operations: [{ account: 'Seabank', action: 'add' }, { account: 'Cash', action: 'subtract' }] },
  { id: '18', label: 'Cash Kurang', operations: [{ account: 'Cash', action: 'subtract' }] },
  { id: '19', label: 'Cash Tambah', operations: [{ account: 'Cash', action: 'add' }] },
  { id: '20', label: 'Cash Admin', operations: [] },
  { id: '21', label: 'Cash Admin - Cash Kurang', operations: [{ account: 'Cash', action: 'subtract' }] },
];

// Returns map of { [AccountType]: delta }
export const calculateTransactionImpact = (
  alurLabel: string,
  nominal: number,
  adminType: AdminType,
  adminTerima: number,
  adminTerpotong: number,
  selectedAccount: string, 
  alurConfigs: AlurSaldoConfig[] = DEFAULT_ALUR_CONFIGS
): Record<string, number> => {
  
  const impact: Record<string, number> = {};
  const set = (acc: string, val: number) => {
    impact[acc] = (impact[acc] || 0) + val;
  };

  // 1. LOGIKA POKOK TRANSAKSI (Dynamic based on Config)
  const config = alurConfigs.find(c => c.label === alurLabel);
  
  if (config) {
    config.operations.forEach(op => {
      const multiplier = op.action === 'add' ? 1 : -1;
      set(op.account, nominal * multiplier);
    });
  }

  // 2. LOGIKA ADMIN (KEUNTUNGAN)
  if (adminTerima > 0) {
    if (adminType === AdminType.Dalam) {
      // Admin Dalam: Masuk ke AKUN YANG DIPILIH (Sumber)
      if (selectedAccount) set(selectedAccount, adminTerima);
    } else {
      // Admin Luar: Selalu masuk ke CASH (Laci)
      set('Cash', adminTerima);
    }
  }

  // 3. LOGIKA POTONGAN (BIAYA BANK)
  if (adminTerpotong > 0 && selectedAccount) {
    set(selectedAccount, -adminTerpotong);
  }

  return impact;
};
