
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Layout } from './components/ui/Layout';
import { Login } from './components/Login';
import { Dashboard } from './components/Dashboard';
import { InputSaldo } from './components/InputSaldo';
import { StockManagement } from './components/StockManagement';
import { TransactionPage } from './components/TransactionPage';
import { ReportPage } from './components/ReportPage';
import { Settings } from './components/Settings';
import { UserManagement } from './components/UserManagement';
import { ActivityLogs } from './components/ActivityLogs';
import { CashFlowPage } from './components/CashFlowPage'; // Imported
import { LoadingOverlay } from './components/ui/LoadingOverlay';
import { Toast } from './components/ui/Toast';
import { EditSaldoModal } from './components/EditSaldoModal';
import { DeleteModal } from './components/ui/DeleteModal';

import { db } from './services/db';
import { 
  User, Balances, TransaksiBrilink, UangMasuk, UangKeluar, 
  Barang, PenjualanBarang, RiwayatStok, SaldoHarian, 
  SystemLog, AlurSaldoConfig, AccountConfig, EditContextState,
  AdminType
} from './types';
import { 
  DEFAULT_ACCOUNTS, DEFAULT_ALUR_CONFIGS, 
  getSaldoKey, generateId, formatCurrency, calculateTransactionImpact, formatDate, getCurrentDateString
} from './utils';
import { Edit, Trash2, Calendar, Search, Users } from 'lucide-react';

