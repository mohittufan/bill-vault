import React, { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, FlatList, TouchableOpacity,
  TextInput, Modal, Image, ScrollView, Alert, ActivityIndicator
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as Notifications from 'expo-notifications';
import DateTimePicker from '@react-native-community/datetimepicker';
import axios from 'axios';

const API_URL = 'https://bill-vault-api.onrender.com/api/bills';
const USER_ID = 'demo_user_1';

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

const REMINDER_TYPES = [
  'Insurance Renewal',
  'EMI Payment',
  'Electricity Bill',
  'Water / Gas Bill',
  'Subscription Renewal',
  'Vehicle Renewal',
  'Warranty Expiry',
  'Other',
];

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function App() {
  const [activeTab, setActiveTab] = useState('locker'); // locker | warranty | expenses | reminders
  const [bills, setBills] = useState([]);
  const [analytics, setAnalytics] = useState({ monthlyTotal: 0, yearlyTotal: 0, folderBreakdown: {} });
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);

  // Search & Folder Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('All');

  // Add Bill Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanning, setScanning] = useState(false);

  const [productName, setProductName] = useState('');
  const [folder, setFolder] = useState('Shopping Bills');
  const [brand, setBrand] = useState('');
  const [modelNumber, setModelNumber] = useState('');
  const [storeName, setStoreName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [taxAmount, setTaxAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [notes, setNotes] = useState('');
  const [fileAsset, setFileAsset] = useState(null); // { uri, name, type }

  // Add Reminder Modal State
  const [remModalVisible, setRemModalVisible] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remType, setRemType] = useState('Electricity Bill');
  const [remAmount, setRemAmount] = useState('');
  const [remDate, setRemDate] = useState(new Date());
  const [showRemDatePicker, setShowRemDatePicker] = useState(false);

  const loadAllData = async () => {
    try {
      setLoading(true);
      const [billsRes, remRes] = await Promise.all([
        axios.get(`${API_URL}/${USER_ID}`),
        axios.get(`${API_URL}/reminders/${USER_ID}`),
      ]);
      if (billsRes.data.success) {
        setBills(billsRes.data.bills);
        setAnalytics(billsRes.data.analytics);
      }
      if (remRes.data.success) {
        setReminders(remRes.data.reminders);
      }
    } catch (err) {
      Alert.alert('Connection Error', 'Ensure backend is running on 192.168.1.3:5000');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Notifications.requestPermissionsAsync();
    loadAllData();
  }, []);

  // AI OCR Scan for Camera, Gallery, or PDF
  const scanDocumentWithAI = async (asset) => {
    try {
      setScanning(true);
      const formData = new FormData();
      formData.append('billImage', {
        uri: asset.uri,
        name: asset.name,
        type: asset.type,
      });

      const res = await axios.post(`${API_URL}/scan`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success && res.data.data) {
        const d = res.data.data;
        if (d.productName) setProductName(d.productName);
        if (d.folder && FOLDERS.includes(d.folder)) setFolder(d.folder);
        if (d.brand) setBrand(d.brand);
        if (d.modelNumber) setModelNumber(d.modelNumber);
        if (d.storeName) setStoreName(d.storeName);
        if (d.invoiceNumber) setInvoiceNumber(d.invoiceNumber);
        if (d.amount) setAmount(String(d.amount));
        if (d.taxAmount) setTaxAmount(String(d.taxAmount));
        if (d.paymentMethod) setPaymentMethod(d.paymentMethod);
        if (d.warrantyMonths !== undefined) setWarrantyMonths(String(d.warrantyMonths));
        if (d.purchaseDate) {
          const parsed = new Date(d.purchaseDate);
          if (!isNaN(parsed.getTime())) setPurchaseDate(parsed);
        }
        Alert.alert('AI Scan Complete ✨', 'Details extracted! Review and tap Save.');
      }
    } catch (err) {
      Alert.alert('AI Notice', 'Could not auto-read all fields. Please enter manually.');
    } finally {
      setScanning(false);
    }
  };

  const handlePickImage = async (useCamera) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert('Permission Required', 'Please allow camera/gallery access.');
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });

    if (!result.canceled) {
      const uri = result.assets[0].uri;
      const filename = uri.split('/').pop();
      const match = /\.(\w+)$/.exec(filename);
      const asset = {
        uri,
        name: filename,
        type: match ? `image/${match[1]}` : 'image/jpeg',
      };
      setFileAsset(asset);
      await scanDocumentWithAI(asset);
    }
  };

  const handlePickPDF = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      const doc = result.assets[0];
      const asset = {
        uri: doc.uri,
        name: doc.name || 'document.pdf',
        type: doc.mimeType || 'application/pdf',
      };
      setFileAsset(asset);
      await scanDocumentWithAI(asset);
    }
  };

  // Save Bill with Duplicate Alert Handling
  const submitBill = async (forceSave = false) => {
    if (!productName.trim()) {
      Alert.alert('Missing Info', 'Please enter a product or document name.');
      return;
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append('userId', USER_ID);
      formData.append('productName', productName);
      formData.append('folder', folder);
      formData.append('brand', brand);
      formData.append('modelNumber', modelNumber);
      formData.append('storeName', storeName);
      formData.append('invoiceNumber', invoiceNumber);
      formData.append('amount', amount || '0');
      formData.append('taxAmount', taxAmount || '0');
      formData.append('paymentMethod', paymentMethod);
      formData.append('purchaseDate', purchaseDate.toISOString());
      formData.append('warrantyMonths', warrantyMonths || '0');
      formData.append('notes', notes);
      formData.append('forceSave', String(forceSave));

      if (fileAsset) {
        formData.append('billImage', fileAsset);
      }

      const res = await axios.post(`${API_URL}/add`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        Alert.alert('Saved to Vault 🔐', 'Document & warranty stored safely.');
        resetForm();
        setModalVisible(false);
        loadAllData();
      }
    } catch (err) {
      if (err.response && err.response.status === 409 && err.response.data.isDuplicate) {
        Alert.alert(
          '⚠️ Duplicate Bill Detected',
          err.response.data.message,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Keep Both', onPress: () => submitBill(true) },
          ]
        );
      } else {
        Alert.alert('Error', 'Could not save document.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setProductName('');
    setFolder('Shopping Bills');
    setBrand('');
    setModelNumber('');
    setStoreName('');
    setInvoiceNumber('');
    setAmount('');
    setTaxAmount('');
    setPaymentMethod('');
    setPurchaseDate(new Date());
    setWarrantyMonths('12');
    setNotes('');
    setFileAsset(null);
  };

  // Export & Share Bill as PDF
  const handleExportPDF = async (item) => {
    const html = `
      <html>
        <body style="font-family: Arial, sans-serif; padding: 24px;">
          <h1 style="color: #0F3596;">VIRTUAL BILLVALET</h1>
          <p style="color: #666;">Save every bill. Find any bill.</p>
          <hr />
          <h2>${item.productName}</h2>
          <p><strong>Folder:</strong> ${item.folder}</p>
          <p><strong>Brand / Model:</strong> ${item.brand || '-'} ${item.modelNumber || ''}</p>
          <p><strong>Merchant / Store:</strong> ${item.storeName || '-'}</p>
          <p><strong>Invoice No:</strong> ${item.invoiceNumber || '-'}</p>
          <p><strong>Amount Paid:</strong> ₹${item.amount} (GST/Tax: ₹${item.taxAmount || 0})</p>
          <p><strong>Purchase Date:</strong> ${new Date(item.purchaseDate).toLocaleDateString('en-IN')}</p>
          <p><strong>Warranty:</strong> ${item.warrantyMonths} Months ${item.warrantyExpiryDate ? `(Expires: ${new Date(item.warrantyExpiryDate).toLocaleDateString('en-IN')})` : ''}</p>
          ${item.billImageUrl && item.fileType === 'image' ? `<img src="${item.billImageUrl}" style="max-width: 100%; margin-top: 16px; border: 1px solid #ccc;" />` : ''}
        </body>
      </html>
    `;
    const { uri } = await Print.printToFileAsync({ html });
    await Sharing.shareAsync(uri);
  };

  // Add Custom Reminder + Schedule Push Notification
  const handleAddReminder = async () => {
    if (!remTitle.trim()) {
      Alert.alert('Missing Title', 'Enter a reminder title.');
      return;
    }
    try {
      await axios.post(`${API_URL}/reminders/add`, {
        userId: USER_ID,
        title: remTitle,
        reminderType: remType,
        dueDate: remDate.toISOString(),
        amount: Number(remAmount) || 0,
      });

      if (remDate > new Date()) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `🔔 BillValet Reminder: ${remType}`,
            body: `${remTitle}${remAmount ? ` (₹${remAmount})` : ''} is due!`,
          },
          trigger: remDate,
        });
      }

      setRemTitle('');
      setRemAmount('');
      setRemModalVisible(false);
      loadAllData();
      Alert.alert('Reminder Set 🔔', 'You will be notified on time.');
    } catch (err) {
      Alert.alert('Error', 'Could not save reminder.');
    }
  };

  const getDaysLeft = (expiryDate) => {
    if (!expiryDate) return null;
    const diff = new Date(expiryDate) - new Date();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  // Filtered bills for Search & Folder
  const filteredBills = bills.filter((b) => {
    const matchesFolder = selectedFolder === 'All' || b.folder === selectedFolder;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      (b.productName && b.productName.toLowerCase().includes(q)) ||
      (b.storeName && b.storeName.toLowerCase().includes(q)) ||
      (b.brand && b.brand.toLowerCase().includes(q)) ||
      (b.invoiceNumber && b.invoiceNumber.toLowerCase().includes(q)) ||
      String(b.amount).includes(q);
    return matchesFolder && matchesSearch;
  });

  const warrantyBills = bills.filter((b) => b.warrantyMonths > 0);

  const renderBillCard = ({ item }) => {
    const daysLeft = getDaysLeft(item.warrantyExpiryDate);
    const isExpired = daysLeft !== null && daysLeft < 0;
    const isWarning = daysLeft !== null && daysLeft >= 0 && daysLeft <= 30;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.folderTag}>{item.folder}</Text>
            <Text style={styles.productTitle}>{item.productName}</Text>
            <Text style={styles.subText}>
              {[item.brand, item.storeName, item.invoiceNumber ? `#${item.invoiceNumber}` : '']
                .filter(Boolean)
                .join(' • ')}
            </Text>
          </View>
          {daysLeft !== null && (
            <View
              style={[
                styles.badge,
                isExpired ? styles.badgeExpired : isWarning ? styles.badgeWarning : styles.badgeActive,
              ]}
            >
              <Text style={styles.badgeText}>
                {isExpired ? 'Expired' : `${daysLeft}d left`}
              </Text>
            </View>
          )}
        </View>

        {item.billImageUrl && item.fileType === 'image' ? (
          <Image source={{ uri: item.billImageUrl }} style={styles.billThumb} />
        ) : item.billImageUrl ? (
          <View style={styles.pdfBanner}>
            <Text style={{ color: '#0F3596', fontWeight: 'bold' }}>📄 PDF Document Attached</Text>
          </View>
        ) : null}

        <View style={styles.cardFooter}>
          <View>
            <Text style={styles.amountText}>₹{item.amount}</Text>
            <Text style={styles.dateText}>
              {new Date(item.purchaseDate).toLocaleDateString('en-IN')}
            </Text>
          </View>
          <TouchableOpacity style={styles.shareBtn} onPress={() => handleExportPDF(item)}>
            <Text style={styles.shareBtnText}>📤 PDF / Share</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Brand Header */}
      <View style={styles.header}>
        <Text style={styles.brandSub}>V I R T U A L</Text>
        <Text style={styles.brandTitle}>
          BILL<Text style={{ color: '#FDB813' }}>VALET</Text>
        </Text>
        <Text style={styles.brandTagline}>Save every bill. Find any bill.</Text>
      </View>

      {/* TAB 1: SMART LOCKER */}
      {activeTab === 'locker' && (
        <View style={{ flex: 1 }}>
          <View style={styles.searchBox}>
            <TextInput
              style={styles.searchInput}
              placeholder="🔍 Search product, store, invoice #, amount..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          <View style={{ height: 44 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14 }}>
              {FOLDERS.map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.folderChip, selectedFolder === f && styles.folderChipActive]}
                  onPress={() => setSelectedFolder(f)}
                >
                  <Text style={[styles.folderChipText, selectedFolder === f && { color: '#fff' }]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color="#0F3596" style={{ marginTop: 40 }} />
          ) : (
            <FlatList
              data={filteredBills}
              keyExtractor={(item) => item._id}
              renderItem={renderBillCard}
              contentContainerStyle={{ padding: 14, paddingBottom: 100 }}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No bills found. Tap "+ Scan / Upload Bill" below!</Text>
              }
            />
          )}
        </View>
      )}

      {/* TAB 2: WARRANTY TRACKER */}
      {activeTab === 'warranty' && (
        <FlatList
          data={warrantyBills}
          keyExtractor={(item) => item._id}
          renderItem={renderBillCard}
          contentContainerStyle={{ padding: 14, paddingBottom: 100 }}
          ListHeaderComponent={
            <Text style={styles.sectionHeading}>🛡️ Active & Expired Warranties ({warrantyBills.length})</Text>
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No warranty products registered yet.</Text>
          }
        />
      )}

      {/* TAB 3: EXPENSE MANAGER */}
      {activeTab === 'expenses' && (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
          <Text style={styles.sectionHeading}>📊 Smart Expense Manager</Text>
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>This Month</Text>
              <Text style={styles.statValue}>₹{analytics.monthlyTotal.toLocaleString('en-IN')}</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#0F3596' }]}>
              <Text style={[styles.statLabel, { color: '#DBEAFE' }]}>This Year</Text>
              <Text style={[styles.statValue, { color: '#FDB813' }]}>
                ₹{analytics.yearlyTotal.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>

          <Text style={[styles.sectionHeading, { marginTop: 18 }]}>Category-Wise Breakdown</Text>
          {Object.entries(analytics.folderBreakdown || {}).map(([catName, total]) => (
            <View key={catName} style={styles.breakdownRow}>
              <Text style={styles.breakdownTitle}>{catName}</Text>
              <Text style={styles.breakdownAmount}>₹{total.toLocaleString('en-IN')}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {/* TAB 4: SMART REMINDERS */}
      {activeTab === 'reminders' && (
        <View style={{ flex: 1 }}>
          <FlatList
            data={reminders}
            keyExtractor={(item) => item._id}
            contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
            ListHeaderComponent={
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={styles.sectionHeading}>🔔 Smart Reminders</Text>
                <TouchableOpacity style={styles.smallAddBtn} onPress={() => setRemModalVisible(true)}>
                  <Text style={{ color: '#fff', fontWeight: 'bold' }}>+ Add Alert</Text>
                </TouchableOpacity>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.folderTag}>{item.reminderType}</Text>
                <Text style={styles.productTitle}>{item.title}</Text>
                <Text style={styles.subText}>
                  Due: {new Date(item.dueDate).toLocaleDateString('en-IN')}
                  {item.amount > 0 ? ` • ₹${item.amount}` : ''}
                </Text>
              </View>
            )}
            ListEmptyComponent={<Text style={styles.emptyText}>No reminders scheduled.</Text>}
          />
        </View>
      )}

      {/* Floating Scan Button */}
      <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
        <Text style={styles.fabText}>📷 Scan / Upload Bill</Text>
      </TouchableOpacity>

      {/* Bottom Navigation Bar */}
      <View style={styles.bottomNav}>
        {[
          { key: 'locker', label: '🔐 Locker' },
          { key: 'warranty', label: '🛡️ Warranty' },
          { key: 'expenses', label: '📊 Expenses' },
          { key: 'reminders', label: '🔔 Alerts' },
        ].map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={styles.navItem}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={[styles.navText, activeTab === tab.key && styles.navTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ADD / SCAN BILL MODAL */}
      <Modal visible={modalVisible} animationType="slide">
        <ScrollView style={styles.modalContainer}>
          <Text style={styles.modalTitle}>Smart Bill Scanner & Upload</Text>

          <View style={styles.photoRow}>
            <TouchableOpacity style={styles.photoBtn} onPress={() => handlePickImage(true)} disabled={scanning}>
              <Text style={styles.photoBtnText}>📷 Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.photoBtn} onPress={() => handlePickImage(false)} disabled={scanning}>
              <Text style={styles.photoBtnText}>🖼️ Gallery</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.photoBtn} onPress={handlePickPDF} disabled={scanning}>
              <Text style={styles.photoBtnText}>📄 PDF</Text>
            </TouchableOpacity>
          </View>

          {scanning && (
            <View style={styles.scanBanner}>
              <ActivityIndicator size="small" color="#0F3596" />
              <Text style={styles.scanText}> AI OCR reading bill details...</Text>
            </View>
          )}

          {fileAsset && (
            <Text style={{ color: '#059669', marginBottom: 10, fontWeight: '600' }}>
              ✓ Attached: {fileAsset.name}
            </Text>
          )}

          <Text style={styles.label}>Product / Document Name *</Text>
          <TextInput style={styles.input} placeholder="e.g. MacBook Air, Apollo Pharmacy" value={productName} onChangeText={setProductName} />

          <Text style={styles.label}>Document Folder</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {FOLDERS.filter((f) => f !== 'All').map((f) => (
              <TouchableOpacity
                key={f}
                style={[styles.folderChip, folder === f && styles.folderChipActive]}
                onPress={() => setFolder(f)}
              >
                <Text style={[styles.folderChipText, folder === f && { color: '#fff' }]}>{f}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>Merchant / Store Name</Text>
          <TextInput style={styles.input} placeholder="e.g. Amazon, Croma, Flipkart" value={storeName} onChangeText={setStoreName} />

          <Text style={styles.label}>Invoice / Receipt Number</Text>
          <TextInput style={styles.input} placeholder="e.g. INV-2026-8841" value={invoiceNumber} onChangeText={setInvoiceNumber} />

          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flex: 0.48 }}>
              <Text style={styles.label}>Total Amount (₹)</Text>
              <TextInput style={styles.input} keyboardType="numeric" placeholder="0" value={amount} onChangeText={setAmount} />
            </View>
            <View style={{ flex: 0.48 }}>
              <Text style={styles.label}>GST / Tax (₹)</Text>
              <TextInput style={styles.input} keyboardType="numeric" placeholder="0" value={taxAmount} onChangeText={setTaxAmount} />
            </View>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flex: 0.48 }}>
              <Text style={styles.label}>Brand</Text>
              <TextInput style={styles.input} placeholder="e.g. Apple, Sony" value={brand} onChangeText={setBrand} />
            </View>
            <View style={{ flex: 0.48 }}>
              <Text style={styles.label}>Model Number</Text>
              <TextInput style={styles.input} placeholder="e.g. A2681" value={modelNumber} onChangeText={setModelNumber} />
            </View>
          </View>

          <Text style={styles.label}>Purchase Date</Text>
          <TouchableOpacity style={styles.input} onPress={() => setShowDatePicker(true)}>
            <Text>{purchaseDate.toLocaleDateString('en-IN')}</Text>
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={purchaseDate}
              mode="date"
              onChange={(e, d) => {
                setShowDatePicker(false);
                if (d) setPurchaseDate(d);
              }}
            />
          )}

          <Text style={styles.label}>Warranty Period (Months — 0 if none)</Text>
          <TextInput style={styles.input} keyboardType="numeric" value={warrantyMonths} onChangeText={setWarrantyMonths} />

          <View style={styles.modalActions}>
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#6B7280' }]} onPress={() => setModalVisible(false)}>
              <Text style={styles.actionBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#0F3596' }]} onPress={() => submitBill(false)} disabled={submitting || scanning}>
              <Text style={styles.actionBtnText}>{submitting ? 'Saving...' : 'Save to Vault'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Modal>

      {/* ADD REMINDER MODAL */}
      <Modal visible={remModalVisible} animationType="slide">
        <ScrollView style={styles.modalContainer}>
          <Text style={styles.modalTitle}>New Payment / Renewal Alert</Text>
          <Text style={styles.label}>Reminder Title *</Text>
          <TextInput style={styles.input} placeholder="e.g. Car Insurance, Home EMI" value={remTitle} onChangeText={setRemTitle} />

          <Text style={styles.label}>Reminder Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {REMINDER_TYPES.map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.folderChip, remType === t && styles.folderChipActive]}
                onPress={() => setRemType(t)}
              >
                <Text style={[styles.folderChipText, remType === t && { color: '#fff' }]}>{t}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>Amount (₹ Optional)</Text>
          <TextInput style={styles.input} keyboardType="numeric" placeholder="0" value={remAmount} onChangeText={setRemAmount} />

          <Text style={styles.label}>Due Date</Text>
          <TouchableOpacity style={styles.input} onPress={() => setShowRemDatePicker(true)}>
            <Text>{remDate.toLocaleDateString('en-IN')}</Text>
          </TouchableOpacity>
          {showRemDatePicker && (
            <DateTimePicker
              value={remDate}
              mode="date"
              onChange={(e, d) => {
                setShowRemDatePicker(false);
                if (d) setRemDate(d);
              }}
            />
          )}

          <View style={styles.modalActions}>
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#6B7280' }]} onPress={() => setRemModalVisible(false)}>
              <Text style={styles.actionBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#0F3596' }]} onPress={handleAddReminder}>
              <Text style={styles.actionBtnText}>Set Reminder</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  header: { backgroundColor: '#0F3596', paddingTop: 46, paddingBottom: 16, alignItems: 'center' },
  brandSub: { color: '#DBEAFE', fontSize: 11, fontWeight: '700', letterSpacing: 4 },
  brandTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', letterSpacing: 1 },
  brandTagline: { color: '#E2E8F0', fontSize: 12, marginTop: 2 },
  searchBox: { padding: 12, paddingBottom: 8 },
  searchInput: { backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, borderWidth: 1, borderColor: '#CBD5E1' },
  folderChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#E2E8F0', marginRight: 8, height: 36 },
  folderChipActive: { backgroundColor: '#0F3596' },
  folderChipText: { color: '#1E293B', fontSize: 13, fontWeight: '600' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12, elevation: 2 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  folderTag: { fontSize: 11, fontWeight: '700', color: '#0F3596', textTransform: 'uppercase', marginBottom: 2 },
  productTitle: { fontSize: 16, fontWeight: 'bold', color: '#0F172A' },
  subText: { fontSize: 12, color: '#64748B', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16 },
  badgeActive: { backgroundColor: '#DCFCE7' },
  badgeWarning: { backgroundColor: '#FEF3C7' },
  badgeExpired: { backgroundColor: '#FEE2E2' },
  badgeText: { fontSize: 11, fontWeight: 'bold', color: '#1E293B' },
  billThumb: { width: '100%', height: 130, borderRadius: 8, marginTop: 10 },
  pdfBanner: { backgroundColor: '#EFF6FF', padding: 12, borderRadius: 8, marginTop: 10, alignItems: 'center' },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8 },
  amountText: { fontSize: 16, fontWeight: 'bold', color: '#0F172A' },
  dateText: { fontSize: 12, color: '#64748B' },
  shareBtn: { backgroundColor: '#EFF6FF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  shareBtnText: { color: '#0F3596', fontWeight: '700', fontSize: 12 },
  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 50, fontSize: 14 },
  fab: { position: 'absolute', bottom: 68, right: 20, left: 20, backgroundColor: '#FDB813', paddingVertical: 14, borderRadius: 30, alignItems: 'center', elevation: 4 },
  fabText: { color: '#0F172A', fontSize: 15, fontWeight: '900' },
  bottomNav: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 58, backgroundColor: '#fff', flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  navItem: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  navText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  navTextActive: { color: '#0F3596', fontWeight: '800' },
  sectionHeading: { fontSize: 18, fontWeight: 'bold', color: '#0F172A', marginBottom: 12 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statCard: { flex: 0.48, backgroundColor: '#fff', padding: 16, borderRadius: 12, elevation: 2 },
  statLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  statValue: { fontSize: 22, fontWeight: '900', color: '#0F172A', marginTop: 4 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#fff', padding: 14, borderRadius: 10, marginBottom: 8 },
  breakdownTitle: { fontSize: 14, fontWeight: '600', color: '#1E293B' },
  breakdownAmount: { fontSize: 15, fontWeight: 'bold', color: '#0F3596' },
  smallAddBtn: { backgroundColor: '#0F3596', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  modalContainer: { flex: 1, padding: 20, backgroundColor: '#fff' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 14, marginTop: 16, color: '#0F172A' },
  photoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  photoBtn: { flex: 0.31, backgroundColor: '#EFF6FF', padding: 12, borderRadius: 8, alignItems: 'center', borderWidth: 1, borderColor: '#BFDBFE' },
  photoBtnText: { color: '#0F3596', fontWeight: '700', fontSize: 13 },
  scanBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#DBEAFE', padding: 10, borderRadius: 8, marginBottom: 12 },
  scanText: { color: '#0F3596', fontWeight: 'bold', marginLeft: 8 },
  label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 11, marginBottom: 12, fontSize: 14 },
  modalActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, marginBottom: 40 },
  actionBtn: { flex: 0.48, padding: 14, borderRadius: 8, alignItems: 'center' },
  actionBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});