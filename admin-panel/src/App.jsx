import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';

const API_BASE = 'https://bill-vault-api.onrender.com/api/bills';
const ADMIN_PASSCODE = 'admin123'; // Change this to your preferred password

const FOLDERS = [
  'All',
  'Shopping Bills',
  'Personal Documents',
  'Business Documents',
  'Medical Bills',
  'Vehicle Documents',
  'Home & Property',
  'Education Documents',
];

export default function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [passInput, setPassInput] = useState('');

  const [tab, setTab] = useState('bills'); // bills | reminders
  const [stats, setStats] = useState({
    totalBills: 0,
    totalRevenueTracked: 0,
    totalTaxTracked: 0,
    activeWarranties: 0,
    uniqueUsers: 0,
    totalReminders: 0,
  });
  const [bills, setBills] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('All');
  const [userFilter, setUserFilter] = useState('All');
  const [selectedBill, setSelectedBill] = useState(null);

  const fetchAdminData = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_BASE}/admin/all`);
      if (res.data.success) {
        setStats(res.data.stats);
        setBills(res.data.bills);
        setReminders(res.data.reminders);
      }
    } catch (err) {
      alert('Failed to connect to backend on http://localhost:5000');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authenticated) {
      fetchAdminData();
    }
  }, [authenticated]);

  const handleLogin = (e) => {
    e.preventDefault();
    if (passInput === ADMIN_PASSCODE) {
      setAuthenticated(true);
    } else {
      alert('Incorrect Admin Passcode');
    }
  };

  const handleDeleteBill = async (id) => {
    if (!window.confirm('Delete this bill permanently from MongoDB?')) return;
    await axios.delete(`${API_BASE}/admin/bill/${id}`);
    fetchAdminData();
  };

  const handleDeleteReminder = async (id) => {
    if (!window.confirm('Delete this reminder permanently?')) return;
    await axios.delete(`${API_BASE}/admin/reminder/${id}`);
    fetchAdminData();
  };

  const exportCSV = () => {
    const headers = [
      'User ID',
      'Product Name',
      'Folder',
      'Brand',
      'Model',
      'Store',
      'Invoice No',
      'Amount',
      'Tax',
      'Payment Method',
      'Purchase Date',
      'Warranty Months',
      'Warranty Expiry',
      'File URL',
    ];
    const rows = filteredBills.map((b) => [
      b.userId,
      `"${(b.productName || '').replace(/"/g, '""')}"`,
      b.folder,
      b.brand,
      b.modelNumber,
      `"${(b.storeName || '').replace(/"/g, '""')}"`,
      b.invoiceNumber,
      b.amount,
      b.taxAmount,
      b.paymentMethod,
      b.purchaseDate ? new Date(b.purchaseDate).toLocaleDateString('en-IN') : '',
      b.warrantyMonths,
      b.warrantyExpiryDate ? new Date(b.warrantyExpiryDate).toLocaleDateString('en-IN') : '',
      b.billImageUrl,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `billvalet_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const userList = ['All', ...new Set(bills.map((b) => b.userId))];

  const filteredBills = bills.filter((b) => {
    const matchesFolder = folderFilter === 'All' || b.folder === folderFilter;
    const matchesUser = userFilter === 'All' || b.userId === userFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      (b.productName && b.productName.toLowerCase().includes(q)) ||
      (b.storeName && b.storeName.toLowerCase().includes(q)) ||
      (b.invoiceNumber && b.invoiceNumber.toLowerCase().includes(q)) ||
      (b.brand && b.brand.toLowerCase().includes(q)) ||
      (b.userId && b.userId.toLowerCase().includes(q));
    return matchesFolder && matchesUser && matchesSearch;
  });

  if (!authenticated) {
    return (
      <div className="login-screen">
        <form className="login-card" onSubmit={handleLogin}>
          <div className="brand-sub" style={{ color: '#0f3596' }}>V I R T U A L</div>
          <h2 style={{ fontSize: 26, fontWeight: 900, color: '#0f3596' }}>
            BILL<span style={{ color: '#fdb813' }}>VALET</span>
          </h2>
          <p style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>Admin Control Center</p>
          <input
            type="password"
            placeholder="Enter Admin Passcode (admin123)"
            value={passInput}
            onChange={(e) => setPassInput(e.target.value)}
          />
          <button type="submit" className="btn-primary" style={{ width: '100%', padding: 12 }}>
            Unlock Dashboard
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div>
          <div className="brand-sub">V I R T U A L</div>
          <div className="brand-title">
            BILL<span>VALET</span>
          </div>
          <span className="brand-badge">ADMIN PANEL</span>

          <div className="nav-links">
            <button
              className={`nav-btn ${tab === 'bills' ? 'active' : ''}`}
              onClick={() => setTab('bills')}
            >
              📄 All Bills & Docs ({bills.length})
            </button>
            <button
              className={`nav-btn ${tab === 'reminders' ? 'active' : ''}`}
              onClick={() => setTab('reminders')}
            >
              🔔 All Reminders ({reminders.length})
            </button>
          </div>
        </div>

        <button
          className="nav-btn"
          style={{ background: 'rgba(0,0,0,0.2)' }}
          onClick={() => setAuthenticated(false)}
        >
          🔒 Lock Admin Panel
        </button>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        <div className="top-bar">
          <h1>{tab === 'bills' ? 'Master Bills & Document Vault' : 'All Scheduled Reminders'}</h1>
          <div className="action-group">
            <button className="btn-primary" onClick={fetchAdminData}>
              {loading ? 'Refreshing...' : '↻ Refresh Data'}
            </button>
            {tab === 'bills' && (
              <button className="btn-gold" onClick={exportCSV}>
                ⬇ Export CSV
              </button>
            )}
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="stats-grid">
          <div className="stat-card">
            <p>Total Bills Stored</p>
            <h2>{stats.totalBills}</h2>
          </div>
          <div className="stat-card">
            <p>Total Amount Tracked</p>
            <h2>₹{stats.totalRevenueTracked.toLocaleString('en-IN')}</h2>
          </div>
          <div className="stat-card">
            <p>Total GST / Tax Logged</p>
            <h2>₹{stats.totalTaxTracked.toLocaleString('en-IN')}</h2>
          </div>
          <div className="stat-card">
            <p>Active Warranties</p>
            <h2>{stats.activeWarranties}</h2>
          </div>
          <div className="stat-card">
            <p>Active Users</p>
            <h2>{stats.uniqueUsers}</h2>
          </div>
        </div>

        {tab === 'bills' ? (
          <>
            {/* Search & Filters */}
            <div className="filter-bar">
              <input
                type="text"
                placeholder="Search product, store, brand, invoice #, or user ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}>
                {FOLDERS.map((f) => (
                  <option key={f} value={f}>
                    Folder: {f}
                  </option>
                ))}
              </select>
              <select value={userFilter} onChange={(e) => setUserFilter(e.target.value)}>
                {userList.map((u) => (
                  <option key={u} value={u}>
                    User: {u}
                  </option>
                ))}
              </select>
            </div>

            {/* Bills Data Table */}
            <div className="table-card">
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Product / Document</th>
                    <th>Folder</th>
                    <th>Merchant & Invoice</th>
                    <th>Amount (Tax)</th>
                    <th>Date</th>
                    <th>Warranty</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBills.map((bill) => {
                    const isExpired =
                      bill.warrantyExpiryDate && new Date(bill.warrantyExpiryDate) < new Date();
                    return (
                      <tr key={bill._id}>
                        <td>
                          <strong>{bill.userId}</strong>
                        </td>
                        <td>
                          <strong>{bill.productName}</strong>
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            {[bill.brand, bill.modelNumber].filter(Boolean).join(' • ')}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-folder">{bill.folder}</span>
                        </td>
                        <td>
                          <div>{bill.storeName || '-'}</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            {bill.invoiceNumber ? `#${bill.invoiceNumber}` : ''}
                          </div>
                        </td>
                        <td>
                          <strong>₹{(bill.amount || 0).toLocaleString('en-IN')}</strong>
                          {bill.taxAmount > 0 && (
                            <div style={{ fontSize: 11, color: '#64748b' }}>
                              GST: ₹{bill.taxAmount}
                            </div>
                          )}
                        </td>
                        <td>{new Date(bill.purchaseDate).toLocaleDateString('en-IN')}</td>
                        <td>
                          {bill.warrantyMonths > 0 ? (
                            <span
                              className={`badge ${isExpired ? 'badge-expired' : 'badge-active'}`}
                            >
                              {isExpired
                                ? 'Expired'
                                : `${bill.warrantyMonths}m (Exp: ${new Date(
                                    bill.warrantyExpiryDate
                                  ).toLocaleDateString('en-IN')})`}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: 12 }}>None</span>
                          )}
                        </td>
                        <td>
                          <button className="btn-view" onClick={() => setSelectedBill(bill)}>
                            Inspect
                          </button>
                          <button
                            className="btn-delete"
                            onClick={() => handleDeleteBill(bill._id)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredBills.length === 0 && (
                    <tr>
                      <td colSpan="8" style={{ textAlign: 'center', padding: 30, color: '#64748b' }}>
                        No records match your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          /* Reminders Table */
          <div className="table-card">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Due Date</th>
                  <th>Amount</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reminders.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <strong>{r.userId}</strong>
                    </td>
                    <td>{r.title}</td>
                    <td>
                      <span className="badge badge-folder">{r.reminderType}</span>
                    </td>
                    <td>{new Date(r.dueDate).toLocaleDateString('en-IN')}</td>
                    <td>{r.amount > 0 ? `₹${r.amount.toLocaleString('en-IN')}` : '-'}</td>
                    <td>
                      <button
                        className="btn-delete"
                        onClick={() => handleDeleteReminder(r._id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Bill Detail & Receipt Modal */}
        {selectedBill && (
          <div className="modal-backdrop" onClick={() => setSelectedBill(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2>{selectedBill.productName}</h2>
                <button className="btn-delete" onClick={() => setSelectedBill(null)}>
                  ✕ Close
                </button>
              </div>
              <hr style={{ margin: '12px 0', borderColor: '#e2e8f0' }} />
              <p><strong>User ID:</strong> {selectedBill.userId}</p>
              <p><strong>Folder:</strong> {selectedBill.folder}</p>
              <p><strong>Brand / Model:</strong> {selectedBill.brand || '-'} {selectedBill.modelNumber || ''}</p>
              <p><strong>Merchant:</strong> {selectedBill.storeName || '-'}</p>
              <p><strong>Invoice Number:</strong> {selectedBill.invoiceNumber || '-'}</p>
              <p><strong>Amount:</strong> ₹{selectedBill.amount} (GST/Tax: ₹{selectedBill.taxAmount || 0})</p>
              <p><strong>Payment Method:</strong> {selectedBill.paymentMethod || '-'}</p>
              <p><strong>Purchase Date:</strong> {new Date(selectedBill.purchaseDate).toLocaleDateString('en-IN')}</p>
              <p><strong>Warranty:</strong> {selectedBill.warrantyMonths} months</p>
              <p><strong>Notes:</strong> {selectedBill.notes || 'None'}</p>

              {selectedBill.billImageUrl && selectedBill.fileType === 'image' && (
                <img src={selectedBill.billImageUrl} alt="Receipt" />
              )}
              {selectedBill.billImageUrl && selectedBill.fileType === 'pdf' && (
                <div style={{ marginTop: 14 }}>
                  <a
                    href={selectedBill.billImageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary"
                    style={{ display: 'inline-block', textDecoration: 'none' }}
                  >
                    📄 Open Original PDF in New Tab
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}