export const App = () => {
  // --- GLOBAL STATE ---
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false); // Only for Login/Critical
  const [loadingMessage, setLoadingMessage] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  
  // --- VIEW STATE (For Admin Monitoring) ---
  const [dashboardUserFilter, setDashboardUserFilter] = useState<string>('all'); // 'all' or specific userId

  // --- RECORD TAB STATE ---
  const [recordSearch, setRecordSearch] = useState('');
  const [recordFilterDate, setRecordFilterDate] = useState('');

  // --- DATA STATE ---
  const [users, setUsers] = useState<User[]>([]);
  const [items, setItems] = useState<Barang[]>([]);
  const [history, setHistory] = useState<RiwayatStok[]>([]);
  const [transactions, setTransactions] = useState<TransaksiBrilink[]>([]);
  const [uangMasuk, setUangMasuk] = useState<UangMasuk[]>([]);
  const [uangKeluar, setUangKeluar] = useState<UangKeluar[]>([]);
  const [sales, setSales] = useState<PenjualanBarang[]>([]);
  const [saldoHarian, setSaldoHarian] = useState<SaldoHarian[]>([]);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  
  // Dynamic Configs
  const [alurConfigs, setAlurConfigs] = useState<AlurSaldoConfig[]>([]);
  const [accountConfigs, setAccountConfigs] = useState<AccountConfig[]>([]);

  // --- UI STATE ---
  const [toast, setToast] = useState({ msg: '', type: 'success' as 'success' | 'error', isVisible: false });
  const [editingItem, setEditingItem] = useState<EditContextState | null>(null);
  
  // Modal States
  const [editSaldoData, setEditSaldoData] = useState<SaldoHarian | null>(null);
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean, collection?: string, id?: string, title?: string, message?: string }>({ isOpen: false });

  // --- INIT & FETCH ---
  const fetchData = async (isBackground = false) => {
    try {
      if (!isBackground && connectionStatus !== 'connected') {
          setConnectionStatus('checking');
          setIsLoading(true);
      }

      const [
        us, it, hi, tr, um, uk, sl, sh, lg, ac, al
      ] = await Promise.all([
        db.users.getAll(),
        db.barang.getAll(),
        db.riwayatStok.getAll(),
        db.transaksiBrilink.getAll(),
        db.uangMasuk.getAll(),
        db.uangKeluar.getAll(),
        db.penjualan.getAll(),
        db.saldoHarian.getAll(),
        db.logs.getAll(),
        db.accounts.getAll(),
        db.alurSaldo.getAll()
      ]);

      setUsers(us);
      setItems(it);
      setHistory(hi.sort((a: any, b: any) => b.createdAt - a.createdAt));
      setTransactions(tr);
      setUangMasuk(um);
      setUangKeluar(uk);
      setSales(sl);
      setSaldoHarian(sh.sort((a: any, b: any) => b.createdAt - a.createdAt));
      setLogs(lg.sort((a: any, b: any) => b.timestamp - a.timestamp));
      
      setAccountConfigs(ac && ac.length > 0 ? ac : DEFAULT_ACCOUNTS);
      setAlurConfigs(al && al.length > 0 ? al : DEFAULT_ALUR_CONFIGS);

      setConnectionStatus('connected');
    } catch (e) {
      console.error(e);
      if (!isBackground || users.length === 0) {
          setConnectionStatus('error');
          showToast('Gagal terhubung ke server', 'error');
      }
    } finally {
      if (!isBackground) {
          setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchData(false);
    const interval = setInterval(() => fetchData(true), 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // --- HELPERS ---
  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type, isVisible: true });
    setTimeout(() => setToast(prev => ({ ...prev, isVisible: false })), 3000);
  };

  const handleLogin = (user: User) => {
    setCurrentUser(user);
    // Reset View Filter for Admin on login
    if (user.role === 'admin') {
      setDashboardUserFilter('all');
      setActiveTab('dashboard');
    } else {
       setDashboardUserFilter(user.id);
       setActiveTab('dashboard'); 
    }
    showToast(`Selamat datang, ${user.fullName}`, 'success');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveTab('dashboard');
  };

  // --- CRUD ACTIONS (OPTIMISTIC UI UPDATE - BACKGROUND SYNC) ---
  
  const logAction = async (actionType: 'create'|'update'|'delete'|'system', category: string, details: string) => {
    if (!currentUser) return;
    const newLog: SystemLog = {
      id: generateId(),
      userId: currentUser.id,
      userName: currentUser.username,
      actionType,
      category,
      details,
      timestamp: Date.now()
    };
    setLogs(prev => [newLog, ...prev]);
    // Background Sync
    db.logs.create(newLog).catch(console.error);
  };

  const handleOptimisticSubmit = async (
    type: 'user' | 'barang' | 'riwayat_stok' | 'saldo' | 'brilink' | 'masuk' | 'keluar' | 'penjualan' | 'alur' | 'account',
    data: any,
    action: 'create' | 'update' | 'delete'
  ) => {
    // DO NOT BLOCK UI: Immediate State Update
    const tempId = data.id || generateId();
    const now = Date.now();
    const optimisticData = { ...data, id: tempId, createdAt: data.createdAt || now };

    try {
      // 1. Update React State Immediately
      switch (type) {
        case 'user':
          if (action === 'create') setUsers(prev => [...prev, optimisticData]);
          else if (action === 'update') setUsers(prev => prev.map(u => u.id === data.id ? { ...u, ...data } : u));
          break;
        case 'barang':
          if (action === 'create') setItems(prev => [...prev, optimisticData]);
          else if (action === 'update') setItems(prev => prev.map(i => i.id === data.id ? { ...i, ...data } : i));
          else if (action === 'delete') setItems(prev => prev.filter(i => i.id !== data.id));
          break;
        case 'riwayat_stok':
           if (action === 'create') setHistory(prev => [optimisticData, ...prev]);
           break;
        case 'saldo':
           if (action === 'create') setSaldoHarian(prev => [optimisticData, ...prev]);
           else if (action === 'update') setSaldoHarian(prev => prev.map(s => s.id === data.id ? { ...s, ...data } : s));
           else if (action === 'delete') setSaldoHarian(prev => prev.filter(s => s.id !== data.id)); // Added delete case
           break;
        case 'brilink':
           if (action === 'create') setTransactions(prev => [...prev, optimisticData]);
           else if (action === 'update') setTransactions(prev => prev.map(t => t.id === data.id ? { ...t, ...data } : t));
           else if (action === 'delete') setTransactions(prev => prev.filter(t => t.id !== data.id));
           break;
        case 'masuk':
           if (action === 'create') setUangMasuk(prev => [...prev, optimisticData]);
           else if (action === 'update') setUangMasuk(prev => prev.map(u => u.id === data.id ? { ...u, ...data } : u));
           else if (action === 'delete') setUangMasuk(prev => prev.filter(u => u.id !== data.id));
           break;
        case 'keluar':
           if (action === 'create') setUangKeluar(prev => [...prev, optimisticData]);
           else if (action === 'update') setUangKeluar(prev => prev.map(u => u.id === data.id ? { ...u, ...data } : u));
           else if (action === 'delete') setUangKeluar(prev => prev.filter(u => u.id !== data.id));
           break;
        case 'penjualan':
           if (action === 'create') {
               const item = items.find(i => i.namaBarang === data.namaBarang);
               if (item) {
                   const newStock = item.stokSaatIni - data.jumlah;
                   // Update Item Stock State
                   setItems(prev => prev.map(i => i.id === item.id ? { ...i, stokSaatIni: newStock } : i));
                   // Add History State
                   const hist: RiwayatStok = {
                       id: generateId(), userId: currentUser?.id || '', tanggal: data.tanggal, namaBarang: item.namaBarang,
                       jenisPerubahan: 'Penjualan', jumlah: data.jumlah, stokSebelum: item.stokSaatIni, stokSesudah: newStock,
                       deskripsi: `Penjualan ${data.jumlah} unit`, createdAt: now
                   };
                   setHistory(prev => [hist, ...prev]);
                   // Background Sync History & Item Update
                   db.riwayatStok.create(hist).catch(console.error);
                   db.barang.update(item.id, { ...item, stokSaatIni: newStock }).catch(console.error);
               }
               setSales(prev => [...prev, optimisticData]);
           } 
           else if (action === 'update') setSales(prev => prev.map(s => s.id === data.id ? { ...s, ...data } : s));
           else if (action === 'delete') setSales(prev => prev.filter(s => s.id !== data.id));
           break;
        case 'alur':
           if (action === 'create') setAlurConfigs(prev => [...prev, optimisticData]);
           else if (action === 'update') setAlurConfigs(prev => prev.map(c => c.id === data.id ? { ...c, ...data } : c));
           else if (action === 'delete') setAlurConfigs(prev => prev.filter(c => c.id !== data.id));
           break;
        case 'account':
           if (action === 'create') setAccountConfigs(prev => [...prev, optimisticData]);
           else if (action === 'update') setAccountConfigs(prev => prev.map(c => c.id === data.id ? { ...c, ...data } : c));
           else if (action === 'delete') setAccountConfigs(prev => prev.filter(c => c.id !== data.id));
           break;
      }

      // 2. Log & Feedback
      logAction(action, type, `Data ${type} ${action === 'delete' ? 'deleted' : 'saved'}: ${data.id || optimisticData.id}`);
      showToast('Data tersimpan (Sinkronisasi Background)', 'success');
      
      // 3. BACKGROUND SYNC (Fire and Forget / Catch Error)
      // We don't await this to keep UI fast
      (async () => {
          try {
              if (type === 'user') {
                  if (action === 'create') await db.users.create(optimisticData);
                  if (action === 'update') await db.users.update(data.id, data);
              } else if (type === 'barang') {
                  if (action === 'create') await db.barang.create(optimisticData);
                  if (action === 'update') await db.barang.update(data.id, data);
                  if (action === 'delete') await db.barang.delete(data.id);
              } else if (type === 'riwayat_stok') {
                  if (action === 'create') await db.riwayatStok.create(optimisticData);
              } else if (type === 'saldo') {
                  if (action === 'create') await db.saldoHarian.create(optimisticData);
                  if (action === 'update') await db.saldoHarian.update(data.id, data);
                  if (action === 'delete') await db.saldoHarian.delete(data.id);
              } else if (type === 'brilink') {
                  if (action === 'create') await db.transaksiBrilink.create(optimisticData);
                  if (action === 'update') await db.transaksiBrilink.update(data.id, data);
                  if (action === 'delete') await db.transaksiBrilink.delete(data.id);
              } else if (type === 'masuk') {
                  if (action === 'create') await db.uangMasuk.create(optimisticData);
                  if (action === 'update') await db.uangMasuk.update(data.id, data);
                  if (action === 'delete') await db.uangMasuk.delete(data.id);
              } else if (type === 'keluar') {
                  if (action === 'create') await db.uangKeluar.create(optimisticData);
                  if (action === 'update') await db.uangKeluar.update(data.id, data);
                  if (action === 'delete') await db.uangKeluar.delete(data.id);
              } else if (type === 'penjualan') {
                  if (action === 'create') await db.penjualan.create(optimisticData);
                  if (action === 'update') await db.penjualan.update(data.id, data);
                  if (action === 'delete') await db.penjualan.delete(data.id);
              } else if (type === 'alur') {
                  if (action === 'create') await db.alurSaldo.create(optimisticData);
                  if (action === 'update') await db.alurSaldo.update(data.id, data);
                  if (action === 'delete') await db.alurSaldo.delete(data.id);
              } else if (type === 'account') {
                  if (action === 'create') await db.accounts.create(optimisticData);
                  if (action === 'update') await db.accounts.update(data.id, data);
                  if (action === 'delete') await db.accounts.delete(data.id);
              }
          } catch (bgError) {
              console.error("Background Sync Failed:", bgError);
              showToast("Gagal sinkronisasi ke server. Cek koneksi.", 'error');
              // Optionally revert state here if strict consistency is needed
          }
      })();

    } catch (e: any) {
      console.error(e);
      showToast(`Gagal: ${e.message}`, 'error');
    }
  };

  const handleTransactionSubmit = async (type: 'brilink' | 'masuk' | 'keluar' | 'penjualan', data: any, action: 'create' | 'update' | 'delete') => {
    // Just wrapper for optimistic submit to keep component interface clean
    await handleOptimisticSubmit(type, data, action);
    setEditingItem(null);
    if(window.innerWidth >= 1024) setActiveTab('dashboard'); // Redirect desktop
  };

  const handleResetData = async (criteria: any) => {
      setIsProcessing(true);
      try {
        await new Promise(r => setTimeout(r, 2000));
        showToast('Fitur Reset Data berhasil dijalankan (Simulasi)', 'success');
        await fetchData(false);
      } catch(e) {
          showToast('Gagal reset data', 'error');
      } finally {
          setIsProcessing(false);
      }
  };

  const handleRestoreAlur = async () => {
      setIsProcessing(true);
      try {
        await Promise.all(alurConfigs.map(c => db.alurSaldo.delete(c.id)));
        const newConfigs = [];
        for (const conf of DEFAULT_ALUR_CONFIGS) {
            const res = await db.alurSaldo.create(conf);
            newConfigs.push(res);
        }
        setAlurConfigs(newConfigs);
        showToast('Alur saldo dikembalikan ke default', 'success');
      } catch (e) {
          showToast('Gagal restore alur', 'error');
      } finally {
          setIsProcessing(false);
      }
  };

  const handleRestoreAccounts = async () => {
      setIsProcessing(true);
      try {
          await Promise.all(accountConfigs.map(c => db.accounts.delete(c.id)));
          const newAccs = [];
          for (const acc of DEFAULT_ACCOUNTS) {
              const res = await db.accounts.create(acc);
              newAccs.push(res);
          }
          setAccountConfigs(newAccs);
          showToast('Akun dikembalikan ke default', 'success');
      } catch (e) {
          showToast('Gagal restore akun', 'error');
      } finally {
          setIsProcessing(false);
      }
  };

  // --- LOGIC: Force Input Saldo ---
  const todayStr = getCurrentDateString();
  
  const hasInputSaldoToday = useMemo(() => {
    if (!currentUser) return false;
    // Check if THIS user has input saldo today
    return saldoHarian.some(s => s.tanggal === todayStr && s.userId === currentUser.id);
  }, [saldoHarian, currentUser, todayStr]);

  // Effect to redirect/block if no saldo input
  useEffect(() => {
    if (currentUser && currentUser.role !== 'admin' && !hasInputSaldoToday && activeTab !== 'saldo' && activeTab !== 'users' && activeTab !== 'settings') {
        // ADMIN BYPASS: Admin does not strictly need to input saldo to view dashboard
        setActiveTab('saldo');
    }
  }, [currentUser, hasInputSaldoToday, activeTab]);

  // --- LOGIC: Balance Calculation (Used ONLY for Realtime Today view in TransactionPage) ---
  const balances = useMemo(() => {
      // Default view for employee is their own ID
      const targetUser = currentUser?.role === 'admin' ? dashboardUserFilter : currentUser?.id;
      const isGlobalView = targetUser === 'all';

      const currentBal: Record<string, number> = {};
      accountConfigs.forEach(acc => { currentBal[acc.label] = 0; });

      // Filter function for Realtime calculation
      const shouldInclude = (itemUserId: string, itemDate: string) => {
          if (!itemDate || !itemDate.startsWith(todayStr)) return false; // Only Today
          return isGlobalView || itemUserId === targetUser;
      };

      // 1. Aggregating Saldo Awal (TODAY)
      if (isGlobalView) {
          users.forEach(u => {
              const s = saldoHarian.find(sh => sh.tanggal === todayStr && sh.userId === u.id);
              if (s) {
                  accountConfigs.forEach(acc => {
                      const key = getSaldoKey(acc.label);
                      currentBal[acc.label] += (s[key] || 0);
                  });
              }
          });
      } else {
          const s = saldoHarian.find(sh => sh.tanggal === todayStr && sh.userId === targetUser);
          if (s) {
              accountConfigs.forEach(acc => {
                  const key = getSaldoKey(acc.label);
                  currentBal[acc.label] += (s[key] || 0);
              });
          }
      }

      // 2. Aggregating Transactions (TODAY)
      transactions.filter(t => shouldInclude(t.userId, t.tanggal)).forEach(t => {
          const impact = calculateTransactionImpact(t.alurSaldo, t.nominal, t.admin, t.adminTerima, t.adminTerpotong, t.akunAsal, alurConfigs);
          Object.entries(impact).forEach(([acc, val]) => {
              if (currentBal[acc] !== undefined) currentBal[acc] += val;
          });
      });

      uangMasuk.filter(u => shouldInclude(u.userId, u.tanggal)).forEach(u => {
          if (currentBal[u.akunTujuan] !== undefined) currentBal[u.akunTujuan] += u.nominal;
      });

      uangKeluar.filter(u => shouldInclude(u.userId, u.tanggal)).forEach(u => {
          if (currentBal[u.akunAsal] !== undefined) currentBal[u.akunAsal] -= u.nominal;
      });

      sales.filter(s => shouldInclude(s.userId, s.tanggal)).forEach(s => {
           if (currentBal[s.akunTujuan] !== undefined) currentBal[s.akunTujuan] += s.hargaBayar;
      });

      return currentBal;
  }, [saldoHarian, transactions, uangMasuk, uangKeluar, sales, currentUser, dashboardUserFilter, alurConfigs, accountConfigs, users, todayStr]);

  // --- LOGIC: Notifications (Restricted by User) ---
  const notifications = useMemo(() => {
    const list: {title: string, msg: string, time: number, type: 'alert'|'info'}[] = [];
    
    // 1. Low Stock Alert (Filtered by user unless admin)
    items.forEach(i => {
        if (i.stokSaatIni < 5) {
             // Admin sees all, User sees only theirs
             if (currentUser?.role === 'admin' || i.userId === currentUser?.id) {
                 list.push({
                    title: 'Stok Menipis',
                    msg: `Stok ${i.namaBarang} tersisa ${i.stokSaatIni} (${currentUser?.role==='admin' ? users.find(u=>u.id===i.userId)?.username : 'Anda'}).`,
                    time: Date.now(),
                    type: 'alert'
                });
             }
        }
    });

    // 2. Low Balance Alert (Threshold 100k)
    // For admin, this `balances` object is already aggregated based on filter.
    Object.entries(balances).forEach(([acc, val]) => {
        if (val < 100000) {
             list.push({
                title: 'Saldo Rendah',
                msg: `Saldo ${acc} menipis (Rp ${formatCurrency(val)}).`,
                time: Date.now(),
                type: 'alert'
            });
        }
    });

    return list.sort((a,b) => b.time - a.time);
  }, [items, balances, currentUser, users]);


  // --- VIEW RENDERING ---

  // Handle Edit Requests
  const initiateEdit = (type: 'brilink'|'masuk'|'keluar'|'penjualan', data: any) => {
      setEditingItem({ type, data });
      setActiveTab(currentUser?.permissions.includes('transaksi') ? 'input_transaksi' : 'dashboard');
      if (window.innerWidth >= 1024) setActiveTab('dashboard'); 
  };

  const initiateDelete = (collection: string, id: string, title: string) => {
      setDeleteModal({
          isOpen: true,
          collection,
          id,
          title: 'Hapus Data Transaksi?',
          message: `Apakah Anda yakin ingin menghapus data "${title}"?`
      });
  };

  const confirmDelete = async () => {
      if (!deleteModal.collection || !deleteModal.id) return;
      
      let type: any = '';
      if (deleteModal.collection === 'transaksi-brilink') type = 'brilink';
      if (deleteModal.collection === 'uang-masuk') type = 'masuk';
      if (deleteModal.collection === 'uang-keluar') type = 'keluar';
      if (deleteModal.collection === 'penjualan-barang') type = 'penjualan';
      if (deleteModal.collection === 'saldo-harian') type = 'saldo';
      
      if (type) {
         await handleOptimisticSubmit(type, { id: deleteModal.id }, 'delete');
      }
      setDeleteModal({ isOpen: false });
  };


  const renderContent = () => {
      // FORCE REDIRECT IF NO SALDO (Skip check for Admin)
      if (currentUser && currentUser.role !== 'admin' && !hasInputSaldoToday && activeTab !== 'saldo' && activeTab !== 'users' && activeTab !== 'settings') {
          return (
              <div className="flex flex-col items-center justify-center h-[80vh] text-center p-6 animate-fade-in">
                  <div className="bg-orange-100 p-6 rounded-full mb-4">
                      <Calendar className="w-12 h-12 text-orange-600" />
                  </div>
                  <h2 className="text-2xl font-bold text-slate-800 mb-2">Halo, {currentUser.fullName}!</h2>
                  <p className="text-slate-600 max-w-md mb-6">
                      Anda belum melakukan <b>Input Saldo Awal</b> untuk tanggal hari ini ({formatDate(todayStr)}). 
                      <br/>Silakan input saldo terlebih dahulu untuk memulai transaksi dan membuka menu lainnya.
                  </p>
                  <button 
                      onClick={() => setActiveTab('saldo')}
                      className="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition transform hover:-translate-y-1"
                  >
                      Input Saldo Sekarang
                  </button>
              </div>
          );
      }

      switch (activeTab) {
          case 'dashboard':
              return <Dashboard 
                  balances={balances}
                  transactions={transactions}
                  uangMasuk={uangMasuk}
                  uangKeluar={uangKeluar}
                  sales={sales}
                  saldoHarian={saldoHarian} // Pass full saldo history for backward calculation
                  // View Controller for Admin
                  userId={currentUser?.role === 'admin' ? dashboardUserFilter : (currentUser?.id || '')}
                  userRole={currentUser?.role || 'employee'}
                  
                  // New Props for filtering control
                  allUsers={users}
                  onUserFilterChange={setDashboardUserFilter}
                  
                  items={items}
                  alurList={alurConfigs}
                  accountList={accountConfigs}
                  onTransactionSubmit={handleTransactionSubmit}
                  showToast={showToast}
                  editingItem={editingItem}
                  onCancelEdit={() => setEditingItem(null)}
              />;
          case 'input_transaksi':
              return <TransactionPage 
                   balances={balances}
                   onTransactionSubmit={handleTransactionSubmit}
                   showToast={showToast}
                   editingItem={editingItem}
                   onCancelEdit={() => setEditingItem(null)}
                   userId={currentUser?.id || ''}
                   items={items}
                   alurList={alurConfigs}
                   accountList={accountConfigs}
                   userRole={currentUser?.role || 'employee'}
              />;
          case 'saldo':
              return <InputSaldo 
                  userId={currentUser?.id || ''}
                  accountList={accountConfigs}
                  onOptimisticSubmit={handleOptimisticSubmit}
                  onComplete={() => { showToast('Saldo tersimpan', 'success'); setActiveTab('dashboard'); }}
                  showToast={showToast}
              />;
          case 'transaksi':
              return (
                  <div className="space-y-4">
                      <div className="flex items-center justify-between">
                          <h2 className="text-xl font-bold text-slate-800">Riwayat Transaksi</h2>
                          <div className="text-xs text-slate-500">50 Transaksi Terakhir</div>
                      </div>
                      <div className="bg-white rounded-lg shadow overflow-hidden">
                          <div className="overflow-x-auto">
                              <table className="min-w-full text-sm">
                                  <thead className="bg-slate-50">
                                      <tr>
                                          <th className="px-4 py-3 text-left">Tanggal</th>
                                          <th className="px-4 py-3 text-left">Deskripsi</th>
                                          <th className="px-4 py-3 text-right">Nominal</th>
                                          <th className="px-4 py-3 text-right">Aksi</th>
                                      </tr>
                                  </thead>
                                  <tbody className="divide-y">
                                      {transactions.slice(0, 50).map(t => (
                                          <tr key={t.id}>
                                              <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">{formatDate(t.tanggal)}</td>
                                              <td className="px-4 py-3">{t.deskripsi}</td>
                                              <td className="px-4 py-3 text-right font-medium">{formatCurrency(t.nominal)}</td>
                                              <td className="px-4 py-3 text-right flex justify-end gap-2">
                                                  <button onClick={() => initiateEdit('brilink', t)} className="text-blue-600 hover:text-blue-800"><Edit size={16}/></button>
                                                  <button onClick={() => initiateDelete('transaksi-brilink', t.id, t.deskripsi)} className="text-red-600 hover:text-red-800"><Trash2 size={16}/></button>
                                              </td>
                                          </tr>
                                      ))}
                                  </tbody>
                              </table>
                          </div>
                      </div>
                  </div>
              );
          case 'alur_kas': // NEW CASE
              return <CashFlowPage 
                  transactions={transactions}
                  uangKeluar={uangKeluar}
                  onExpenseSubmit={(type, data, action) => handleOptimisticSubmit(type, data, action)} // FIX: Properly pass arguments
                  accountList={accountConfigs}
                  currentUser={currentUser}
                  showToast={showToast}
              />;
          case 'stok':
              return <StockManagement 
                  items={items}
                  history={history}
                  // Logic for isolation: Admin view specific or all, User views only theirs
                  userId={currentUser?.role === 'admin' ? dashboardUserFilter : (currentUser?.id || '')} 
                  userRole={currentUser?.role}
                  users={users}
                  onOptimisticSubmit={handleOptimisticSubmit}
                  refreshData={() => fetchData(false)}
                  showToast={showToast}
              />;
          case 'penjualan':
               // Filter Sales by User
               const filteredSales = currentUser?.role === 'admin' 
                  ? (dashboardUserFilter === 'all' ? sales : sales.filter(s => s.userId === dashboardUserFilter))
                  : sales.filter(s => s.userId === currentUser?.id);

               return (
                 <div className="space-y-4 animate-fade-in">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                          <h2 className="text-xl font-bold text-slate-800">Riwayat Penjualan</h2>
                          <div className="flex gap-2 items-center">
                              {currentUser?.role === 'admin' && (
                                <div className="bg-white p-1 rounded-lg border border-slate-200 shadow-sm flex items-center">
                                    <span className="px-2 text-slate-400"><Users size={16}/></span>
                                    <select 
                                        className="bg-transparent text-sm font-medium text-slate-700 outline-none pr-2 py-1"
                                        value={dashboardUserFilter}
                                        onChange={(e) => setDashboardUserFilter(e.target.value)}
                                    >
                                        <option value="all">Global / Kumulatif</option>
                                        {users.map(u => (
                                            <option key={u.id} value={u.id}>{u.fullName}</option>
                                        ))}
                                    </select>
                                </div>
                              )}
                              <div className="text-xs text-slate-500">50 Terakhir</div>
                          </div>
                      </div>
                    <div className="bg-white rounded-lg shadow overflow-hidden">
                       <div className="overflow-x-auto">
                           <table className="min-w-full text-sm">
                              <thead className="bg-slate-50">
                                 <tr>
                                    <th className="px-4 py-3 text-left">Waktu</th>
                                    <th className="px-4 py-3 text-left">Barang</th>
                                    <th className="px-4 py-3 text-right">Qty</th>
                                    <th className="px-4 py-3 text-right">Total</th>
                                    <th className="px-4 py-3 text-right">Profit</th>
                                    <th className="px-4 py-3 text-right">Aksi</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y">
                                 {filteredSales.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-slate-500">Belum ada data penjualan.</td></tr>}
                                 {filteredSales.slice(0, 50).map(s => (
                                    <tr key={s.id} className="hover:bg-slate-50">
                                       <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(s.tanggal)}</td>
                                       <td className="px-4 py-3">{s.namaBarang}</td>
                                       <td className="px-4 py-3 text-right">{s.jumlah}</td>
                                       <td className="px-4 py-3 text-right whitespace-nowrap">{formatCurrency(s.hargaBayar)}</td>
                                       <td className="px-4 py-3 text-right text-green-600 whitespace-nowrap">{formatCurrency(s.keuntungan)}</td>
                                       <td className="px-4 py-3 text-right flex justify-end gap-2">
                                           <button onClick={() => initiateEdit('penjualan', s)} className="text-blue-600 hover:text-blue-800"><Edit size={16}/></button>
                                           <button onClick={() => initiateDelete('penjualan-barang', s.id, `Penjualan ${s.namaBarang}`)} className="text-red-600 hover:text-red-800"><Trash2 size={16}/></button>
                                       </td>
                                    </tr>
                                 ))}
                              </tbody>
                           </table>
                       </div>
                    </div>
                 </div>
               );
          case 'record':
              // Filter Saldo Harian by User
              const filteredSaldo = saldoHarian.filter(s => {
                  // User Filter
                  if (currentUser?.role !== 'admin' && s.userId !== currentUser?.id) return false;
                  if (currentUser?.role === 'admin' && dashboardUserFilter !== 'all' && s.userId !== dashboardUserFilter) return false;
                  
                  // Search Text Filter (Username)
                  if (recordSearch) {
                      const uName = users.find(u => u.id === s.userId)?.username || '';
                      if (!uName.toLowerCase().includes(recordSearch.toLowerCase())) return false;
                  }

                  // Date Filter
                  if (recordFilterDate) {
                      if (s.tanggal !== recordFilterDate) return false;
                  }

                  return true;
              });

              return (
                  <div className="space-y-4 animate-fade-in">
                      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
                          <div>
                              <h2 className="text-xl font-bold text-slate-800">Record Saldo Harian</h2>
                              <p className="text-sm text-slate-500">Data saldo awal yang diinput setiap hari.</p>
                          </div>
                          
                          <div className="flex flex-col md:flex-row gap-3">
                              {/* ADMIN SEARCH & DATE FILTER */}
                              {currentUser?.role === 'admin' && (
                                  <>
                                    <div className="relative">
                                        <Search className="absolute left-3 top-2.5 text-slate-400 w-4 h-4"/>
                                        <input 
                                            type="text" 
                                            placeholder="Cari user..." 
                                            value={recordSearch}
                                            onChange={e => setRecordSearch(e.target.value)}
                                            className="pl-9 pr-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none w-full md:w-40"
                                        />
                                    </div>
                                    <div className="relative">
                                        <Calendar className="absolute left-3 top-2.5 text-slate-400 w-4 h-4"/>
                                        <input 
                                            type="date" 
                                            value={recordFilterDate}
                                            onChange={e => setRecordFilterDate(e.target.value)}
                                            className="pl-9 pr-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                        />
                                    </div>
                                  </>
                              )}
                          </div>
                      </div>
                      <div className="bg-white rounded-lg shadow overflow-hidden">
                          <div className="overflow-x-auto">
                              <table className="min-w-full text-sm">
                                  <thead className="bg-slate-50">
                                      <tr>
                                          <th className="px-4 py-3 text-left">Tanggal</th>
                                          <th className="px-4 py-3 text-left">User</th>
                                          {accountConfigs.map(acc => (
                                              <th key={acc.id} className="px-4 py-3 text-right">{acc.label}</th>
                                          ))}
                                          <th className="px-4 py-3 text-right">Aksi</th>
                                      </tr>
                                  </thead>
                                  <tbody className="divide-y">
                                      {filteredSaldo.length === 0 && <tr><td colSpan={accountConfigs.length + 3} className="p-4 text-center text-slate-500">Tidak ada data saldo ditemukan.</td></tr>}
                                      {filteredSaldo.map(s => (
                                          <tr key={s.id} className="hover:bg-slate-50">
                                              <td className="px-4 py-3 whitespace-nowrap">{s.tanggal}</td>
                                              <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
                                                  {users.find(u => u.id === s.userId)?.username || 'Unknown'}
                                              </td>
                                              {accountConfigs.map(acc => (
                                                  <td key={acc.id} className="px-4 py-3 text-right whitespace-nowrap text-slate-700">
                                                      {formatCurrency(s[getSaldoKey(acc.label)] || 0)}
                                                  </td>
                                              ))}
                                              <td className="px-4 py-3 text-right flex justify-end gap-2">
                                                  <button onClick={() => setEditSaldoData(s)} className="text-blue-600 hover:text-blue-800"><Edit size={16}/></button>
                                                  {currentUser?.role === 'admin' && (
                                                      <button onClick={() => initiateDelete('saldo-harian', s.id, `Saldo ${s.tanggal}`)} className="text-red-600 hover:text-red-800"><Trash2 size={16}/></button>
                                                  )}
                                              </td>
                                          </tr>
                                      ))}
                                  </tbody>
                              </table>
                          </div>
                      </div>
                  </div>
              );
          case 'report':
              return <ReportPage 
                  transactions={transactions}
                  uangMasuk={uangMasuk}
                  uangKeluar={uangKeluar}
                  sales={sales}
                  // Admin reports can now toggle via internal dropdown or inherited filter
                  // Passing the dashboard filter keeps it consistent with other tabs
                  userId={currentUser?.role === 'admin' ? dashboardUserFilter : (currentUser?.id || '')}
                  allUsers={users}
                  userRole={currentUser?.role || 'employee'}
                  onUserChange={setDashboardUserFilter}
              />;
          case 'users':
              return <UserManagement 
                  users={users}
                  onRefresh={() => fetchData(false)}
                  showToast={showToast}
                  onOptimisticSubmit={handleOptimisticSubmit}
              />;
          case 'activity':
              return <ActivityLogs logs={logs} />;
          case 'settings':
              return <Settings 
                  onResetData={handleResetData}
                  users={users}
                  currentUser={currentUser}
                  showToast={showToast}
                  alurConfigs={alurConfigs}
                  onUpdateAlur={(action, data) => handleOptimisticSubmit('alur', data, action)}
                  onRestoreAlur={handleRestoreAlur}
                  accountList={accountConfigs}
                  onUpdateAccount={(action, data) => handleOptimisticSubmit('account', data, action)}
                  onRestoreAccounts={handleRestoreAccounts}
              />;
          default:
              return null;
      }
  };

  if (!currentUser) {
      return (
          <>
            <LoadingOverlay isVisible={isProcessing} message={loadingMessage} />
            <Login 
                users={users} 
                onLogin={handleLogin} 
                isLoadingData={isLoading} 
                connectionStatus={connectionStatus}
            />
          </>
      );
  }

  return (
    <>
        <Layout 
            activeTab={activeTab} 
            onTabChange={setActiveTab}
            connectionStatus={connectionStatus}
            user={currentUser}
            onLogout={handleLogout}
            availableTabs={currentUser.permissions}
            notifications={notifications} 
        >
            {renderContent()}
        </Layout>

        <LoadingOverlay isVisible={isProcessing} message={loadingMessage} />
        <Toast 
            message={toast.msg} 
            type={toast.type} 
            isVisible={toast.isVisible} 
            onClose={() => setToast(prev => ({ ...prev, isVisible: false }))} 
        />
        
        <EditSaldoModal 
            isOpen={!!editSaldoData}
            onClose={() => setEditSaldoData(null)}
            data={editSaldoData}
            accountList={accountConfigs}
            currentUser={currentUser}
            onSave={(id, data) => handleOptimisticSubmit('saldo', data, 'update').then(() => setEditSaldoData(null))}
            showToast={showToast}
        />

        <DeleteModal 
            isOpen={deleteModal.isOpen}
            onClose={() => setDeleteModal({ isOpen: false })}
            onConfirm={confirmDelete}
            title={deleteModal.title}
            message={deleteModal.message}
            isDeleting={isProcessing}
        />
    </>
  );
};

export default App;
