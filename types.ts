
export enum AdminType {
  Dalam = 'Dalam',
  Luar = 'Luar'
}

// Deprecated enum for strict typing, we now use string literals mostly
// Keeping it for legacy reference if needed, but UI will drive from DB
export enum AccountType {
  Rekening = 'Rekening',
  Dana = 'Dana',
  Mitra = 'Mitra',
  Seabank = 'Seabank',
  Cash = 'Cash'
}

// --- USER & AUTH TYPES ---
export type UserRole = 'admin' | 'employee';

export type Permission = 
  | 'view_dashboard'
  | 'input_saldo'
  | 'transaksi'
  | 'stok'
  | 'penjualan'
  | 'record'
  | 'report'
  | 'settings'
  | 'logs'
  | 'alur_kas'; // Added alur_kas permission for Super Admin

export interface User {
  id: string;
  username: string;
  password?: string; 
  fullName: string;
  role: UserRole;
  permissions: Permission[];
  createdAt: number;
}

// Make SaldoHarian dynamic
export interface SaldoHarian {
  id: string;
  userId: string;
  tanggal: string; 
  createdAt: number;
  [key: string]: any; // Allow dynamic keys like 'saldoBCA', 'saldoGopay'
}

export interface TransaksiBrilink {
  id: string;
  userId: string;
  tanggal: string;
  deskripsi: string;
  nominal: number;
  admin: AdminType;
  adminTerima: number;
  adminTerpotong: number;
  alurSaldo: string;
  akunAsal: string; 
  akunTujuan: string; 
  sumber?: 'Mesin' | 'HP'; 
  createdAt: number;
}

export interface UangMasuk {
  id: string;
  userId: string;
  tanggal: string;
  kategori: string;
  akunTujuan: string; // Changed from AccountType enum to string
  deskripsi: string;
  nominal: number;
  createdAt: number;
}

export interface UangKeluar {
  id: string;
  userId: string;
  tanggal: string;
  kategori: string;
  akunAsal: string; // Changed from AccountType enum to string
  deskripsi: string;
  nominal: number;
  // New Field to distinguish where the expense is attributed to (profit deduction vs op cost)
  sumberDana?: 'Kas Toko' | 'Admin Luar' | 'Admin Dalam'; 
  createdAt: number;
}

export interface Barang {
  id: string;
  userId: string; // Added userId to separate stock per user
  namaBarang: string;
  stokAwal: number;
  stokSaatIni: number;
  hargaBeli: number;
  hargaJual: number;
  createdAt: number;
}

export interface PenjualanBarang {
  id: string;
  userId: string;
  tanggal: string;
  namaBarang: string;
  jumlah: number;
  hargaBayar: number;
  keuntungan: number;
  akunTujuan: string; // Changed from AccountType enum to string
  deskripsi: string;
  createdAt: number;
}

export interface RiwayatStok {
  id: string;
  userId: string; // Added userId
  tanggal: string;
  namaBarang: string;
  jenisPerubahan: 'Masuk' | 'Keluar' | 'Penyesuaian' | 'Penjualan' | 'Retur/Hapus';
  jumlah: number;
  stokSebelum: number;
  stokSesudah: number;
  deskripsi: string;
  createdAt: number;
}

// --- NEW TYPES FOR DYNAMIC CONFIGS ---

export interface AccountConfig {
  id: string;
  label: string; // e.g. "BCA", "Gopay"
  createdAt?: number;
}

export interface AlurOperation {
  account: string; // Changed from AccountType to string
  action: 'add' | 'subtract';
}

export interface AlurSaldoConfig {
  id: string;
  label: string; 
  operations: AlurOperation[];
  createdAt?: number;
}

// --- SYSTEM LOGS ---
export interface SystemLog {
  id: string;
  userId: string;
  userName: string;
  actionType: 'create' | 'update' | 'delete' | 'system';
  category: string; // e.g., 'Transaksi', 'Stok', 'Pengaturan'
  details: string;
  timestamp: number;
}

// ----------------------------------------

export type Balances = Record<string, number>;

export interface EditContextState {
  type: 'brilink' | 'masuk' | 'keluar' | 'penjualan';
  data: any;
}

declare global {
  interface Window {
    dataSdk: {
      init: () => Promise<void>;
      create: (collection: string, data: any) => Promise<any>;
      read: (collection: string) => Promise<any[]>;
      update: (collection: string, id: string, data: any) => Promise<any>;
      delete: (collection: string, id: string) => Promise<void>;
    };
    elementSdk: {
      setColors: (primary: string, secondary: string) => void;
    };
  }
}
